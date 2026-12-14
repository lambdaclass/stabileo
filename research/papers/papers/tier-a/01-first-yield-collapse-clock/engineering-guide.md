# Engineering Guide: First Yield Sets the Gravity Collapse Clock — $P$–$\Delta$ Stability and the Hardening Cliff

**Authors:** Federico Carrone¹˒², Bautista Chesta¹˒², and Diego Kingston¹˒²  
**Affiliations:** ¹Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina; ²Stabileo  
**Document Type:** Engineering Practice Companion — Plain-Language Guide to the Research Paper

---

## 1. Practical Applications

> **Practical Applications.** Structural seismic codes routinely assume that once a building frame yields, its post-yield ductility provides a wide safety margin before gravity loads overturn it. Under sustained gravity forces acting through lateral sway, engineers normally treat mild gravity softening as manageable up to code stability limits and count the area under a static pushover curve as a reserve against collapse. This research shows that whenever post-yield strain hardening is weaker than gravity destabilization, that reserve disappears on the long-duration random-shaking clock: first yield alone sets the exponential timescale of collapse. Once a yielding excursion leaves permanent plastic drift, gravity tilts the building's resting position toward the damaged side, shrinking the elastic margin needed for the next forward push while widening the margin needed to push it back. Successive modest shaking bursts then ratchet the frame steadily toward instability without ever needing a single extreme push. For practicing structural engineers, the design lesson is sharp: do not rely on flat-topped or softening ductility to buy long-term gravity-collapse safety. True exponential protection beyond first yield returns abruptly only when post-yield hardening strictly exceeds the story gravity stability ratio, keeping the frame's net post-yield slope positive.

---

## 2. Affected Code Provisions & Practice Impact

**Table 1.** Current seismic $P$–$\Delta$ practice assumptions versus exact results proved in the companion paper.

| Current Code / Practice Assumption | What the Paper Proves | Quantitative Gap / Risk | Engineering Takeaway |
| :--- | :--- | :--- | :--- |
| ASCE/SEI 7-22 §12.8.7 & EN 1998-1 §4.4.2.2: permit $P$–$\Delta$ stability ratio $\theta$ up to $0.20$–$0.25$ (amplified above $0.10$) even when hardening $\alpha < \theta$. | Whenever $\alpha < \theta$, mean times to first yield, runaway-basin entry, and static collapse share the exact small-noise exponential rate $S_{\mathrm{yield}} = c(1 - \theta) F_y q_y$ (Theorem 2). | At $\theta = 0.20, \alpha = 0$, static pushover overstates the collapse action barrier by **$5.0\times$** ($S_{\mathrm{cons}} = 5 S_{\mathrm{yield}}$); post-yield area adds zero exponential protection. | Treat $\alpha = \theta$ as a hard stability boundary. Do not assume code-permitted $\theta = 0.15$–$0.25$ is safe without positive net post-yield slope ($\alpha > \theta$). |
| FEMA P695 / static nonlinear pushover: counts monotonic post-yield area $V_{\mathrm{cons}}(q_{\mathrm{coll}}) - V_{\mathrm{el}}(q_y)$ as collapse energy reserve. | Every single deterministic trajectory from virgin rest needs action $\ge S_{\mathrm{cons}}$ (Prop. 1), yet multi-excursion plastic ratcheting bypasses this barrier under random excitation (Theorems 2 & 5). | At $\theta = 0.20, \alpha = 0$, $80\%$ of monotonic pushover work gives zero exponential rate gain—only an $O(1)$ overdamped factor $C_{\mathrm{od}}(4) = 89/9 \approx 9.89$ (Theorem 3). | For frames with negative post-yield slope ($\alpha < \theta$), static pushover energy exaggerates collapse safety; verify collapse via dynamic ratcheting history analysis. |
| Post-yield hardening treated as a smooth, gradual benefit as $\alpha$ increases toward and past $\theta$. | In the overdamped model to fixed ductility $q_{\mathrm{ult}} = q_y + p_{\mathrm{ult}}$, the collapse rate jumps discontinuously at $\alpha = \theta^+$ by $+2 c(1 - \theta) F_y p_{\mathrm{ult}}$ (Theorem 4). | Crossing $\alpha = \theta$ at $\theta = 0.20, p_{\mathrm{ult}} = 2 q_y$ multiplies the collapse barrier instantly by **$5.0\times$** (from $S_{\mathrm{yield}}$ to $5 S_{\mathrm{yield}}$); at $\alpha = \theta$, time grows only as $\varepsilon^{-2}$. | Modest stiffening or backup gravity-frame hardening pushing $\alpha$ strictly above $\theta$ unlocks massive collapse resistance—a true "ductility cliff." |
| Single-event design-point reliability (FORM / TELM) and assumption that colored seismic shaking restores post-yield protection. | Overdamped first-yield collapse clock persists for every finite correlation time $t_c > 0$ (Theorem 5); multi-story frames keep strict single-path separation (Prop. 3) and weakest-story localization (Prop. 4). | Colored noise raises $S_{\mathrm{yield}}^{\mathrm{od}}(t_c)$ monotonically, yet still provides zero exponential reserve beyond first yield whenever $\alpha < \theta$. | Single-excursion design-point checks are systematically unconservative for softening $P$–$\Delta$ frames; protect the weakest virgin story first. |

