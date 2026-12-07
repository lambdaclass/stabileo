# Engineering Guide: Rare-Gap Buckling in Long Intermittently Supported Beams, Pipelines, and Rails

**Authors:** Federico Carrone¹˒², Bautista Chesta¹˒², and Diego Kingston¹˒²  
**Affiliations:** ¹Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina; ²Stabileo · \*Corresponding author: `mail@fcarrone.com`  
**Document Type:** Engineering Practice Companion — Plain-Language Guide to the Research Paper

---

## 1. Practical Applications

> **Practical Applications.** Long slender structural members—such as buried and subsea oil and gas pipelines crossing seabed scours, continuously welded railway tracks spanning pockets of washed-out ballast, and long steel girders or columns with intermittently damaged lateral braces—rarely enjoy uniform support along their full length. Conventional design guidelines typically evaluate buckling capacity using average brace spacing, continuous soil support, or at best the single visibly longest unsupported span treated as rigidly clamped at its ends. This research proves that all three shortcuts systematically misjudge real buckling risk. First, rare long washouts slash buckling capacity far below average-spacing estimates, and even the longest raw span ignores the rotational flexibility of its neighboring supports, causing clamped-span checks to overpredict critical axial loads substantially. Second, buckling does not always occur at the single visibly longest gap: a shorter gap flanked by closely neighboring washouts bends more easily at its ends and frequently buckles first, capturing almost the entire failure deformation while the longest span stays nearly straight. For practicing engineers, screening spans by compliance-adjusted effective length using only a short window of neighboring supports identifies the true governing bay and guides targeted strengthening.

---

## 2. Affected Code Provisions & Practice Impact

**Table 1.** Current uniform-support and longest-span design assumptions versus exact theorems proved in the companion paper.

| Current Code / Practice Assumption | What the Paper Proves | Quantitative Gap / Risk | Engineering Takeaway |
| :--- | :--- | :--- | :--- |
| AISC 360-22 App. 6 & EN 1993-1-1: uniform lateral bracing spaced at mean bay length $1/\lambda$ with rigid nodal brace points. | With $N$ random unsupported bays, rare washouts drive global buckling at $P_N \sim 4\pi^2 B\lambda^2/(\log N)^2$ (Theorems 2–3), not at average spacing. | On a 6.2 km ($N = 500$) subsea pipeline, avg.-spacing pinned Euler (6.32 MN) overpredicts median load (427 kN) by **14.8×** (59.2× clamped). | Never substitute average brace spacing when lateral restraints can fail or wash out randomly along a long member. |
| DNV-RP-F110 / continuous-Winkler seabed check ($P_{\mathrm{Winkler}} = 2\sqrt{B k}$) or clamped raw-longest-span check ($4\pi^2 B/G_{(1)}^2$). | Rotational end compliance $C_i^\pm$ shifts the centered effective-length Gumbel law up by $+2\log M_C(\lambda) > 0$ (Theorem 3), with floor $2 B C_{\min} = 2\ell_W$. | Continuous Winkler (16.0 MN) overpredicts by **37.5×**; naive clamped longest-gap check overpredicts median load by **+36.7%** and 5th-pct by **+25.7%**. | Include flanking rotational end compliance $B(C_i^- + C_i^+)$ when screening long free spans—even long pads retain $+2\ell_W$ end penetration. |
| AREMA CWR track-buckling & pipeline free-span inspections: prioritize the single visibly longest gap $j^*_N = \arg\max_i G_i$. | Global mode slope mass concentrates ($\to 1$) on $i^*_N = \arg\max_i L_i$ (Theorem 3), while $j^*_N$ misses the first mode at rate $p_{\mathrm{misid}} \in (0, 1)$ (Corollary 1). | In the soft-pad benchmark ($\alpha = 0.6$), naive inspection picks the wrong bay **12.75%** of the time asymptotically (**16.5%** in $N = 500$ FEM), leaving $j^*_N$ flat. | Rank bays by finite-member effective length $L_{i,N}^{\mathrm{fin}}$ via an $O(N)$ Riccati sweep (Proposition 2) rather than raw gap length $G_i$. |
| Support-pad length $a$ treated as secondary once a scour or washout gap exceeds several foundation wavelengths. | Compliance spread $C_{\max} - C_{\min}$ and misidentification rate $p_{\mathrm{misid}}$ decay exponentially as $O(e^{-2\beta a})$ with pad length $a$ (Theorem 1 & Proposition 1). | Increasing pad length from $\alpha = 0.6$ to $1.5$ cuts $B C_{\max}$ by **9.8×** and slashes $p_{\mathrm{misid}}$ nearly **5×** (12.75% to 2.66% at $\lambda/\beta = 0.4$). | Detail rock berms, clamps, and intact sleeper pads with $a \gtrsim 1.5\ell_W$ ($\alpha \gtrsim 1.5$) to stabilize end restraint and suppress site reversals. |

