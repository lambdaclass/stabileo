# Energy Lower Bounds for Idealized Biaxial Yielding and Elastic Diaphragm Torsion under Two-Component Excitation

**Authors:** Federico Carrone¹,²\*, Bautista Chesta¹,², and Diego Kingston¹,²  
¹ *Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina*  
² *Stabileo* · \*Corresponding author: `mail@fcarrone.com`

**Working Draft — Paper 18 (`BiaxialTorsion/`, 36 Lean 4 Theorems, Zero `sorry`)**

---

## Abstract

We derive and machine-check in Lean 4 (`BiaxialTorsion`, 36 kernel-audited theorems, zero `sorry`, standard axioms `[Classical.choice, Quot.sound, propext]` only) conservative input-energy lower bounds for idealized biaxially yielding and rigid-diaphragm 3-DOF torsional models subjected to simultaneous two-component horizontal ground acceleration $(a_x(t), a_y(t))$.

1. **Anisotropic damping compliance duality (`BiaxialTorsion/Core.lean`, 10 theorems):** For a coupled passive $n$-DOF system $M\ddot{q} + C\dot{q} + f(q,p) = -B a_g(t)$ with symmetric positive-semidefinite (PSD) $M, C$ and solvable damping certificate $CZ = B$, matrix square completion yields a symmetric PSD $2 \times 2$ compliance matrix $K = B^T Z$ certifying $4(S(T) - S(0)) \le \int_0^T Q_K(a_x, a_y)\,dt \le \lambda_{\max}(K)\int_0^T (a_x^2 + a_y^2)\,dt$, with $\lambda_{\max}(K) > \max(k_{xx}, k_{yy})$ whenever $k_{xy} \ne 0$.
2. **Idealized biaxial yield & static polygon surrogates (`BiaxialTorsion/BiaxialYieldInteraction.lean`, 9 theorems):** For a lumped 2D story with circular yield disk $f_x^2 + f_y^2 \le F_y^2$ and associative normal flow, we prove a coupled nonlinear + $P\text{--}\Delta$ ODE lower bound and quantify exact geometric ratios for static octagonal force surrogates ($2\times$ diagonal first-yield elastic energy overestimate for independent squares; $200/169 \approx 1.1834$ squared-norm protrusion and $10\sqrt{2}/13 \approx 1.0879$ radial force excess at $\alpha = 0.30$; sharp inscribed-octagon threshold $\alpha^* = \sqrt{2}-1 \approx 0.41421$) and synchronous component-attenuated supply ratios ($200/109 \approx 1.835$ for $(1, 0.3)$ versus $(1, 1)$ at equal diagonal compliance). Both ASCE/SEI 7-22 §12.5.1.2(b) and EN 1998-1:2004 §4.3.3.5.1(7)P explicitly require simultaneous orthogonal pairs for nonlinear response-history analysis; our 100%–30% comparisons therefore evaluate component-attenuated surrogates rather than claiming code failure in RHA.
3. **Rigid-diaphragm 3-DOF torsion (`BiaxialTorsion/TorsionalCoupling.lean`, 9 theorems):** Specifically under stiffness-proportional damping $C = \beta K_s$, solving $CZ = B$ explicitly yields an elastic edge-displacement lower bound reduced by $[(1 + \eta_x^2 + \eta_y^2)(1 + \eta_c^2)]^{-1}$ relative to the symmetric zero-torsion bound ($5000/15871 \approx 0.31504 < 1/3$, a $68.496\%$ reduction of the lower bound at $e_x/r_k = e_y/r_k = 0.30, x_c/r_k = -1$, of which $36.992\%$ occurs continuously within the unrestricted static certificate and the remainder arises from switching away from the dynamics-based symmetric $\theta \equiv 0$ certificate). We also prove a mass-damped multi-column circular-yield subset lower bound and explicitly distinguish stiffness eccentricity from post-yield strength eccentricity (Goel & Chopra 1990; Paulay 2001).
4. **Idealized balanced, uniform-tilt, and mixed-dissipation models (`BiaxialTorsion/PerimeterSpineCure.lean`, 8 theorems):** Self-contained Lean 4 proofs (zero external monograph dependencies) for conditional static stiffness balance, kinematically constrained $N$-story uniform-tilt spine barriers ($\Lambda_{\mathrm{spine}}(N, \eta_c) = \frac{2N(2N+1)}{3(N+1)}(1 + \eta_c^2) \ge N(1+\eta_c^2)$), mixed viscous–polar dissipation barriers ($8\tilde{\zeta} E(T) + 4\tilde{\mu}\sqrt{2E(T)} \le \int_0^T (a_x^2 + a_y^2)\,dt$), and $\mathrm{SO}(2)$ invariance of total two-component input intensity.

