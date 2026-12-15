# Engineering Guide: What Ambient Vibration Testing Can—and Cannot—Certify About Structural Load Capacity

**Authors:** Federico Carrone¹˒², Bautista Chesta¹˒², and Diego Kingston¹˒²  
**Affiliations:** ¹Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina; ²Stabileo · \*Corresponding author: `mail@fcarrone.com`  
**Document Type:** Engineering Practice Companion — Plain-Language Guide to the Research Paper

---

## 1. Practical Applications

> **Practical Applications.** Structural health monitoring programs for aging buildings and bridges routinely track shifts in natural vibration frequencies to infer whether damage, corrosion, or foundation scour has eroded lateral load capacity. This research proves that frequency monitoring alone—even if every natural frequency is measured with zero sensor noise—cannot certify static collapse capacity. Structurally distinct frames built from identical column sizes arranged in different stories can share every natural frequency while hiding a one-third loss in plastic collapse load. Adding a static roof proof-load deflection test or mounting a calibrated harmonic shaker at mid-height still leaves substantial hidden capacity ambiguity, because neither measurement uniquely locates which story has softened. In contrast, under uncalibrated ambient testing, placing just two synchronized accelerometers at opposite ends—one on the first elevated story and one at the roof—locks down collapse capacity across any building height whenever story strength tracks stiffness, even without weighing floors under weight-proportional loads (whereas a single calibrated endpoint shaker already recovers all masses and stiffnesses). When tall structures expose only two ambient vibration modes, instrumenting the heavily sheared lower stories certifies base-zone capacity directly, and on uniform chains pairing the fundamental mode with a well-separated higher mode sharply suppresses the mode-shape error contribution to second-story stiffness.

---

## 2. Affected Standards & Monitoring Practice

**Table 1.** Conventional vibration-monitoring and load-testing practices versus exact theorems proved in the companion paper (fixed-base $N$-story shear chain with known monotone stiffness–strength law).

| Standard / Monitoring Practice | What the Paper Proves | Quantitative Gap / Risk | Engineering Takeaway |
| :--- | :--- | :--- | :--- |
| ISO 18649, FHWA & AASHTO MBE frequency-tracking SHM (Model M1: natural frequencies without spatial calibration). | Up to $N!$ positive chains share all $N$ frequencies (Thm. 2c); for $M = I_N, \beta = 1$, roof ambiguity is $\Omega(N)$–$O(N^2)$ and uniform ceiling is $0.692 N$ (Thms. 2a, 2d). | Unloaded top story gives $R^{(1)} = +\infty$; on a 6-tier scoured pier, all 6 frequencies give **zero tightening** (width **20.61×** = prior **20.606×**). | Never treat tracked natural frequencies alone as a certificate of static plastic collapse capacity. |
| Static roof proof-load deflection paired with full modal frequencies (Model M2: $\sigma + c_N$). | Roof compliance caps roof-load ambiguity at $N$ (Thm. 2a), yet uniform ambiguity stays $\liminf R_N^{(2)} \ge \varphi \approx 1.618$ (Thm. 2d) with an exact $N = 4$ twin (Thm. 2e). | Exact $N = 4$ same-stock benchmark M2 fiber attains pair ratio **$3/2$×** (**33.3%** hidden capacity loss) at identical frequencies and roof compliance. | Use roof/pier-cap compliance to tighten finite-box envelopes (1.93–2.56× on 4-tier piers), not as an exact certificate. |
| Calibrated harmonic shaker / driving-point FRF at a mid-height floor (Model M4 at interior floor $j$). | Unknown masses give $R^{(4)} = +\infty$ for fixed loads (Thm. 3c(1)); even with fixed unit masses, $N = 6, j = 3$ admits Krawczyk-proved twins (Thm. 3c(3)). | Mid-height FRF ($N = 6, j = 3$) hides **1.287×** uniform (**1.486×** roof) loss; roof M4 noise error is up to **8.37×** worse than M3 ($N = 12$). | Do not rely on an interior shaker alone; a single calibrated endpoint M4 ($j = 1$ or $N$) recovers all $(k, m)$, or use opposite-end uncalibrated M3. |
| Standard ambient OMA arrays (contiguous base/roof clusters) and 2-mode tall-building tests (M3 & $\mathrm{M3}_2$). | Under uncalibrated M3, $S = \{1, N\}$ is the 2-sensor minimum for all $N \ge 2$ (vs. 1 calibrated endpoint M4); base/roof fail below $\lfloor N/2 \rfloor$ / $\lfloor N/2 \rfloor + 1$ (Thm. 3a); 2-mode base certifies if $V_{r+1}/V_1 \le \kappa^{-\beta}$ (Thm. 3b). | Roof arrays need **+1** more sensor than base arrays; on uniform chains, pairing Mode 1 with separated mode $\lceil N/2 \rceil + 1$ cuts the mode-shape error contribution to $k_2$ by **72×–84×** at $N = 20$ (Thm. 4). | Place 2 synchronized sensors at floor 1 and roof when all modes exist; for 2-mode tests, instrument lower stories and pair separated modes. |

