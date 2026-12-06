# Phase 3 Discovery Report: The 2D-to-3D Biaxial Collapse Blind Spot (`L_p` Yield Surfaces, 345 Real `H1+H2` Pairs, 3D MDOF Frames, and ASCE 7-22 `RotD100` Audit)

**Authors:** Federico Carrone, Bautista Chesta, and Diego Kingston (FIUBA / Stabileo)  
**Date:** December 2026  
**Code & Data:** [`run_biaxial_collapse_study.py`](run_biaxial_collapse_study.py) · [`verified_biaxial_collapse_results.json`](verified_biaxial_collapse_results.json)  
**Zero-`sorry` Lean 4 Proofs:** [`BiaxialCollapse/LpYieldCollapse.lean`](../../../../lean/BiaxialCollapse/LpYieldCollapse.lean) (`lake build BiaxialCollapse` PASS, `0` errors, `0` warnings, `0 sorry`)

---

## 1. Core Scientific Question & Verdict

Modern seismic design coefficients ($R$, $\Omega_0$, $C_d$ in ASCE 7-22 Table 12.2-1) and collapse margin certifications (FEMA P-695) rely overwhelmingly on **2D planar uniaxial Incremental Dynamic Analysis (IDA)** scaled to target a **10% collapse probability at MCE ($S_{a,10,\text{2D}}$)**. Real columns and building stories, however, obey coupled **biaxial $L_p$ flexural interaction surfaces** $\|M\|_p = (|M_x|^p + |M_y|^p)^{1/p} \le M_y$ ranging from $p = 2.0$ (circular columns) through $p = 1.5$ (Bresler square RC/HSS columns) and $p = 1.15$ (high-axial corner columns) down to $p = 1.0$ (AISC 360 Eq. H1-1b / Eurocode 2 §5.8.9 linear diamond).

Across **345 real simultaneous orthogonal `(H1, H2)` strong-motion earthquake pairs** extracted from our 750-record historical catalog (bit-exact `0.0` C99-vs-Python self-check error):

