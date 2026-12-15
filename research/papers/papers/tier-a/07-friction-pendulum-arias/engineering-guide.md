# Engineering Guide: Friction-Pendulum Base Isolators — Why Equivalent Linearization Misses Arias Capacity by Twofold

**Authors:** Federico Carrone¹˒², Bautista Chesta¹˒², and Diego Kingston¹˒²  
**Affiliations:** ¹Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina; ²Stabileo  
**Document Type:** Engineering Practice Companion — Plain-Language Guide to the Research Paper

---

## 1. Practical Applications

> **Practical Applications.** Friction-pendulum base isolators protect hospitals, long-span bridges, tall buildings, and liquefied natural gas storage tanks by letting the superstructure slide along a curved spherical dish that dissipates energy through friction while gravity centers the building back home. To size isolator displacement capacity and moat-wall clearances, seismic design standards rely heavily on equivalent linearization—replacing dry sliding friction with an effective viscous damping ratio calibrated to steady-state cyclic loops. This research proves that equivalent linearization systematically underpredicts the minimum earthquake energy required to drive a friction-pendulum isolator to its displacement limit by nearly a factor of two across realistic designs. The gap arises because dry friction extracts a constant opposing force from the very first millimeter of motion, whereas viscous damping offers almost no resistance during the small early cycles of a transient buildup. The study also uncovers a sharp design threshold separating two worst-case shaking regimes: higher-friction bearings used in hospitals and bridges are governed by a single directional push, whereas low-friction bearings in tall buildings and storage tanks are governed by synchronized back-and-forth reversals. Equally crucial, the friction-pendulum model retains a firm positive energy floor without viscous damping, contrasting sharply with an undamped elastoplastic oscillator whose Arias floor collapses to zero beyond yield.

---

## 2. Affected Code Provisions & Practice Impact

**Table 1.** Current seismic base-isolation modeling assumptions versus exact theorems proved in the companion paper.

| Current Code / Practice Assumption | What the Paper Proves | Quantitative Gap / Risk | Engineering Takeaway |
| :--- | :--- | :--- | :--- |
| ASCE/SEI 7-22 Ch. 17 & EN 1998-1 §10 equivalent linearization: replace dry friction by Den Hartog viscous damping $\zeta_{\mathrm{eq}} = 2\mu/\pi$ calibrated at full target displacement $D$ ($A = 1$). | Exact global minimum Arias energy obeys $\mathcal{E}^*(\mu) \sim 16\mu/\pi$ as $\mu \downarrow 0$—exactly **$2\times$** Den Hartog's $\mathcal{E}_{\mathrm{DH}} = 8\mu/\pi$ (Theorem 6). | Across six illustrative single-surface FPS scenarios (nuclear to LNG tanks), Den Hartog (matched at $A = 1$) underpredicts $I_A^*$ by **$1.90$–$1.97\times$** (conservative for energy demand). | Recognize that viscous equivalent linearization understates dry friction's transient buildup resistance by nearly $2\times$; do not confuse steady-state loops with transient energy bounds. |
| Worst-case excitation type (single near-fault pulse vs. multi-cycle resonant shaking) treated qualitatively by site judgment. | Theorem 5 & Proposition 1 prove an infinite staircase of exact **first-order transitions** $\mu_1 > \mu_2 > \cdots \downarrow 0$ starting at **$\mu_c = \mu_1 = 0.37315$**, where $\mu = \mu_f R/D$. | For $\mu > 0.37315$ (hospital/bridge scenarios), a monotone ($K = 0$) trajectory attains $I_A^*$ and branch 0 is uniquely optimal within the constructed branch family; for $\mu < 0.37315$, reversals cut $I_A^*$ by $10$–$23\%+$. | Compute $\mu = \mu_f R/D$ immediately during preliminary sizing: if $\mu < 0.373$, audit multi-cycle resonant ground motions, not only near-fault fling pulses! |
| Scaling of isolator energy capacity with moat clearance $D$ assumed quadratic ($\propto D^2$) as in linear oscillators. | For weak friction ($\mu < 1/8$), Theorem 6 proves minimum Arias intensity scales **linearly** in displacement capacity: $I_A^*(D) \sim (16\pi\mu_f/T_{\mathrm{iso}}) D$. | Doubling moat clearance $D$ doubles—rather than quadruples—the worst-case resonant Arias capacity; two-term sandwich is accurate within $< 0.5\%$ for LNG tanks. | Use $I_A^* \approx (16\pi\mu_f/T_{\mathrm{iso}}) D$ for fast preliminary Arias screening and moat-clearance sensitivity studies. |
| Post-yield restoring stiffness treated merely as a residual-drift control feature rather than an energy-floor safeguard. | Theorem 6(1) proves an FPS polar floor $\mathcal{E}^* \ge 4\mu > 0$, whereas Appendix Theorem A.1 proves an undamped EPP oscillator ($\zeta = 0$) has **zero** Arias infimum beyond yield. | Establishes a sharp model contrast in floors ($4\mu > 0$ vs. **$0$** via ratcheting); replacing FPS with EPP changes both restoring and dissipation laws. | Preserve recentering and continuous sliding dissipation; uncentered yielding systems lacking post-yield stiffness rely on supplemental damping ($\zeta > 0$). |

