# Structural Mechanics, Building-Code Formal Verification & Seismic Engineering

**Authors:** Federico Carrone¹²\*, Bautista Chesta¹², and Diego Kingston¹²  
**Affiliations:** ¹ Facultad de Ingeniería, Universidad de Buenos Aires (FIUBA), Buenos Aires, Argentina · ² Stabileo · \*`mail@fcarrone.com`  
[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24876554.svg)](https://doi.org/10.5281/zenodo.24876554)  
**Release:** `v8.3.0` · **Full-portfolio archive:** [`10.5281/zenodo.24876554`](https://doi.org/10.5281/zenodo.24876554) · **License:** MIT (code, verifiers, Lean 4 proofs) / CC BY 4.0 (manuscripts, guides, figures)

A single-Flake reproducible research portfolio uniting **19 structural-mechanics manuscripts** (10 with compiled journal-native LaTeX bundles + 14 plain-English Engineering Guides), **18 zero-`sorry` Lean 4 libraries** (`844` theorems / `1,603` proved declarations), a **7-code transcontinental building-code formal verifier**, and **750-record real strong-motion seismic studies**. Every flagship manuscript and technical dossier is audited under cold blind adversarial Codex reviews with strict zero-inflation grading.

---

## Zenodo Archive (v8.3.0, Open Access, CC BY 4.0)

**Full portfolio** (public repository snapshot with internal files excluded, plus SHA256SUMS): [![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24876554.svg)](https://doi.org/10.5281/zenodo.24876554) · DOI [`10.5281/zenodo.24876554`](https://doi.org/10.5281/zenodo.24876554) · concept DOI `10.5281/zenodo.24876553` (always resolves to the latest version).

Each of the 19 manuscripts is also published on its own as an open-access preprint. Each record holds the manuscript PDF, a supplement where one exists, the artifact zip, and SHA256SUMS. Machine-readable list: [`ZENODO_DOIS.json`](ZENODO_DOIS.json).

**OpenTimestamps:** [`ZENODO_DOIS.json.ots`](ZENODO_DOIS.json.ots) and [`timestamps/PORTFOLIO_SHA256SUMS_v8.3.0.txt.ots`](timestamps/PORTFOLIO_SHA256SUMS_v8.3.0.txt.ots) anchor this release in Bitcoin. The manifest hashes every published Zenodo file and all 1,180 public source and proof files.
Check them with `ots verify ZENODO_DOIS.json.ots` (see [`timestamps/README.md`](timestamps/README.md)).

| Paper | Title | DOI (v8.3.0) | Concept DOI (all versions) |
|---|---|---|---|
| 01 | First Yield Sets the Small-Noise Collapse Exponent in Elastoplastic P-Delta Oscillators (v8.3.0) | [![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24876304.svg)](https://doi.org/10.5281/zenodo.24876304) | `10.5281/zenodo.24876303` |
| 02 | Commutation Regimes, Tricriticality, and Radiation-Gap Noncommutation in the Dynamic Rigid-Plastic Limit of a Damped Shear Bar (v8.3.0) | [![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24876314.svg)](https://doi.org/10.5281/zenodo.24876314) | `10.5281/zenodo.24876313` |
| 03 | Singular Stiffness Limits, Dynamic Collapse-Mode Inversion, and Critical-Excitation Energy Bounds in Elastoplastic Frames (v8.3.0) | [![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24876316.svg)](https://doi.org/10.5281/zenodo.24876316) | `10.5281/zenodo.24876315` |
| 04 | Mitigating Upper-Story Seismic Collapse Localization in Steel Moment Frames via Sturm-Liouville Legendre Shear Envelopes (v8.3.0) | [![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24876324.svg)](https://doi.org/10.5281/zenodo.24876324) | `10.5281/zenodo.24876323` |
| 05 | Worst-Case Seismic Energy of Nonlinear Structures: Action-Dissipation Quasipotentials, Phase Transitions, and the Breakdown of Equivalent Linearization (v8.3.0) | [![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24876333.svg)](https://doi.org/10.5281/zenodo.24876333) | `10.5281/zenodo.24876332` |
| 06 | Minimum Arias Intensity for Rocking Block Overturning (v8.3.0) | [![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24876337.svg)](https://doi.org/10.5281/zenodo.24876337) | `10.5281/zenodo.24876336` |
| 07 | Minimum Arias Intensity for Friction-Pendulum Base Isolators (v8.3.0) | [![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24876341.svg)](https://doi.org/10.5281/zenodo.24876341) | `10.5281/zenodo.24876340` |
| 08 | Exact-Rational 3D Continuum Finite-Element Certification via Alfeld H(div) Reconstruction and Lean 4 (v8.3.0) | [![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24876344.svg)](https://doi.org/10.5281/zenodo.24876344) | `10.5281/zenodo.24876343` |
| 09 | Certified Probabilistic Collapse Risk Above B*: Non-Asymptotic Weighted-Chi^2 and Sub-Gaussian Fragility Envelopes in Lean 4 (v8.3.0) | [![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24876348.svg)](https://doi.org/10.5281/zenodo.24876348) | `10.5281/zenodo.24876347` |
| 10 | Unloadable Contacts, Split-Slip Discontinuities, and End-to-End Certified Lower Bounds for Non-Associative Frictional Limit Analysis (v8.3.0) | [![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24876353.svg)](https://doi.org/10.5281/zenodo.24876353) | `10.5281/zenodo.24876352` |
| 11 | End-to-End Certified Lower Bounds for Non-Associative Cohesive-Frictional Geomechanics: General Dilation Angle, Davis Equivalence Breakdown, and Exact-Q Certification (v8.3.0) | [![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24876355.svg)](https://doi.org/10.5281/zenodo.24876355) | `10.5281/zenodo.24876354` |
| 12 | Globally Certified Minimum-Weight Truss Optimization with Euler Buckling and Singular Optima (v8.3.0) | [![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24876358.svg)](https://doi.org/10.5281/zenodo.24876358) | `10.5281/zenodo.24876357` |
| 13 | Formally Verified Static Tensegrity Superstability and 1-DOF Unilateral Cable Snap-Back Bounds (v8.3.0) | [![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24876360.svg)](https://doi.org/10.5281/zenodo.24876360) | `10.5281/zenodo.24876359` |
| 14 | Rare-Gap Buckling in Intermittently Supported Members (v8.3.0) | [![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24876362.svg)](https://doi.org/10.5281/zenodo.24876362) | `10.5281/zenodo.24876361` |
| 15 | What Can a Complete Vibration Spectrum Certify About Static Load Capacity? (v8.3.0) | [![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24876365.svg)](https://doi.org/10.5281/zenodo.24876365) | `10.5281/zenodo.24876364` |
| 16 | The Price of Having No Preview in Stroke-Limited Seismic Isolation (v8.3.0) | [![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24876369.svg)](https://doi.org/10.5281/zenodo.24876369) | `10.5281/zenodo.24876368` |
| 17 | Sharp Bounds on Seismic Separation under a Common Response-Spectrum Constraint (v8.3.0) | [![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24876375.svg)](https://doi.org/10.5281/zenodo.24876375) | `10.5281/zenodo.24876374` |
| 18 | Energy Lower Bounds for Idealized Biaxial Yielding and Elastic Diaphragm Torsion under Two-Component Excitation (Working Preprint) (v8.3.0) | [![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24876377.svg)](https://doi.org/10.5281/zenodo.24876377) | `10.5281/zenodo.24876376` |
| 19 | Inelastic Seismic Separation Bounds: Exact Equal-Period Yield-Asymmetry Pounding, Play-Operator Difference Bounds, and Breakdown of Equivalent-Linear Rules (v8.3.0) | [![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24876385.svg)](https://doi.org/10.5281/zenodo.24876385) | `10.5281/zenodo.24876384` |

---

## Repository Map

```text
.
├── papers/
│   ├── tier-a/                  # 14 flagship manuscripts (10 with jmps/, siam/, eesd/, cmame/ LaTeX kits)
│   └── tier-b/                  # 5 companion manuscripts (incl. pre-audit working preprint Paper 18)
├── codecheck/                   # 7-code transcontinental Z3 SMT + Lean 4 building-code verifier
├── docs/
│   ├── errata/                  # 5 audited errata/technical dossiers (CIRSOC, AISC, ACI, EC3/8, OpenSees)
│   └── *.pdf                    # Spanish executive briefings (FIUBA / INTI-CIRSOC)
├── findings/                    # Automated codecheck JSON & Markdown reports (findings.json, REPORT.md)
├── earthquake-benchmark/        # 750-record / 116-earthquake real strong-motion catalog (zero synthetics)
├── explorations/
│   ├── phase2_floor_spectra/    # 750-record Floor Response Spectra & Bang-Bang Clipping study
│   ├── phase2_separation_fix/   # 1,500-trial 12-DOF Kelvin-Voigt seismic pounding separation study
│   ├── phase3_biaxial_collapse/ # 345 real (H1, H2) pairs biaxial P-Delta collapse + L_p yield laws
│   ├── phase3_ms_as_greentag/   # 284 disjoint real same-station mainshock-aftershock doublets
│   └── phase4_p695_3d_factorial/# Exploratory 13-archetype 3D fiber FEMA P-695 benchmark (B+, not committee-ready)
├── certstruct/                  # Python SDK for exact-rational 3D FEM Prager-Synge certification (v0.5.0)
├── scripts/                     # package_submission_kits.py (Zenodo + arXiv) & publish_zenodo.py (REST API v1)
├── flake.nix                    # Reproducible Nix toolchain (Typst 0.15.1, TeX Live 2025, Lean 4, Z3, GCC, Python)
└── .zenodo.json / CITATION.cff  # Release metadata (v8.3.0)
```

This directory holds the manuscripts, Zenodo DOIs, OpenTimestamps proofs, and the non-Lean
harnesses (Python, Rust, C). All 19 Lean 4 libraries, the 11 `CertCheck*` verifiers, and the
`structlean/` benchmark live in the repository's top-level [`lean/`](../../lean/) Lake workspace
(package `structlean`), which other Lean projects can `require`; see [`lean/README.md`](../../lean/README.md).

---

## Four Research Pillars at a Glance

1. **19 Research Manuscripts & 14 Engineering Guides (`papers/`):** Stochastic $P$–$\Delta$ collapse clocks and dual-frame dichotomies, rare-gap buckling, minimax no-preview base isolation, inverse spectral load certification, linear/inelastic seismic pounding separation, minimum-Arias rocking & friction-pendulum bounds, exact-rational 3D $P_2$ Alfeld FEM Prager–Synge bounds, frictional/geomechanical limit analysis, certified truss optimization, and tensegrity. **10 flagships** ship compiled, bibliography-audited, journal-native LaTeX bundles (*JMPS*, *SIAP*, *SICON*, *EESD*, *CMAME*), and **14 papers** include 4-page plain-English ASCE-style `engineering-guide.pdf` companions.
2. **Transcontinental Building-Code Verification (`codecheck/` + `CodeContradictions/`):** Formalizes **7 standards across 3 continents** (**CIRSOC 301-2018**, **CIRSOC 201-2025**, **INPRES-CIRSOC 103-I (2018)**, **ANSI/AISC 360-22**, **ACI 318-19 / 318-25**, **Eurocode 3 `EN 1993-1-1:2005 / 1-5:2006`**, **Eurocode 8 `EN 1998-1:2004`**) via 50-digit `mpmath`, Z3 SMT (`248` checks, `57` verified Tier-1/Tier-2 contradictions after purging Tier-3/false-positive items, `20/20` worked examples), and **61 zero-`sorry` Lean 4 proofs** — packaged into **5 audited dossiers** in [`docs/errata/`](docs/errata/), including an upstream **OpenSees 3.8.0 & `master` `IMKBilin::revertToLastCommit()` bug report** uncovered during cross-engine IDA validation against **Stabileo** (`lambdaclass/stabileo#2740`).
3. **750-Record Real Strong-Motion Studies (`earthquake-benchmark/` + `explorations/`):** Built from **750 genuinely recorded horizontal accelerograms** across **116 historical earthquakes** (zero synthetics), covering seismic joint separation (`1,500` oriented Kelvin–Voigt pounding trials), floor response spectra (`BIBO` norms & Bang-Bang Clipping), **345 real simultaneous `(H1, H2)` biaxial pairs** (backed by `BiaxialCollapse/` in Lean 4), **284 disjoint real same-station mainshock–aftershock doublets** (exact `1.0000×` historical sequence-collapse traps), and an **exploratory 13-archetype 3D OpenSeesPy fiber FEMA P-695 factorial study** (`phase4_p695_3d_factorial/`, explicitly marked `B+` exploratory).
4. **Zero-`sorry` Lean 4 Foundation (`19` Lake Libraries):** **96** submodule files, **915** `theorem`, **759** `lemma` (**1,674** proved declarations), **63,592** LOC, **0 `sorry`/`admit`**, strictly standard axioms `{propext, Classical.choice, Quot.sound}`, paired with **11 compiled `lean_exe` certificate verifiers** and the **79-theorem `StructLean-Hard`** benchmark.

---

## Manuscript Portfolio (19 Papers)

Parenthetical page counts show compiled journal-native LaTeX pages (`main+supplement`). All grades reflect strict cold blind Codex audits (`0` Tier-S claims).

| # | Grade | Manuscript | Pages *(TeX)* | Blind Audit Summary | Target Venue | Links |
|---:|:---:|---|---:|---|---|---|
| **14** | **A+** | **Rare-Gap Buckling in Intermittently Supported Members** | 27 *(28+13)* | `0 P0` (`7.5/9.0/8.0/8.0`) | **SIAP** | [PDF](papers/tier-a/14-rare-gap-buckling/paper.pdf) · [SIAP TeX](papers/tier-a/14-rare-gap-buckling/siam/) · [Guide](papers/tier-a/14-rare-gap-buckling/engineering-guide.pdf) · [Lean](../../lean/RareGapBuckling/) |
| **16** | **A+** | **The Price of Having No Preview in Stroke-Limited Seismic Isolation** | 35 *(28+21)* | `0 P0` (`7.5/8.5/8.0/7.8`) | **SICON** | [PDF](papers/tier-a/16-price-of-no-preview-isolation/paper.pdf) · [SICON TeX](papers/tier-a/16-price-of-no-preview-isolation/siam/) · [Guide](papers/tier-a/16-price-of-no-preview-isolation/engineering-guide.pdf) · [Lean](../../lean/NoPreviewIsolation/) |
| **15** | **A+** | **What Can a Complete Vibration Spectrum Certify About Static Load Capacity?** | 38 *(25+29)* | `0 P0` (`7.2/8.5/8.0/7.8`) | **SIAP** | [PDF](papers/tier-a/15-spectral-load-capacity-certification/paper.pdf) · [SIAP TeX](papers/tier-a/15-spectral-load-capacity-certification/siam/) · [Guide](papers/tier-a/15-spectral-load-capacity-certification/engineering-guide.pdf) · [Lean](../../lean/SpectralLoadCapacity/) |
| **01** | **A−** | **First Yield Sets the Small-Noise Collapse Exponent in Elastoplastic $P$–$\Delta$ Oscillators** *(Theorems 1–7, OU + Kinetic Hardening + Dual-Frame Dichotomy)* | 45+13 *(88+16)* | R7 `gpt-6.2-sol`: `0` math P0s; all prose/script P0s patched; `VERIFY PASS` | **JMPS / SIAP** | [JMPS PDF](papers/tier-a/01-first-yield-collapse-clock/jmps/main.pdf) · [JMPS TeX](papers/tier-a/01-first-yield-collapse-clock/jmps/) · [Guide](papers/tier-a/01-first-yield-collapse-clock/engineering-guide.pdf) · [Lean](../../lean/FirstYieldCollapseClock/) |
| **19** | **A−** | **Inelastic Seismic Separation Bounds** *(Play-Operator & Yield Asymmetry)* | 18 *(18)* | Cold R8 `0 P0` (`7/10` EESD) | **EESD** | [PDF](papers/tier-a/19-nonlinear-seismic-pounding/paper.pdf) · [EESD TeX](papers/tier-a/19-nonlinear-seismic-pounding/eesd/) · [Guide](papers/tier-a/19-nonlinear-seismic-pounding/engineering-guide.pdf) · [Lean](../../lean/NonlinearPounding/) |
| **06** | **A−** | **Minimum Arias Intensity for Rocking Block Overturning** | 8 *(19)* | `0 P0` (`7.6–8.1/8.6/8.4–9.0/7.7`) | **EESD / PRSA** | [PDF](papers/tier-a/06-rocking-overturning/paper.pdf) · [EESD TeX](papers/tier-a/06-rocking-overturning/eesd/) · [Guide](papers/tier-a/06-rocking-overturning/engineering-guide.pdf) · [Lean](../../lean/RockingOverturning/) |
| **07** | **A−** | **Minimum Arias Intensity for Friction-Pendulum Base Isolators** | 10 *(20)* | `0 P0` (`8.0–8.4/8.5/8.4–9.1/7.5–7.8`) | **EESD / SIAP** | [PDF](papers/tier-a/07-friction-pendulum-arias/paper.pdf) · [EESD TeX](papers/tier-a/07-friction-pendulum-arias/eesd/) · [Guide](papers/tier-a/07-friction-pendulum-arias/engineering-guide.pdf) · [Lean](../../lean/FrictionIsolator/) |
| **08** | **A−** | **Exact-Rational 3D Continuum FEM Certification via Alfeld $H(\mathrm{div})$** | 11 *(22)* | `0 P0` (`7.2–7.8/7.5–8.7/8.1–8.4/6.8–7.7`) | **CMAME** | [PDF](papers/tier-a/08-continuum-fem-prager-synge/paper.pdf) · [CMAME TeX](papers/tier-a/08-continuum-fem-prager-synge/cmame/) · [Guide](papers/tier-a/08-continuum-fem-prager-synge/engineering-guide.pdf) · [Lean](../../lean/ContinuumFEM/) |
| **04** | **A−** | **Sturm–Liouville Legendre Shear Envelopes for Steel Moment Frames** | 27 *(29)* | `7.5/8.4/8.0/7.3` (`99,028` Stabileo runs) | **EESD / Eng. Struct.** | [PDF](papers/tier-a/04-legendre-anti-inversion-stabileo/paper.pdf) · [EESD TeX](papers/tier-a/04-legendre-anti-inversion-stabileo/eesd/) · [Guide](papers/tier-a/04-legendre-anti-inversion-stabileo/engineering-guide.pdf) |
| **03** | **A−** | **Singular Stiffness Limits & Dynamic Collapse-Mode Inversion** | 24 | `0 P0` (`7.8/8.7/8.5/7.6`) | **IJSS / JMPS** | [PDF](papers/tier-a/03-dynamic-drucker-prager/paper.pdf) · [Guide](papers/tier-a/03-dynamic-drucker-prager/engineering-guide.pdf) · [Typst](papers/tier-a/03-dynamic-drucker-prager/main.typ) |
| **10** | **A−** | **Frictional Limit Analysis & Split-Slip Discontinuity Repair** | 6 | `8.4/8.3/8.5/7.6` | **IJSS / CMAME** | [PDF](papers/tier-a/10-frictional-limit-analysis/paper.pdf) · [Guide](papers/tier-a/10-frictional-limit-analysis/engineering-guide.pdf) · [Lean](../../lean/FrictionalDuality/) |
| **12** | **A−** | **Certified Buckling-Constrained Truss Optimization** | 6 | `8.0/8.6/7.8/7.5` | **SMO** | [PDF](papers/tier-a/12-certified-truss-opt/paper.pdf) · [Lean](../../lean/CertifiedTrussOpt/) |
| **11** | **B+** | **Cohesive-Frictional Geomechanics Limit Analysis** *(Davis 1968 Breakdown)* | 6 | `7.8/8.0/8.0/7.2` | **Comput. Geotech.** | [PDF](papers/tier-a/11-geomechanics-limit-analysis/paper.pdf) · [Guide](papers/tier-a/11-geomechanics-limit-analysis/engineering-guide.pdf) · [Lean](../../lean/GeomechanicsLimit/) |
| **17** | **B** | **Sharp Linear Seismic Joint Separation under Common Response Spectra** | 23 *(29)* | `0 P0` math (`7.0/8.0/8.0/6.0`) | **SIAP** | [PDF](papers/tier-a/17-sharp-seismic-joint-separation/paper.pdf) · [SIAP TeX](papers/tier-a/17-sharp-seismic-joint-separation/siam/) · [Guide](papers/tier-a/17-sharp-seismic-joint-separation/engineering-guide.pdf) · [Lean](../../lean/SeismicJointSeparation/) |
| **02** | **B+** | **Commutation Regimes in the Dynamic Rigid-Plastic Limit** | 44 | `7.5/8.4/8.1/7.3` | **IJSS / JMPS** | [PDF](papers/tier-b/02-continuum-rigid-plastic-commutation/paper.pdf) · [Verifier](papers/tier-b/02-continuum-rigid-plastic-commutation/code/verify_flagship_b.py) |
| **05** | **B+** | **Worst-Case Seismic Energy of Nonlinear Structures** | 28 | `8.0/7.5/8.4/7.2` | **EESD / EQ Spectra** | [PDF](papers/tier-b/05-universal-seismic-energy/paper.pdf) · [Typst](papers/tier-b/05-universal-seismic-energy/main.typ) |
| **13** | **B+** | **Tensegrity Superstability & Unilateral Cable Snap-Back Bounds** | 6 | `7.6/8.1/7.3/6.8` | **IJSS / JSV** | [PDF](papers/tier-b/13-tensegrity-cables/paper.pdf) · [Lean](../../lean/TensegrityCables/) |
| **09** | **B+** | **Certified Stochastic Fragility & Spectral-Bandwidth Risk Bounds** | 7 | `7.4/8.0/7.2/6.4` | **Struct. Safety** | [PDF](papers/tier-b/09-stochastic-fragility-risk/paper.pdf) · [Guide](papers/tier-b/09-stochastic-fragility-risk/engineering-guide.pdf) · [Lean](../../lean/StochasticFragility/) |
| **18** | **Draft** | **3D Biaxial Yielding & Elastic Diaphragm Torsion** *(working preprint)* | 8 | *Not yet cold-audited* | **Eng. Struct.** | [PDF](papers/tier-b/18-3d-biaxial-torsion/paper.pdf) · [Lean](../../lean/BiaxialTorsion/) |

---

## Audited Errata Dossiers & 750-Record Seismic Studies

| Deliverable | Verified Finding *(Tier-3 & False Positives Purged)* | Links |
|---|---|---|
| **INTI-CIRSOC Errata Dossier (ES)** | **[Tier 1]** INPRES-CIRSOC 103-I `§7.3.4 [7.7]` `7×` double-`R`, CIRSOC 301-2018 `F.7.16` `Mn < 0` pole & `F.5.2`, CIRSOC 201-2025 `§11.6` `0.5→0.04` `12.5×` double SI conversion — **34 Lean 4 proofs (`0 sorry`)**. | [Dossier (ES)](docs/errata/INTI-CIRSOC-erratas-verificadas-es.md) · [`codecheck/`](codecheck/README.md) · [Report](findings/REPORT.md) |
| **OpenSees 3.8.0 & `master` Bug Report** | **[Tier 1]** `IMKBilin::revertToLastCommit()` (`IMKBilin.cpp#L311-L415`) fails to save/restore `KgetTangent`, causing `11–12×` post-revert tangent drop and a `7.72% → 10.03%` drift flip on controlled A/B frames. | [Bug Report](docs/errata/OPENSEES-3.8.0-IMKBilin-rollback-bug-report.md) |
| **ANSI/AISC 360-22 Technical Note** | **6 consistent controls** (`Z3 unsat < 1e-9`) + **4 Lean 4 proofs**: **[Tier 1 cand.]** `E7.2` round HSS (`A_e = 1.01212 A_g > A_g`); **[Tier 2]** `F3.2` splice (`50.7%`) & `G2.1(b)(2)` `k_v` (`-3.88%`). | [Note (EN)](docs/errata/AISC-360-22-errata-note-en.md) · [`Aisc36022.lean`](../../lean/CodeContradictions/Auto/Aisc36022.lean) |
| **ACI 318-19 / 318-25 Shear Note** | **[Tier 2]** Crossing $A_v = A_{v,\min}$ drops $V_n$ up to **`-51.8%`** in ACI 318-19 / CIRSOC 201-2025 vs. **`-37.5%` SI (`-36.36%` US)** in ACI 318-25 (`0.083` SI / `1.0` US floor) — **9 Lean 4 proofs**. | [Note (EN)](docs/errata/ACI-318-19-25-shear-errata-note-en.md) · [`Aci31819Shear.lean`](../../lean/CodeContradictions/Auto/Aci31819Shear.lean) |
| **CEN/TC 250 Eurocodes 3 & 8 Note** | **[Tier 2, 1st-gen]** **14 Lean 4 proofs**: clause-valid Class 1 `HEB 400 S460` Annex B nonmonotonicity (`1.80 m` FAIL `1.034` vs `3.60 m` PASS `0.994`), EC3 `42ε` / Class 2→3 (crediting 2022 fixes), EC8 `2·T_C` & `θ=0.10`. | [Note (EN)](docs/errata/CEN-TC250-Eurocode-3-8-technical-note-en.md) · [`Eurocode3.lean`](../../lean/CodeContradictions/Auto/Eurocode3.lean) · [`Eurocode8.lean`](../../lean/CodeContradictions/Auto/Eurocode8.lean) |
| **Phase 2 · Pounding Separation Fix** | `1,500` oriented 12-DOF Kelvin–Voigt contact trials (`750` real records): `min(1.25·SRSS, ABS)` cuts collisions `2.5×` (ductile), `5.0×` (asymmetric), and `8.7×` (elastic) for `+1.86–2.23 cm/lot`. | [Analysis](explorations/phase2_separation_fix/ANALYSIS.md) · [Code](explorations/phase2_separation_fix/run_separation_fix_and_contact.py) |
| **Phase 2 · Floor Response Spectra** | Exact BIBO bounds (`12.80×` at `5%`, `31.86×` at `2%`), **Bang-Bang Clipping** (`FRS/PFA` jumps `3.06× → 5.00×` at `5%`, `7.81×` at `2%`), mid-height PFA inversion (`+28%–114%`), tuned proxy exceedances vs. `4.0×PGA`. | [Analysis](explorations/phase2_floor_spectra/ANALYSIS.md) · [Code](explorations/phase2_floor_spectra/run_floor_spectra_study.py) |
| **Phase 3 · 345-Pair Biaxial Collapse** | Bit-exact C99/OpenMP study (`345` real `(H1, H2)` pairs, SDOF + 3D 4st/8st): `-25.2%` to `-36.9%` median collapse drop across $p \in \{2.0, 1.5, 1.15, 1.0\}$, plus sharp Lean 4 law $\alpha^*(p) = 2^{1/p} - 1$. | [Analysis](explorations/phase3_biaxial_collapse/ANALYSIS.md) · [Code](explorations/phase3_biaxial_collapse/run_biaxial_collapse_study.py) · [`BiaxialCollapse/`](../../lean/BiaxialCollapse/) |
| **Phase 3 · 284 MS–AS Doublets** | Exact-`1.0000×` real same-station sequence traps where the modeled oscillator survives both shocks individually yet collapses in sequence (incl. 2016 Amatrice→Norcia, 2011 Christchurch, 1999 Izmit→Düzce). | [Analysis](explorations/phase3_ms_as_greentag/ANALYSIS.md) · [Code](explorations/phase3_ms_as_greentag/run_real_ms_as_study.py) |
| **Phase 4 · 3D Fiber FEMA P-695** | **[Exploratory `B+` — Not Committee-Ready]** 13-archetype × 44-orientation 3D OpenSeesPy fiber factorial study showing `pure3D = 0.75–0.87×` on shared-column/eccentric frames vs. `0.97×` decoupled controls; 7 open P0s documented transparently in `ANALYSIS.md`. | [Analysis](explorations/phase4_p695_3d_factorial/ANALYSIS.md) · [Code](explorations/phase4_p695_3d_factorial/run_p695_3d_factorial.py) |

---

## Lean 4 Verification Foundation (`19` Lake Libraries · `1,674` Proved Declarations · `0 sorry`)

The libraries live in [`lean/`](../../lean/). Every library is registered in [`lakefile.toml`](../../lean/lakefile.toml), builds under Lean `v4.34.1` (`Mathlib v4.34.1`) with **zero `sorry`/`admit`** and core axioms `[propext, Classical.choice, Quot.sound]` only, paired with **11 `lean_exe` certificate verifiers** (`CertCheck*.lean`).

| Lean 4 Library | Scope / Paper | `theorem` | `lemma` | Total | Files | LOC |
|---|---|---:|---:|---:|---:|---:|
| [`UnifiedContinuum/`](../../lean/UnifiedContinuum/) | Unified continuum mechanics & limit duality | `116` | `154` | `270` | `9` | `8,981` |
| [`ContinuumFEM/`](../../lean/ContinuumFEM/) | Paper 08 — 3D $P_2$ Alfeld Prager–Synge FEM | `96` | `117` | `213` | `10` | `13,699` |
| [`NoPreviewIsolation/`](../../lean/NoPreviewIsolation/) | Paper 16 — Minimax No-Preview Isolation | `76` | `3` | `79` | `4` | `1,318` |
| [`BuildingCodes/`](../../lean/BuildingCodes/) | [`building-codes/`](building-codes/README.md) — 69-Code Lineage, Engineering Axioms, Implied Reliability & Units | `71` | `0` | `71` | `8` | `974` |
| [`CodeContradictions/`](../../lean/CodeContradictions/) | `codecheck/` — 7 International Building Codes | `61` | `0` | `61` | `9` | `969` |
| [`RareGapBuckling/`](../../lean/RareGapBuckling/) | Paper 14 — Symplectic Riccati Rare-Gap Buckling | `52` | `6` | `58` | `4` | `1,087` |
| [`SeismicJointSeparation/`](../../lean/SeismicJointSeparation/) | Paper 17 — Sharp Linear Separation & Contact Law | `50` | `78` | `128` | `5` | `3,926` |
| [`NonlinearPounding/`](../../lean/NonlinearPounding/) | Paper 19 — Play-Operator & Yield-Asymmetry Pounding | `43` | `19` | `62` | `4` | `2,362` |
| [`FrictionIsolator/`](../../lean/FrictionIsolator/) | Paper 07 — FPS Minimum-Arias Staircase | `41` | `94` | `135` | `5` | `5,445` |
| [`FrictionalDuality/`](../../lean/FrictionalDuality/) | Paper 10 — Dry-Joint Masonry Split-Slip Repair | `41` | `106` | `147` | `8` | `6,300` |
| [`SpectralLoadCapacity/`](../../lean/SpectralLoadCapacity/) | Paper 15 — Inverse Spectral Limit-Load Bounds | `38` | `3` | `41` | `4` | `1,369` |
| [`BiaxialTorsion/`](../../lean/BiaxialTorsion/) | Paper 18 — 3D Biaxial & Torsional Duality | `36` | `13` | `49` | `4` | `3,000` |
| [`RockingOverturning/`](../../lean/RockingOverturning/) | Paper 06 — Rocking Block $r_c = 1/2$ Overturning | `35` | `81` | `116` | `6` | `3,828` |
| [`StochasticFragility/`](../../lean/StochasticFragility/) | Paper 09 — Mathlib `gaussianReal` Fragility Bounds | `35` | `4` | `39` | `4` | `1,473` |
| [`GeomechanicsLimit/`](../../lean/GeomechanicsLimit/) | Paper 11 — Non-Associative Geomechanics Duality | `35` | `47` | `82` | `3` | `3,134` |
| [`TensegrityCables/`](../../lean/TensegrityCables/) | Paper 13 — Connelly Superstability & Snap-Back | `33` | `20` | `53` | `3` | `2,367` |
| [`CertifiedTrussOpt/`](../../lean/CertifiedTrussOpt/) | Paper 12 — Buckling-Constrained Truss Bounds | `28` | `13` | `41` | `4` | `2,102` |
| [`FirstYieldCollapseClock/`](../../lean/FirstYieldCollapseClock/) | Paper 01 — Dual-Frame Algebraic & Witness Lemmas | `21` | `0` | `21` | `1` | `858` |
| [`BiaxialCollapse/`](../../lean/BiaxialCollapse/) | Phase 3 — Sharp $L_p$ Yield & Screening Blind Spot | `7` | `1` | `8` | `1` | `400` |
| **Total (`19` libraries · `0 sorry`)** | **17 mechanics libraries + 7-code `codecheck` + 69-code `building-codes`** | **`915`** | **`759`** | **`1,674`** | **`96`** | **`63,592`** |

---

## Honest Scope (What Is Proved vs. Numerical / Exploratory)

- **Lean 4 vs. Analytic Proofs:** The 19 Lean 4 libraries certify finite-dimensional algebraic, matrix, energy, interval/rational witness, and measure-theoretic statements inside the Lean `v4.34.1` kernel. Analytic/stochastic extensions beyond pinned Lean signatures (e.g., Paper 01's Freidlin–Wentzell/Moreau stopping-time proofs in Appendices A.1–A.13, Paper 14's marked Poisson processes, Paper 16's weak-\* compactness) are proved analytically in each manuscript and demarcated explicitly; Paper 01's moderate-tie box-covering values (`1.0848`, `1.1518`) are discrete corner-rollout numerical diagnostics, whereas its analytical strict triple separation $S_{y,1} < \Lambda_{\mathrm{II}}^{\mathrm{low}} \le I_{\mathrm{coop}}^* < S_{y,3}^{\mathrm{virg}}$ is proved on open stiff-tie parameter sets in Appendix A.13.
- **Building-Code Contradictions (`codecheck/`):** Proved strictly for the transcribed algebraic clauses across 7 codes (`20/20` worked examples reproduced); manual cross-check against printed official PDF page citations and latest committee errata sheets is flagged before formal committee submission.
- **Real Strong-Motion Studies (`explorations/`):** Phases 2–3 use 100% real recorded ground motions on SDOF and planar/3D shear-building models. Phase 4 (`phase4_p695_3d_factorial/`) is explicitly labeled an exploratory `B+` 3D fiber benchmark with 7 open P0 requirements (official NGA-West1 Appendix A suite, Haselton/Elkady–Lignos cyclic component validation, Elwood–Moehle axial-collapse model, AISC 341-22 §E3.3 checks) before any statutory FEMA P-695 revision claim.
- **Stabileo Rust/WASM Engine:** Nonlinear dynamic IDA solver lives on open PR [`lambdaclass/stabileo#2740`](https://github.com/lambdaclass/stabileo/pull/2740) (`47/48` OpenSeesPy 3.8.0 oracle parity, with the sole `1/48` mismatch traced to the documented upstream OpenSees 3.8.0 `IMKBilin` rollback bug).

---

## Quick Start: Reproduce Locally & Upload All 19 Papers to Zenodo

### 1. Reproduce PDFs, Lean 4 Proofs & Audits Locally (Nix Flakes)

```bash
# Build all 34 Typst PDFs reproducibly (19 papers + 1 supplement + 14 Engineering Guides):
nix build .#pdfs

# Build all 19 Lean 4 libraries and 11 certificate verifiers, then run the axiom gate (zero sorry):
(cd ../../lean && lake exe cache get && lake build && ./scripts/check-axioms.sh)

# Rebuild & verify Paper 01's 88-page JMPS elsarticle PDF + 16-page supplement:
nix develop --command bash -c 'cd papers/tier-a/01-first-yield-collapse-clock/jmps && make distclean && make'

# Run the 7-code transcontinental building-code auditor + compile its 61 Lean 4 proofs:
nix develop --command python3 -I codecheck/run.py
(cd ../../lean && lake build CodeContradictions)

# Run standalone directed-rounding / numerical verifiers:
nix develop --command python3 papers/tier-a/01-first-yield-collapse-clock/code/verify_dual_frame_dichotomy.py
nix develop --command python3 -O papers/tier-a/16-price-of-no-preview-isolation/code/independent_verifier.py
nix develop --command python3 -O papers/tier-a/15-spectral-load-capacity-certification/code/verify_krawczyk_certificates.py
nix develop --command python3 papers/tier-a/14-rare-gap-buckling/code/verify_rare_gap.py
nix develop --command python3 -O papers/tier-a/17-sharp-seismic-joint-separation/code/verify_seismic_joint.py --check-release
```

### 2. Package & Upload All 19 Papers to Zenodo (`--access restricted --draft`)

```bash
# Step 1: Package all 19 isolated per-paper Zenodo bundles (PDF + artifacts zip + SHA256SUMS),
# the full-portfolio archive, and 10 offline-verified arXiv AutoTeX tarballs into dist/:
nix develop --command python3 scripts/package_submission_kits.py

# Step 2: Upload ALL 19 papers as safe Restricted Drafts (reserves permanent DOIs without publishing;
# writes all deposit IDs, DOIs, and draft URLs to dist/zenodo/zenodo_uploads_v8.3.0.json):
ZENODO_TOKEN=<your_zenodo_token> python3 scripts/publish_zenodo.py --mode all-papers --access restricted --draft

# Optional: skip unaudited working draft Paper 18 (--exclude-drafts), or test on Zenodo Sandbox (--sandbox):
ZENODO_TOKEN=<your_sandbox_token> python3 scripts/publish_zenodo.py --sandbox --mode all-papers --access restricted --draft
```

---

## Companion Docs & Citation

- **Roadmap & Changelog:** [`ROADMAP.md`](ROADMAP.md) · [`CHANGELOG.md`](CHANGELOG.md)
- **Executive Briefing (ES):** [`docs/resumen-ejecutivo-es.pdf`](docs/resumen-ejecutivo-es.pdf)
- **Sub-Packages:** [`codecheck/README.md`](codecheck/README.md) · [`earthquake-benchmark/README.md`](earthquake-benchmark/README.md) · [`certstruct/README.md`](certstruct/README.md) · [`lean/structlean/README.md`](../../lean/structlean/README.md)
- **Citation & Archival:** [`CITATION.cff`](CITATION.cff) · [`.zenodo.json`](.zenodo.json) · [`LICENSE`](LICENSE)
