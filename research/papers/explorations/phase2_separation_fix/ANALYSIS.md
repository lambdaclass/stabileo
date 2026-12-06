# Phase-2 Track C: Code-Committee Separation Rule Calibration, Real Kelvin–Voigt Contact Pounding & Urban Land Cost Across 750 Real Earthquakes

> **Status:** Complete numerical verification across all **750 real recorded ground motions** (`116` historical earthquakes, `earthquake-benchmark/data/extended_catalog_waveforms.npz`), with **1,500 oriented nonlinear contact trials** per rule (`+a_g` and `-a_g` orientations).
> **Engine Self-Check:** Inline C99 + OpenMP 12-DOF Newmark–Newton contact kernel matches the pure-NumPy reference implementation to `max|ΔF/W4| = 1.11e-12`, `max|ΔIDR| = 8.32e-14`, and `0` impact-count difference.
> **Reproduce:** `nix develop --command python3 explorations/phase2_separation_fix/run_separation_fix_and_contact.py` (`173.61 s`)
> **Verified output:** [`verified_separation_fix_results.json`](verified_separation_fix_results.json)

---

## Executive Code-Committee Summary

Papers 17 and 19 proved mathematically that Eurocode 8 (`0.70 · SRSS`), DDC, and ASCE 7-22 (`1.00 · SRSS`) systematically underpredict relative seismic displacement between adjacent buildings — both elastically (Paper 17) and under asymmetric yielding (Paper 19). This study answers the three immediate questions a building-code committee asks next:

1. **What simple closed-form formula fixes it without wasting urban land?**
   $$S_{\mathrm{prop}} = \min\!\left(1.25\,\sqrt{D_1^2 + D_2^2},\; D_1 + D_2\right)$$
   Across all 750 real records and all 8 period ratios $T_{\mathrm{short}}/T_{\mathrm{long}} \in [0.25, 1.00]$ (elastic `(1,1)`, ductile `(4,4)`, and asymmetric `(4,1)`), `min(1.25 · SRSS, ABS)` holds SDOF gap exceedance below **6.9%** in the worst elastic ratio (`T2/T1 = 0.50`) and below **1.3%** across every inelastic ratio (vs. **98.8–100%** for EC8 and **44.9–73.3%** for ASCE 7 SRSS at `T2/T1 = 0.50`).
2. **When buildings actually collide (real unilateral Kelvin–Voigt contact, 4-story `T1=0.50 s` vs. 8-story `T2=1.00 s` at Level 4, 1,500 oriented trials), how much does it cut real pounding?**
   - **Elastic `R=(1,1)`:** oriented collision rate drops from **98.3%** (EC8) and **48.7%** (ASCE 7) to **5.6%** (`10.8%` either side); max 4-story drift amplification drops from `2.11×` to `1.02×`.
   - **Asymmetric Inelastic `R=(4,1)`:** oriented collision rate drops from **62.4%** (EC8) and **20.0%** (ASCE 7) to **4.0%** (`7.9%` either side); max 4-story drift amplification drops from `1.98×` to `1.13×`.
   - **Symmetric Ductile `R=(4,4)`:** oriented collision rate drops from **29.0%** (EC8) and **9.7%** (ASCE 7; `17.1%` on near-fault pulses) to **3.9%** (`7.7%` either side); max 4-story drift amplification drops from **`3.42×`** (EC8) and **`2.55×`** (ASCE 7) to **`1.49×`**.
3. **What does it cost in real centimetres of urban land?**
   - Under **ASCE 7-22 High Seismic** ($S_{DS}=1.00g, S_{D1}=0.60g$): moving from ASCE 7 (`14.90 cm` total / `7.45 cm` per lot) to `min(1.25·SRSS, ABS)` (`18.62 cm` total / `9.31 cm` per lot) costs **`+1.86 cm` per lot** (`+0.12%` of a 15 m lot, `+0.21%` of an 8.66 m Argentine lot).
   - Under **INPRES-CIRSOC 103-I Zone 4 Soil II** ($a_s=0.35g, b=1.05g, T_2=0.60\mathrm{s}$): moving from EC8 (`12.47 cm`) to `min(1.25·SRSS, ABS)` (`22.27 cm`) costs **`+4.90 cm` per lot** (`+0.566%` of a standard 8.66 m Buenos Aires / Mendoza lot), while saving `2.89 cm` relative to `CIRSOC 103 1.05·ABS` (`25.16 cm`).