---

## 3. How the Mechanism Works (Plain English)

A spherical friction-pendulum base isolator of dish radius $R$ (pendulum natural period $T_{\mathrm{iso}} = 2\pi\sqrt{R/g}$, frequency $\omega_0 = \sqrt{g/R}$), dry Coulomb friction coefficient $\mu_f$, and target moat displacement $D$ is governed by a **single** dimensionless parameter:

$$\mu := \frac{\mu_f R}{D}.$$

Physically, $\mu_f R$ is the isolator's **sticking deadband**—the farthest offset at which friction alone can hold the superstructure motionless against gravity's pull back toward the bottom of the dish—so $\mu$ is simply the ratio of deadband width to total displacement capacity $D$.

![Spherical friction-pendulum geometry and exact global minimum Arias energy](figures/fig1_fps_system_and_phases.svg)

*Figure 1: **Spherical friction-pendulum geometry and exact global minimum Arias energy (Theorems 2–6).** (a) Isolator dish of radius $R$, friction $\mu_f$, and displacement capacity $D$ governed solely by $\mu = \mu_f R/D$. (b) Exact global minimum Arias energy $\mathcal{E}^*(\mu)$ (navy) vs. 0-reversal monotonic floor $E_0(\mu)$ (dashed), unconditional polar floor $4\mu$ (dotted), and Den Hartog equivalent linearization $8\mu/\pi$ matched at $A = 1$ (crimson). Six illustrative single-surface FPS scenarios straddle $\mu_c = 0.37315$.*

Why does equivalent viscous linearization miss the exact minimum Arias intensity by a **factor of two**? Compare how dry friction and a Den Hartog equivalent viscous damper ($\zeta_{\mathrm{eq}} = 2\mu/\pi$) oppose an isolator ramping up from rest ($A = 0$) to full displacement ($A = 1$). Both dissipate the exact same energy per cycle once the isolator is **already** swinging at full amplitude $A = 1$ ($4\mu A = 2\pi\zeta_{\mathrm{eq}} A^2$ at $A = 1$). Along a transient buildup from rest, however, a viscous damper resists weakly at small amplitudes (its marginal $L^2$ ground-motion cost scales linearly as $8\zeta_{\mathrm{eq}} A$, integrating via $\int_0^1 A\,\mathrm{d}A = 1/2$ to $4\zeta_{\mathrm{eq}} = 8\mu/\pi$). Dry Coulomb friction, by contrast, pushes back with the **full** force $\mu_f W$ from the very first millimeter of sliding: its marginal $L^2$ excitation cost is a constant $16\mu/\pi$ per unit amplitude gain ($\int_0^1 1\,\mathrm{d}A = 1$), **doubling** the exact minimum Arias energy to $16\mu/\pi$ (Theorem 6, Figure 2a)!

![Factor-of-two Den Hartog breakdown and first-order reversal staircase](figures/fig2_phase_cascade_and_den_hartog.svg)

*Figure 2: **Factor-of-two Den Hartog breakdown and first-order reversal staircase (Proposition 1, Theorem 6).** (a) Normalized minimum Arias energy $\mathcal{E}^*(\mu)/\mu$ trapped inside the exact Theorem 6 sandwich (teal) converging to $16/\pi = 5.093$, exactly **$2.00\times$** above Den Hartog's $8/\pi = 2.546$ matched at $A = 1$ (crimson). (b) Optimal first-reversal amplitude $a_1^*(\mu)$ jumping discontinuously at each threshold $\mu_K$ ($\mu_1 = 0.3732, \mu_2 = 0.2106, \mu_3 = 0.1475, \dots$), always clearing the sticking deadband $a_1 > \mu$.*