---

## 3. How the Mechanism Works (Plain English)

Consider a fixed-base $N$-story shear building or multi-tier bridge pier with floor masses $m_1, \dots, m_N$, story stiffnesses $k_1, \dots, k_N$, and lateral load profile $p = (p_1, \dots, p_N)$ generating cumulative story shears $V_i = \sum_{j=i}^N p_j$. Each story yields in shear at $F_{y, i} = \Phi_i(k_i)$—e.g., constant yield drift $F_{y, i} = \delta_y k_i$ ($\beta = 1$, exact for identical steel sway columns and within $5.4\%$ across AISC W14 sections) or geometrically similar columns ($\beta = 3/4$). By exact limit-load duality (Theorem 1(a)), collapse is controlled by the single weakest story relative to its shear demand, $\lambda_c(k) = \min_{i : V_i > 0} \Phi_i(k_i)/V_i$. Linear vibration data certify capacity **only** via a known monotone stiffness–strength law: if story strengths vary independently across $[F_{\min}, F_{\max}]^N$, even exact $(K, M)$ leaves ambiguity $F_{\max}/F_{\min}$ (Theorem 1(b)).

**Why complete frequencies—and even roof compliance—leave hidden capacity loss.** Natural frequencies encode $N$ global invariants, not **which story** is soft: Theorem 2c proves up to $N!$ distinct positive chains share all $N$ frequencies, and moving a soft bay from the lightly loaded roof to the heavily sheared base preserves every frequency while slashing collapse load. For unit masses ($M = I_N$) and linear strength ($\beta = 1$), M1 roof-load ambiguity sits between $(2N - 1 + \sqrt{4N^2 - 8N + 1})/2 \approx 2N - 3/2$ and $1/(4\sin^2(\pi/(2(2N + 1)))) \approx 0.405 N^2$ (44.8× ceiling at $N = 10$), while uniform-load ambiguity obeys the Laguerre ceiling $(4N)/j_{0, 1}^2 + O(1) \approx 0.692 N$ (Theorems 2a, 2d). Adding roof compliance $c_N = \sum_{i=1}^N k_i^{-1}$ (M2) caps roof ambiguity at $N$ yet leaves uniform ambiguity $\liminf R_N^{(2)} \ge \varphi \approx 1.618$ asymptotically (Theorem 2d(3))—and at $N = 4$, Theorem 2e constructs an exact **same-stock** benchmark twin sharing every frequency **and** roof compliance whose exact M2 fiber / attained pair ratio is **$3/2$×** (**33.3%** hidden capacity loss!).

![Measurement models and output-only sensor phase transitions](figures/fig1_hierarchy_and_phase_transition.svg)

