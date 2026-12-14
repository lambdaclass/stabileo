# Engineering Guide: When Building-Code Seismic Separation Rules Fail—and How Much Gap Adjacent Structures Really Need

**Authors:** Federico Carrone¹²\*, Bautista Chesta¹², and Diego Kingston¹²  
¹ Facultad de Ingeniería, Universidad de Buenos Aires, Av. Paseo Colón 850, C1063ACV Buenos Aires, Argentina · ² Stabileo, Buenos Aires, Argentina · \*Corresponding author: `mail@fcarrone.com`  
**Companion to:** *Sharp Bounds on Seismic Separation under a Common Response-Spectrum Constraint* (prepared for *SIAM Journal on Applied Mathematics*)

---

## 1. Practical Applications

When two neighboring buildings sway out of phase during an earthquake, they can collide ("seismic pounding"), damaging columns, shear walls, and facades. Both **ASCE/SEI 7-22 (§12.12.2)** and **Eurocode 8 (EN 1998-1:2004 §4.4.2.7)** size minimum seismic-joint separations using the square-root-of-sum-of-squares (SRSS) formula $\sqrt{D_1^2 + D_2^2}$—and Eurocode 8 permits a further 30% reduction to $0.7\sqrt{D_1^2 + D_2^2}$ when floor slabs align. Because both buildings share the same ground motion, engineers have often assumed that a full design response spectrum prevents worst-case out-of-phase collisions.