---

## 1. 750-Record SDOF Separation Rule Comparison ($T_{\mathrm{long}} = 1.0\,\mathrm{s}, \zeta = 5\%$)

### 1.1 Elastic Adjacent Structures ($R_1 = 1, R_2 = 1$)

| $T_{\mathrm{short}}/T_{\mathrm{long}}$ | $\rho_{12}^{\mathrm{DDC}}$ | EC8 `0.7·SRSS` Fail | DDC Fail | ASCE 7 `1.0·SRSS` Fail | **`min(1.20·SRSS, ABS)`** | **`min(1.25·SRSS, ABS)`** | `p90 / SRSS` | `p95 / SRSS` | Max `/ SRSS` |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `0.25` | `0.0035` | 100.0% | 72.4% | 72.1% | 3.3% | **2.1%** | 1.144 | 1.182 | 1.355 |
| `0.35` | `0.0072` | 99.9% | 72.3% | 71.3% | 10.3% | **6.5%** | 1.207 | 1.280 | 1.389 |
| `0.50` | `0.0185` | 100.0% | 76.1% | 73.3% | 13.7% | **6.9%** | 1.231 | 1.266 | 1.386 |
| `0.65` | `0.0492` | 98.7% | 64.7% | 57.7% | 7.9% | **2.5%** | 1.184 | 1.218 | 1.336 |
| `0.80` | `0.1656` | 88.9% | 38.0% | 15.5% | 0.0% | **0.0%** | 1.040 | 1.077 | 1.179 |
| `0.90` | `0.4730` | 20.1% | 12.3% | 0.0% | 0.0% | **0.0%** | 0.742 | 0.774 | 0.864 |
| `0.95` | `0.7914` | 0.0% | 5.1% | 0.0% | 0.0% | **0.0%** | 0.438 | 0.462 | 0.538 |
| `1.00` | `1.0000` | 0.0% | 0.0% | 0.0% | 0.0% | **0.0%** | 0.000 | 0.000 | 0.000 |

### 1.2 Symmetric Ductile ($R_1 = 4, R_2 = 4$) & Asymmetric Yielding ($R_1 = 4, R_2 = 1$)

| $T_{\mathrm{short}}/T_{\mathrm{long}}$ | `R=(4,4)` EC8 Fail | `R=(4,4)` ASCE SRSS | `R=(4,4)` `1.25` Rule | `R=(4,1)` EC8 Fail | `R=(4,1)` DDC Fail | `R=(4,1)` ASCE SRSS | **`R=(4,1)` `1.25` Rule** | `R=(4,1)` `p95/SRSS` |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `0.25` | 96.5% | 35.9% | **0.9%** | 99.7% | 54.9% | 54.5% | **0.4%** | 1.161 |
| `0.35` | 92.0% | 32.3% | **1.3%** | 99.6% | 50.8% | 50.0% | **1.2%** | 1.181 |
| `0.50` | 79.7% | 24.0% | **1.1%** | 98.8% | 47.2% | 44.9% | **0.8%** | 1.180 |
| `0.65` | 62.9% | 12.1% | **0.3%** | 96.7% | 42.7% | 36.4% | **0.3%** | 1.147 |
| `0.80` | 30.1% | 2.9% | **0.1%** | 92.5% | 38.8% | 17.9% | **0.1%** | 1.082 |
| `0.90` | 3.3% | 0.0% | **0.0%** | 85.3% | 73.9% | 16.0% | **0.4%** | 1.102 |
| `0.95` | 0.0% | 0.0% | **0.0%** | **86.5%** | **99.7%** | **17.2%** | **0.5%** | 1.126 |
| `1.00` | 0.0% | 0.0% | **0.0%** | **91.5%** | **100.0%** | **21.3%** | **0.5%** | 1.144 |