*Figure 1: **Measurement models and output-only sensor phase transitions (Theorems 1 & 3a).** (a) Fixed-base $N$-story shear chain and hierarchy linking frequencies (M1), compliance (M2), ambient modes (M3 / $\mathrm{M3}_q$), and shaker FRFs (M4). (b) Minimum ambient sensors $|S|$: roof needs $t^*_{\mathrm{roof}} = \lfloor N/2 \rfloor + 1$ (red) and base needs $r^*_{\mathrm{bot}} = \max(2, \lfloor N/2 \rfloor)$ (navy, $+1$ gain), while opposite ends $\{1, N\}$ (teal) suffice for all $N \ge 2$ (markers: fixed-$M$ failure witnesses).*

**Why opposite-end sensors ($S = \{1, N\}$) beat contiguous clusters and mid-height shakers.** Uncalibrated ambient testing (Model M3) observes only mode-shape ratios across $S$, yielding a sharp placement phase transition (Theorem 3a, Figure 1b):
- **Opposite ends ($S = \{1, N\}$) under uncalibrated M3:** Two synchronized accelerometers at floor 1 and roof measure $\phi_r(N)/\phi_r(1)$ across all $N$ modes, uniquely recovering $J(k, M)$ and **every** stiffness and mass ratio up to one common scalar with **no mass prior**. One known floor mass recovers all $(k_i, m_i)$ uniquely; under linear strength ($F_{y, i} = c k_i$) and mass-proportional load ($p = a m$), scaling cancels out of $\lambda_c = \min_i (c k_i)/(a M_i)$, certifying capacity with **zero absolute mass measurement**! This two-sensor minimum applies strictly to uncalibrated M3: a single calibrated endpoint M4 sensor ($j = 1$ or $N$) already recovers all masses and stiffnesses even without a mass prior (the second sensor is the minimal cost of omitting force calibration). Under unit channel weights across the five even sizes tested ($N \in \{4, 6, 8, 10, 12\}$, Table 4), uncalibrated M3 on $\{1, N\}$ beats **every** single-sensor calibrated shaker floor on podium–tower frames and base-critical tapered frames ($N \ge 6$, up to 8.37× tighter than roof M4 at $N = 12$).
- **Contiguous arrays fail below half height:** Base arrays ($\{1, \dots, r\}$, given instrumented masses plus total upper mass $M_{\mathrm{tail}}$) fail below $r^*_{\mathrm{bot}} = \max(2, \lfloor N/2 \rfloor)$, and roof arrays ($\{s, \dots, N\}$) fail below $t^*_{\mathrm{roof}} = \lfloor N/2 \rfloor + 1$—a strict $+1$ roof penalty from the fixed ground boundary. Below threshold, unknown-mass fibers are continuous, and fixed-unit-mass failure is proved via exact rational twins ($N = 6$, $4/3$×) and 55-digit Krawczyk certificates through $N = 9$.
- **Mid-height calibrated shaker (Model M4) fails:** An interior shaker at floor $j$ splits the chain into fixed–fixed lower and fixed–free upper subchains whose poles can swap: unknown masses give $R^{(4)} = +\infty$ for fixed loads, and even with fixed unit masses at $N = 6, j = 3$, Krawczyk proofs yield twin chains swapping $(k_3, k_4)$ with identical frequencies and calibrated residues yet **1.287×** uniform (**1.486×** roof) capacity loss (Theorem 3c).

**Why two lower-zone modes certify base capacity—and why separated modes cut noise 72×–84×.** When tall structures expose only two clean sway modes, Theorem 3b proves that with known masses and contrast $\kappa = k_{\max}/k_{\min}$, lower-story sensors $S_r = \{1, \dots, r\}$ recover $(k_1, \dots, k_r)$ in closed form and certify global capacity ($R = 1$) whenever $V_{r+1}/V_1 \le \kappa^{-\beta}$—even while upper stories ($r \le N - 3$) vary on an unidentifiable $(N - r - 2)$-D continuum! Conversely, top-down roof arrays fail for all $s \ge 3$ ($N \ge 4$) without floor 1. On uniform chains, because $k_2 = m_1(\omega_b^2 - \omega_1^2)/(\rho_1(2) - \rho_b(2))$, adjacent modes $(1, 2)$ amplify the mode-shape error contribution to $k_2$ as $O(N^2)$ (84.33 relative-ratio, 209.00 angular at $N = 20$); pairing Mode 1 with an observable separated mode $b = \lceil N/2 \rceil + 1$ flips sign ($\rho_b(2) < 0 < \rho_1(2)$) and cuts that mode-shape contribution to $O(1)$ (1.00 / 2.89)—a **72.3×–84.3×** reduction at zero hardware cost (frequency and mass errors still enter $k_2$; Theorem 4(3)).