---

## 3. How the Mechanism Works (Plain English)

Consider a long clamped Euler–Bernoulli beam of bending rigidity $B = E I$ under axial compression $P$, resting on discrete bilateral Winkler support pads of uniform length $a$ and lateral stiffness $k$ separated by $N$ independent random unsupported bays $G_1, \dots, G_N$ of mean length $1/\lambda$ (Figure 1a). Two physical length scales govern the response: the characteristic Winkler foundation length $\ell_W := \beta^{-1} = (4 B/k)^{1/4}$, measuring bending penetration into a continuous support, and the dimensionless pad length $\alpha := \beta a = a/\ell_W$.

Each semi-infinite flanking half-member $S_i^\pm$ resists end deflection and rotation through a coupled $2 \times 2$ elastic compliance matrix $\mathbf{C}_i^\pm = \mathbf{K}(S_i^\pm)^{-1}$. Solving the exact $4 \times 4$ single-bay characteristic determinant (Theorem 2) exposes a sharp separation of scales: lateral translation compliance $C_{w V}^\pm$ enters the effective length only at $O(G_i^{-6})$ and cross-coupling $C_{w M}^\pm$ at $O(G_i^{-3})$, whereas the **zero-load, zero-shear rotational end compliance** $C_i^\pm := C_{\theta M}(S_i^\pm)$ enters at leading $O(1)$ order, extending every bay to its **compliance-adjusted effective length**:

$$L_i := G_i + B(C_i^- + C_i^+), \qquad 2\pi\sqrt{\frac{B}{P_N}} = \max_{1 \le i \le N} L_i + O_{\mathbb{P}}\!\left(\frac{(\log\log N)^2}{(\log N)^2}\right).$$

Every outward rotational compliance is deterministically bracketed by Theorem 1 between the continuous-foundation floor $C_{\min} = (B\beta)^{-1}$ ($B C_{\min} = \ell_W$) and the isolated free-ended pad ceiling $C_{\max}(\alpha) = (\sinh 2\alpha + \sin 2\alpha)/(2 B\beta(\sinh^2\alpha - \sin^2\alpha))$, which grows as $12/(k a^3)$ for short pads ($\alpha \ll 1$) and collapses exponentially toward $C_{\min}$ for long pads ($\alpha \gtrsim 1.5$; Figure 1b).

![Member geometry, compliance envelope, and exponential memory decay](figures/fig1_geometry_and_contraction.svg)

*Figure 1: **Member geometry, compliance envelope, and exponential memory decay (Theorem 1).** (a) Intermittently supported member under axial load $P$ showing a localized buckling mode $u_N(x)$ inside a rare washout bay $G_i$ flanked by outward half-members $S_i^\pm$ with compliance matrices $\mathbf{C}_i^\pm$, extending the span to $L_i = G_i + B(C_i^- + C_i^+)$. (b) Normalized rotational compliance envelope $[B\beta C_{\min}, B\beta C_{\max}(\alpha)]$ (left log axis) and Thompson-metric contraction factor $\rho(\alpha)$ (right axis) versus $\alpha = \beta a$, marking the soft-pad ($\alpha = 0.6$) and strong-pad ($\alpha = 1.5$) regimes.*

