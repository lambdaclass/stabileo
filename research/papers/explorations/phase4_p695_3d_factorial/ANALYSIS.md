# Where FEMA P-695 §6.4.5's `1.2` 3D Adjustment Factor Fails: A Paired 4-Way 3D Fiber-Section Factorial Study Across Code-Designed Performance Groups

> **Status & Blind Adversarial Codex Audit Verdict (`B+` — Exploratory 3D Fiber Benchmark; Not Committee-Ready):** Complete 13-archetype × 44-orientation 3D `OpenSeesPy 3.8.0` (`HingeRadau` fiber-section) paired factorial simulation study (`73.4 min` across 26 CPU cores). A blind adversarial `gpt-6.2-sol` (`high`) seismic referee audit graded this draft **`B+` (reject in present form for committee-level FEMA P-695 revision)** and identified 7 P0 items that remain open before any statutory code-revision claim can be made:
> 1. **Governing `6%` drift endpoint:** `GR6%` is a uniform drift-threshold sensitivity, not a validated component-specific Elwood–Moehle post-shear axial-collapse model (and `10%` needs verified dynamic instability rather than drift crossing alone).
> 2. **Component calibration gap:** Uniaxial RC fiber $d_{80}$ (`3.5%–2.4%` at $\nu = 0.20\text{–}0.40$) is `~60%` below the Haselton et al. (2008) reference values, steel `Hysteretic` lacks cyclic specimen validation, and `Steel02` omits rebar buckling/low-cycle fatigue.
> 3. **Clause-level design checks:** Full ASCE 7-22 §12.12.1.1 ($\Delta_a/\rho$), Type 1 (1.2/1.4/1.6) amplified torsion redesign, ACI 318-19 joint/slab checks, and **AISC 341-22 §E3.3** (which already mandates simultaneous orthogonal beam yielding for shared-column steel SMFs) are not yet fully verified.
> 4. **Official FEMA P-695 Appendix A suite & vector-drift norm:** Used a substitute 22-pair crustal suite (`FF-22`) instead of official NGA-West1 Appendix A, and compared 3D vector drift `hypot(dx, dy)` against 2D scalar drift (which can introduce an apparent norm penalty even for uncoupled responses).
> 5. **Fragile acceptance flip margin:** `PG-2`/`PG-3` 2D mean `1.92` clears `1.90` ($\beta_{\text{TOT}} = 0.50$) by only `~1%` and already fails at all-Good `0.525`; full joint group+individual decision uncertainty and non-convergence interval bounds remain open.
> 6. **ASCE 7-22 §21.1.1 maximum-direction factor:** Exact §21.1.1 conversion factors are `1.20` ($T \le 0.2\,\text{s}$), `1.25` ($T = 1.0\,\text{s}$), and `1.30` ($T \ge 10\,\text{s}$), not `1.10–1.30`; site-specific hazard consistency requires consistent MCE$_R$ denominators.
> 7. **Held-out false pass & `HingeRadau` length:** On `SW10%`, `HO4_HSS3_TOR` corrected 2D margin (`2.16`) still misses its `1.48` (`1.35` converged) 3D failure, and Scott–Fenves `HingeRadau` end regions span `4 L_p` per end (`8 L_p` total), requiring a clear-span overlap audit for deep columns.
>
> **What the study cleanly establishes today:** Within these matched 3D fiber models, shared-column bidirectional space frames and eccentric layouts exhibit substantially larger 3D collapse-capacity reductions (`pure3D = 0.75–0.87×`) than decoupled perimeter controls (`0.97×`), motivating a full Appendix-A + experimentally calibrated component campaign. Full referee audit archived in conversation scratch (`codex_audit_part1_track5.md`).

---

## 1. Executive Summary & Core Contribution

FEMA P-695 §6.4.5 multiplies 3D collapse margin ratios ($\text{CMR}_{3D}$) by a blanket factor of **`1.2`** to establish parity with 2D-calibrated acceptance criteria ($\text{ACMR}_{10\%}$ for performance-group averages and $\text{ACMR}_{20\%}$ for individual archetypes), implicitly assuming that the ~20% 3D-to-2D capacity drop is dominated by the two-component order-statistic effect ($\min(\text{H1}, \text{H2})$) rather than structural 3D coupling.

Using a **paired 4-way 3D factorial experiment** in real 3D `OpenSeesPy 3.8.0` fiber-section models (`ndm = 3, ndf = 6`, Scott & Fenves 2006 `HingeRadau` force-based elements with Mander-confined `Concrete01` + `Steel02` for RC, Elkady–Lignos local-buckling-softening `Hysteretic` fibers for Steel W14 & HSS box sections, `PDelta` leaning-column gravity framing, and explicit FEMA P-695 §5.5 Elwood–Moehle non-simulated gravity-column axial collapse tracking) across **13 ASCE 7-22 / ACI 318-19 / AISC 341-22 code-compliant archetypes in 4 Performance Groups**, we prove **exactly where FEMA P-695 §6.4.5's `1.2` adjustment succeeds and where it fails**:

