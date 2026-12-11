# Technical Consistency Note: ANSI/AISC 360-22 (Machine-Verified in Z3 and Lean 4)

**Prepared for:** AISC Committee on Specifications (informational technical note)  
**Scope:** Base-text audit of Chapters E, F, G, and H of **ANSI/AISC 360-22** (*Specification for Structural Steel Buildings*, 2022; audited against the published base specification — verify against January 2025 / September 2026 AISC errata sheets prior to committee circulation)  
**Audit Discipline:** All Tier-3 minor rounding, masked, and out-of-scope claims (including `§G2.2` beyond its $a/h \le 3$ applicability limit, `§H1.1` off-surface DCR index, `§E7.1` two-decimal `c2` table rounding, `§E3` `4.71` vs `1.5π`, and `§F8/F10/F11/G2.2` minor rounding steps) have been **purged**.  
**Reproducible artifact:** [`codecheck/specs/aisc360_22.py`](../../codecheck/specs/aisc360_22.py) and [`CodeContradictions/Auto/Aisc36022.lean`](../../../../lean/CodeContradictions/Auto/Aisc36022.lean) (`0 sorry`)

---

## 1. Consistent Controls Confirmed in AISC 360-22 (Z3 `unsat` for gap $> 10^{-9}$)

Under the encoded base-text parameter domains, Z3 certifies no discontinuity above $10^{-9}$ (tolerance-bounded verification under encoded assumptions, not exact symbolic equality) in six provisions where earlier editions (AISC 360-05/10/16 or adaptations) had discontinuities:
- **§F4 (Eqs. F4-6a/b):** $F_L$ across $S_{xt}/S_{xc} = 0.7$.
- **§F5.2 (Eqs. F5-3/F5-4/F5-5):** Slender-web girder LTB at $L_p$ and $L_r$.
- **§F6.2 (Eqs. F6-2/F6-4):** Updating Eq. (F6-4) from `0.69` to **`0.70`** in AISC 360-22 removed the prior `1.43%` minor-axis FLB gap at $\lambda_{rf} = 1.0\sqrt{E/F_y}$.
- **§F9.3 (Eqs. F9-14/F9-15):** Tee flange local buckling at $\lambda_{rf} = 1.0\sqrt{E/F_y}$.
- **§G2.1 (Eqs. G2-3/G2-4):** Two-branch $C_{v1}$ at $1.10\sqrt{k_v E / F_y}$ (and removal of AISC 360-05's $[260/(h/t_w)]^2$ cutoff).
- **§H1.1 (Eqs. H1-1a/b):** Continuous $U = 1$ allowable-moment boundary at $P_r/P_c = 0.2$ (both branches yield $M_r/M_c = 0.90$).

---

## 2. Verified Findings Retained After Adversarial Audit

### 2.1 [Tier 1 Candidate — Low Severity] §E7.2 Round HSS in Compression (Eqs. E7-6, E7-7; Table B4.1a Case 9): $A_e > A_g$ (`1.01212 Ag`)
- For $D/t \le 0.11 E / F_y$, Eq. (E7-6) gives $A_e = A_g$.
- Immediately inside the stated E7.2 range ($0.11 E/F_y < D/t < 0.45 E/F_y$), Eq. (E7-7) evaluates to:
  $$\frac{A_e}{A_g} = \frac{0.038\,E}{F_y (D/t)} + \frac{2}{3} \to \frac{0.038}{0.11} + \frac{2}{3} = \mathbf{1.01212} > 1.0,$$
  which can propagate into $P_n = F_n A_e$ unless clamped.
- **Concrete witness:** At $F_y = 325\,\mathrm{MPa}$ ($E = 200\,\mathrm{GPa}$), $0.11 E/F_y = 67.69$; at $D/t = 67.7$, Eq. (E7-7) returns $A_e = 1.01208\,A_g > A_g$.
- **Lean 4 proofs:** `E7_2_round_HSS_continuity_0_11_E_Fy`, `E7_2_round_HSS_monotone`.
- **Narrow fix preserving classification boundaries:** Add an explicit $\le A_g$ cap directly to Eq. (E7-7) (preferable to shifting the Table B4.1a Case 9 boundary from `0.11` to `0.114`, which would alter member classification).

### 2.2 [Tier 2 — Formula-Level Splice Discontinuity] §F3.2 Rolled I-Shape FLB (Table B4.1b Case 10 + Eq. F3-2)
- For rolled doubly symmetric I-shapes, Table B4.1b Case 10 sets $\lambda_{rf} = 1.0\sqrt{E/F_y}$ without $k_c$, whereas Eq. (F3-2) retains $M_n = 0.9 E k_c S_x / \lambda^2$ with $k_c = 4/\sqrt{h/t_w} \in [0.35, 0.76]$.
- At the mathematical splice $\lambda = \lambda_{rf}$ (e.g., $F_y = 236\,\mathrm{MPa}$, $h/t_w = 109 \le 3.76\sqrt{E/F_y}$), Eq. (F3-1) gives $0.70 F_y S_x$ while Eq. (F3-2) drops to $0.9 k_c F_y S_x$ (raw local-buckling formula drop of **`50.7%`** at $k_c = 0.383$).
- **Scope caveat:** Standard A992 (`50 ksi`) rolled W-shapes in the AISC Manual have $b_f/(2t_f) \le 11.5 < 1.0\sqrt{E/F_y} = 24.1$, and §F3 takes the minimum of flange local buckling and lateral-torsional buckling. Accordingly, this is documented as a **formula-level splice discontinuity**, not a demonstrated standard-catalog governing design failure.
- **Lean 4 proof:** `F3_2_rolled_continuity_lamrf`.

### 2.3 [Tier 2 — Simplified-Formula Step] §G2.1(b)(2) Plate Shear Buckling Coefficient $k_v$ at $a/h = 3.0$ (`-3.88%`)
- For stiffened webs under §G2.1(b)(2), $k_v = 5 + 5/(a/h)^2$ for $a/h \le 3.0$ steps down to $k_v = 5.34$ for $a/h > 3.0$, a **`-3.88%`** discontinuity in $k_v$ ($5.5556 \to 5.34$) and **`-1.96%`** in $C_{v1}$ where the buckling branch governs. *(Note: §G2.2 applies only to interior panels with $a/h \le 3.0$; there is no right-hand §G2.2 branch beyond $a/h = 3.0$, so cross-boundary $C_{v2}$ comparisons are excluded.)*
- **Lean 4 proof:** `G2_1_kv_continuity_a_h_3_0`.

---

## Reproduction

```bash
nix develop --command python3 -I research/papers/codecheck/run.py aisc360_22
(cd lean && lake build CodeContradictions)
```