**Only a short local neighborhood matters.** Theorem 1 proves an exact pad stiffness proportionality, $\mathbf{K}_{\mathrm{clamped}}(a) = R(\alpha)\mathbf{K}_{\mathrm{free}}(a)$ with $R(\alpha) = 1 + 2/(\sinh^2\alpha - \sin^2\alpha)$, ensuring that every flanking support pad contracts compliance uncertainty by at least a gap-uniform factor $\rho(\alpha) = \log(R - 1 + R^{-1})/\log R \in (0, 1)$ in the Thompson metric—regardless of intervening gap lengths (Figure 1b). Truncating either outward half-member after $K$ pads with clamped versus free outer ends yields a strict two-sided enclosure $C_{\theta M, K}^{\mathrm{clamp}} \le C_i^\pm \le C_{\theta M, K}^{\mathrm{free}}$ shrinking exponentially as $e^{-\eta(\alpha) K}$ ($\eta = -\log\rho > 0$). In practice, $K = 3$–$6$ flanking pads already pinpoint $C_i^\pm$ to millimeter accuracy, and Proposition 2 shows that one $O(N)$ forward–backward $2 \times 2$ Riccati sweep computes the asymptotically equivalent finite-member predictor $L_{i, N}^{\mathrm{fin}}$ for all $N$ bays at once.

**Shifted extreme-value loads, mode localization, and site misidentification.** Because $C_i^-$ and $C_i^+$ fluctuate on the same $O(1)$ length scale as the spacing between the top two exponential gaps, Theorem 3 proves two operational consequences: (i) the centered effective buckling length $2\pi\lambda\sqrt{B/P_N} - \log N$ obeys a **compliance-shifted Gumbel law** shifted upward by $+2\log M_C(\lambda)$ where $M_C(\lambda) = \mathbb{E}[e^{\lambda B C^\pm}] > 1$, cutting critical loads well below naive longest-gap predictions; and (ii) the first linear buckling mode concentrates essentially 100% of its slope mass inside the winning effective-length bay $i^*_N = \arg\max_i L_i$ (Figure 2a: Trial `253`, $N = 1000$, where a bay shorter by $0.354\ell_W$ sits between wide neighbors and captures 98.46% of global slope mass while the visibly longest bay retains $1.41 \times 10^{-25}$). Corollary 1 gives the exact asymptotic misidentification probability $p_{\mathrm{misid}} := \lim_{N \to \infty} \mathbb{P}(i^*_N \neq j^*_N) \in (0, 1)$—reaching 12.75% at $\alpha = 0.6, \lambda/\beta = 0.4$ (16.5% in finite-$N = 500$ FEM due to axial tail softening)—while Proposition 1 proves $p_{\mathrm{misid}} \le 1 - \exp(-2\lambda B(C_{\max} - C_{\min})) = O(e^{-2\beta a}) \to 0$ as pad length $a$ increases (Figure 2b).

![Mode localization on a shorter bay and exponential suppression of misidentification](figures/fig4_localization_and_misid.svg)

*Figure 2: **Mode localization on a shorter bay and exponential suppression of misidentification (Theorem 3, Corollary 1, Proposition 1).** (a) High-resolution $C^1$ Hermite FEM first mode for Trial `253` ($N = 1000$, $\alpha = 0.6$, $\lambda/\beta = 0.4$): shorter bay $i^*_{1000,\mathrm{fin}} = 733$ (0-based) flanked by wide gaps $(2.66, 2.66)\ell_W$ captures 98.46% of global slope mass, while longest bay $j^* = 115$ (tight gaps $(0.89, 0.41)\ell_W$) stays numerically flat on the same vertical scale. (b) Asymptotic $p_{\mathrm{misid}}$ versus $\alpha = \beta a$ overlaid with $N = 10^4$ dependent-$L_i$ and $N = 500$ global FEM Monte Carlo checks, confirming $O(e^{-2\beta a})$ decay.*

---

## 4. Worked Real-Unit Structural Example

Consider a **6.20 km (3.85 mi), $N = 500$-bay DN400 (NPS 16 × 12.7 mm) steel subsea flowline** under thermal axial compression ($I = 3.047 \times 10^{-4}\text{ m}^4$, $E = 210\text{ GPa}$, bending rigidity $B = E I = 64.0\text{ MN}\cdot\text{m}^2$ [$2.23 \times 10^{10}\text{ lb}\cdot\text{in}^2$]) resting on intermittent firm marine-clay seabed pads of lateral subgrade stiffness $k = 1.00\text{ MN/m}^2 = 1000\text{ kPa}$ (145 psi) and uniform length $a = 2.40\text{ m}$ (7.9 ft), separated by independent exponential scour washouts of mean length $1/\lambda = 10.0\text{ m}$ (32.8 ft, $\lambda = 0.100\text{ m}^{-1}$).