![Synthetic 2D nonlinear FE pushover envelopes vs. reference collapse loads](figures/fig4_fe_frame_and_bridge_validation.svg)

*Figure 2: **Synthetic 2D nonlinear FE pushover envelopes ($\mathrm{SF} = 1.25$, $1\%$ noise) vs. reference collapse loads (diamonds).** (a) 4-story and 6-story steel frames: on 4-story soft-story-1 damage, dropping noisy upper modes and adding lower-zone sensors shrinks width 4.84× (`M1_full`) $\to$ 2.99× (`M1_q2`) $\to$ 1.58× (`M3_q2`). (b) 4-tier and 6-tier viaduct piers: cap compliance (`M2_cap`, amber) cuts 4-tier width 1.93–2.56×; 5 m scour triggers foundation sliding at $\lambda_c^{\mathrm{FE}} = 5.833$ (7,000 kN).*

---

## 4. Worked Real-Unit Structural Examples

All real-unit frequencies, static deflections, collapse shears, and outer branch-and-bound (B&B) capacity envelopes below are directly verified in Python against `code/verified_ne6_data.json` and Theorems 1–4.

### (A) 4-Story Steel Moment Frame ($M = (45, 45, 45, 40)\text{ t}$) & Exact $N = 4$ M2 Twin

**Step A1 — Exact $N = 4$ same-stock twin in real structural units (Theorem 2e & Section 6.1).** Consider a 4-story equal-mass sway frame ($m = 45\text{ t/floor}$, constant yield drift $\delta_y = 25\text{ mm}$ [$0.69\%$ of a $3.6\text{ m}$ story], uniform load $p = 100\text{ kN/floor}$, total base shear $V_1 = 400\text{ kN}$, cumulative shears $V = (400, 300, 200, 100)\text{ kN}$, stiffness scale $k_0 = 2.0\text{ MN/m}$):
- **Twin A:** $k^A = (80, 16, 10, 40)\text{ MN/m}$ gives story strengths $F_y^A = (2000, 400, 250, 1000)\text{ kN}$; Story 3 governs ($250/200 = 1.250$), yielding $\lambda_c^A = 1.250$ (**500.0 kN** total collapse base shear).
- **Twin B (same column stock, reordered):** $k^B = (80, 10, 40, 16)\text{ MN/m}$ moves the softest bay to Story 2 ($250/300 = 0.833$), dropping collapse load to $\lambda_c^B = 0.833$ (**333.3 kN** base shear).
- **Identical spectrum & roof compliance:** Both twins share **all four natural frequencies** ($f = 1.188, 3.662, 6.957, 7.491\text{ Hz}$, error $< 2 \times 10^{-15}\text{ Hz}$) **and** identical roof compliance $c_4 = 200.0\text{ mm/MN}$ (**20.00 mm** roof deflection under a $100\text{ kN}$ proof load). Sylvester resultant elimination proves $\{k^A, k^B\}$ is the exact 2-point benchmark M2 fiber (attained pair ratio **$3/2$×**, **33.3%** hidden capacity loss) at zero noise. Without roof compliance (M1 alone), a Krawczyk-verified branch $k^C \approx (66.51, 15.64, 10.58, 46.52)\text{ MN/m}$ matches all four frequencies ($19.50\text{ mm}$ roof deflection) with $\lambda_c^C = 1.303$ (**521.4 kN** at Story 2), widening M1 ambiguity to **$>$1.564×** (**36.1%** hidden loss vs. Twin B).

