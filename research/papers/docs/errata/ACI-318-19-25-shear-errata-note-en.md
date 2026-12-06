# Machine-Checked Technical Consistency Note: ACI 318-19, ACI 318-25 & CIRSOC 201-2025 One-Way Shear Provisions (`Table 22.5.5.1` & `§9.6.3.4`)

**Prepared for:** ACI Committee 318 (Subcommittee 318-E, Section and Member Strength) & INTI-CIRSOC 201  
**Authors:** Federico Carrone, Bautista Chesta, and Diego Kingston (FIUBA / Stabileo)  
**Classification:** **Tier 2** — real mathematical non-monotonicities resulting from an intentional committee threshold between members with and without minimum shear reinforcement ($A_v \ge A_{v,\min}$ vs. $A_v < A_{v,\min}$).  
**Audit Discipline:** Updated after primary-standard verification to incorporate **ACI 318-25 §22.5.5.1.1's new positive lower bound** (`0.083·λ·√f'c·bw·d` SI / `1.0·λ·√f'c·bw·d` US) and to **purge** Tier-3 items (SI-vs-US `2.37%` rounding drift and an uncalibrated linear-blend "drop-in fix" that would raise credited shear resistance below $A_{v,\min}$ without reliability calibration).  
**Verification Basis:** Z3 SMT + **zero-`sorry` Lean 4** proofs (`CodeContradictions.Auto.Aci31819Shear` + `CodeContradictions.Transcontinental`), reproducible via `codecheck/specs/aci318_19_shear.py`.

---

## Executive Summary & Edition Distinction