**Key Takeaway (Why Tapering Near $T_1 \approx T_2$ Is Unsafe):** Under elastic motion, `EC8` and `DDC` drop toward zero near $T_1 = T_2$. Under asymmetric yielding `R=(4,1)` (e.g., an older non-ductile or softer-yield building adjacent to a newer stiffer-yield neighbor of the same nominal height), **in-phase protection collapses completely**: at $T_1 = T_2$, DDC fails **100.0%**, EC8 fails **91.5%**, and ASCE 7 SRSS fails **21.3%**, while flat `min(1.25·SRSS, ABS)` holds failure to **0.5%** across all 750 real records.

---

## 2. Real Unilateral Kelvin–Voigt Contact Pounding (4-Story `T1=0.50 s` vs. 8-Story `T2=1.00 s` at Level 4, 1,500 Oriented Trials)

Both buildings have uniform floor mass $m = 240\,\mathrm{t}$, story height $3.6\,\mathrm{m}$, Rayleigh damping ($5\%$ at modes 1 & 3), first-mode-proportioned story yield shears ($2\%$ hardening), and unilateral slab-to-slab Kelvin–Voigt contact at Level 4 ($z = 14.4\,\mathrm{m}$): $k_c = 10(k_A + k_B) = 5.924\,\mathrm{GN/m}$, restitution $e = 0.65$ ($\xi_c = 0.1358$), zero tensile adhesion, Newmark average acceleration with 8 substeps per sample. Code gaps are sized from elastic Level-4 displacements $D_{4A}^{\mathrm{el}}, D_{4B}^{\mathrm{el}}$ (standard equal-displacement code design).

| Structural State | Gap Rule | Coll. Rate (`1,500` oriented) | Coll. Either Side (`750` eq.) | Pulse / Non-Pulse Coll. | Mean Hits \| Coll. (Max) | Median $F_{\mathrm{imp}}/W_4$ \| Hit (Max) | 4-st Drift Amp p90 \| Hit (Max) | 8-st Drift Amp p90 \| Hit (Max) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| **Elastic `R=(1,1)`** | `EC8 (0.70·SRSS)` | **98.3%** | **99.7%** | 95.1% / 98.9% | 4.8 (22) | 33.8% (953.5%) | 1.08× (**2.11×**) | 1.21× (**2.03×**) |
| | `ASCE 7 (1.00·SRSS)` | **48.7%** | **73.6%** | 48.4% / 48.8% | 1.4 (5) | 22.5% (712.8%) | 1.00× (1.24×) | 1.08× (1.51×) |
| | `min(1.20·SRSS, ABS)` | 9.7% | 18.3% | 11.0% / 9.5% | 1.0 (2) | 21.2% (311.0%) | 1.00× (1.06×) | 1.02× (1.26×) |
| | **`min(1.25·SRSS, ABS)`** | **5.6%** | **10.8%** | 6.1% / 5.5% | 1.0 (2) | 16.9% (182.0%) | 1.00× (**1.02×**) | 1.01× (**1.16×**) |
| | `ABS (D1 + D2)`* | 0.2% | 0.4% | 0.4% / 0.2% | 1.0 (1) | 10.5% (11.9%) | 1.00× (1.00×) | 1.00× (1.00×) |
| | `CIRSOC 103 (1.05·ABS)` | 0.0% | 0.0% | 0.0% / 0.0% | 0.0 (0) | 0.0% (0.0%) | 1.00× (1.00×) | 1.00× (1.00×) |
| **Ductile `R=(4,4)`** | `EC8 (0.70·SRSS)` | **29.0%** | **53.2%** | 35.4% / 27.8% | **7.5 (74)** | 11.5% (307.9%) | 1.05× (**3.42×**) | 1.01× (1.72×) |
| | `ASCE 7 (1.00·SRSS)` | **9.7%** | **18.4%** | **17.1%** / 8.3% | 5.6 (32) | 14.2% (208.9%) | 1.01× (**2.55×**) | 1.00× (1.23×) |
| | `min(1.20·SRSS, ABS)` | 4.5% | 8.5% | 9.8% / 3.4% | 4.1 (19) | 17.5% (218.7%) | 1.04× (1.69×) | 1.00× (1.00×) |
| | **`min(1.25·SRSS, ABS)`** | **3.9%** | **7.7%** | 8.5% / 3.0% | 3.3 (15) | 14.0% (219.0%) | 1.03× (**1.49×**) | 1.00× (1.01×) |
| | `ABS (D1 + D2)` | 2.1% | 4.1% | 6.1% / 1.4% | 2.8 (8) | 19.1% (210.9%) | 1.03× (1.11×) | 1.00× (1.01×) |
| | `CIRSOC 103 (1.05·ABS)` | **1.7%** | **3.3%** | **6.1%** / 0.9% | 2.2 (7) | 17.3% (199.0%) | 1.01× (1.10×) | 1.00× (1.01×) |
| **Asymmetric `R=(4,1)`** | `EC8 (0.70·SRSS)` | **62.4%** | **89.6%** | 60.6% / 62.8% | 3.5 (82) | 17.8% (689.2%) | 1.10× (**1.98×**) | 1.00× (1.24×) |
| | `ASCE 7 (1.00·SRSS)` | **20.0%** | **39.1%** | 26.4% / 18.7% | 2.1 (42) | 15.6% (540.9%) | 1.00× (1.30×) | 1.00× (1.12×) |
| | `min(1.20·SRSS, ABS)` | 5.7% | 11.3% | 11.0% / 4.7% | 2.0 (24) | 14.1% (457.5%) | 1.00× (1.17×) | 1.00× (1.09×) |
| | **`min(1.25·SRSS, ABS)`** | **4.0%** | **7.9%** | 8.1% / 3.2% | 2.0 (23) | 21.4% (324.6%) | 1.00× (**1.13×**) | 1.00× (1.03×) |
| | `ABS (D1 + D2)` | 2.9% | 5.6% | 6.9% / 2.1% | 1.9 (19) | 23.0% (322.5%) | 1.00× (1.13×) | 1.00× (1.01×) |
| | `CIRSOC 103 (1.05·ABS)` | 1.9% | 3.6% | 4.9% / 1.3% | 2.1 (16) | 41.9% (265.6%) | 1.02× (1.05×) | 1.00× (1.00×) |