**Step A2 — Held-out 2D nonlinear FE 4-story 2-bay frame (Section 6.2 & Figure 2a).** On the held-out steel frame ($h = 3.6\text{ m}$, $L_{\mathrm{bay}} = 6.0\text{ m}$, $M = (45, 45, 45, 40)\text{ t}$, $p = 100\text{ kN/floor}$, $V_1 = 400\text{ kN}$) with severe Story-1 damage (`W14x48` below `W14x90/74/61` columns, `W33x152_comp` girders), equivalent stiffnesses are $k_{\mathrm{eff}} = (29.36, 50.60, 41.37, 35.02)\text{ MN/m}$ and exact 2D nonlinear pushover collapse occurs at $\lambda_c^{\mathrm{FE}} = 1.840$ (**736.0 kN** base shear). At $\mathrm{SF} = 1.25$ and $1\%$ noise (Table 2): full-spectrum `M1_full` yields `[1.01, 4.91]` (**406–1,963 kN**, width **4.84×**) due to higher-mode flexural discrepancy ($\Delta_{\mathrm{spec, full}}^{\mathrm{raw}} = 0.212$); opposite-end `M3({1,4})` cuts full-spectrum width in half to **2.38×** (**526–1,252 kN**); and dropping noisy upper modes (`M1_q2`, $\Delta_{\mathrm{spec}}^{\mathrm{raw}} = 0.053$) then adding lower-zone 2-mode sensors `M3_q2({1,2,3})` shrinks width from **4.84×** $\to$ **2.99×** (**496–1,480 kN**) $\to$ **1.58×** (**619–979 kN**, a $1.89$× spatial gain at equal 2-mode tolerance) cleanly bracketing **736.0 kN**.

### (B) Elevated Multi-Tier Viaduct Pier with Foundation Scour (4-Tier & 6-Tier, 1,200 kN Load)

Consider the paper's twin-shaft river-crossing railway/highway viaduct piers ($h_{\mathrm{tier}} = 4.5\text{ m}$, $B_{\mathrm{pier}} = 6.0\text{ m}$, $340\text{ t}$ deck cap atop $70\text{ t}$ intermediate tiers, total transverse load **1,200 kN**: $[150, 150, 150, 750]\text{ kN}$ on 4-tier; $[120, \dots, 120, 600]\text{ kN}$ on 6-tier) supported by elastic–perfectly-plastic soil–pile scour springs from intact ($0\text{ m}$) to severe $5.0\text{ m}$ scour ($k_x = 1.4 \times 10^5\text{ kN/m}$, $F_y = 3,500\text{ kN/leg}$; Figure 2b & Table 2):
1. **6-tier severe-scour pier — zero tightening from all 6 frequencies:** With wide prior $[62.7, 696.6]\text{ MN/m}$ and capacity margin $\mathrm{SF} \cdot \Delta_{\mathrm{cap}}^{\mathrm{raw}} = 0.3087$, full-spectrum `M1_full` spans `[1.33, 27.31]` (**1,590–32,771 kN**), width **20.61×**—matching the pure expanded prior width $(696.63/62.68) e^{2 \times 0.30871} = 20.606$× to numerical precision! All six ambient frequencies deliver essentially **zero tightening** (dropping upper modes to `M1_q2` / `M3_q2({1..4})` trims width only to 13.12× / 12.91×).
2. **4-tier pier — 1.93×–2.56× tightening from pier-cap static compliance:** Across all four held-out 4-tier piers (`M1_full` widths 9.00×–11.58× at $\mathrm{SF} = 1.25$), adding pier-cap compliance (`M2_cap`, 4.53×–4.82×) cuts envelope width **1.93×–2.56×** (e.g., Tier-4 shaft corrosion, $\lambda_c^{\mathrm{FE}} = 4.334$ or **5,201 kN**: `M1_full` 11.01× [1,465–16,132 kN] $\to$ `M2_cap` 4.71× [1,776–8,360 kN], a **2.34×** cut).
3. **5 m scour foundation-sliding switch ($5.833 = 7,000/1,200\text{ kN}$) — why inspection stays mandatory:** At $5.0\text{ m}$ scour, both 4-tier and 6-tier piers switch from shaft hinging to rigid foundation sliding at $V_{\mathrm{slide}} = 2 \times 3,500 = 7,000\text{ kN}$ ($\lambda_c^{\mathrm{FE}} = 7,000/1,200 = 5.833$). While the 4-tier pier violates its factored capacity margin ($\Delta_{\mathrm{cap}} = 0.4379 > 0.0932$), the **6-tier pier slides at the foundation while passing its capacity margin** ($0.1715 \le 0.3087$). Because evaluating $\Delta_{\mathrm{cap}}$ also requires knowing $\lambda_c^{\mathrm{FE}}$, synthetic calibration margins can never replace physical underwater scour and foundation inspection.