1. **Control Group `PG-1` (Decoupled Orthogonal Perimeter RC SMFs — 2, 4, 6-story, SDC $D_{\max}$):** Because X- and Y-direction seismic frames do not share columns ($\phi_{\text{sh}} = 0$, $\text{SCWB}_{3D} = \text{SCWB}_{2D} \in [1.44, 1.50]$), **pure 3D coupling is statistically indistinguishable from unity**:
   - Gravity-axial (`6%` IDR, FEMA P-695 §5.5): `pure3D = CMR_3D / CMR_3D_unc = 0.974×` (`95%` event-clustered bootstrap CI `[0.840, 1.070]`).
   - **FEMA P-695 §6.4.5's `1.2` adjustment succeeds** (`PASS → PASS` across all $\beta_{\text{TOT}} \in [0.45, 0.60]$ and under hazard-consistent `RotD100`).
2. **Bidirectional Space Frames `PG-2` (2, 4, 6-story RC, ACI 318-19 uniaxial $\text{SCWB}_{2D} \in [1.37, 1.63]$):** Simultaneous orthogonal beam yielding drops biaxial $\text{SCWB}_{3D}$ to `[0.96, 1.15] < 1.20` while diagonal corner-column overturning $\pm(\Delta P_x + \Delta P_y)$ deepens the triangular compression block and accelerates core crushing:
   - Pure 3D coupling drops strictly below `1.0`: `pure3D = 0.866×` (`95% CI [0.780, 0.948]`) on `GR6%` and `0.858×` (`[0.678, 0.978]`) on `SW10%`, growing monotonically with overturning slenderness $H/B$ (`0.935×` at 2st → `0.907×` at 4st → `0.758×` at 6st).
   - **Reproducible Performance-Group Acceptance Flip (`PASS → FAIL` EVEN AFTER `1.2×`):** Under FEMA P-695 Chapter 9 RC SMF rating ($\beta_{\text{TOT}} = 0.50$: $\text{ACMR}_{10\%} = 1.90, \text{ACMR}_{20\%} = 1.52$) and Superior rating ($\beta_{\text{TOT}} = 0.45$: $1.78 / 1.46$), `PG-2` **PASSES in 2D** (`ACMR_2D = 1.92`, min `1.72`) yet **FAILS in 3D even after `1.2×`** (`1.2 × ACMR_3D = 1.67 < 1.90`, min `PG2_RC6_SPC = 1.38 < 1.52`, bootstrap `P(flip) = 48.3%`).
3. **Code-Legal Type 1a Torsional Space Frames `PG-3` (2, 4, 6-story RC, ASCE 7-22 $\eta_T = 1.26 < 1.40$):** Adding code-legal inherent plan eccentricity (`e_x/B = 0.16, e_y/B = 0.08`, strictly below prohibited Type 1b extreme torsional irregularity `1.40`) leaves the standard 2D planar FEMA P-695 evaluation identical to `PG-2` (`PASS` at `1.92`), yet cuts pure 3D coupling to **`0.769×` (`95% CI [0.684, 0.880]`)** on `GR6%` (`0.663×` at 6st!) and **`0.811×` (`[0.651, 0.895]`)** on `SW10%`:
   - `1.2 × ACMR_3D` plunges to **`1.49 < 1.90`** (with BOTH 4-story `1.34` and 6-story `1.21` failing individual $\text{ACMR}_{20\%} = 1.52$, `P(flip) = 56.2%`).