*\*Methodological notes:*
1. The tiny `0.2%` (`3/1,500`) grazing contacts under elastic `ABS` arise from the slight difference between constant `5%` modal damping (used to size code gaps $D_{4A}^{\mathrm{el}}, D_{4B}^{\mathrm{el}}$) and Rayleigh damping anchored at modes 1 & 3 in the 12-DOF direct time-history model (`u4/u4_el` medians `0.994` and `0.999`).
2. **Equal-Displacement Breakdown Under `R=4`:** Even `CIRSOC 103 (1.05 · ABS)` collides in `1.7%` oriented / `3.3%` either-side trials (`6.1%` on near-fault pulses!) under ductile `R=(4,4)` because individual pulse records exceed the equal-displacement estimate $u_4^{\mathrm{inel}} > u_4^{\mathrm{el}}$ even though the 750-record median stays below `1.0` (`0.953` for 4-story, `0.912` for 8-story).
3. **Contact-Stiffness Sensitivity (`ASCE 7`, `R=(4,4)`, positive orientation):** Across a `4×` stiffness sweep ($k_c \in \{2.96, 5.92, 11.85\}\,\mathrm{GN/m}$), the collision rate is **identically `8.4%`** (`63/750`) at all three stiffnesses, while median peak impact force scales cleanly as $\sqrt{k_c}$ (`16.5% → 23.1% → 32.1%` of $W_4$, matching $\propto v_{\mathrm{rel}}\sqrt{k_c m_{\mathrm{eff}}}$).

---

## 3. Concrete Centimetre Gap & Urban Lot-Area Cost

Using exact first-mode participation factors computed directly from the 4-story and 8-story shear matrices ($\Gamma_1\phi_{4,\mathrm{roof}} = 1.2411$, $\Gamma_1\phi_{8,\mathrm{lvl4}} = 0.8553$):