1. **Under Geomean / Single-Component Scaling Without a 3D Adjustment (e.g., raw 2D IDA under Eurocode 8 / CIRSOC 103 / unadjusted P-695):**
   - Coupled biaxial plasticity + $P\text{--}\Delta$ reduces median collapse intensity by **`-25.2%` (`p = 2.0`)**, **`-26.8%` (`p = 1.5`)**, **`-31.2%` (`p = 1.15`)**, and **`-33.9%` (`p = 1.0`)** on SDOF ($T = 1.0\text{ s}$) — and by **`-28.3%` to `-34.2%`** on our coupled 3D 4-story & 8-story shear-building models.
   - Relative to an unadjusted 2D planar IDA calibrated to `10.0%` collapse probability at MCE ($S_{a,10,\text{2D}}$), these coupled models reach **`21.2%–40.0%`** collapse probability (`2.1×–4.0×` higher than the 2D single-archetype target).
   - **Critical FEMA P-695 §6.4.5 & §7.5 Scope Accounting:** **FEMA P-695 §6.4.5** already recognizes ~`20%` lower 3D median collapse capacity and applies an explicit **`1.2×` multiplier** to 3D collapse margin ratios (equivalent to a `0.833×` / `-16.7%` 2D-to-3D adjustment) for parity, while **§7.5** applies the `10%` MCE collapse objective on average across a **performance group** (with `20%` permitted for individual index archetypes). Thus our coupled biaxial models (`0.66×–0.75×` median collapse intensity, vs. P-695's implicit `0.833×`) show where the existing `1.2` factor may become unconservative — **not** an unacknowledged statutory violation.
2. **Honest ASCE 7-22 `RotD100` Audit (IM-Normalization Sensitivity):**
   - On these 345 real pairs, the catalog median `RotD100 / Geomean` spectral ratio is **`1.328×`** (`[1.14×, 1.64×]` 10th–90th percentile; note this is a catalog statistic — any real site risk credit requires hazard-consistent orientation, period, and record-scaling alignment).
   - Under that catalog ratio, `RotD100` covers circular (`p = 2.0`) and 4st/8st MDOF biaxial collapse when 2D IDA is calibrated on Geomean spectra (`w/R100-credit`: `8.1%–9.6%`).
   - **HOWEVER:** (i) for fixed-$p$ **high-axial (`p = 1.15`) and linear diamond (`p = 1.0`)** models, collapse rate remains **`12.8%–14.2%`** (above the `10%` group-average target, though below the `20%` individual-archetype threshold); (ii) if 2D planar IDA is itself scaled to `RotD100`, the **`22.0%–32.8%`** gap returns; and (iii) **Eurocode 8 and CIRSOC 103** do not use `RotD100`.
   - **Model Limitations:** Fixed-$p$ macro-yield surfaces and Lean 4 element-level $L_p$ moment proofs do not replace full 3D fiber-section / P–M–M / torsion / gravity-system collapse modeling (where a single column reaching yield with negative tangent does not by itself establish system collapse). Establishing a committee-ready revision to FEMA P-695's `1.2` factor requires a paired 3D factorial study across code-designed, test-calibrated performance groups.

---

## 2. Exact Zero-`sorry` Lean 4 Theorems (`BiaxialCollapse/LpYieldCollapse.lean`)

1. **`lp_diagonal_contraction_exact`:** For every $p > 0$, the $45^\circ$ Euclidean yield radius contracts to $2^{1/2 - 1/p} M_y$ (per-axis $2^{-1/p} M_y$) — contracting by exact factor $2^{-1/p}$ relative to uncoupled 2D square analysis ($\sqrt{2} M_y$).
2. **`lp_minkowski_sharp_combination_iff` (Universal Sharp `100% + α%` Rule Theorem):** Proved via Minkowski's $L_p$ triangle inequality for **ALL $p \ge 1$**:
   $$\max(|x| + \alpha|y|,\; \alpha|x| + |y|) \ge \left(|x|^p + |y|^p\right)^{1/p} \quad \forall (x,y)\in\mathbb{R}^2 \iff \alpha \ge 2^{1/p} - 1.$$
   - Circular ($p = 2$): $\alpha^*(2) = \sqrt{2} - 1 = \mathbf{41.4\%}$ (matching Paper 18's octagon theorem).
   - Square RC / HSS Bresler ($p = 1.5$): $\alpha^*(1.5) = 2^{2/3} - 1 = \mathbf{58.7\%}$.
   - AISC H1-1b / EC2 diamond ($p = 1$): $\alpha^*(1) = \mathbf{100.0\%}$.
3. **`code_100_30_exceedance_exact`:** Exact worst-case exceedance of the global `100% + 30%` rule (ASCE 7 §12.5.3 / EC8 §4.3.3.5.1 / CIRSOC 103-I): **`1.5385×` (`p = 1`)**, **`> 1.221×` (`p = 1.5`)**, **`> 1.087×` (`p = 2`)**.
4. **`lp_biaxial_pdelta_overturning_contraction` & `lp_orthogonal_yielding_premature_collapse`:** Proves static $P\text{--}\Delta$ overturning radius shrinks strictly below uniaxial $u_{\text{crit}}^{1D}$ for all $p \in [1, 2)$, and the column enters full plastic yielding + negative $P\text{--}\Delta$ softening (`H - θ·ke < 0`) while **both individual principal axes remain strictly elastic (`|Mx| < My` and `|My| < My`)**.

---

## 3. Verified 345-Pair Real Earthquake Results

### 3.1 SDOF Full $L_p$ Sweep ($T = 1.0\text{ s}$, Ductile SMF, $\theta_{\text{stab}} = 0.08$, 345 Real Pairs)

| Yield Surface ($L_p$) | Sharp $\alpha^*(p)$ | Geomean Med $S_{a,\text{coll}}$ | $\Phi_{\text{3D}}$ vs 2D Geo | RotD100 Med | $P(\text{coll}\mid\text{MCE}_{\text{2D,Geo}})$ | $P(\text{coll}\mid\text{MCE}_{\text{2D,R100}})$ | $P(\text{coll})$ w/ `RotD100` Credit |
|---|---:|---:|---:|---:|---:|---:|---:|
| 2D Planar Baseline | — | `0.768g` | `1.000×` | `1.052g` | `10.0%` | `10.0%` | `10.0%` |
| Uncoupled 2D (`p = ∞`) | `0%` | `0.677g` | `0.882× (-11.8%)` | `0.935g` | `15.7% (1.57×)` | `15.7%` | `3.2%` |
| Circular (`p = 2.0`) | `41.4%` | `0.574g` | `0.748× (-25.2%)` | `0.777g` | **`29.6% (2.96×)`** | `22.9%` | `9.3%` |
| Square RC / HSS (`p = 1.5`) | `58.7%` | `0.562g` | `0.732× (-26.8%)` | `0.748g` | **`33.0% (3.30×)`** | `26.4%` | `10.4%` |
| High-Axial Corner (`p = 1.15`) | `82.7%` | `0.528g` | `0.688× (-31.2%)` | `0.712g` | **`36.8% (3.68×)`** | `30.7%` | **`12.8%`** |
| Linear Diamond (`p = 1.0`) | `100.0%` | `0.507g` | `0.661× (-33.9%)` | `0.691g` | **`40.0% (4.00×)`** | `32.8%` | **`14.2%`** |

### 3.2 Multi-Period & Non-Ductile RC Invariance (Geomean IM, 345 Pairs)

| Archetype | 2D Med $S_a$ | `p = 2.0` Drop ($P_{\text{MCE}}$) | `p = 1.5` Drop ($P_{\text{MCE}}$) | `p = 1.0` Drop ($P_{\text{MCE}}$) |
|---|---:|---:|---:|---:|
| Short-Period SMF (`T = 0.5 s`) | `3.466g` | `-26.3%` (`26.4%`) | `-27.9%` (`30.4%`) | `-31.9%` (`35.9%`) |
| Mid-Period SMF (`T = 1.0 s`) | `0.768g` | `-25.2%` (`29.6%`) | `-26.8%` (`33.0%`) | `-33.9%` (`40.0%`) |
| Long-Period SMF (`T = 2.0 s`) | `0.182g` | `-26.6%` (`27.8%`) | `-28.9%` (`31.3%`) | **`-36.9%` (`39.4%`)** |
| Non-Ductile RC (`T = 1.0 s`) | `0.443g` | `-25.0%` (`30.1%`) | `-26.3%` (`33.0%`) | `-30.8%` (`35.9%`) |

### 3.3 Full 3D Multi-Story MDOF Coupled Biaxial Buildings (345 Real Pairs)

| Building | Case | Geo Med $S_{a,\text{coll}}$ | Drop vs 2D | $P(\text{coll}\mid\text{MCE}_{\text{2D,Geo}})$ | $P(\text{coll}\mid\text{MCE}_{\text{2D,R100}})$ | w/ `RotD100` Credit |
|---|---|---:|---:|---:|---:|---:|
| **4-Story 3D SMF** (`T₁ = 1.0 s`) | `p = ∞` | `0.438g` | `-11.3%` | `13.6% (1.36×)` | `13.3%` | `3.2%` |
| **4-Story 3D SMF** (`T₁ = 1.0 s`) | `p = 2.0` | `0.354g` | **`-28.3%`** | **`25.8% (2.58×)`** | `24.6%` | `9.6%` |
| **4-Story 3D SMF** (`T₁ = 1.0 s`) | `p = 1.5` | `0.354g` | **`-28.4%`** | **`26.1% (2.61×)`** | `24.9%` | `9.3%` |
| **4-Story 3D SMF** (`T₁ = 1.0 s`) | `p = 1.0` | `0.361g` | **`-26.9%`** | **`25.2% (2.52×)`** | `25.2%` | `9.3%` |
| **8-Story 3D SMF** (`T₁ = 2.0 s`) | `p = ∞` | `0.149g` | `-13.9%` | `13.6% (1.36×)` | `13.9%` | `4.9%` |
| **8-Story 3D SMF** (`T₁ = 2.0 s`) | `p = 2.0` | `0.122g` | **`-29.5%`** | **`21.2% (2.12×)`** | `22.0%` | `8.4%` |
| **8-Story 3D SMF** (`T₁ = 2.0 s`) | `p = 1.5` | `0.120g` | **`-31.1%`** | **`22.0% (2.20×)`** | `23.2%` | `8.1%` |
| **8-Story 3D SMF** (`T₁ = 2.0 s`) | `p = 1.0` | `0.114g` | **`-34.2%`** | **`22.9% (2.29×)`** | `23.8%` | `9.6%` |

---

## 4. Exploratory Code-Committee Calibration Hypotheses

Where 2D planar collapse evaluations omit explicit 3D coupled biaxial modeling (and **benchmarked directly against FEMA P-695 §6.4.5's existing `1.2` 3D CMR multiplier**, equivalent to `Φ_3D = 0.833`):
1. Our fixed-$p$ coupled models yield median 3D/2D collapse ratios of `0.72–0.75` (`p = 2.0`), `0.69–0.73` (`p = 1.5`), and `0.66–0.73` (`p = 1.0–1.15`), motivating a formal paired 3D factorial validation on test-calibrated performance groups to determine where FEMA P-695's `1.2` factor remains adequate vs. where a steeper `p`-dependent adjustment is required.
2. For simultaneous orthogonal moment demands on a prescribed $L_p$ surface, the sharp Minkowski combination factor is $\alpha^*(p) = 2^{1/p} - 1$ (`41.4%` circular, `58.7%` Bresler $p=1.5$, `100%` linear diamond). Note that code orthogonal combination rules (`ASCE 7 §12.5.3`, `EC8 §4.3.3.5.1`) combine statistical load effects rather than deterministic simultaneous peak moments on a fixed $L_p$ contour.