---

## 3. How the Mechanism Works (Plain English)

Consider a ductile lateral-force-resisting story with elastic stiffness $k$, yield drift $q_y$ (yield shear $F_y = k q_y$), kinematic post-yield hardening ratio $\alpha$, and gravity stability ratio $\theta = P/(k h)$, where $P$ is the supported gravity load and $h$ is story height. Before yielding, gravity reduces the effective elastic stiffness from $k$ to $(1 - \theta) k$. After yielding, the net tangent stiffness becomes $(\alpha - \theta) k$. Whenever $\alpha < \theta$, the net post-yield slope is negative, and the lateral restoring force drops to zero at the static collapse displacement $q_{\mathrm{coll}} = \frac{1 - \alpha}{\theta - \alpha} q_y$.

Why does a structure with a wide static collapse displacement $q_{\mathrm{coll}} = 5 q_y$ (at $\theta = 0.20, \alpha = 0$) collapse on the same exponential clock as first yield? Figure 1 shows the physical culprit: **asymmetric plastic memory**. Suppose a single rare shaking burst pushes the frame past $q_y$ and leaves a permanent plastic offset $p > 0$ upon unloading. Because gravity still pulls sideways on the leaning frame, it does **not** unload to $q = p$; it locks at a further tilted equilibrium $q_{\mathrm{eq}}(p) = \frac{1 - \alpha}{1 - \theta} p > p$. From this tilted rest state, the elastic margin remaining to yield again in the **forward** (collapse) direction shrinks to

$$\Delta q_+(p) = q_y \left(1 - \frac{p}{p_{\mathrm{coll}}}\right) < q_y,$$

while the elastic margin needed to yield **backward** and re-center the frame widens to $\Delta q_-(p) = q_y (1 + p/p_{\mathrm{coll}}) > q_y$, where $p_{\mathrm{coll}} = \frac{1 - \theta}{\theta - \alpha} q_y$. Because the quadratic elastic energy barrier scales with the square of the margin, the forward yield barrier drops as $B_+(p) = S_{\mathrm{yield}} (1 - p/p_{\mathrm{coll}})^2 < S_{\mathrm{yield}}$ while the reverse barrier rises as $B_-(p) = S_{\mathrm{yield}} (1 + p/p_{\mathrm{coll}})^2 > S_{\mathrm{yield}}$.

![Hysteretic P-Delta tilting and ratcheting collapse](figures/fig0a_mechanism_hysteresis_and_ratchet.png)