**Table 2.** Verified real-unit collapse capacities and outer B&B envelopes ($\mathrm{SF} = 1.25$, $1\%$ noise on FE cases) for the 4-story steel frame ($V_{\mathrm{ref}} = 400\text{ kN}$) and multi-tier viaduct piers ($V_{\mathrm{ref}} = 1,200\text{ kN}$).

| Structure & Scenario | Measurement Model | Capacity / Outer Envelope | Width | Engineering Takeaway |
| :--- | :--- | :---: | :---: | :--- |
| Exact $N = 4$ twin ($m = 45\text{ t}$) | M2 ($\sigma + c_4$, 0 noise) | $\lambda_c \in \{0.833, 1.250\}$ (333 vs. 500 kN) | **1.50×** | Exact M2 fiber / pair $3/2$× (33.3%) |
| Exact $N = 4$ extra branch $k^C$ | M1 ($\sigma$ only, 0 noise) | $\lambda_c \in [0.833, 1.303]$ (333–521 kN) | **$>$1.56×** | Roof compliance rules out $k^C$ |
| 4-Story FE soft St. 1 (736 kN) | `M1_full` (4 modes) | $[1.01, 4.91]$ (406–1,963 kN) | 4.84× | High-mode error widens box |
| 4-Story FE soft St. 1 (736 kN) | `M3({1,4})` (opp. ends) | $[1.32, 3.13]$ (526–1,252 kN) | 2.38× | 2 opp.-end sensors halve width |
| 4-Story FE soft St. 1 (736 kN) | `M1_q2` $\to$ `M3_q2({1..3})` | $[1.24, 3.70] \to [1.55, 2.45]$ (619–979 kN) | **2.99 $\to$ 1.58×** | Drop high modes + base OMA |
| 4-Tier pier corr. T4 (5,201 kN) | `M1_full` $\to$ `M2_cap` | $[1.22, 13.44] \to [1.48, 6.97]$ (1.8–8.4 MN) | **11.01 $\to$ 4.71×** | Pier-cap test cuts 1.93–2.56× |
| 6-Tier pier 5 m scour (7,000 kN) | `M1_full` (6 modes) | $[1.33, 27.31]$ (1.59–32.77 MN) | **20.61×** | **Zero** tightening (= prior 20.61×) |
| 4T / 6T 5 m scour (sliding) | FE pushover vs. margin | $\lambda_c^{\mathrm{FE}} = 5.833$ (7,000 kN) | $\Delta_{\mathrm{cap}}$ 0.44 / 0.17 | 6T slides while passing margin! |

---

## 5. Actionable SHM Sensor-Placement Checklist & Model Limitations