Equally striking is how the worst-case earthquake waveform changes with $\mu$ (Figure 2b). Whenever $\mu > \mu_c = 0.37315$, the sticking deadband is wide enough that reversing direction wastes more frictional work than gravity-assisted return can recover: a monotone ($K = 0$) trajectory attains the global minimum and branch 0 is uniquely minimizing within the constructed branch family (Theorem 5). Below $\mu_c$, the worst-case shaking flips discontinuously into a **reversal cascade**: a short seed pulse lifts the bearing past the deadband ($a_1^* > \mu$), followed by $K^*$ synchronized half-period sine reversals (duration $T_{\mathrm{iso}}/2$ each) that use gravity's downhill assist to step the isolator in equal increments all the way to the moat rim $D$. As $\mu$ drops across $\mu_1 = 0.3732, \mu_2 = 0.2106, \mu_3 = 0.1475, \dots$, the optimal reversal count $K^*$ climbs step-by-step through every integer $0 \to 1 \to 2 \to 3 \to \dots$ (Proposition 1).

---

## 4. Worked Real-Unit Structural Example

We compare two illustrative single-surface FPS scenarios directly from Table 2 of the paper, straddling $\mu_c = 0.37315$: a **base-isolated hospital** ($R = 2.2\text{ m}$ [$86.6\text{ in}$], $\mu_f = 0.06$, moat clearance $D = 0.35\text{ m}$ [$13.8\text{ in}$]) and an **isolated LNG storage tank** ($R = 3.0\text{ m}$ [$118\text{ in}$], $\mu_f = 0.03$, $D = 0.50\text{ m}$ [$19.7\text{ in}$]).

**Design 1 — Base-Isolated Hospital ($R = 2.2\text{ m}, \mu_f = 0.06, D = 0.35\text{ m}$).**
- **Basic parameters:** Pendulum frequency $\omega_0 = \sqrt{9.81/2.2} = 2.112\text{ rad/s}$ ($T_{\mathrm{iso}} = 2.975\text{ s}$), sticking deadband $\mu_f R = 132\text{ mm}$ ($5.20\text{ in}$), and dimensionless friction ratio
  $$\mu = \frac{\mu_f R}{D} = \frac{0.06 \times 2.2}{0.35} = 0.3771 > \mu_c = 0.3732.$$
- **Regime & exact Arias floor:** Because $\mu > \mu_c$, Theorem 5 certifies that a monotone ($K = 0$) trajectory attains the global minimum (and branch 0 is uniquely optimal within the constructed branch family): reversals cannot undercut a single directional push! Evaluating Theorem 2 gives $\mathcal{E}^* = E_0 = 1.8907$, translating via $I_A = \frac{\pi\omega_0^3 D^2}{2 g}\mathcal{E}$ to **$I_A^* = I_{A,0} = 0.349\text{ m/s}$** ($13.8\text{ in/s}$), attained in optimal duration $T_0/\omega_0 = 1.145\text{ s}$.
- **Den Hartog equivalent-linear contrast:** Den Hartog assigns $\zeta_{\mathrm{eq}} = 2\mu/\pi = 24.0\%$ and $\mathcal{E}_{\mathrm{DH}} = 8\mu/\pi = 0.9604$, giving $I_{A,\mathrm{DH}} = 0.177\text{ m/s}$ ($7.0\text{ in/s}$)—underpredicting the true minimum Arias intensity by **$1.969\times$**!