*Figure 1: **Hysteretic $P$–$\Delta$ tilting and ratcheting collapse ($\theta = 0.5, \alpha = 0, q_{\mathrm{coll}} = 2 q_y$).** (a) After yielding leaves plastic drift $p = 0.45 q_y$, gravity locks the unloaded frame at a tilted equilibrium $q_{\mathrm{eq}}(p)$, shrinking the forward elastic margin $\Delta q_+(p)$ below $q_y$ while widening the reverse margin $\Delta q_-(p)$; the shaded post-yield area adds zero exponential protection. (b) Sample dynamic response under random forcing: once first yield occurs ($\tau_{\mathrm{yield}} = 214.6$), four ratcheting steps carry the tilted equilibrium to runaway-basin entry ($\tau_{\mathrm{basin}} = 267.3$) and static collapse ($\tau_{\mathrm{coll}} = 273.8$).*

In plain terms, the frame becomes a one-way mechanical ratchet the instant it yields. Crossing the virgin barrier $S_{\mathrm{yield}}$ is the hard step; every subsequent forward step requires strictly less excitation energy than the first, while returning toward center is exponentially harder. Thus, although any **single** unbroken deterministic push from rest must pay the full monotonic pushover energy $S_{\mathrm{cons}} = \frac{1 - \alpha}{\theta - \alpha} S_{\mathrm{yield}}$ (Proposition 1), random shaking splits the climb into successive bursts separated by rest, paying only $S_{\mathrm{yield}}$ exponentially (Theorem 2). Post-yield travel adds only a modest $O(1)$ multiplier—in the overdamped limit (Theorem 3), mean collapse time is $C_{\mathrm{od}}(\lambda)\times$ the mean first-yield time, with exact values $C_{\mathrm{od}}(1) = 1 + 2 G \approx 2.83$, $C_{\mathrm{od}}(2) = 5$, and $C_{\mathrm{od}}(4) = 89/9 \approx 9.89$, where $\lambda = (1 - \theta)/(\theta - \alpha)$—and in lightly damped kinetic frames ($\delta_M \lesssim 10$), multi-slip inertial bursts cut this ratio by up to $27.7\%$ further at $\theta = 0.2$.

![The Ductility Cliff at alpha = theta](figures/fig4_ductility_cliff_and_nested_crossovers.png)

*Figure 2: **The Ductility Cliff at $\alpha = \theta$ (overdamped model, Theorem 4).** (a) Exponential collapse-rate barrier $\Lambda_{\mathrm{od}}(\alpha)$ to reach fixed ductility $q_{\mathrm{ult}} = q_y + p_{\mathrm{ult}}$ ($\theta = 0.2, p_{\mathrm{ult}} = 2 q_y$). Below $\alpha = \theta$, the rate stays flat at $S_{\mathrm{yield}}$; the instant post-yield hardening exceeds gravity softening ($\alpha > \theta$), plastic slip tilts the frame **back** toward center, causing an abrupt first-order jump $\Delta\Lambda = +2 c(1 - \theta) F_y p_{\mathrm{ult}}$ ($+3.20$ in unit parameters). (b)–(c) Narrow scaling windows resolving the transition around $\alpha = \theta$.*

Flipping the sign of $(\alpha - \theta)$ reverses the physics completely (Figure 2). Once post-yield hardening strictly exceeds the gravity stability index ($\alpha > \theta$), unloading from a plastic slip tilts the elastic well **against** further outward motion, so every additional increment of drift must climb a higher barrier. In the overdamped model (Theorem 4), the exponential barrier to reach a target ductility $q_{\mathrm{ult}} = q_y + p_{\mathrm{ult}}$ jumps **discontinuously** upward at $\alpha = \theta^+$ by $+2 c(1 - \theta) F_y p_{\mathrm{ult}}$, restoring the full monotonic conservative energy protection $2 c V_{\mathrm{cons}}(q_{\mathrm{ult}})$.

---

## 4. Worked Real-Unit Structural Example