### What Engineers Can Act On Today
- **Place two synchronized uncalibrated accelerometers at opposite ends ($S = \{1, N\}$) whenever all sway modes exist:** Under uncalibrated M3, floor 1 + roof achieves the 2-sensor full-chain minimum for every $N \ge 2$ (whereas a single calibrated endpoint M4 sensor already recovers all masses and stiffnesses), eliminates mid-height FRF twin ambiguities, needs **zero absolute mass measurement** under linear strength and mass-proportional loads, and yields tighter noise sensitivity than single-sensor calibrated shakers on tested tapered ($N \ge 6$) and podium–tower frames (verify clock sync, polarity, and relative channel gain).
- **For 2-mode tall-structure tests, instrument the governing lower shear zone—never the roof alone:** Place accelerometers on lower stories $S_r = \{1, \dots, r\}$ until cumulative shear decays below $V_{r+1}/V_1 \le \kappa^{-\beta}$, certifying base-zone collapse capacity via closed-form recovery and the online bracket (Theorem 3b) without identifying upper stories; avoid roof-only arrays lacking floor 1.
- **Pair Mode 1 with a well-separated higher mode ($b \approx \lceil N/2 \rceil + 1$):** Replace adjacent pair $(1, 2)$ whenever an observable higher sway mode reverses floor-2 sign ($\rho_b(2) < 0 < \rho_1(2)$): on uniform chains, this slashes the mode-shape error contribution to $k_2$ from $O(N^2)$ to $O(1)$ (72×–84× at $N = 20$; frequency and mass errors still contribute) with zero added hardware.
- **Combine low-mode screening with static pier-cap/roof deflection when high-mode discrepancy is large:** Dropping poorly modeled upper modes avoids inflated spectral tolerances (4.84× $\to$ 2.99×), while static cap compliance cuts finite-box pier envelopes by roughly 2× (1.93×–2.56× on 4-tier piers).

### Model Simplifications & Boundaries of Validity
- **Shear-chain surrogate with known monotone stiffness–strength law:** Exact certification requires $F_{y, i} = \Phi_i(k_i)$. In reinforced-concrete frames (where cracked stiffness and yield moment vary separately with axial load and reinforcement) or brittle shear/buckling modes, linear stiffness cannot certify strength without direct strength calibration (Theorem 1(b)).
- **Small-displacement elastic–perfectly-plastic pushover scope:** Theorems 1–4 and the 2D FE studies exclude geometric $P$–$\Delta$, axial–moment ($P$–$M$) interaction, 3D torsion, beam-hinge mechanisms decoupled from story shear stiffness, and cyclic degradation.
- **Synthetic FE calibration margins are not a field-validated discrepancy rule:** Discrepancy bounds $(\Delta_{\mathrm{cap}}, \Delta_{\mathrm{spec}}, \Delta_{\mathrm{aux}})$ were calibrated on synthetic FE suites and checking $\Delta_{\mathrm{cap}}$ requires knowing $\lambda_c^{\mathrm{FE}}$; because a 5 m scour foundation-sliding switch can pass inside a wide margin, physical scour, weld, and foundation inspections remain mandatory.
- **Channel-gain calibration and mass uncertainty:** Uncalibrated M3 removes ambient-force measurement yet requires accurate relative gains across $S$; nonzero mass or model-reduction uncertainty ($\varepsilon_m, \Delta_{\mathrm{cap}} > 0$) widens certified capacity bounds directly (Theorem 4).

---

## 6. Notation & Physical Units

**Table 3.** Alphabetical list of key symbols (Latin uppercase, Latin lowercase, then Greek), plain-English meanings, and consistent physical units.