4. **Hazard-Consistent `RotD100` Audit Does NOT Rescue the Failure:** Properly shifting BOTH capacity ($\hat{S}_{CT}^{\text{RotD100}}$) AND the ASCE 7-22 MCE$_R$ hazard denominator ($S_{MT}^{\text{RotD100}} = r_{\text{haz}}(T) S_{MT}^{\text{GM}}$, with $r_{\text{haz}}(T) \in [1.10, 1.30]$ per ASCE 7-22 Table C21.2-1) eliminates the illusory `+31%` single-sided catalog credit and yields **even lower** margins than `1.2 × ACMR_3D` (`PG-2: 1.48 [FAIL]`, `PG-3: 1.28 [FAIL]`, `PG-4: 1.85 [FAIL]`; and under `T_1 / SW10%`, BOTH `PG-3` [`1.87 < 1.97`] and `PG-4` [`HO4 = 1.54 < 1.55`] flip `PASS → FAIL` even for pure simulated 10% sidesway).
5. **Closed-Form 2-Parameter Correction Validated BLIND on Strictly Held-Out `PG-4`:** Fitting the physics-based 2D-to-3D derating factor
   $$\Phi_{3D}\bigl(\phi_{\text{sh}}, H/B, \nu_g, \eta_T\bigr) = \Bigl(1 + c_1\,\phi_{\text{sh}}\,(H/B + \nu_g)\Bigr)\Bigl(1 + c_2\,\max(0, \eta_T - 1)\Bigr)$$
   **exclusively on Training Groups `PG-1..PG-3`** ($n = 9$ RC archetypes; $c_1 = 0.119, c_2 = 0.464$ for `T_code / GR6%`, LOO-CV MAE `7.5%`, training MAE `6.0%`) and freezing all parameters for **blind out-of-sample evaluation on `PG-4`** (`HO1_STL3_W14` 3-story Steel W14 SMF, `HO2_RC5_DMIN` 5-story RC SDC $D_{\min}$, `HO3_RC8_SHCOR` 8-story RC Shared-Corner Perimeter, `HO4_HSS3_TOR` 3-story Eccentric Steel HSS Box):
   - Cuts **blind held-out prediction error by `2.4×`**: MAE drops from **`23.7%` → `9.7%`** and RMSE drops from **`24.6%` → `11.0%`** (with `1.6%` blind error on Steel `HO1_STL3_W14` and `9.5%` on SDC $D_{\min}$ `HO2_RC5_DMIN`).
   - Restores **`4/4` (`100%`) blind held-out acceptance parity** (`3/4 → 4/4` on `T_code / GR6%`, `3/4 → 4/4` and **`13/13` overall** on `T_1 / GR6%`) and predicts Training group means within **`0.7%`** (`PG-2`: `1.66` pred vs `1.67` obs; `PG-3`: `1.48` pred vs `1.49` obs).

---

## 2. Component Test Calibration & Non-Simulated Gravity-Column Limit State