Consider a single-story (or first-mode equivalent) steel moment frame supporting gravity roof weight $W = 3{,}924\text{ kN}$ ($882\text{ kips}$, seismic mass $m = 400\text{ t}$) at story height $h = 4.0\text{ m}$ ($13.1\text{ ft}$). The frame has elastic lateral stiffness $k = 4{,}905\text{ kN/m}$ ($28.0\text{ kips/in}$), yield displacement $q_y = 40\text{ mm}$ ($1.57\text{ in}$, $1.0\%$ drift), nominal yield shear $F_y = k q_y = 196.2\text{ kN}$ ($44.1\text{ kips}$, $5.0\%$ of $W$), and $\zeta = 5\%$ viscous damping based on effective virgin stiffness.

**Step 1 — Gravity stability index and virgin elastic barrier.** The gravity geometric stiffness is $P/h = 3{,}924/4.0 = 981\text{ kN/m}$, yielding a $P$–$\Delta$ stability coefficient of $\theta = P/(k h) = 981/4{,}905 = 0.200$—right at EN 1998-1 §4.4.2.2's amplification ceiling ($\theta \le 0.20$) and within ASCE/SEI 7-22 §12.8.7's limit ($\theta_{\max} \le 0.25$). The effective virgin stiffness is $(1 - \theta) k = 3{,}924\text{ kN/m}$, giving effective period $T_{\mathrm{eff}} = (2\pi)/\sqrt{(1 - \theta) k/m} = 2.006\text{ s}$, net yield shear $(1 - \theta) F_y = 156.96\text{ kN}$ ($35.3\text{ kips}$), viscous damping $c = 2\zeta\sqrt{(1 - \theta) k m} = 125.28\text{ kN}\cdot\text{s/m}$, stored elastic yield energy $V_{\mathrm{el}}(q_y) = \tfrac{1}{2}(1 - \theta) k q_y^2 = 3.139\text{ kJ}$, and first-yield action barrier $S_{\mathrm{yield}} = 2 c V_{\mathrm{el}}(q_y) = c(1 - \theta) F_y q_y = 786.6\text{ kN}^2\cdot\text{s}$.

**Step 2 — Contrast three post-yield hardening designs.** Table 2 compares Case A (elastic–perfectly plastic, $\alpha = 0$), Case B (mild strain hardening, $\alpha = 0.05 < \theta$), and Case C (supercritical hardening, $\alpha = 0.25 > \theta$, evaluated to fixed ductility $q_{\mathrm{ult}} = 3 q_y = 120\text{ mm}$, $p_{\mathrm{ult}} = 80\text{ mm}$, $3.0\%$ drift). In Case A, if one shaking pulse leaves residual plastic drift $p = 40\text{ mm}$ ($25\%$ of $p_{\mathrm{coll}} = 160\text{ mm}$), the locked equilibrium shifts to $q_{\mathrm{eq}} = (1/0.80)(40) = 50\text{ mm}$ ($1.25\%$ drift); the forward elastic margin shrinks from $40\text{ mm}$ to $\Delta q_+ = 30\text{ mm}$, slashing the forward yield barrier by **$43.8\%$** ($B_+ = 0.5625 S_{\mathrm{yield}}$), while the reverse margin widens to $\Delta q_- = 50\text{ mm}$ ($B_- = 1.5625 S_{\mathrm{yield}}$).

**Table 2.** Worked 400 t ($882\text{ kip}$) steel frame ($\theta = 0.20, q_y = 40\text{ mm}, S_{\mathrm{yield}} = 786.6\text{ kN}^2\cdot\text{s}$): standard static-pushover view versus exact stochastic collapse-clock theorems.