**Step 1 — Characteristic Winkler scales and Theorem 1 compliance bounds.** The Winkler wavenumber and length are $\beta = (k/(4 B))^{1/4} = (1.00/256)^{1/4} = 0.250\text{ m}^{-1}$ and $\ell_W = \beta^{-1} = 4.00\text{ m}$ (13.1 ft), giving exact dimensionless parameters $\alpha = \beta a = 0.600$ and $\lambda/\beta = 0.400$—matching the companion paper's 200,000-sample soft-pad benchmark identically. Theorem 1 gives

$$B C_{\min} = \ell_W = 4.00\text{ m} \quad (C_{\min} = 6.25 \times 10^{-8}\text{ (N}\cdot\text{m)}^{-1}), \qquad B C_{\max} = 56.45\text{ m} \quad (C_{\max} = 8.82 \times 10^{-7}\text{ (N}\cdot\text{m)}^{-1}),$$

with pad ratio $R(0.6) = 24.12$, contraction $\rho(0.6) = 0.9873$ ($\eta = 0.01282$), stationary mean end extension $B\mathbb{E}[C^\pm] = 5.41\text{ m}$ (10.82 m two-sided), exponential moment $M_C(\lambda) = 1.7447$, and Gumbel shift $2\lambda^{-1}\log M_C(\lambda) = +11.13\text{ m}$ (+36.5 ft). Notice that $11.13\text{ m} > 10.82\text{ m}$ because rarer soft-flanked bays carry disproportionate weight in the extreme-value maximum.

**Step 2 — System buckling loads: conventional baselines vs. compliance-shifted Gumbel law ($N = 500$).** For effective-length quantile $q \in (0, 1)$ (corresponding to the $(1 - q)$ lower tail of buckling load $P_N$), Theorem 3 yields $L_{\mathrm{eff}, q} = \lambda^{-1}(\ln N - \ln(-\ln q) + 2\ln M_C(\lambda))$ and $P_{N, 1-q} = 4\pi^2 B/L_{\mathrm{eff}, q}^2$. Table 2 contrasts conventional baselines against Theorem 3, the paper's $N = 500$ ($M = 1000$) global $C^1$ Hermite FEM Monte Carlo ensemble, and a Proposition 1 pad-length upgrade to $a = 6.00\text{ m}$ (19.7 ft, $\alpha = 1.50$, same $1/\lambda = 10.0\text{ m}$).

**Table 2.** Critical axial buckling loads for the 6.20 km ($N = 500$) DN400 subsea pipeline ($B = 64.0\text{ MN}\cdot\text{m}^2$, $k = 1.00\text{ MN/m}^2$, $1/\lambda = 10.0\text{ m}$), directly verified in Python against Theorems 1–3, Proposition 1, and global $C^1$ Hermite FEM Monte Carlo.

| Screening Method / Design Case | Med. $L_{\mathrm{eff}}$ [m] | Med. $P_{\mathrm{cr}}$ [kN] | 5th $P_{\mathrm{cr}}$ [kN] | Gap vs. Thm. 3 / $p_{\mathrm{misid}}$ |
| :--- | :---: | :---: | :---: | :---: |
| Continuous Winkler ($2\sqrt{B k}$) | — | 16,000 (3,597 k) | — | **37.5×** overprediction |
| Avg.-spacing Euler ($10$ m, pin / cl.) | 20.0 / 10.0 | 6,317 / 25,266 | — | **14.8×** / **59.2×** high |
| Naive clamped $G_{(1)}$ ($a = 2.4$ m) | 65.81 (216 ft) | 583.4 (131.2 k) | 299.5 (67.3 k) | **+36.7%** med., **+25.7%** 5th |
| **Thm. 3 shifted Gumbel ($\alpha = 0.6$)** | **76.94** (252 ft) | **426.8** (95.9 k) | **238.3** (53.6 k) | Baseline ($p_{\mathrm{misid}} = 12.75\%$) |
| Global $C^1$ Hermite FEM ($N = 500$) | 78.18 (257 ft) | 413.4 (92.9 k) | 238.9 (53.7 k) | $-3.1\%$ / $+0.3\%$ (FEM 16.5%) |
| Pad upgrade ($a = 6.0$ m, $\alpha = 1.5$) | 74.73 (245 ft) | 452.4 (101.7 k) | 248.8 (55.9 k) | $p_{\mathrm{misid}} = 2.66\%$ (bd. 29.4%) |

