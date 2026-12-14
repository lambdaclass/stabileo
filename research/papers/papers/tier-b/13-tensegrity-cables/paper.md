# Formally Verified Static Tensegrity Superstability and 1-DOF Unilateral Cable Snap-Back Bounds: Exact-$\mathbb{Q}$ $LDL^T$ Stress-Matrix Certification and Variational $L^2$ Slackening Envelopes in Lean 4

**Federico Carrone¹˒², Bautista Chesta¹˒², and Diego Kingston¹˒²**

*¹ Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina*  
*² Stabileo*

## Abstract

Prestressed tensegrities and tension-only cable structures confront two distinct non-classical mechanics challenges: (i) **static underconstraint**, where kinematically indeterminate cable-strut assemblies ($m < 3n - 6$ in 3D) rely on geometric prestress stiffness encoded in the Maxwell–Connelly stress matrix $\Omega \in \mathbb{R}^{n \times n}$, leaving floating-point rank and eigenvalue checks exposed to roundoff misclassification; and (ii) **dynamic unilateral cable slackening**, where excursions past prestress ($|x| > \delta_0$) abruptly switch off slack cables ($-50\%$ tangent stiffness drop in a normalized symmetric opposing cable pair), invalidating linear taut-cable $L^2$ disturbance bounds and producing abrupt loading-rate jumps and high dynamic tension amplification upon re-tensioning.

We present **two complementary, formally verified modules with explicitly disjoint mechanical scopes** inside Lean 4 (`TensegrityCables`, **33 kernel-audited theorems**, zero `sorry`, core axioms `{Classical.choice, Quot.sound, propext}` only):

- **Part I — Static Multi-Node Superstability (`Superstability.lean`, `RatCheckTensegrity.lean`, compiled verifier `certchecktensegrity`):** We formalize Maxwell's (1864) Load-Path Theorem, **Connelly's (1982) Global Superstability Theorem** over $\mathbb{R}$ in all ambient dimensions $\mathbb{R}^{d'}$ ($d' \in \mathbb{N}$)—for geometric cable/strut constraints and non-smooth unilateral elastic strain energies via exact $LDL^T$ ($\Omega = \sum_k d_k v_k v_k^T$, $d_k > 0$), affine-kernel complements ($PC + WV = I_n$), and dual no-conic-at-infinity tensors—plus Dirichlet-anchored uniqueness ($\Omega_{FF} \succ 0$). Directly from raw rational coordinates, `certchecktensegrity` certifies **8/8** static 2D/3D tensegrity and cable-dome benchmarks in 67–119 ms while rejecting **4/4** tampered certificates (and does **not** verify dynamic trajectories).
- **Part II — Dynamic 1-DOF Unilateral Cable Slackening & Snap-Back Envelopes (`CableSnapBack.lean`, proved analytically in Lean 4 and checked numerically by RK4):** Proving global $C^1$ differentiability of the unilateral cable potential across $x = \pm \delta_0$, we prove damped $L^2$ Arias lower bounds for slackening onset ($4\zeta\delta_0^2$), post-slackening excursions ($\mathcal{E}^*_{\mathrm{slack}}(\Delta) = 2\zeta(\Delta^2 + 2\Delta\delta_0 - \delta_0^2)$, proved variable-horizon sharp from exact rest via time-reversed damped relaxation plus a $C^2$ quintic linear-regime launch), and sudden two-phase cable rupture ($\mathcal{E}^*_{\mathrm{rup}}(\Delta) = 2\zeta(\Delta^2 + \delta_0^2)$, whose sharpness vs. conservativeness under prescribed-switch vs. first-hit constraints is analyzed explicitly), showing linear taut-cable formulas exceed these lower bounds by factors in $(1, 2)$ approaching **$2\times$** (and $(k_1+k_2)/k_1$ asymmetrically), alongside closed-form compliant re-tensioning velocity and single-cable DAF bounds verified by reproducible step-halving RK4 audits on four idealized 1-DOF parameterizations. Coupling static stress-matrix superstability to multi-DOF dynamic cable-strut snap-back waves remains an explicit open problem.

---