### 3.1 INPRES-CIRSOC 103-I Zone 4, Soil II ($a_s=0.35g, b=1.05g, T_2=0.60\,\mathrm{s}$ → $D_{4A}=8.09\,\mathrm{cm}, D_{4B}=15.87\,\mathrm{cm}$)

| Rule | Total Gap (cm) | Per-Lot Setback (cm) | Extra vs. EC8 (cm total) | Extra vs. ASCE 7 (cm total) | % of `8.66 m` AR Lot (per bldg) | % of `15 m` Lot (per bldg) |
|---|---:|---:|---:|---:|---:|---:|
| `EC8 (0.70·SRSS)` | `12.47` | `6.24` | `0.00` | `-5.34` | `0.720%` | `0.416%` |
| `ASCE 7 (1.00·SRSS)` | `17.81` | `8.91` | `+5.34` | `0.00` | `1.029%` | `0.594%` |
| `min(1.20·SRSS, ABS)` | `21.38` | `10.69` | `+8.91` | `+3.56` | `1.234%` | `0.713%` |
| **`min(1.25·SRSS, ABS)`** | **`22.27`** | **`11.13`** | **`+9.80`** | **`+4.45`** | **`1.286%`** | **`0.742%`** |
| `ABS (D1 + D2)` | `23.96` | `11.98` | `+11.49` | `+6.15` | `1.384%` | `0.799%` |
| `CIRSOC 103 (1.05·ABS)` | `25.16` | `12.58` | `+12.69` | `+7.35` | `1.453%` | `0.839%` |

### 3.2 ASCE/SEI 7-22 High Seismic ($S_{DS}=1.00g, S_{D1}=0.60g$ → $D_{4A}=7.71\,\mathrm{cm}, D_{4B}=12.75\,\mathrm{cm}$)

| Rule | Total Gap (cm) | Per-Lot Setback (cm) | Extra vs. EC8 (cm total) | Extra vs. ASCE 7 (cm total) | % of `8.66 m` AR Lot (per bldg) | % of `15 m` Lot (per bldg) |
|---|---:|---:|---:|---:|---:|---:|
| `EC8 (0.70·SRSS)` | `10.43` | `5.21` | `0.00` | `-4.47` | `0.602%` | `0.348%` |
| `ASCE 7 (1.00·SRSS)` | `14.90` | `7.45` | `+4.47` | `0.00` | `0.860%` | `0.497%` |
| `min(1.20·SRSS, ABS)` | `17.88` | `8.94` | `+7.45` | `+2.98` | `1.032%` | `0.596%` |
| **`min(1.25·SRSS, ABS)`** | **`18.62`** | **`9.31`** | **`+8.19`** | **`+3.72`** | **`1.075%`** | **`0.621%`** |
| `ABS (D1 + D2)` | `20.46` | `10.23` | `+10.03` | `+5.56` | `1.181%` | `0.682%` |
| `CIRSOC 103 (1.05·ABS)` | `21.48` | `10.74` | `+11.05` | `+6.58` | `1.240%` | `0.716%` |

**Bottom Line & Scope Caveat:** On this calibrated 4-story vs. 8-story planar shear-building pair, replacing `1.00·SRSS` with `min(1.25·SRSS, ABS)` adds **1.86–2.23 cm per lot** (`0.12–0.26%` of lot width in this worked example) and cuts oriented contact collisions by **`2.5×` (symmetric ductile `9.7% → 3.9%`), `5.0×` (asymmetric `20.0% → 4.0%`), and `8.7×` (elastic `48.7% → 5.6%`; bidirectional either-side rates `18.4% → 7.7%`, `39.1% → 7.9%`, `73.6% → 10.8%`)** — and **`7.4×`–`17.6×`** over Eurocode 8's conditional `0.70·SRSS` allowance for aligned floors (`EN 1998-1 §4.4.2.7`). Note that ASCE 7-22's same-property SRSS check uses design-earthquake inelastic displacements at the separation level, and extending these planar shear-building figures to a general code revision requires 3D multi-pair validation with torsion, slab-to-column impacts, and soil-structure interaction.