| Design Case | Static Collapse $q_{\mathrm{coll}}$ (Drift) | Static Barrier $S_{\mathrm{cons}}/S_{\mathrm{yield}}$ | True Stochastic Rate $\Lambda/S_{\mathrm{yield}}$ | Overdamped Post-Yield Factor |
| :--- | :---: | :---: | :---: | :---: |
| **Case A:** $\alpha = 0.00 < \theta$ (EPP) | $200.0\text{ mm}$ ($5.00\%$) | $5.00\times$ ($15.70\text{ kJ}$) | **$1.00\times$** (Thm. 2: $786.6$) | $C_{\mathrm{od}}(4) = 9.89\times$ (Thm. 3) |
| **Case B:** $\alpha = 0.05 < \theta$ (mild) | $253.3\text{ mm}$ ($6.33\%$) | $6.33\times$ ($19.88\text{ kJ}$) | **$1.00\times$** (Thm. 2: $786.6$) | $C_{\mathrm{od}}(5.33) = 13.42\times$ (Thm. 3) |
| **Case C:** $\alpha = 0.25 > \theta$ ($q_{\mathrm{ult}} = 120\text{ mm}$) | No static saddle | $5.25\times$ ($16.48\text{ kJ}$) | **$5.25\times$** (Thm. 4, OD: $4{,}130$) | Cliff jump $+4.00 S_{\mathrm{yield}}$ at $\alpha = \theta^+$ |

**Engineering contrast:** Standard static pushover credits Case B ($\alpha = 0.05$) with a $6.33\times$ energy reserve ($6.33\%$ collapse drift) over first yield. Yet Theorem 2 proves that because $\alpha < \theta$, neither Case A nor Case B gains **any** exponential protection beyond $S_{\mathrm{yield}}$—post-yield ductility contributes only an $O(1)$ multiplier ($9.89\times$ and $13.42\times$ overdamped). Crossing $\theta = 0.20$ (Case C, $\alpha = 0.25$) drives the overdamped barrier abruptly across the Ductility Cliff from $1.00 S_{\mathrm{yield}}$ to $5.00 S_{\mathrm{yield}}$ at $\alpha = \theta^+$ and $5.25 S_{\mathrm{yield}}$ ($4{,}130\text{ kN}^2\cdot\text{s}$) at $\alpha = 0.25$.

---

## 5. Actionable Engineering Checklist & Model Limitations

### What Engineers Can Act On Today
- **Audit $\alpha$ versus $\theta$ at every story:** Compare actual post-yield stiffness ratio $\alpha$ (beam hardening plus continuous gravity-column backup stiffness) directly against $\theta = P/(k h)$; flag every story with $\alpha < \theta$ as **ratchet-vulnerable**.
- **Do not rely on pushover area when $\alpha < \theta$:** In frames operating at $0.10 < \theta \le 0.25$ with flat or softening post-yield response, anchor long-duration collapse reliability to first-yield capacity rather than static collapse drift.
- **Leverage continuous gravity framing to ensure $\alpha > \theta$:** Stiffening the frame so $\theta$ falls below realistic $2$–$5\%$ steel hardening—or adding continuous gravity backup columns—crosses $\alpha = \theta$ and restores exponential ductility protection.
- **Inspect residual drift immediately after moderate events:** Residual plastic drift of just $25\%$ of $p_{\mathrm{coll}}$ cuts the forward elastic barrier by $44\%$, making aftershock ratcheting exponentially more probable toward the leaning side.
- **Protect the weakest virgin story in multi-story frames:** Proposition 4 proves first yield localizes with probability $\to 1$ at the unique story minimizing the virgin barrier $S_{y,i^*}$ while other stories retain full elastic barriers.

### Model Simplifications & Boundaries of Validity
- **Bilinear non-degrading plasticity:** Theorems assume rate-independent bilinear kinematic hardening without cyclic strength/stiffness deterioration, pinching, or fracture; real cyclic degradation lowers effective $\alpha$ further mid-event.
- **SDOF vs. MDOF proof boundary:** Theorem 2 is proved for 1-DOF oscillators; for $N$-story frames, Propositions 3–4 prove strict single-path separation, virgin localization, and the collapse lower bound, while the general multi-story stochastic collapse **upper** bound remains open (Remark 5.2).
- **Overdamped vs. kinetic proof boundary:** The universal prefactor $C_{\mathrm{od}}(\lambda)$ (Theorem 3), Ductility Cliff (Theorem 4), and colored Ornstein–Uhlenbeck clock (Theorem 5) are proved in the physical overdamped ($m = 0$) model; extending the cliff and underdamped colored-noise upper bound to kinetic ($m > 0$) systems remains open (Conjecture 1, Open Problems 1–4).
- **Small-noise & planar scope:** Results govern weak stationary additive noise ($\varepsilon \downarrow 0$) in 2D planar frames without vertical shaking, 3D torsion, or soil–structure interaction.