Even after abandoning continuous-Winkler (16.0 MN) and average-spacing (6.32 MN) rules for the single longest clamped scour bay ($G_{(1),50} = 65.81$ m), omitting end compliance still overpredicts median buckling load by **+36.7%** (583.4 vs. 426.8 kN; k = kips in Table 2) and the 5th-percentile safe design load (95th-percentile $L_{\mathrm{eff}} = 102.98$ m) by **+25.7%** (299.5 vs. 238.3 kN, where Theorem 3 matches global FEM Monte Carlo to 0.25%!). Increasing seabed pad length 2.5× to $a = 6.00$ m ($\alpha = 1.50$) slashes $B C_{\max}$ from 56.45 m to 5.74 m, sharpens $\rho$ from 0.9873 to 0.4145 ($\eta = 0.8806$), and cuts site misidentification nearly 5× to 2.66%—while retaining an irreducible $+8.92$ m shift approaching the continuous-Winkler floor $2 B C_{\min} = 8.00$ m (Proposition 1).

**Step 3 — Concrete two-bay site-reversal screening & observable window certificate.** Suppose an ROV sonar survey along the 6.20 km line flags two leading scour bays:
- **Bay A (visibly longest span):** $G_A = 68.00$ m (223.1 ft), flanked by closely spaced intact pads with adjacent gaps $[2.5, 4.0, 5.0, 6.0]$ m (left) and $[2.0, 3.5, 5.0, 6.0]$ m (right). Naive clamped screening predicts $P_{A,\mathrm{nv}} = 546.4$ kN (122.8 kips).
- **Bay B (1.80 m shorter span):** $G_B = 66.20$ m (217.2 ft), flanked by degraded washout neighbors $[14.0, 12.0, 10.0, 8.0]$ m (left) and $[16.0, 11.0, 9.0, 8.0]$ m (right). Naive clamped screening predicts $P_{B,\mathrm{nv}} = 576.5$ kN (+5.5% **safer** than Bay A).

Applying Theorem 1's observable $K$-pad clamped/free Riccati enclosure $[L_i^{(K,\mathrm{clamp})}, L_i^{(K,\mathrm{free})}]$ (Section 6 of the paper):
- At **$K = 2$ pads** (1 adjacent gap/side), the enclosures overlap slightly ($L_A \in [75.41, 77.67]$ m vs. $L_B \in [77.38, 79.13]$ m), so two pads are inconclusive.
- At **$K = 3$ pads** (2 adjacent gaps/side), the brackets separate cleanly: **$L_A \in [76.15, 76.47]$ m** lies strictly below **$L_B \in [78.20, 78.24]$ m**, **certifying that shorter Bay B governs over longer Bay A with +1.73 m guaranteed separation!**
- At **$K = 4$ pads** (3 adjacent gaps/side), both enclosures shrink below 12 mm ($L_A \in [76.421, 76.433]$ m, $L_B \in [78.2305, 78.2309]$ m), giving end extensions $B(C_A^- + C_A^+) = 8.42$ m vs. $B(C_B^- + C_B^+) = 12.03$ m ($L_B - L_A = +1.81$ m). (At $a = 6.00$ m [$\alpha = 1.5$], even the worst-case gap-uniform bound $2 B C_1 e^{-\eta K}$ drops to 0.19 m at $K = 5$ and 0.079 m at $K = 6$.)