**Design 2 — Isolated LNG Storage Tank ($R = 3.0\text{ m}, \mu_f = 0.03, D = 0.50\text{ m}$).**
- **Basic parameters:** Pendulum frequency $\omega_0 = \sqrt{9.81/3.0} = 1.808\text{ rad/s}$ ($T_{\mathrm{iso}} = 3.475\text{ s}$), deadband $\mu_f R = 90\text{ mm}$ ($3.54\text{ in}$), and $\mu = (0.03 \times 3.0)/0.50 = 0.1800$. Because $\mu_3 = 0.1475 < 0.1800 < \mu_2 = 0.2106$, Proposition 1 places the tank cleanly in the **$K^* = 2$ resonant reversal regime**.
- **Monotonic vs. resonant multi-reversal Arias floor:** A single monotonic push requires $I_{A,0} = 0.277\text{ m/s}$ ($10.9\text{ in/s}$). The exact $K^* = 2$ optimum (a $1.22\text{ s}$ seed pulse lifting the tank to $a_1^* D = 157\text{ mm} > 90\text{ mm}$ deadband, followed by two synchronized $1.74\text{ s}$ half-period sine reversals) reaches $D = 500\text{ mm}$ at just **$I_A^* = 0.213\text{ m/s}$** ($8.37\text{ in/s}$)—**$23.1\%$ lower** than a single monotonic pulse!
- **Den Hartog & closed-form formula check:** Den Hartog ($\zeta_{\mathrm{eq}} = 11.5\%$) predicts $I_{A,\mathrm{DH}} = 0.108\text{ m/s}$—underpredicting $I_A^*$ by **$1.960\times$**. Meanwhile the paper's one-line asymptotic formula gives $I_A^* \approx (16\pi\mu_f/T_{\mathrm{iso}}) D = 0.217\text{ m/s}$ (within $2\%$), and Theorem 6's two-term lower bound ($16\mu/\pi - 0.5878\mu^2$) gives $0.2125\text{ m/s}$ (accurate to $0.05\%$!).

**Table 2.** Illustrative single-surface FPS scenarios straddling $\mu_c = 0.37315$ (Den Hartog matched at $A = 1$; tall-building entry uses effective $R_{\mathrm{eff}} = 4.0\text{ m}$ from Table 2 of the companion paper; $I_A$ in $\text{m/s}$).

| FPS Scenario ($R, \mu_f, D$) | $T_{\mathrm{iso}}$ [s] | $\mu$ | $K^*$ | Exact $I_A^*$ | Mono. $I_{A,0}$ | DH $I_{A,\mathrm{DH}}$ | $I_A^*/I_{A,\mathrm{DH}}$ |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Hospital ($2.2\text{ m}, 0.06, 0.35\text{ m}$) | $2.98$ | $0.377$ | $0$ | **$0.349$** | $0.349$ ($0\%$) | $0.177$ | **$1.969\times$** |
| Tall bldg ($4.0\text{ m}, 0.04, 0.60\text{ m}$) | $4.01$ | $0.267$ | $1$ | **$0.291$** | $0.325$ ($-10.4\%$) | $0.150$ | **$1.939\times$** |
| LNG tank ($3.0\text{ m}, 0.03, 0.50\text{ m}$) | $3.48$ | $0.180$ | $2$ | **$0.213$** | $0.277$ ($-23.1\%$) | $0.108$ | **$1.960\times$** |

---

## 5. Actionable Engineering Checklist & Model Limitations