The companion paper shows the answer flips sharply across a damping-controlled detuning threshold. In the equal-ordinate slow-envelope limit, once the dimensionless detuning ratio
$$\delta = \frac{|\omega_2 - \omega_1|}{2\zeta\bar{\omega}} \approx \frac{|T_1 - T_2|}{\zeta(T_1 + T_2)}$$
reaches **$\delta \ge 1.24$** (an arithmetic-mean period difference of **12.4%** at 5% damping), $M_\infty(\delta)$ strictly exceeds SRSS—and at $(1.2, 0.6)\,\text{s}$ ($\zeta = 5\%$), certified periodic steady-state 12-harmonic witnesses ($T_{\mathrm{per}} = 4.8\,\text{s}$) obeying the four-branch EN 1998-1:2004 §3.2.2.2 Soil C constant-displacement continuation (excluding informative Annex A) or two-period ASCE 7-22 §11.4.5.2 spectrum over all $T \in (0, \infty)$ achieve **97.6%–97.7% of $D_1 + D_2$** (**1.310×–1.311× SRSS** and **1.871×–1.872× Eurocode 8's 0.7-SRSS gap**; **97.2%** and **1.271× SRSS** at $(1.0, 0.5)\,\text{s}$). Across **149 real strong-motion records** (21 earthquakes), **61%–73%** exceed their own SRSS across all five 2:1 period pairs (**99%–100%** exceed 0.7-SRSS), while close-period pairs show only 3% SRSS exceedances.

---

## 2. Affected Code Provisions & Practice Impact

| Code Provision / Assumption | What the Paper Proves | Quantitative Gap / Exceedance | Engineering Action |
|---|---|---|---|
| **Eurocode 8 §4.4.2.7** aligned-floor $0.7\sqrt{D_1^2 + D_2^2}$ | Already exceeded at $\delta = 1$ by a single steady midpoint tone ($1.000 > 0.7\sqrt{2} \approx 0.990$, Thm. 6); not a linear kinematic bound. | Periodic 5% EC8 const.-$S_d$ witness hits **1.872×** at $(1.2, 0.6)\,\text{s}$ (**1.816×** at $(1.0, 0.5)\,\text{s}$); **148–149/149** real EQs exceed across all five 2:1 pairs. | Do *not* treat $0.7$-SRSS as a linear kinematic pounding bound; any rationale lies outside displacement-combination bounding. |
| **ASCE 7-22 §12.12.2 & EC8 §4.4.2.7** unreduced SRSS $\sqrt{D_1^2 + D_2^2}$ | Slow-envelope $M_\infty < \text{SRSS}$ below $\delta_\infty^{\mathrm{SRSS}} \in (1.20, 1.24)$ and strictly $> \text{SRSS}$ for all $\delta \ge 1.24$ (Thms. 2, 6). | Periodic 5% witnesses at $(1.2, 0.6)\,\text{s}$ hit **1.310×–1.311× SRSS** (**97.6%–97.7% of $D_1 + D_2$**); **61%–73%** of 149 real EQs exceed across all five 2:1 pairs (max 1.380×). | For separated pairs where linear contact is unacceptable, do not assume the spectrum enforces SRSS; use paired RHA or $D_1 + D_2$. |
| **Jeng–Kasai–Maison DDC** correlation rule ($G_{\mathrm{DDC}} \le \mathrm{SRSS}$) | In the narrowband limit, the exact two-oscillator worst case is **$\sqrt{2}$ times DDC**: $M_2(\delta) = \sqrt{2}\,G_{\mathrm{DDC}}(\delta)$ (Thm. 2(4)). | At $(1.0, 1.2)\,\text{s}$ (5%), **40/149** real EQs exceed DDC vs. **5/149** exceeding SRSS; at 2:1 pairs, **94–109/149** exceed DDC. | Recognize DDC's stationary random-vibration equal-peak-factor premise; do not treat it as a deterministic upper bound. |
| **Narrowband spectral capping** around $(T_1, T_2)$ only | On $J = [0.9, 1.1]$, an off-band third harmonic clips peaks inside $J$ while canceling in $x_1 - x_2$, beating $M_\infty$ (Thm. 5A); half-line coverage eliminates odd harmonics (Thm. 5B). | Fixed-band witness on $[0.9, 1.1]$ beats $B_3(1/4) \ge M_\infty(1/4)$ by $+1\%$ via a 2% third harmonic. | Check shorter-period spectral ordinates (e.g. near $T/3$) when constraining motions on narrow windows around $(T_1, T_2)$. |

---

## 3. Real-Earthquake Reality Check (149 Records, 21 Earthquakes, $\zeta = 5\%$)

Using exact continuous-time piecewise-linear (Nigam–Jennings) integration with 18-step interior-extremum bisection and analytical free-decay ringdown across 149 real records (21 earthquakes, 52 paired horizontal stations):

- **Close periods ($(1.0, 1.2)\,\text{s}$, $\delta = 1.82$):** Only **5/149 (3.4%)** exceed SRSS (and **0/149** at $\zeta = 10\%$ where $\delta = 0.91 < 1.20$, directly confirming Theorem 6's threshold!). Yet **117/149 (78.5%)** exceed Eurocode 8's $0.7$-SRSS gap. Lowering damping to $\zeta = 2\%$ ($\delta = 4.55$) jumps exceedances to **83/149 (55.7%)**.
- **Moderate separation ($(0.8, 1.0)\,\text{s}$ and $(1.5, 2.0)\,\text{s}$, $\delta = 2.22\text{--}2.86$):** **25%–30%** exceed SRSS (up to 1.224×), and **91%–93%** exceed $0.7$-SRSS.
- **All five 2:1 period pairs on the grid ($(0.3, 0.6)$, $(0.5, 1.0)$, $(0.6, 1.2)$, $(1.0, 2.0)$, $(1.5, 3.0)\,\text{s}$, $\delta = 6.67$):** **91–108/149 (61.1%–72.5%)** exceed their own unreduced SRSS (reaching **1.380× SRSS** at $(1.5, 3.0)\,\text{s}$ and **1.354× SRSS = 99.4% of $D_1 + D_2$** at $(1.0, 2.0)\,\text{s}$), and **148–149/149 (99.3%–100%)** exceed $0.7$-SRSS. Under pooled signed one-sided gaps ($G_k^+$ / $G_k^-$), **52–74/149 (35%–50%)** exceed unreduced SRSS and **143–146/149** exceed $0.7$-SRSS.
- **Sampled-grid scaled records & code-inspired suites:** Scaling unmodified historical records below the target spectrum on a 105-period grid $\mathcal{G} \subset [0.05, 4.0]\,\text{s}$ (plus PGA) still yields SRSS exceedances (`chichi1999_A_C080_HNN` hits **1.011× SRSS** at $(0.5, 1.0)\,\text{s}$ under both targets; `pazarcik2023_TK_3138_HNE` hits **1.050× SRSS** at $(1.0, 2.0)\,\text{s}$ under ASCE 7-22). Across 200 code-inspired 7-record EC8-floor suites at $(0.6, 1.2)\,\text{s}$ (achieved mean ordinates $1.18, 1.13$), the across-suite mean gap is **1.264× target SRSS** (97.5% of suites $> \text{SRSS}$, 100% $> 0.7\,\text{SRSS}$); 200 11-pair RotD100-floor suites average **1.110× target SRSS** on the stronger component (85% $> \text{SRSS}$).

---

## 4. Practical Design Decision Table

| Detuning Regime | Example at $\zeta = 5\%$ | Theoretical & Empirical Behavior | Recommended Gap Basis |
|---|---|---|---|
| **Tightly coupled:** $\delta \le 1.20$ | $\|T_1 - T_2\|/\bar{T} \le 12\%$ (e.g., $1.0\,\text{s}$ vs. $1.1\,\text{s}$) | Certified $M_\infty(\delta) < \text{SRSS}$ (equal ordinates); $< 1\%\text{--}3\%$ real-EQ SRSS exceedances. | Unreduced SRSS $\sqrt{D_1^2 + D_2^2}$ is conservative for elastic phasing; avoid $0.7$-SRSS if no contact is permitted. |
| **Transition zone:** $1.20 < \delta \le 3.0$ | $12\%\text{--}30\%$ period gap (e.g., $1.0\,\text{s}$ vs. $1.25\,\text{s}$) | Full-spectrum optimum crosses SRSS in $(1.20, 1.24)$; 17%–30% of real EQs exceed SRSS (up to 1.22×). | Use $\min(D_1 + D_2,\, M_2(\delta; D_1, D_2))$ from Theorem 2 or run paired response-history checks. |
| **Well-separated:** $\delta > 3.0$ | $> 30\%$ period gap (e.g., $0.6\,\text{s}$ vs. $1.2\,\text{s}$) | Periodic const.-$S_d$ witnesses hit 97.2%–97.7% of $D_1 + D_2$ (1.271×–1.311× SRSS); 61%–73% of real EQs exceed SRSS. | Use $D_1 + D_2$ as universal deterministic bound, or test the selected ground-motion suite with paired response-history analysis. |

**Scope & Verification:** All analytical theorems apply to linear elastic SDOF oscillators (and Package 4 certifies periodic steady-state witnesses under the four-branch EN 1998-1:2004 §3.2.2.2 constant-displacement continuation without Annex A and two-period ASCE 7-22 §11.4.5.2); real structures also experience inelastic softening, higher-mode drift, torsion, and soil–structure interaction. Fifty core analytical `theorem` declarations (+ 67 helper `lemma`s) are machine-checked with zero `sorry` in Lean 4 (`SeismicJointSeparation/`), all four numerical certificate packages pass independent zero-tolerance directed-rounding interval verification (`python3 -O code/verify_seismic_joint.py --check-release`), and the 149-record study is reproducible via `code/run_earthquake_study.py`.