Direct verification via full axially loaded 5-pad-per-side $C^1$ Hermite FEM confirms both Theorem 2's variational bracket and the site reversal: Bay A buckles inside $[432.00, 432.01]$ kN ($L_{\mathrm{eff}} = 76.48$ m, 99.0% central-bay mass; asymptotic $4\pi^2 B/L_A^2 = 432.6$ kN), whereas shorter Bay B buckles first at **408.94 kN** (91.9 kips, $L_{\mathrm{eff}} = 78.60$ m, 96.5% central-bay mass; asymptotic 412.8 kN, exact single-bay $P_{\mathrm{bay}} = 421.9$ kN)—a **5.3% lower critical load on the 1.80 m shorter bay**!

---

## 5. Actionable Engineering Checklist & Model Limitations

### What Engineers Can Act On Today
- **Screen entire corridors by $L_{i, N}^{\mathrm{fin}}$, never by raw gap length $G_i$:** Run an $O(N)$ forward–backward $2 \times 2$ Riccati sweep across surveyed support pads and washout gaps (Proposition 2) to rank bays by $L_{i, N}^{\mathrm{fin}} = G_i + B(C_{i, N}^{-, \mathrm{fin}} + C_{i, N}^{+, \mathrm{fin}})$ and estimate $P_N \approx 4\pi^2 B/(L_{\max, N}^{\mathrm{fin}})^2$.
- **Certify inspection priorities using short $K$-pad local windows:** Inspecting $K = 3$–$6$ pads per side of top candidate washouts via the free/clamped enclosure $[L_i^{(K,\mathrm{clamp})}, L_i^{(K,\mathrm{free})}]$ (Theorem 1) certifies the governing bay locally without modeling the full kilometer-scale corridor; rule out distant bays automatically whenever $G_j + 2 B C_{\max}$ falls below the leader's lower bound.
- **Account for the irreducible $+2\ell_W$ end-penetration shift in reliability design:** Use Theorem 3's compliance-shifted Gumbel quantiles ($L_{\mathrm{eff}, q} = \lambda^{-1}(\ln N - \ln(-\ln q) + 2\ln M_C(\lambda))$) when setting safe compressive/thermal limits over $N$ bays; even very long elastic pads retain an irreducible $+2\ell_W$ effective-length extension.
- **Detail support pads to $a \gtrsim 1.5\ell_W$ and reinforce flanking pads next to long gaps:** Keeping $\alpha = \beta a \gtrsim 1.5$ suppresses site misidentification below 3% ($O(e^{-2\beta a})$) and accelerates memory decay; on any fixed corridor, adding rock berms, clamps, or ballast tamping on pads flanking a critical washout is variationally guaranteed to leave $P_N$ nondecreasing.

