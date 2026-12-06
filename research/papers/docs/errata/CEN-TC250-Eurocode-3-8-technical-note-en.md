# Machine-Checked Technical Consistency Note: First-Generation Eurocodes 3 and 8 (`EN 1993-1-1:2005` / `EN 1993-1-5:2006`, `EN 1998-1:2004`)

**Prepared for:** CEN/TC 250 (SC3 Steel, SC8 Seismic)  
**Authors:** Federico Carrone, Bautista Chesta, and Diego Kingston (FIUBA / Stabileo)  
**Classification:** **Tier 2** — verified simplified-formula non-monotonicities and boundary steps in first-generation Eurocodes (legally in force through CEN's March 2028 withdrawal deadline; national publication of second-generation editions due September 2027).  
**Audit Discipline (Purged False Positives & Tier-3 Items):** Following primary-standard adversarial review, the following items were **purged**:
- Invalid `HEB 300 S460` Eurocode 3 witness (which used wrong Table 6.2 `a₀` and Table 6.5 `a` curves; replaced below by a 100%-clause-valid Class 1 `HEB 400 S460` witness);
- **All Eurocode 2 (`EN 1992-1-1:2004`) items:** `§6.2.2 vs §6.2.3` ("adding minimum stirrups drops shear `-77%`") misread `§6.2.1(3)–(5)` (which permits $V_{Rd,c}$ where no *calculated* shear steel is needed while still requiring detailing minimum links); `Table 3.1` `C50` `3.496‰` / `1.99904` is fitted-curve rounding removed in **EN 1992-1-1:2023 §8.1.2**;
- **Eurocode 8 Tier-3 items:** `§3.2.2.5(4)` short-period slope for $q > 3.75$ (intentional JRC-documented interpolation replaced in EN 1998-1-1:2024 §6.4.1) and constant-$S_d$ "3-storey mass paradox" (not a building-level result since adding a storey alters $T_1$, mode shape, and eligibility).

**Verification Basis:** Z3 SMT + **zero-`sorry` Lean 4** proofs (`CodeContradictions.Auto.Eurocode3`, `CodeContradictions.Auto.Eurocode8`, `CodeContradictions.Transcontinental`).

---

## 1. Eurocode 3 (`EN 1993-1-1:2005` & `EN 1993-1-5:2006`) — Tier 2

### Finding EC3-1 [Tier 2]: Interaction-Factor Non-Monotonicity in `Eq. (6.62)` + `Annex B Table B.2` (Clause-Valid `HEB 400 S460` Witness)
In `EN 1993-1-1:2005` Annex B `Table B.2` (Class 1/2 open sections susceptible to torsional deformations), $k_{zy}$ decreases as $\bar{\lambda}_z$ increases from `0.4` to `1.0`. Under $\psi = -0.5$ ($C_{my} = C_{mLT} = 0.40$, $C_1 = 2.313$), this drop can outweigh the reduction in $\chi_z$ and $\chi_{LT}$ even on a fully clause-compliant rolled catalog column with $L_{cr,y} = L_{cr,z} = L_b = L$:

- **Clause-Valid Catalog Witness (`HEB 400`, `S460`, $\gamma_{M0} = \gamma_{M1} = 1.0$, $N_{Ed}/N_{pl,Rd} = 0.35$, $M_{y,Ed}/M_{pl,y,Rd} = 0.74$, $\psi = -0.5$):**
  - **Cross-section Class (Table 5.2):** $c_f/t_f = 4.84 \le 9\varepsilon = 6.43$ (**Class 1** flange); $c_w/t_w = 22.07 \le 33\varepsilon = 23.59$ (**Class 1** web even in pure compression).
  - **Cross-section interaction (§6.2.9.1) & shear (§6.2.8):** $M_{y,Ed}/M_{N,y,Rd} = 0.74/0.7523 = 0.984 < 1.00$ (PASS); $V_{Ed}/V_{pl,Rd} = 0.493 \le 0.50$ at $L_1 = 1.80\,\mathrm{m}$ and $0.247 \le 0.50$ at $L_2 = 3.60\,\mathrm{m}$ (no shear-moment reduction).
  - **Exact Buckling Curves:** $h/b = 400/300 = 1.333 > 1.2$, $t_f = 24\,\mathrm{mm} \le 40\,\mathrm{mm}$, `S460` → **Table 6.2 curve `a₀`** ($\alpha_y = \alpha_z = 0.13$); $h/b \le 2.0$ → **Table 6.5 rolled-section LTB curve `b`** ($\alpha_{LT} = 0.34$, §6.3.2.3).
  - **Short column $L_1 = 1.80\,\mathrm{m}$** ($\bar{\lambda}_y = 0.157, \bar{\lambda}_z = 0.363, \bar{\lambda}_{LT} = 0.216, \chi_{LT} = 1.000$): $U_{6.61} = 0.642$, **$U_{6.62} = 1.034 > 1.00$ (FAIL)**.
  - **2.00× longer column $L_2 = 3.60\,\mathrm{m}$** ($\bar{\lambda}_y = 0.314, \bar{\lambda}_z = 0.725, \bar{\lambda}_{LT} = 0.404, \chi_{LT} = 0.999$): $U_{6.61} = 0.664 < 1.00$ **and** **$U_{6.62} = 0.994 < 1.00$ (PASS)**.
- **Second-generation note:** `EN 1993-1-1:2022` retains Method 2 in `§8.3.3` with revised LTB and buckling-curve selection rules; survival on 2022 requires re-evaluation under the 2022 curves.
- **Lean 4 Proofs:** `Transcontinental.ec3_heb400_s460_longer_column_passes_exact_curves`, `Auto.Eurocode3.AnnexB_2_kzy_monotone`, `Auto.Eurocode3.c6_3_3_Eq6_62_longer_passes_monotone`.

### Finding EC3-2 [Tier 2 — Model-Level Comparison]: `Table B.2` vs `Table B.1` Interaction-Factor Jump
Comparing the two Annex B interaction-factor tables at equal $\chi_{LT} = 1.000$ and stipulated ratios ($C_{my} = C_{mLT} = 1.0, \bar{\lambda}_y = \bar{\lambda}_z = 1.0, n_z = 0.9$) gives $k_{zy}$ higher in Table B.1 than Table B.2 by **`+17.3%`** (`0.880 → 1.032`, Class 1/2) and **`+31.1%`** (`0.940 → 1.232`, Class 3/4). A full member-level pass/fail claim additionally requires a specific section, consistent braced-segment restraint factors, both interaction checks, Class 4 effective properties / moment shifts, and reclassification under **EN 1993-1-1:2022 §8.3.3(8)**.
- **Lean 4 Proofs:** `Transcontinental.ec3_table_B1_vs_B2_model_gap`, `Auto.Eurocode3.AnnexB_B1_vs_B2_Class12`, `Auto.Eurocode3.AnnexB_B1_vs_B2_Class34`.

### Finding EC3-3 [Tier 2 — 1st-Gen Only, Addressed in 2022]: Part 1-1 `Table 5.2` vs Part 1-5 `Eq. (4.2)` & Class 2→3 Cliff
- **Plate reduction-factor cliff (`42ε`):** In `EN 1993-1-1:2005` Table 5.2, the Class 3→4 internal compression limit $c/t = 42\varepsilon$ maps to $\bar{\lambda}_p = 0.7394 > 0.673$ in `EN 1993-1-5:2006` Eq. (4.2), creating a **`-5.00%`** right-hand drop in $\rho$ (`1.000 → 0.950`; `-1.82%` for bending webs at `124ε`). **Addressed in 2nd-gen `EN 1993-1-1:2022`:** the Class 3 pure-compression limit was lowered to **`38ε`** (below `38.24ε`), removing the `42ε` splice.
- **Class 2→3 steel-grade cliff:** In `EN 1993-1-1:2005`, upgrading $f_y$ shrinks $\varepsilon$, shifting a section from $W_{pl}$ to $W_{el}$ (`-13%` to `-33%` depending on shape factor). **Addressed in 2nd-gen `EN 1993-1-1:2022`:** Annex B introduces an elasto-plastic method for covered Class 3 sections and loading.

---

## 2. Eurocode 8 (`EN 1998-1:2004`) — Tier 2

Second-generation building provisions reside in **EN 1998-1-2:2026** (not `EN 1998-1-1:2024` alone); drafting records retain a discrete $\lambda$ switch with a revised period cutoff and approximate second-order treatment.

1. **`§4.3.3.2.2(1)` Period Step at $T_1 = 2 T_C$ (`+17.65%` Base Shear Step):** For regular buildings with $>2$ storeys eligible for the lateral-force method ($T_1 \le \min(4T_C, 2.0\,\mathrm{s})$), $\lambda$ steps from `0.85` to `1.00` at $T_1 = 2 T_C$. (`Transcontinental.ec8_lambda_ramp_continuous_and_monotone` verifies a mathematical continuity reference; note that moving $\beta$ outside $\lambda$ alters design demands where $\beta$ governs and would require committee calibration.)
2. **`§4.4.2.2(2)` Second-Order Multiplier Step at $\theta = 0.10$ (`+11.1%`):** Steps from `1.000` (permission to neglect second-order effects for $\theta \le 0.10$) to the optional approximate adjustment $1/(1 - \theta) = 1.111$ on relevant seismic action effects for $0.10 < \theta \le 0.20$.

---

## Reproduction

```bash
nix develop --command python3 -I research/papers/codecheck/run.py eurocode3 eurocode8
(cd lean && lake build CodeContradictions)
```