In the post-2019 one-way shear overhaul (`ACI 318-19` Table 22.5.5.1 & §9.6.3.4, adopted without a positive row-(c) floor in Argentina's **CIRSOC 201-2025**, and partially mitigated by a new lower bound in **ACI 318-25 §22.5.5.1.1**), minimum shear reinforcement $A_{v,\min} = \max(0.062\sqrt{f'_c}, 0.35)\,b_w s / f_{yt}$ grows with $\sqrt{f'_c}$ above $31.87\,\mathrm{MPa}$ SI ($4444\,\mathrm{psi}$ US) and with web width $b_w$.

Holding a stirrup layout $A_v$ fixed just at $A_{v,\min}$, a small increase in $f'_c$ or $b_w$ shifts calculated nominal shear strength $V_n = V_c + V_s$ across the binary Table 22.5.5.1 switch from rows `(a)/(b)` into size-effect-penalized row `(c)`:

1. **ACI 318-19 & CIRSOC 201-2025 (no positive lower bound on row `(c)`):**
   - At $N_u = 0$, $d = 1500\,\mathrm{mm}$, $\rho_w^{1/3} = 0.14$ ($\rho_w = 0.00274$, $\lambda_s = \sqrt{2/7}$), crossing $f'_{c,\mathrm{crit}}$ drops calculated $V_c$ by **`-70.7%`** and total calculated **$V_n = V_c + V_s$ by `-51.8%` SI** (`-37.3%` at `d = 24 in` to `-48.0%` at `d = 60 in` in US customary units at $\rho_w = 0.004$).
2. **ACI 318-25 (`§22.5.5.1.1` positive lower bound — already mitigates the largest zero-axial drops):**
   - ACI 318-25 §22.5.5.1.1 introduces a lower bound on $V_c$ of **`0.083·λ·√f'c·bw·d` in SI** (**`1.0·λ·√f'c·bw·d` in US**), except for net axial tension and specified seismic provisions.
   - For the same $d = 1500\,\mathrm{mm}$, $\rho_w^{1/3} = 0.14$, $N_u = 0$ witness, that floor governs: normalized total shear drops from `0.17 + 0.062 = 0.232` to `0.083 + 0.062 = 0.145` — a residual **`-37.5%` drop in SI** (**`-36.36%` in US** when row `(a)` and the $\sqrt{f'_c}$ minimum govern).
   - **CIRSOC 201-2025** retained the 2019 wording without ACI 318-25's positive floor, so the uncapped `-51.8%` drop still applies to CIRSOC 201-2025.

> **Mandatory Applicability Scope:** These witnesses demonstrate drops in **calculated nominal shear strength** across the $A_v = A_{v,\min}$ boundary. Where **§9.6.3.1** mandates $A_v \ge A_{v,\min}$ (for non-exempt beams with $V_u > 0.5\phi V_c$), a layout with $A_v < A_{v,\min}$ is already noncompliant independent of its computed $V_n$. For width variations (`bw-Vn`), our encoded check holds $\rho_w$ fixed; holding longitudinal bar area $A_s$ fixed further lowers $\rho_w = A_s/(b_w d)$. Any committee smoothing below $A_{v,\min}$ requires full reliability calibration across axial, detailing, and strength limits rather than an ad hoc linear blend.

---

## Concrete Numerical Witnesses (US Customary & SI, $N_u = 0$, Non-Seismic)

### Witness 1 — US Customary (`b_w = 18 in`, `s = 12 in`, `f_yt = 60 ksi`, `ρ_w = 0.004`, `λ = 1.0`)
Exact minimum stirrups at $f'_c = 5000\text{ psi}$: $A_v = A_{v,\min}(5000) = 0.75\sqrt{5000}(18)(12)/60000 = 0.19092\text{ in}^2$.

| Effective Depth $d$ | $V_n$ (`5000 psi`, rows a/b) | **ACI 318-19** $V_n$ (`5001 psi`) | **ACI 318-19 $\Delta V_n$** | **ACI 318-25** $V_n$ (`5001 psi`, `1.0√f'c` floor) | **ACI 318-25 $\Delta V_n$** |
|---:|---:|---:|---:|---:|---:|
| `24 in` (`610 mm`) | `84.0 kip` | `52.7 kip` | `-37.3%` | `53.4 kip` *(floor active)* | **`-36.4%`** |
| `36 in` (`914 mm`) | `126.0 kip` | `72.7 kip` | `-42.3%` | `80.2 kip` *(floor active)* | **`-36.4%`** |
| `48 in` (`1219 mm`) | `168.0 kip` | `91.4 kip` | `-45.6%` | `106.9 kip` *(floor active)* | **`-36.4%`** |
| `60 in` (`1524 mm`) | `210.0 kip` | `109.1 kip` | `-48.0%` | `133.6 kip` *(floor active)* | **`-36.4%`** |

### Witness 2 — SI (`ACI 318M-19` / `CIRSOC 201-2025` vs `ACI 318M-25`: `b_w = 400 mm`, `d = 1000 mm`, `s = 200 mm`, `f_yt = 420 MPa`, `f'_c = 36 MPa`, `ρ_w = 0.004096`)
- $A_{v,\min} = 0.062\sqrt{36}(400)(200)/420 = 70.857\text{ mm}^2$.
- At $A_v = 71\text{ mm}^2$ ($\ge A_{v,\min}$): $V_c = 408.0\text{ kN}$, $V_s = 149.1\text{ kN}$, **$V_n = 557.1\text{ kN}$**.
- At $A_v = 70\text{ mm}^2$ (`< A_{v,min}`):
  - **ACI 318M-19 / CIRSOC 201-2025:** $V_c = 160.3\text{ kN}$, **$V_n = 307.3\text{ kN}$ (`-44.8%`)**.
  - **ACI 318M-25 (§22.5.5.1.1 floor `0.083`):** $V_c = 199.2\text{ kN}$, **$V_n = 346.2\text{ kN}$ (`-37.9%`)**.

---

## Machine-Checked Lean 4 Proof Inventory (`0 sorry`)

| Theorem (`CodeContradictions`) | Property Proved |
|---|---|
| `Auto.Aci31819Shear.c22_5_5_1_Av_Vc_continuity_Av_min` | `70.9%` $V_c$ step across $A_v = A_{v,\min}$ (ACI 318M-19 / CIRSOC 201-2025) |
| `Auto.Aci31819Shear.c22_5_5_1_Av_Vn_continuity_Av_min` | `52.0%` total $V_n$ step across $A_v = A_{v,\min}$ (ACI 318M-19 / CIRSOC 201-2025) |
| `Auto.Aci31819Shear.c22_5_5_1_fc_Vn_318_19_monotone` | `51.8%` total $V_n$ drop as $f'_c$ increases (ACI 318M-19 / CIRSOC 201-2025) |
| `Auto.Aci31819Shear.c22_5_5_1_bw_Vn_318_19_monotone` | `51.8%` total $V_n$ drop as $b_w$ increases at fixed $\rho_w$ (ACI 318M-19 / CIRSOC 201-2025) |
| `Auto.Aci31819Shear.c22_5_5_1_1_fc_Vn_318_25_monotone` | `37.5%` residual total $V_n$ drop with ACI 318M-25's `0.083` floor |
| `Transcontinental.aci318_19_fc_Vc_cliff_over_70pct` | Exact rational-bracket proof of `> 70%` $V_c$ drop (ACI 318M-19 / CIRSOC 201-2025) |
| `Transcontinental.aci318_19_fc_Vn_cliff_over_50pct` | Exact rational-bracket proof of `> 50%` $V_n$ drop (ACI 318M-19 / CIRSOC 201-2025) |
| `Transcontinental.aci318_25_fc_Vn_residual_cliff_exact` | Exact proof that ACI 318M-25's `0.083` floor yields `145/232 = 5/8` (`-37.5%`) |

---

## Reproduction

```bash
nix develop --command python3 -I codecheck/run.py aci318_19_shear
lake build CodeContradictions
```