### Model Simplifications & Boundaries of Validity
- **Linear bilateral Winkler foundation only:** The elastic support law $k\mathbf{1}_{S_N} u$ assumes equal linear stiffness in push and pull. Unilateral pipe uplift/seabed breakout, nonlinear soil plasticity/friction, and two-parameter Pasternak shear layers lie outside the proved theorems and require nonlinear geotechnical follow-up once screening flags critical bays.
- **Uniform pad length $a$ and uniform modulus $k$:** Real seabed berms, ties, and structural braces have varying pad lengths and stiffnesses $(a_m, k_m)$. Thompson-metric contraction carries over whenever $\inf_m \alpha_m > 0$, while full extreme-value transfer additionally requires uniform compliance bounds, finite exponential moments, and stationary mixing.
- **Independent exponential gap statistics:** The Gumbel shift and misidentification formula assume i.i.d. $\mathrm{Exp}(\lambda)$ gaps. Spatially clustered scour, heavy-tailed (Fréchet) washouts, or bounded (Weibull) gap spacing laws alter the extreme-value tail scaling.
- **Linear bifurcation buckling and finite-$N$ axial tail softening:** Theorems 1–3 govern exact **linear** buckling onset $P_N$ and first-mode localization, not post-buckling snap-through, imperfection sensitivity, or inelastic collapse. At moderate $N$, axial compression inside soft flanking tails can flip borderline rankings (toggling tail geometric stiffness $K_G^{\mathrm{tail}}$ switched 107/109 discordant pairs in the paper's ablation), so close contenders ($L_{(1)} - L_{(2)} \lesssim 0.5\ell_W$) warrant local loaded-tail FEM checks.

---

## 6. Notation & Physical Units

**Table 3.** Symbols, plain-English meanings, and consistent physical units (SI and US customary).

| Symbol | Plain-English Meaning | Physical Units |
| :--- | :--- | :--- |
| $B = E I$ | Flexural (bending) rigidity of the beam, pipe, or rail | $\text{N}\cdot\text{m}^2$ ($\text{lb}\cdot\text{in}^2$) |
| $C_i^\pm, C_{\theta M}$ | Zero-load, zero-shear rotational end compliance of left ($-$) and right ($+$) tails | $\text{rad}/(\text{N}\cdot\text{m})$ ($\text{rad}/(\text{lb}\cdot\text{in})$) |
| $C_{\min}, C_{\max}$ | Uniform lower ($1/(B\beta)$) and isolated-pad upper rotational compliance bounds | $\text{rad}/(\text{N}\cdot\text{m})$ ($\text{rad}/(\text{lb}\cdot\text{in})$) |
| $\mathbf{C}_i^\pm, \mathbf{K}_i^\pm$ | Outward $2 \times 2$ end compliance and stiffness matrices ($\mathbf{C} = \mathbf{K}^{-1}$) | Mixed ($\text{m/N}$, $\text{N}\cdot\text{m}$) |
| $G_i, G_{(1)}$ | Unsupported gap length of bay $i$ and raw longest gap ($\max_i G_i$) | m (ft) |
| $K$ | Number of observed flanking support pads per side in a local truncation window | Dimensionless |
| $L_i, L_{i, N}^{\mathrm{fin}}$ | Stationary and finite-member effective lengths ($G_i + B(C_i^- + C_i^+)$) | m (ft) |
| $M_C(\lambda)$ | Rotational compliance exponential moment ($\mathbb{E}[e^{\lambda B C^\pm}] > 1$) | Dimensionless |
| $N$ | Total number of unsupported bays along the member ($N + 1$ support pads) | Dimensionless |
| $P_N, P_{\mathrm{Winkler}}$ | Global first linear buckling load and continuous-Winkler load ($2\sqrt{B k}$) | N or kN (kips) |
| $R(\alpha)$ | Exact clamped-to-free pad stiffness ratio ($1 + 2/(\sinh^2\alpha - \sin^2\alpha)$) | Dimensionless |
| $a$ | Uniform elastic support pad length | m (ft) |
| $i^*_N, j^*_N$ | Governing effective-length bay ($\arg\max_i L_i$) and visibly longest bay ($\arg\max_i G_i$) | Bay index |
| $k$ | Bilateral Winkler subgrade or lateral brace foundation stiffness | $\text{N/m}^2$ (psi) |
| $\ell_W$ | Characteristic Winkler foundation penetration length ($\beta^{-1} = (4 B/k)^{1/4}$) | m (ft) |
| $p_{\mathrm{misid}}$ | Asymptotic probability that the visibly longest bay misses the first mode ($i^*_N \neq j^*_N$) | Dimensionless (%) |
| $\alpha, \beta$ | Dimensionless pad length ($\beta a$) and Winkler wavenumber ($(k/(4 B))^{1/4}$) | dimless, $\text{m}^{-1}$ ($\text{ft}^{-1}$) |
| $\eta(\alpha)$ | Exponential memory decay rate ($-\log\rho(\alpha) > 0$) | Dimensionless |
| $\lambda$ | Exponential gap rate parameter (mean unsupported bay length is $1/\lambda$) | $\text{m}^{-1}$ ($\text{ft}^{-1}$) |
| $\rho(\alpha)$ | Gap-uniform Thompson-metric contraction factor per support pad ($\in (0, 1)$) | Dimensionless |

> **Companion Reference.** For full proofs (Theorems 1–3, Corollary 1, Propositions 1–2, and Appendix A), 52 machine-checked Lean 4 theorems (`RareGapBuckling/`, zero `sorry`), 18 SymPy symbolic identity groups, and archived $C^1$ Hermite FEM studies (`code/verify_rare_gap.py`, `code/verified_rare_gap_data.json`), consult `paper.pdf` (27 pp., SIAM Journal on Applied Mathematics *Minor Revision* / `9/10` rigor) in this directory.