---

## 6. Notation & Physical Units

**Table 3.** Symbols, plain-English meanings, and consistent physical units (SI and US customary).

| Symbol | Plain-English Meaning | Physical Units |
| :--- | :--- | :--- |
| $B_\pm(p)$ | Elastic action barrier to forward ($+$) or reverse ($-$) yield from plastic offset $p$ | $\text{kN}^2\cdot\text{s}$ ($\text{kip}^2\cdot\text{s}$) |
| $C_{\mathrm{od}}(\lambda)$ | Universal overdamped mean collapse-to-yield time ratio (Theorem 3) | Dimensionless |
| $F_y, P$ | Nominal story lateral yield shear ($k q_y$) and supported gravity load | $\text{kN}$ ($\text{kips}$) |
| $S_{\mathrm{cons}}, S_{\mathrm{yield}}$ | Conservative pushover saddle barrier ($2 c V_{\mathrm{cons}}(q_{\mathrm{coll}})$) and first-yield barrier ($c(1 - \theta) F_y q_y$) | $\text{kN}^2\cdot\text{s}$ ($\text{kip}^2\cdot\text{s}$) |
| $V_{\mathrm{el}}, V_{\mathrm{cons}}$ | Elastic yield strain energy and monotonic conservative potential energy | $\text{kJ}$ ($\text{kip}\cdot\text{ft}$) |
| $c, k$ | Viscous damping coefficient and virgin elastic lateral story stiffness | $\text{kN}\cdot\text{s/m}$, $\text{kN/m}$ |
| $h, m$ | Story height and seismic floor mass ($W/g$) | $\text{m}$ ($\text{ft}$), $\text{t}$ ($\text{kips}/g$) |
| $p, p_{\mathrm{coll}}, p_{\mathrm{ult}}$ | Plastic drift, collapse plastic offset $\lambda q_y$, and fixed ultimate plastic target | $\text{mm}$ or $\text{m}$ ($\text{in}$) |
| $q, q_y, q_{\mathrm{coll}}$ | Total drift, yield drift, and static collapse drift $\frac{1 - \alpha}{\theta - \alpha} q_y$ | $\text{mm}$ or $\text{m}$ ($\text{in}$) |
| $q_{\mathrm{eq}}(p)$ | Gravity-tilted unloaded equilibrium displacement $\frac{1 - \alpha}{1 - \theta} p$ | $\text{mm}$ or $\text{m}$ ($\text{in}$) |
| $t_c$ | Ornstein–Uhlenbeck colored-noise correlation time | $\text{s}$ |
| $\alpha$ | Kinematic post-yield hardening ratio (post-yield / elastic stiffness) | Dimensionless |
| $\Delta q_\pm(p)$ | Remaining forward ($+$) and reverse ($-$) elastic drift margin from $q_{\mathrm{eq}}(p)$ | $\text{mm}$ or $\text{m}$ ($\text{in}$) |
| $\varepsilon, \zeta$ | Additive random force noise intensity and effective virgin viscous damping ratio | $\text{kN}^2\cdot\text{s}$, dimless |
| $\theta, \lambda$ | Gravity $P$–$\Delta$ ratio $P/(k h)$ and collapse offset ratio $(1 - \theta)/(\theta - \alpha)$ | Dimensionless |
| $\tau_{\mathrm{yield}}, \tau_{\mathrm{coll}}$ | Random first-passage times to first yield and static collapse | $\text{s}$ |

> **Companion Reference.** For complete mathematical proofs (Propositions 1–4, Theorems 1–5, Appendices A.1–A.11), numerical convergence audits (`supplement.pdf`), and reproducible Python verification scripts (`code/verify_flagship_a.py`, `code/verify_ou_extension.py`), consult the companion research paper `paper.pdf` in this directory.