---

## Numerical Summary (52 Recorded Horizontal Pairs, 0 / 936 Lower-Bound Violations)

Evaluated via `code/verify_biaxial.py` across all 52 recorded orthogonal horizontal station pairs from 12 historical earthquakes ($M_w$ 6.2–8.3; 29 pairs INGV/ORFEUS ESM v3.0 `doi:10.13127/esm.3`, 12 pairs GeoNet NZ FDSN, 11 pairs EarthScope/IRIS FDSN; 51 pairs at $\Delta t = 0.01\text{ s}$, 1 pair `AK.CHN` `BNE+BNN` at $\Delta t = 0.02\text{ s}$):

| First-Passage Limit State | LB Viol. | Separate Uniax. ($s > s_{\text{full}}$) | Attenuated $(1,\pm 0.3)$ ($s > s_{\text{full}}$) | Med. $(s_{0.30}/s_{\text{full}})^2$ | Max $(s_{0.30}/s_{\text{full}})^2$ |
|---|---:|---:|---:|---:|---:|
| First Yield ($\Delta = 1$) | **0/52** | 100% | 100% | 1.09× | 1.68× |
| Ductile 2D ($\Delta = 4$) | **0/52** | 73.1% | 75.0% | 1.18× | 2.89× |
| $P\text{--}\Delta$ Peak ($\Delta = 10$) | **0/52** | 84.6% | 86.5% | 1.23× | 2.07× |
| 3-DOF Asym. ($e/r_g = 0.15$) | **0/52** | — | 71.2% | 1.09× | 3.35× |
| 3-DOF Asym. ($e/r_g = 0.30$) | **0/52** | — | 78.8% | 1.20× | 3.38× |

### 3-DOF Square Diaphragm Eccentricity Sweep ($20\text{ m} \times 20\text{ m}$, $\Omega_\theta = 1$, $r_k = r_g = 8.165\text{ m}$)

- **Elastic stiffness-damped 3-DOF ($C = \beta K_s$, $|\delta_c| = 0.10\text{ m}$):** Sample median first-passage $I_{A,\mathrm{tot}}$ drops from $12.45\text{ m/s}$ ($e = 0$) to $8.55\text{ m/s}$ ($-31.4\%$ at $0.15$) and $5.85\text{ m/s}$ ($-53.0\%$ at $0.30$), with 0/52 violations of both the anisotropic barrier and Theorem 4's unrestricted lower bound ($0.400 \to 0.255$ relative to the $e=0$ zero-torsion floor).
- **Nonlinear 4-column circular-yield 3-DOF (mass-damped $C = c_M M$, corner radial drift $4 u_{\mathrm{yield}}$):** Sample median first-passage $I_{A,\mathrm{tot}}$ drops from $7.08\text{ m/s}$ ($e = 0$) to $5.97\text{ m/s}$ ($-15.7\%$) and $4.24\text{ m/s}$ ($-40.2\%$), with 0/52 lower-bound violations.

---

## Reproducibility & Formal Audit

```bash
# 1. Verify all 36 Lean 4 theorems (self-contained, zero sorry, standard axioms only)
lake build BiaxialTorsion
bash papers/tier-b/18-3d-biaxial-torsion/scripts/check-axioms.sh

# 2. Reproduce all 936 scalar lower-bound comparisons & 4 SVG figures
python3 papers/tier-b/18-3d-biaxial-torsion/code/verify_biaxial.py
python3 papers/tier-b/18-3d-biaxial-torsion/code/generate_figures.py

# 3. Compile paper.pdf
nix run .#build-pdfs
```