## 1. Part I: Static Stress-Matrix Theory & Connelly Superstability (`TensegrityCables/Superstability.lean`)

For a $d$-dimensional static tensegrity $(p, E, \omega)$ with $n$ nodes $p_i \in \mathbb{R}^d$, cables ($e \in E_C$, $\omega_e > 0$), and struts ($e \in E_S$, $\omega_e < 0$), we define the Maxwell–Connelly stress matrix via signed edge incidences $\sigma_{e,i} = \delta_{a_e,i} - \delta_{b_e,i}$:

$$\Omega_{ij} = \sum_{e=0}^{m-1} \omega_e \sigma_{e,i} \sigma_{e,j}.$$

Key machine-checked theorems over $\mathbb{R}$ (18 theorems in `Superstability.lean`):

1. **Maxwell–Connelly Vector Energy Form (`stress_matrix_quadratic_form_identity`):** For every configuration $q \in (\mathbb{R}^{d'})^n$ in *any* dimension $d' \in \mathbb{N}$,
   $$\sum_{i,j} \Omega_{ij}\langle q_i, q_j\rangle = \sum_e \omega_e \|q_{a_e} - q_{b_e}\|^2.$$
2. **Self-Stress Kernel Equivalence (`self_stress_equilibrium_iff_stress_matrix_kernel`):** Nodal equilibrium $\sum_e \omega_e \sigma_{e,i}(p_{a_e} - p_{b_e}) = 0$ holds iff $\Omega p^{(c)} = 0$ for all $c \in \mathrm{Fin}\,d$ (with $\Omega \mathbf{1} = 0$ identically).
3. **Maxwell's (1864) Load-Path Theorem (`maxwell_load_path_identity`, `maxwell_self_stress_balance`):**
   $$\sum_{e \in E_C} T_e L_e - \sum_{e \in E_S} C_e L_e = \sum_{i=0}^{n-1} \langle f_i, p_i \rangle,$$
   yielding exact load-path balance $\sum T_e L_e = \sum C_e L_e$ for every self-stressed tensegrity ($f = 0$).
4. **Exact $LDL^T$ PSD & Affine-Kernel Certification (`ldlt_cert_implies_psd`, `exact_kernel_dimension_from_ldlt`):** An exact factorization $\Omega = \sum_{k=0}^{r-1} d_k v_k v_k^T$ ($d_k > 0$) proves $\Omega \succeq 0$ over $\mathbb{R}$, and an explicit complement identity $P C + W V = I_n$ with $P = [p^{(0)}, \dots, p^{(d-1)}, \mathbf{1}]$ together with self-stress proves $\ker(\Omega) = \operatorname{span}\{\mathbf{1}, p^{(0)}, \dots, p^{(d-1)}\}$ (hence $\operatorname{rank}\Omega = n - d - 1$ whenever $p$ is affinely full-dimensional, matching $r$ when $V$ has linearly independent rows).
5. **Connelly's (1982) Global Superstability Theorem (`connelly_superstability_strict_global_minimum`, `unilateral_elastic_tensegrity_strict_global_minimum`):** Augmented with a dual no-conic-at-infinity reconstruction tensor $\sum_e R_{a,b,e}\Delta_{e,c}\Delta_{e,c'} = \frac{1}{2}(\delta_{ac}\delta_{bc'} + \delta_{ac'}\delta_{bc})$, every admissible configuration $q \in (\mathbb{R}^{d'})^n$ ($d' \in \mathbb{N}$) is **strictly congruent** to $p$ ($\forall i, j,\; \|q_i - q_j\| = \|p_i - p_j\|$). Furthermore, given $k_e > 0$, $0 < L_{0,e} < L_e$ on cables ($U_{e,C}(L) = \frac{1}{2}k_e(\max(0, L - L_{0,e}))^2$), and $L_e < L_{0,e}$ on struts ($U_{e,S}(L) = \frac{1}{2}k_e(\max(0, L_{0,e} - L))^2$) matching $\omega_e = k_e(L_e - L_{0,e})/L_e$, the exact $L^2$-subgradient inequalities prove $U(q) \ge U(p)$ globally across all $q \in (\mathbb{R}^{d'})^n$ (even when arbitrary cables slacken), with equality $U(q) = U(p)$ only for configurations strictly congruent to $p$.
6. **Dirichlet-Anchored Uniqueness & Coplanar-Anchor Obstruction (`anchored_tensegrity_global_uniqueness`):** If boundary anchor nodes are pinned ($q_i = p_i$ on $A$), **full free-node equilibrium** holds ($(\Omega p)_i = 0$ for every $i \in F$, zero external loads at free nodes), and $\Omega_{FF}$ is certified strictly positive definite ($\Omega_{FF} = \sum_k d_k V_k V_k^T$, $d_k > 0$, $WV = I_F$), then every unilaterally admissible configuration $q$ matching $p$ on $A$ satisfies $q = p$ identically. Under this full free-node equilibrium hypothesis, $\Omega \mathbf{1} = 0$ gives $(\Omega(p^{(z)} - z_0 \mathbf{1}))_i = 0$ for all $i \in F$; hence if every anchor $j \in A$ lies in a single plane $z_j = z_0$, the vector $w = p^{(z)} - z_0 \mathbf{1}$ vanishes on $A$, leaving $\Omega_{FF} w_F = 0$. Any out-of-plane free node ($w_F \neq 0$) therefore places $w_F \in \ker(\Omega_{FF})$ and prevents $\Omega_{FF} \succ 0$; our Geiger dome resolves this with two-tier perimeter anchors ($z \in \{0, 3\}$).

---

## 2. Exact-$\mathbb{Q}$ Static Native Verification Audit (`CertCheckTensegrity.lean`)

Compiled binary `certchecktensegrity` checks all 8 static 2D/3D benchmarks directly from raw rational nodal coordinates (`checkTensegrityCertRat_sound`; Part I static certification only):

| Benchmark | Mode | $d$ | $n$ (fix) | Cables / Struts | Rank $r$ | $\lambda_{\min}^+$ | $LDL^T$ Pivots | $\sum T_e L_e$ / $\sum C_e L_e$ | Lean `certchecktensegrity` |
|---|---:|:---:|:---:|:---:|:---:|---:|---:|---:|---:|
| `tensegrity_2d_snelson_x` | free | 2 | 4 (0) | 4 / 2 | 1 | 4.000 | 1.00–1.00 | 16.0 / 16.0 | **PASS** (84.5 ms) |
| `tensegrity_2d_arch_6node` | free | 2 | 6 (0) | 6 / 6 | 3 | 24.000 | 14.40–19.00 | 480.0 / 480.0 | **PASS** (85.8 ms) |
| `tensegrity_3d_snelson_3prism` | free | 3 | 6 (0) | 9 / 3 | 2 | 4.000 | 1.50–2.00 | 111.9 / 111.9 | **PASS** (82.7 ms) |
| `tensegrity_3d_4prism` | free | 3 | 8 (0) | 12 / 4 | 4 | 0.764 | 0.25–2.00 | 36.0 / 36.0 | **PASS** (88.1 ms) |
| `tensegrity_3d_expanded_octahedron` | free | 3 | 12 (0) | 24 / 6 | 8 | 1.000 | 0.71–2.50 | 144.0 / 144.0 | **PASS** (66.8 ms) |
| `tensegrity_3d_2stage_tower` | free | 3 | 12 (0) | 33 / 6 | 8 | 6.000 | 3.85–17.67 | 1594.5 / 1594.5 | **PASS** (77.6 ms) |
| `tensegrity_3d_geiger_cable_dome` | anchored | 3 | 16 (8) | 20 / 4 | 8 | 2.000 | 6.61–10.00 | 480.0 / 72.0* | **PASS** (77.1 ms) |
| `tensegrity_3d_suspension_deck_bay` | anchored | 3 | 16 (8) | 18 / 2 | 8 | 2.877 | 5.53–11.50 | 656.0 / 16.0* | **PASS** (118.7 ms) |

*\*Anchored benchmarks balance exactly against external anchor reaction virials $\sum \langle f_i, p_i \rangle = 408.0$ (Geiger dome) and $640.0$ (suspension deck bay).*

All **4/4** negative tampering tests (broken equilibrium, negative $LDL^T$ pivot, flipped cable sign $\omega_e \le 0$, and rank-deficient witness) are rejected with exit code `1`.

---

## 3. Part II: 1-DOF Unilateral Cable Slackening & Snap-Back Envelopes (`TensegrityCables/CableSnapBack.lean`)

Independently of Part I's static stress-matrix model (and outside `certchecktensegrity`), `CableSnapBack.lean` proves 12 core theorems for the normalized 1-DOF prestressed unilateral cable oscillator $\ddot{x} + 2\zeta\dot{x} + \frac{1}{2}\max(0, x+\delta_0) - \frac{1}{2}\max(0, \delta_0 - x) = u(t)$:

- **Global $C^1$ Potential (`hasDerivAt_half_sq_max_zero`, `cablePairPotential_hasDerivAt`):** $V(x) = \frac{1}{4}(\max(0, x+\delta_0))^2 + \frac{1}{4}(\max(0, \delta_0 - x))^2 - \frac{1}{2}\delta_0^2$ is differentiable everywhere on $\mathbb{R}$.
- **Certified $L^2$ Arias Lower Bounds for Unilateral Slackening (`cable_slackening_viscous_lower_bound`, `cable_slackening_first_hit_lower_bound`, `cable_slackening_instanton_exact_attainment`):** For every $\zeta > 0$, $\delta_0 > 0$, finite $T \ge 0$, and $C^2$ trajectory from exact rest ($x(0) = \dot{x}(0) = 0$):
  - Slackening onset $|x(T)| = \delta_0$: $4\zeta\delta_0^2 \le \int_0^T u(t)^2\,dt$.
  - Post-slackening excursion $x(T) \ge \Delta \ge \delta_0$: $\mathcal{E}^*_{\mathrm{slack}}(\Delta) := 2\zeta(\Delta^2 + 2\Delta\delta_0 - \delta_0^2) = 4\zeta\Delta^2 - 2\zeta(\Delta - \delta_0)^2 \le \int_0^T u(t)^2\,dt$. Separately, along any finite-horizon ($T \ge 0$) solution of $\ddot{x} - 2\zeta\dot{x} + F(x) = 0$ driven by $u^*(t) = 4\zeta\dot{x}(t)$, Lean proves $\int_0^T (u^*(t))^2\,dt = 8\zeta(E(T) - E(0))$.
- **Proposition 1 (Variable-Horizon Sharpness from Exact Rest):** Because $(0, 0)$ is an equilibrium of the anti-damped ODE, Lean's finite-horizon identity alone does not start from exact rest. We close this analytically: evolve the unforced damped relaxation $y(\tau)$ from $(\Delta, 0)$ until $E(T_2) \le \varepsilon \ll \delta_0^2/4$ (by LaSalle invariance and linear-regime exponential decay), prepend on $[0, 1]$ the unique quintic Hermite launch $x_1(t) = c_3 t^3 + c_4 t^4 + c_5 t^5$ from $(0,0,0)$ to $(x_0, v_0, 2\zeta v_0 - x_0)$ where $(x_0, v_0) = (y(T_2), -\dot{y}(T_2))$ (staying inside $|x_1| < \delta_0$, matching $u^*(1^+) = 4\zeta v_0$ continuously, with launch cost $\int_0^1 u_1^2\,dt \le C(\zeta)\varepsilon$), and splice with $x_2(t) = y(1 + T_2 - t)$ ($u^* = 4\zeta\dot{x}_2$). This yields a globally $C^2$ trajectory from exact rest $(0, 0)$ to $(\Delta, 0)$ whose total $L^2$ cost converges to $\mathcal{E}^*_{\mathrm{slack}}(\Delta)$ as $\varepsilon \to 0^+$ (numerically verified at $\Delta/\delta_0 = 3.5, \zeta = 0.05, T_2 = 180$: launch cost $1.03 \times 10^{-6}$, total $1.825001$ vs. $1.825000$, $0.00005\%$ gap, $x_{\mathrm{peak}} = 3.499998$).
- **Two-Phase Cable Rupture Bound & Sharpness Analysis (`cable_rupture_viscous_lower_bound`):** For any globally $C^1$, piecewise-$C^2$ trajectory from rest hitting $x(T_1) = \delta_0$ and $x(T) = \Delta$ (switching stiffness $1 \to 1/2$ across $T_1$), Lean certifies $\mathcal{E}^*_{\mathrm{rup}}(\Delta) := 2\zeta(\Delta^2 + \delta_0^2) \le \int_0^T u(t)^2\,dt$. Under Lean's prescribed-switch model (no prior non-crossing constraint), $\mathcal{E}^*_{\mathrm{rup}}(\Delta)$ is asymptotically sharp from exact rest by splicing Phase-2 relaxation from $(\Delta, 0)$ to a downward crossing $(\delta_0, -v_1)$ with Phase-1 relaxation and the $O(\varepsilon)$ quintic launch. Under a physical **first-hit** constraint, using the *last* downward crossing of $y_2$ preserves one-sided first-hit ($x(t) < +\delta_0$ on $[0, T_1)$) for light damping ($\zeta \lesssim 0.05$, verified on 200 values of $\Delta/\delta_0 \in [1.05, 6.0]$, e.g., $0.000003\%$ gap at $\Delta/\delta_0 = 3.5, \zeta = 0.05$), whereas two-sided first-hit ($|x(t)| < \delta_0$, e.g., $\min_{t < T_1} x = -1.050\delta_0$) or heavier damping ($\zeta \ge 0.10$) leaves $\mathcal{E}^*_{\mathrm{rup}}(\Delta)$ a **certified conservative lower bound**. Thus `Lin/Slack` is an **attained forcing-threshold ratio**, whereas `Lin/Rup` is a **lower-bound formula ratio**.
- **Compliant Re-Tensioning Loading-Rate Jump & Single-Cable DAF (`cable_snapback_impact_velocity_bound`, `cable_snapback_rebound_tension_bound`, `single_cable_snapback_daf_bound`):**
  - *Opposing cable-pair rebound* from $(x(0), \dot{x}(0)) = (\Delta, 0)$: whenever $x(T) = \delta_0$, $\dot{x}(T)^2 \le \frac{1}{2}(\Delta - \delta_0)(\Delta + 3\delta_0)$ (equality at $\zeta = 0$). In this compliant 1-DOF model, re-tensioning induces a finite **loading-rate jump** $\dot{T}_2^+ = \frac{1}{2}|\dot{x}(T)|$ (continuous $T_2(T) = 0$, not an infinite-stiffness impulse) followed by peak dynamic tension $T_2(x(T))/T_0 \le 1 + \Delta/\delta_0$.
  - *Single unilateral stay/tether cable* ($m\ddot{x} + c\dot{x} + k\max(0, x) = T_{\mathrm{stat}} = k\delta_{\mathrm{stat}}$, $x(0) = -g$, $\dot{x}(0) = v_0$):
    $$\frac{T_{\mathrm{peak}}}{T_{\mathrm{stat}}} \le 1 + \sqrt{1 + \frac{2g}{\delta_{\mathrm{stat}}} + \frac{m v_0^2}{T_{\mathrm{stat}}\delta_{\mathrm{stat}}}},$$
    with equality when $c = 0$, $\dot{x}(T) = 0$, and $x(T) \ge \delta_{\mathrm{stat}}$ ($2\times$ at $g = 0$ and $4\times$ at $g = 4\delta_{\mathrm{stat}}$ for $c = v_0 = 0$).

### Reproducible RK4 Settings, Step-Halving Audits & Idealized 1-DOF Parameterizations

- **Instanton sweep** ($\Delta/\delta_0 \in \{1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0, 6.0\}$, $\zeta = 0.05, \delta_0 = 1$): relaxation from $(\Delta, 0)$ over $T = 180$ at $\Delta t = 0.0025$, forward RK4 from $(0, 0)$ with midpoint-averaged $u^*$ and trapezoidal $L^2$ quadrature; hits $\Delta$ within $5.9 \times 10^{-5}\%$ and matches $\mathcal{E}^*_{\mathrm{slack}}$ to $< 1.6 \times 10^{-5}\%$. Step halving ($\Delta t = 0.0025 \to 0.00125$) shifts $E_{\mathrm{RK4}}$ by $\le 8.97 \times 10^{-7}$ and cuts peak error to $\le 1.5 \times 10^{-5}\%$.
- **Opposing cable-pair release** ($\Delta/\delta_0 = 3.5$, initial $(3.5, 0)$, $T = 12$, $\Delta t = 0.001$, linear crossing interpolation at $x = \delta_0$): step halving ($\Delta t = 0.001 \to 0.0005$) shifts $v_{\mathrm{imp}}$ by $\le 2.56 \times 10^{-7}$ and peak $T_2/T_0$ by $\le 1.22 \times 10^{-7}$.
- **Single-cable 1-DOF parameterizations** (effective single-cable stiffness $k = EA/L = k_{\mathrm{taut}}/2$, $\delta_0 = \delta_{\mathrm{stat}} = T_0/k$, $\omega_0 = \sqrt{k_{\mathrm{taut}}/m}$, $\omega_s = \sqrt{k/m}$, $c = 2\zeta\sqrt{km}$, initial $(-g, 0)$, horizon $T_{\mathrm{sim}} = 2.5(2\pi/\omega_s) + \sqrt{2gm/T_{\mathrm{stat}}} \in [0.456, 2.356]\,\mathrm{s}$, step $\Delta t = 5 \times 10^{-4}(2\pi/\omega_s) \in [0.08, 0.40]\,\mathrm{ms}$): step halving shifts every DAF by $\le 2.84 \times 10^{-6}$ and every dimensional $v_{\mathrm{imp}}$ by $\le 5.41 \times 10^{-7}\,\mathrm{m/s}$. These are idealized 1-DOF stay/tether envelopes rather than full multi-DOF structure-level dynamic validations.

| Idealized 1-DOF Case | $T_0$ (kN) | $k_{\mathrm{taut}}$ (kN/m) | $m$ (t) | $\delta_0$ (m) | $\omega_0$ (rad/s) | $\Delta/\delta_0$, $g/\delta_0$, $\zeta$ | Lin / Slack | Lin / Rup† | $v_{\mathrm{imp}}$ RK4 / Bound (m/s) | DAF Bound / RK4 | $T_{\mathrm{peak}}$ (kN) |
|---|---:|---:|---:|---:|---:|:---:|---:|---:|---:|---:|---:|
| Bridge Stay | 4200 | 42000 | 180 | 0.200 | 15.28 | 3.5, 2.5, 0.015 | 1.34× | 1.85× | 8.54 / 8.71 | 3.45× / **3.32×** | 13,945 |
| Stadium Net | 1800 | 24000 | 95 | 0.150 | 15.89 | 4.0, 3.0, 0.025 | 1.39× | 1.88× | 7.47 / 7.73 | 3.65× / **3.41×** | 6,139 |
| Guyed Mast | 650 | 5200 | 42 | 0.250 | 11.13 | 5.0, 4.0, 0.020 | 1.47× | 1.92× | 10.80 / 11.13 | 4.00× / **3.77×** | 2,453 |
| Space Boom | 12 | 1200 | 0.35 | 0.020 | 58.55 | 6.0, 5.0, 0.005 | 1.53× | 1.95× | 5.51 / 5.55 | 4.32× / **4.25×** | 51.0 |

*†`Lin / Rup` is a lower-bound formula ratio (sharp in Lean's prescribed-switch model and lightly damped one-sided first-hit, conservative under two-sided first-hit).*

## Figures

- ![Figure 1](figures/fig1_tensegrity_3d_certified_gallery.svg)
- ![Figure 2](figures/fig2_stress_matrix_spectrum_and_certs.svg)
- ![Figure 3](figures/fig3_cable_slackening_and_snapback_rk4.svg)
- ![Figure 4](figures/fig4_linear_taut_breakdown_and_benchmarks.svg)