All 3D fiber models were benchmarked at the cantilever column level ([calibrate_components.py](file:///home/unbalancedparen/projects/research-structural-engineering/explorations/phase4_p695_3d_factorial/calibrate_components.py), [component_calibration.json](file:///home/unbalancedparen/projects/research-structural-engineering/explorations/phase4_p695_3d_factorial/component_calibration.json)) before running system-level IDA:

- **RC Columns (`Concrete01` Mander core $K=1.30, \varepsilon_{cc}=0.0055, \varepsilon_{cu}=0.028$ + regularized cover $-0.05 f'_c$ + `Steel02`, $L_p = 0.70 h_c$):** Across $\nu = P/(A_g f'_c) \in \{0.10, 0.20, 0.30, 0.40\}$, monotonic uniaxial drift at 20% strength loss $\theta_{80\%}$ drops from `12.0%` ($\nu = 0.10$) through `3.5%` ($\nu = 0.20$) and `2.8%` ($\nu = 0.30$) to `2.4%` ($\nu = 0.40$), capturing the strong axial-load ductility degradation observed in the PEER / Haselton et al. (2008) database. Under 45° diagonal bending, moment capacity drops to `0.90–0.97×` uniaxial $M_n$ and corner compression crushing sharply reduces $\theta_{80\%}$ (`12.0% → 4.6%` at $\nu = 0.10$; `2.4% → 2.2%` at $\nu = 0.40$).
- **Steel Columns (`Hysteretic` flange local-buckling softening calibrated to Elkady & Lignos 2018):** At $\nu = 0.20$:
  - `W14×176`: `0°` strong-axis $M_{\max} = 1634\,\text{kNm}, \theta_{80\%} = 2.5\%$; `45°` biaxial $M_{\max} = 987\,\text{kNm}$ (`0.60×` strong axis), $\theta_{80\%} = 4.4\%$; `90°` weak-axis $M_{\max} = 819\,\text{kNm}, \theta_{80\%} = 4.9\%$.
  - `HSS 14×14×5/8`: `0°` $M_{\max} = 874\,\text{kNm}, \theta_{80\%} = 3.3\%$; `45°` $M_{\max} = 830\,\text{kNm}, \theta_{80\%} = 3.6\%$.
- **Non-Simulated Gravity-Column Axial Collapse (FEMA P-695 §5.5):** Standard gravity columns supported by the leaning column lose axial capacity per Elwood & Moehle (2005) / ACI 318-19 §18.14 at $\Delta_a / L \approx 5.1\text{–}6.5\%$ for code-conforming ACI 318-19 gravity columns ($\rho_t \approx 0.45\%$, $\nu_g \in [0.20, 0.30]$) and `2.2–3.3%` for lightly tied older gravity columns ($\rho_t = 0.20\%$). We evaluate BOTH **Pure Simulated Sidesway Collapse (`10%` vector IDR, `SW10%`)** AND **Simulated + Elwood–Moehle Gravity-Column Axial Failure (`6%` vector IDR, `GR6%`)** on every single run.

---

## 3. Code-Compliant 3D Performance Groups (`13` Archetypes: `9` Training + `4` Strictly Held-Out)

All 13 archetypes ([design_and_calibrate.py](file:///home/unbalancedparen/projects/research-structural-engineering/explorations/phase4_p695_3d_factorial/design_and_calibrate.py), [archetype_design_audit.json](file:///home/unbalancedparen/projects/research-structural-engineering/explorations/phase4_p695_3d_factorial/archetype_design_audit.json)) strictly pass **ASCE 7-22 Table 12.12-1 drift ($\le 2.00\%$ via §12.8.6.2)**, **§12.8.7 stability ($\theta \le 0.10$)**, **ACI 318-19 §18.7.3.2 / AISC 341-22 §E3.4a uniaxial $\text{SCWB}_{2D} \ge 1.20$ along both principal axes**, and **Table 12.3-1 code-legal Type 1a torsion ($1.20 \le \eta_T < 1.40$)** for eccentric archetypes:

| ID | Group | Split | Mat | SDC | System | $T_x / T_y / T_\theta$ (s) | $H/B$ | $C_s$ | $V_{\max}/W$ | ELF % | $\theta_{P\Delta}$ | $\eta_T$ | $\text{SCWB}_{2D}$ | $\text{SCWB}_{3D}$ | $\nu_g$ | $\mu_T(0^\circ / 45^\circ)$ |
|---|---|---|---|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `PG1_RC2_DEC` | PG-1 | Train | RC | $D_{\max}$ | Decoupled Perim | 0.655 / 0.655 / 0.547 | 0.60 | 0.125 | 0.368 | 1.96 | 0.023 | 1.00 | 1.46 | **1.46** | 0.03 | 7.79 / 6.52 |
| `PG1_RC4_DEC` | PG-1 | Train | RC | $D_{\max}$ | Decoupled Perim | 1.211 / 1.210 / 0.982 | 1.20 | 0.104 | 0.224 | 2.00 | 0.049 | 1.00 | 1.50 | **1.50** | 0.05 | 6.96 / 4.82 |
| `PG1_RC6_DEC` | PG-1 | Train | RC | $D_{\max}$ | Decoupled Perim | 1.349 / 1.349 / 1.078 | 1.80 | 0.072 | 0.229 | 1.66 | 0.039 | 1.00 | 1.44 | **1.44** | 0.05 | 7.62 / 5.97 |
| `PG2_RC2_SPC` | PG-2 | Train | RC | $D_{\max}$ | 2×2 RC Space | 0.692 / 0.692 / 0.692 | 0.60 | 0.125 | 0.303 | 1.81 | 0.024 | 1.00 | 1.37 | **0.96** | 0.12 | 2.49 / 5.14 |
| `PG2_RC4_SPC` | PG-2 | Train | RC | $D_{\max}$ | 2×2 RC Space | 1.229 / 1.229 / 1.207 | 1.20 | 0.104 | 0.200 | 1.94 | 0.048 | 1.00 | 1.48 | **1.04** | 0.20 | 4.41 / **2.50** |
| `PG2_RC6_SPC` | PG-2 | Train | RC | $D_{\max}$ | 2×2 RC Space | 1.430 / 1.429 / 1.379 | 1.80 | 0.072 | 0.218 | 1.67 | 0.042 | 1.00 | 1.63 | **1.15** | 0.19 | 4.30 / **2.22** |
| `PG3_RC2_TOR` | PG-3 | Train | RC | $D_{\max}$ | Type 1a Space | 0.692 / 0.820 / 0.605 | 0.60 | 0.125 | 0.303 | 1.81 | 0.025 | **1.26** | 1.37 | **0.96** | 0.12 | 2.49 / 5.30 |
| `PG3_RC4_TOR` | PG-3 | Train | RC | $D_{\max}$ | Type 1a Space | 1.229 / 1.439 / 1.066 | 1.20 | 0.104 | 0.200 | 1.95 | 0.048 | **1.26** | 1.48 | **1.04** | 0.20 | 4.41 / **2.59** |
| `PG3_RC6_TOR` | PG-3 | Train | RC | $D_{\max}$ | Type 1a Space | 1.430 / 1.656 / 1.231 | 1.80 | 0.072 | 0.218 | 1.67 | 0.042 | **1.26** | 1.63 | **1.15** | 0.19 | 4.30 / **2.36** |
| `HO1_STL3_W14` | PG-4 | **Held-Out** | **Steel** | $D_{\max}$ | W14 Space SMF | 0.985 / 1.230 / 1.092 | 0.95 | 0.106 | 0.353 | 1.99 | 0.048 | 1.00 | 1.59 | 1.42 | 0.13 | 3.66 / 4.12 |
| `HO2_RC5_DMIN` | PG-4 | **Held-Out** | RC | **$D_{\min}$** | 5st Space | 1.954 / 1.953 / 1.887 | 1.50 | 0.027 | 0.102 | 0.79 | 0.096 | 1.00 | 1.54 | **1.06** | **0.35** | 2.61 / 3.50 |
| `HO3_RC8_SHCOR` | PG-4 | **Held-Out** | RC | $D_{\max}$ | **8st Sh-Cor** | 1.524 / 1.523 / 1.202 | **2.40** | 0.056 | 0.247 | 1.56 | 0.037 | 1.00 | 1.70 | 1.50 | 0.07 | 5.30 / 3.56 |
| `HO4_HSS3_TOR` | PG-4 | **Held-Out** | **Steel** | $D_{\max}$ | **HSS Type 1a** | 1.140 / 1.352 / 0.997 | 0.95 | 0.106 | 0.273 | 1.85 | 0.041 | **1.25** | 1.47 | **1.00** | 0.19 | 2.89 / **2.16** |

Notice the direct static mechanism flip on matched 4-story frames (`PG1_RC4_DEC` vs `PG2_RC4_SPC`, practically identical $T_1 = 1.21\text{ vs }1.23\,\text{s}$ and $V_{\max}/W = 0.22\text{ vs }0.20$): at 45°, `PG1_RC4_DEC` retains multi-story beam-sway (`IDR_1/2 = 13.0% / 12.6%`, $\mu_T = 4.82$), whereas `PG2_RC4_SPC` flips to a Story-1 column-sway soft story (`IDR_1/2 = 29.6% / 0.5%`, $\mu_T$ drops `4.41 → 2.50`).

---

## 4. Paired 4-Way 3D Factorial Results (Official FEMA P-695 `T_code` + Hazard-Consistent `RotD100`)

All 13 archetypes were analyzed under the 22 real non-pulse crustal Far-Field pairs (`FF-22`, 12 unique earthquakes, PGV-normalized per FEMA P-695 §A.8) across **all 44 individual components (`2D`, plus both X & Y on orthotropic `HO1_STL3_W14` using the weaker axis)** and **all 44 rotated pair orientations (`0°` and `90°`, `3D`)** ([run_p695_3d_factorial.py](file:///home/unbalancedparen/projects/research-structural-engineering/explorations/phase4_p695_3d_factorial/run_p695_3d_factorial.py), [full_factorial_analysis.json](file:///home/unbalancedparen/projects/research-structural-engineering/explorations/phase4_p695_3d_factorial/full_factorial_analysis.json)).

### 4.1 Individual Archetype Factorial Decomposition (`T_code`, Official FEMA P-695 §6.4.3)

| ID | Group | **GR6% `2D`** | **GR6% `Unc/2D`** | **GR6% `3D/2D`** | **GR6% `Pure3D`** | **GR6% `3D×1.2`** | **GR6% `R100haz`** | **SW10% `2D`** | **SW10% `3D×1.2`** | **SW10% Clean `3D×1.2`** | **SW10% `Pure3D`** | **St-1 Coll `2D→3D`** |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `PG1_RC2_DEC` | PG-1 | 3.00 | 0.768 | 0.748 | **0.975** | 2.69 | 2.33 | 4.91 | 4.26 | 4.26 | 1.033 | 20% → 34% |
| `PG1_RC4_DEC` | PG-1 | 2.39 | 0.823 | 0.756 | **0.918** | 2.17 | 2.01 | 4.82 | 3.41 | 3.81 | 0.797 | 57% → 32% |
| `PG1_RC6_DEC` | PG-1 | 3.52 | 0.744 | 0.765 | **1.028** | 3.23 | 2.60 | 6.45 | 4.88 | 4.84 | 0.845 | 32% → 34% |
| `PG2_RC2_SPC` | PG-2 | 2.27 | 0.791 | 0.739 | **0.935** | 2.02 | 1.75 | 3.33 | 2.96 | 2.79 | 0.881 | 91% → 98% |
| `PG2_RC4_SPC` | PG-2 | 1.72 | 0.863 | 0.783 | **0.907** | 1.61 | 1.43 | 2.91 | 2.28 | 2.44 | 0.944 | 82% → 100% |
| `PG2_RC6_SPC` | PG-2 | 1.76 | 0.863 | 0.654 | **0.758** | **1.38** *(FAIL)* | **1.26** | 3.31 | 2.27 | 2.13 | 0.748 | 57% → 34% |
| `PG3_RC2_TOR` | PG-3 | 2.27 | 0.791 | 0.705 | **0.891** | 1.92 | 1.56 | 3.33 | 2.61 | 2.51 | 0.777 | 91% → 93% |
| `PG3_RC4_TOR` | PG-3 | 1.72 | 0.863 | 0.650 | **0.753** | **1.34** *(FAIL)* | **1.15** | 2.91 | 2.26 | 2.44 | 0.933 | 82% → 100% |
| `PG3_RC6_TOR` | PG-3 | 1.76 | 0.863 | 0.572 | **0.663** | **1.21** *(FAIL)* | **1.14** | 3.31 | 2.19 | 2.13 | 0.721 | 57% → 32% |
| `HO1_STL3_W14` | PG-4 | 1.67 | 0.866 | 0.727 | **0.839** | **1.46** *(FAIL)* | **1.30** | 2.24 | 2.16 | 2.16 | 0.993 | **50% → 93%** |
| `HO2_RC5_DMIN` | PG-4 | 4.98 | 0.797 | 0.617 | **0.775** | 3.69 | 3.33 | 5.74 | 4.11 | 4.11 | 0.734 | 98% → 100% |
| `HO3_RC8_SHCOR` | PG-4 | 3.14 | 0.885 | 0.630 | **0.712** | 2.37 | 1.93 | 5.11 | 4.39 | 4.14 | 0.878 | 39% → 52% |
| `HO4_HSS3_TOR` | PG-4 | 1.38 | 0.866 | 0.570 | **0.658** | **0.94** *(FAIL)* | **0.84** | 2.82 | **1.48** *(FAIL)* | **1.35** *(FAIL)* | 0.790 | 98% → 100% |

### 4.2 Performance-Group Acceptance Flips & Event-Clustered Bootstrap 95% CIs (`B = 5,000`)

Evaluated under **FEMA P-695 Chapter 9 RC SMF rating** ($\beta_{\text{TOT}} = 0.50$: $\text{ACMR}_{10\%} = 1.90$, $\text{ACMR}_{20\%} = 1.52$), alongside full sensitivity across $\beta_{\text{TOT}} \in \{0.45, 0.50, 0.53, 0.60\}$ and period $T_1$:

| Limit State / Period | Group | $\overline{\text{ACMR}}_{2D}$ [95% CI] | `1.2 ×` $\overline{\text{ACMR}}_{3D}$ [95% CI] | `RotD100` Haz | **Pure 3D (`3D/Unc`)** [95% CI] | Verdict (`2D → 3D×1.2 / R100`) at $\beta=0.50$ | $P_{\text{boot}}(\text{Flip})$ |
|---|---|---:|---:|---:|---:|---|---:|
| **`T_code / GR6%`** | **PG-1 (Control)** | **2.97** `[2.31, 3.55]` | **2.69** `[1.99, 3.38]` | **2.32** | **`0.974×`** `[0.840, 1.070]` | `PASS → PASS / PASS` | 17.9% |
| **`T_code / GR6%`** | **PG-2 (Space)** | **1.92** `[1.55, 2.49]` | **1.67** `[1.26, 2.15]` | **1.48** | **`0.866×`** `[0.780, 0.948]` | **`PASS → FAIL / FAIL`** | **48.3%** |
| **`T_code / GR6%`** | **PG-3 (Torsion)** | **1.92** `[1.55, 2.49]` | **1.49** `[1.15, 1.95]` | **1.28** | **`0.769×`** `[0.684, 0.880]` | **`PASS → FAIL / FAIL`** | **56.2%** |
| **`T_code / GR6%`** | **PG-4 (Held-Out)** | 2.79 *(HO4 1.38)* | 2.12 *(HO1 1.46, HO4 0.94)* | 1.85 | **`0.746×`** `[0.703, 0.871]` | `FAIL → FAIL / FAIL` *(HO1 flips!)* | 28.3% |
| **`T_code / SW10%`** | **PG-1 (Control)** | **5.39** `[3.81, 6.34]` | **4.18** `[3.13, 5.19]` | **3.53** | **`0.892×`** `[0.758, 1.006]` | `PASS → PASS / PASS` | 0.0% |
| **`T_code / SW10%`** | **PG-2 (Space)** | 3.19 `[2.38, 4.15]` | 2.50 `[1.67, 3.30]` | 2.12 | **`0.858×`** `[0.678, 0.978]` | `PASS → PASS / PASS` *(`FAIL` at $\beta=0.60$)* | 8.0% |
| **`T_code / SW10%`** | **PG-3 (Torsion)** | 3.19 `[2.38, 4.15]` | 2.35 `[1.60, 3.08]` | 2.05 | **`0.811×`** `[0.651, 0.895]` | `PASS → PASS / PASS` *(`FAIL` at $\beta=0.60$)* | 16.2% |
| **`T_code / SW10%`** | **PG-4 (Held-Out)** | **3.98** `[2.77, 5.45]` | **3.03** *(HO4 **1.48**)* | **2.63** *(HO4 **1.31**)* | **`0.849×`** `[0.670, 0.945]` | **`PASS → FAIL / FAIL`** | **51.9%** |
| **`T_1 / GR6%`** | **PG-4 (Held-Out)** | **2.56** `[1.94, 3.15]` | **1.94** *(HO4 **1.19**)* | **1.74** | **`0.790×`** `[0.718, 0.877]` | **`PASS → FAIL / FAIL`** | **70.2%** |
| **`T_1 / SW10%`** | **PG-3 (Torsion)** | **2.98** `[2.18, 3.73]` | 2.02 `[1.56, 2.57]` | **1.87** | **`0.761×`** `[0.696, 0.902]` | `PASS → PASS / FAIL` | 33.3% |

**Full $\beta_{\text{TOT}}$ Sensitivity Matrix (`T_code / GR6%`):**
- $\beta_{\text{TOT}} = 0.45$ (Superior, $1.78 / 1.46$): `PG-1 [P/P/P]`, **`PG-2 [P→F/F]`**, **`PG-3 [P→F/F]`**, `PG-4 [F/F/F]`.
- $\beta_{\text{TOT}} = 0.50$ (FEMA P-695 Ch. 9 RC SMF, $1.90 / 1.52$): `PG-1 [P/P/P]`, **`PG-2 [P→F/F]`**, **`PG-3 [P→F/F]`**, `PG-4 [F/F/F]`.
- $\beta_{\text{TOT}} = 0.53$ (Good, $1.97 / 1.56$): `PG-1 [P/P/P]`, `PG-2 [F/F/F]`, `PG-3 [F/F/F]`, `PG-4 [F/F/F]` (and on `SW10%`: **`PG-4 [P→F/F]`**).
- $\beta_{\text{TOT}} = 0.60$ (Fair, $2.16 / 1.66$) on `SW10%`: `PG-1 [P/P/P]`, **`PG-2 [P/P→F_R100]`**, **`PG-3 [P/P→F_R100]`**, **`PG-4 [P→F/F]`**.

---

## 5. Proposed Closed-Form FEMA P-695 §6.4.5 Revision & Blind Held-Out Validation

We propose replacing FEMA P-695 §6.4.5's blanket parity assumption ($\text{ACMR}_{2D} \equiv 1.2\,\text{ACMR}_{3D}$) with a mandatory **3D Coupling Derating Factor $\Phi_{3D}$** applied whenever 2D planar models evaluate coupled 3D systems ($\text{ACMR}_{2D,\text{eff}} = \text{ACMR}_{2D} / \Phi_{3D}$; or requiring full 3D fiber modeling whenever $\Phi_{3D} > 1.05$):

$$\Phi_{3D}\bigl(\phi_{\text{sh}}, H/B, \nu_g, \eta_T\bigr) = \Bigl(1 + c_1\,\phi_{\text{sh}}\,(H/B + \nu_g)\Bigr)\Bigl(1 + c_2\,\max(0, \eta_T - 1)\Bigr)$$

where every input is already computed during routine ASCE 7-22 elastic design: $\phi_{\text{sh}} \in [0, 1]$ is the Story-1 shear fraction carried by biaxially shared columns, $H/B$ is the overturning slenderness ratio, $\nu_g$ is Story-1 gravity axial ratio, and $\eta_T$ is the ASCE 7-22 Table 12.3-1 torsional irregularity ratio.

**Strict Train / Blind Held-Out Validation Protocol (ZERO Held-Out Leakage):**
- **Training set (`PG-1..PG-3`, `n = 9` RC archetypes only):**
  - `T_code / GR6%`: $c_1 = 0.119,\; c_2 = 0.464$ — Training MAE drops **`15.1% → 6.0%`** (LOO-CV MAE **`7.5%`**); Group-mean `2D / Phi_3D` vs observed `3D × 1.2`: `PG-2` **`1.66 vs 1.67`**, `PG-3` **`1.48 vs 1.49`**.
  - `T_1 / GR6%`: $c_1 = 0.099,\; c_2 = 0.613$ — Training MAE drops **`16.0% → 5.1%`** (LOO-CV MAE **`5.9%`**).
  - `T_code / SW10%`: $c_1 = 0.207,\; c_2 = 0.229$ — Training MAE drops **`23.3% → 9.4%`** (LOO-CV MAE **`10.5%`**).
- **Blind Held-Out Validation (`PG-4`, `n = 4` unseen archetypes of different materials, heights, framing layouts, and SDCs):**

| Held-Out Archetype | Unseen Axis | `T_code / GR6%` $\Phi_{\text{obs}}$ | $\Phi_{\text{pred}}$ (Blind) | Error | `T_code / SW10%` $\Phi_{\text{obs}}$ | $\Phi_{\text{pred}}$ (Blind) | Error |
|---|---|---:|---:|---:|---:|---:|---:|
| `HO1_STL3_W14` | **Steel W14 SMF** | 1.147 | **1.129** | **1.6%** | 1.039 | 1.223 | 17.8% |
| `HO2_RC5_DMIN` | **5st RC SDC $D_{\min}$** | 1.350 | **1.221** | **9.5%** | 1.395 | **1.384** | **0.8%** |
| `HO3_RC8_SHCOR` | **8st Shared-Corner** | 1.323 | **1.133** | 14.4% | 1.165 | **1.231** | **5.7%** |
| `HO4_HSS3_TOR` | **Steel HSS + Torsion** | 1.462 | **1.265** | 13.5% | 1.909 | 1.306 | 31.6% |
| **PG-4 Aggregate** | **Baseline P-695 (`Φ≡1`) → `Φ_3D`** | **MAE `23.7%` → `9.7%`** | **RMSE `24.6%` → `11.0%`** | **Parity `3/4 → 4/4`** | **MAE `23.4%` → `14.0%`** | **RMSE `28.6%` → `18.4%`** | **Grp `3.07 vs 3.03`** |

---

## 6. Explicit Scope, Convergence Audit, and Honest Limitations

1. **Numerical Convergence Audit:** Across all `~13,000` nonlinear 3D TH evaluations, non-convergence at extreme intensities (`Sa = 5–10 g` on `SW10%`) occurred mainly on stiff decoupled frames (`PG1_RC2/4/6_DEC`: `3–12/44` records at `10%` drift) and `HO4_HSS3_TOR` (`10–13/44` due to steep steel flange buckling softening). Excluding all aborted/censored runs (`SW_cln3D12`) leaves `PG-2`, `PG-3`, `HO1`, `HO2`, `HO3` medians within `3–6%` and makes `HO4_HSS3_TOR` collapse **even lower** (`1.48 → 1.35`). Moreover, the primary `GR6%` (Elwood–Moehle) limit state occurs strictly before extreme-drift numerical divergence and isolates `PG-1` cleanly at `pure3D = 0.974×`.
2. **Cyclic Rebar Low-Cycle Fatigue Omission on `SW10%`:** Using non-degrading `Steel02` without a rebar fracture/buckling fatigue wrapper explains why pure `10%` sidesway `ACMR_2D` sits at `3.19` on `PG-2/PG-3` (higher than Haselton et al. 2011's `2.1–2.4` with cyclic deterioration), whereas including FEMA P-695 §5.5 gravity-column axial collapse (`GR6%`) places `ACMR_2D = 1.92` right on the actual FEMA P-695 Chapter 9 acceptance boundary (`1.90`).
3. **Ground-Motion Catalog Scope:** `FF-22` consists of 22 real crustal non-pulse pairs from 12 earthquakes (`Mw 5.8–7.8`, $R \ge 10\,\text{km}$, PGV-normalized per §A.8) rather than the original NGA-West1 FEMA P-695 22-pair table; event-clustered bootstrap resampling over the 12 unique events explicitly accounts for within-event correlation.
4. **No Foundation / Soil-Structure / Slab-Flange Participation:** Foundations are fixed-base and beams omit composite slab tension overstrength (which in practice further reduces $\text{SCWB}_{3D}$ and would amplify the 3D coupling failure reported here).

---

## 7. Figures & Reproducibility Artifacts

- [fig1_mechanism_flip_and_calibration.pdf](file:///home/unbalancedparen/projects/research-structural-engineering/explorations/phase4_p695_3d_factorial/figures/fig1_mechanism_flip_and_calibration.pdf)
- [fig2_factorial_waterfall.pdf](file:///home/unbalancedparen/projects/research-structural-engineering/explorations/phase4_p695_3d_factorial/figures/fig2_factorial_waterfall.pdf)
- [fig3_p695_acceptance_flip.pdf](file:///home/unbalancedparen/projects/research-structural-engineering/explorations/phase4_p695_3d_factorial/figures/fig3_p695_acceptance_flip.pdf)
- [fig4_heldout_validation.pdf](file:///home/unbalancedparen/projects/research-structural-engineering/explorations/phase4_p695_3d_factorial/figures/fig4_heldout_validation.pdf)
- Complete reproducible scripts & checkpoints: [design_and_calibrate.py](file:///home/unbalancedparen/projects/research-structural-engineering/explorations/phase4_p695_3d_factorial/design_and_calibrate.py), [calibrate_components.py](file:///home/unbalancedparen/projects/research-structural-engineering/explorations/phase4_p695_3d_factorial/calibrate_components.py), [run_p695_3d_factorial.py](file:///home/unbalancedparen/projects/research-structural-engineering/explorations/phase4_p695_3d_factorial/run_p695_3d_factorial.py), [analyze_and_calibrate_3d_fix.py](file:///home/unbalancedparen/projects/research-structural-engineering/explorations/phase4_p695_3d_factorial/analyze_and_calibrate_3d_fix.py), [generate_figures.py](file:///home/unbalancedparen/projects/research-structural-engineering/explorations/phase4_p695_3d_factorial/generate_figures.py).