### What Engineers Can Act On Today
- **Compute $\mu = \mu_f R/D$ at the start of every FPS design:** Use the exact threshold **$\mu_c = 0.373$** to identify the governing hazard—for $\mu > 0.373$, single directional near-fault pulses dominate; for $\mu < 0.373$, select long-duration and narrow-band records capable of delivering $K^*$ half-period reversals near $T_{\mathrm{iso}}$.
- **Do not misread Den Hartog equivalent damping as a transient energy bound:** Equivalent viscous linearization (matched at $A = 1$) underpredicts minimum rim-impact Arias intensity by $1.90$–$1.97\times$ across all six illustrative single-surface FPS scenarios. Use nonlinear time-history analysis with explicit Coulomb stick–slip behavior for final moat-clearance checks.
- **Use the linear capacity law for moat-clearance trade-offs:** In the low-friction regime ($\mu < 0.25$), $I_A^*(D) \approx (16\pi\mu_f/T_{\mathrm{iso}}) D$ (and Theorem 6's two-term formula) gives instant accuracy within $0.1$–$2\%$, showing that doubling $D$ or $\mu_f$ doubles the minimum Arias barrier directly.
- **Respect the FPS vs. EPP energy-floor contrast:** Unlike FPS ($\mathcal{E}^* \ge 4\mu > 0$), an undamped EPP oscillator has zero Arias infimum beyond yield (Appendix Theorem A.1)—a model contrast reflecting both restoring (recentering vs. zero post-yield stiffness) and dissipation (always-active Coulomb friction vs. yield-surface plasticity) laws; uncentered yielding systems require supplemental damping ($\zeta > 0$).

### Model Simplifications & Boundaries of Validity
- **Constant dry Coulomb friction:** Theorems assume constant $\mu_f$ independent of sliding velocity, bearing contact pressure, and frictional PTFE heating; real bearings exhibit breakaway-to-sliding friction variation and cyclic thermal softening that lower effective $\mu_f$ during prolonged shaking.
- **Small-angle dish linearization & rigid superstructure:** The model linearizes spherical restoring force ($\sin\theta \approx x_{\mathrm{phys}}/R$, valid for $D/R \le 0.17$ across the paper's benchmarks) and treats the superstructure as a rigid 1-DOF mass atop a single-concave FPS (multi-stage triple-FPS bearings introduce piecewise-changing $R$ and $\mu_f$).
- **Unidirectional horizontal shaking & unconstrained duration:** Vertical ground acceleration (which modulates normal force and instantaneous friction $\mu_f(g + a_v)$), bidirectional 2D circular friction coupling, and finite-duration earthquake envelopes are excluded; thus $I_A^*$ represents a rigorous lower-bound baseline against which 3D multi-component time-history models can be audited.

---

## 6. Notation & Physical Units

**Table 3.** Symbols, plain-English meanings, and consistent physical units (SI and US customary).

| Symbol | Plain-English Meaning | Physical Units |
| :--- | :--- | :--- |
| $C_2$ | Exact second-order weak-friction sandwich constant ($0.587834\dots$) | Dimensionless |
| $D$ | Target isolator horizontal displacement capacity / moat clearance | $\text{m}$ or $\text{mm}$ ($\text{in}$) |
| $E_0(\mu), E_K(\mu)$ | Minimum dimensionless $L^2$ energy for 0-reversal and $K$-reversal branches | Dimensionless |
| $\mathcal{E}^*(\mu), \mathcal{E}_{\mathrm{DH}}$ | Exact dimensionless minimum Arias energy and Den Hartog value ($8\mu/\pi$) | Dimensionless |
| $I_A^*, I_{A,0}, I_{A,\mathrm{DH}}$ | Exact minimum, monotonic 0-reversal, and Den Hartog Arias intensities | $\text{m/s}$ ($\text{in/s}$) |
| $K, K^*$ | Number of velocity reversals and optimal reversal count | Dimensionless |
| $R$ | Effective radius of curvature of the spherical FPS sliding dish | $\text{m}$ ($\text{in}$ or $\text{ft}$) |
| $T_{\mathrm{iso}}$ | Pendulum natural isolation period ($2\pi\sqrt{R/g}$) | $\text{s}$ |
| $a_1^*$ | Dimensionless first-reversal amplitude ($a_1^* D$ in physical units; $> \mu_f R$ for $K^* \ge 1$) | Dimensionless |
| $a_g(t)$ | Horizontal ground acceleration time history | $\text{m/s}^2$ ($g$) |
| $g$ | Gravitational acceleration ($9.81\text{ m/s}^2$, $32.2\text{ ft/s}^2$) | $\text{m/s}^2$ ($\text{ft/s}^2$) |
| $u(\tau)$ | Normalized ground acceleration ($-a_g/(\omega_0^2 D)$) | Dimensionless |
| $x(\tau), x_{\mathrm{phys}}(t)$ | Normalized ($x_{\mathrm{phys}}/D$) and physical horizontal isolator displacement | Dimless, $\text{m}$ ($\text{in}$) |
| $\zeta_{\mathrm{eq}}$ | Den Hartog steady-state equivalent viscous damping ratio ($2\mu/\pi$) | Dimensionless |
| $\mu, \mu_c, \mu_K$ | Dimensionless friction $\mu_f R/D$, monotonicity cutoff ($0.37315$), and $K$-th threshold | Dimensionless |
| $\mu_f$ | Dry Coulomb sliding friction coefficient of the isolator interface | Dimensionless |
| $\omega_0$ | Pendulum circular frequency ($\sqrt{g/R} = 2\pi/T_{\mathrm{iso}}$) | $\text{rad/s}$ |

> **Companion Reference.** For full proofs (Theorems 1–6, Proposition 1, Lemma 1, Appendix Theorem A.1), 41 selected public Lean 4 theorems (`FrictionIsolator/`: 118 public + 17 private decls, 0 `sorry`), 65-digit `mpmath.iv` branch-coexistence certificates (`code/certify_coexistence.py`, `code/certified_coexistence.json`), and RK4 verification (`code/verify_isolator.py`), consult `paper.pdf` in this directory.