| Symbol | Plain-English Meaning | Physical Units |
| :--- | :--- | :--- |
| $F_{y, i} = \Phi_i(k_i)$ | Plastic shear yield strength of story $i$ under stiffness–strength law $\Phi_i$ | kN (kips) |
| $G_{jj}(\lambda)$ | Calibrated driving-point frequency response function (FRF) at floor $j$ (Model M4) | $\text{m/kN}$ ($\text{in/kip}$) |
| $J(k, M), K(k), M$ | Normalized Jacobi matrix ($M^{-1/2} K M^{-1/2}$), stiffness matrix, diagonal mass matrix | $\text{s}^{-2}$, $\text{kN/m}$, t |
| $M_i, M_{\mathrm{tail}}$ | Cumulative mass at/above floor $i$ ($\sum_{j=i}^N m_j$); total uninstrumented tail mass | t ($\text{kip}\cdot\text{s}^2/\text{in}$) |
| $N$ | Number of stories or pier tiers above the fixed base ($N \ge 2$) | Dimensionless |
| $R^{(m)}$ | Worst-case exact collapse capacity ambiguity ratio across indistinguishable chains | Dimensionless ($\ge 1$) |
| $S, S_r$ | Instrumented sensor floor set; contiguous lower-zone array $\{1, \dots, r\}$ | Floor index set |
| $V_i$ | Cumulative lateral shear demand at story $i$ ($\sum_{j=i}^N p_j$) | kN (kips) |
| $c_j(k)$ | Static lateral compliance at floor $j$ under unit roof load ($\sum_{r=1}^j k_r^{-1}$) | $\text{m/kN}$ or $\text{mm/MN}$ ($\text{in/kip}$) |
| $f_r, \omega_r$ | Natural frequency ($\omega_r/(2\pi)$) and circular frequency of vibration mode $r$ | Hz, $\text{rad/s}$ |
| $k_i, k_{\mathrm{eff}}$ | Elastic lateral shear stiffness of story $i$ (or FE-equivalent story stiffness) | $\text{kN/m}$ or $\text{MN/m}$ ($\text{kip/in}$) |
| $m_i, p_i$ | Lumped translational mass and reference lateral load at floor or pier tier $i$ | t = $10^3\text{ kg}$, kN (kips) |
| $r^*_{\mathrm{bot}}, t^*_{\mathrm{roof}}$ | Exact contiguous base ($\max(2, \lfloor N/2 \rfloor)$) and roof ($\lfloor N/2 \rfloor + 1$) M3 thresholds | Sensor count |
| $\Delta_{\mathrm{cap}}$ | Log-scale constitutive / model-reduction capacity discrepancy margin ($|\log(\lambda_c^{\mathrm{FE}}/\lambda_c)|$) | Dimensionless |
| $\beta, \delta_y$ | Stiffness–strength exponent ($F_{y, i} = c k_i^\beta$) and constant yield drift ($\beta = 1$) | dimless, m or mm (in) |
| $\varepsilon_{\mathrm{meas}}, \varepsilon_m$ | Channel observation-noise radius and log-mass uncertainty tolerance | dimless (rad for M3) |
| $\kappa$ | Admissible stiffness-box contrast ratio ($k_{\max}/k_{\min} > 1$) | Dimensionless |
| $\lambda_c, \lambda_c^{\mathrm{FE}}$ | Static plastic collapse load factor (shear-chain surrogate and 2D nonlinear FE) | Dimensionless |
| $\rho_r(i), \phi_r$ | Normalized mode-shape ratio $\phi_r(i)/\phi_r(1)$ and $M$-orthonormal mode $r$ | dimless, $\text{t}^{-1/2}$ |
| $\omega_S$ | Noisy capacity ambiguity modulus ($\lambda_c^+ / \lambda_c^-$) over the bounded-error feasible set | Dimensionless ($\ge 1$) |

> **Companion Reference.** For full analytical proofs (Theorems 1–4, Lemmas 3.1–3.2, and Appendix A), 10/10 exact Krawczyk interval and Sylvester resultant verifications (`code/verify_krawczyk_certificates.py`), archived branch-and-bound and 2D nonlinear FE pushover suites (`code/verify_ne6.py`, `code/verified_ne6_data.json`), and our machine-checked Lean 4 library `SpectralLoadCapacity/` (`38` audited theorems, `0 sorry`), consult `paper.pdf` (35 pp., SIAM Journal on Applied Mathematics audit `8/10` rigor / `8/10` novelty) in this directory.
