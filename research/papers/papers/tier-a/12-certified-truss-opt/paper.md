# Globally Certified Minimum-Weight Truss Optimization with Euler Buckling and Singular Optima: Exact-$\mathbb{Q}$ Positivstellensatz Certificates, Topology-Branch Elimination of Singularities, and Lean 4 Verification

**Federico Carrone¹˒², Bautista Chesta¹˒², and Diego Kingston¹˒²**

*¹ Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina*  
*² Stabileo*

---

## Abstract

Classical Michell truss layout optimization is a convex linear program whose plastic yield-only formulation omits two major nonconvex phenomena of structural trusses: (i) **Euler member buckling** ($-N_e \le c_e A_e^2$ for geometrically similar cross-sections $I_e = \kappa A_e^2$), which induces concave economies of scale in compression ($W \propto |N|^{1/2} L^2$) and leaves naive Michell-rescaled designs up to $+39.7\%$ heavier than certified feasible designs; and (ii) **design-dependent stress singularities** ($A_e > 0 \Rightarrow |\sigma_e| \le \bar{\sigma}_e$) in elastic trusses, which place the global optimum on a lower-dimensional degenerate whisker detached from the full-dimensional interior.

We present a machine-checked Lean 4 certification library (`CertifiedTrussOpt`, **27 kernel-audited theorems**, zero `sorry`, core axioms `{Classical.choice, Quot.sound, propext}` only) paired with a compiled exact-rational verifier (`certchecktruss`) addressing **two distinct truss model classes**. For **Model Class A** (general planar force-equilibrium trusses with yield and local Euler buckling, without elastic compatibility; `TrussModel`, `BranchTree`, `certchecktruss --mode buckling`), we prove a three-level duality hierarchy over $\mathbb{R}$—classical Michell LP duality, a zero-branching **Global Quadratic-SOS Conic Dual** built on $d_e A_e^2 + \lambda_e^2/(4 d_e) \ge \lambda_e A_e$ for $d_e > 0$ (with $\lambda_e = 0$ and the term omitted when $d_e = 0$, improving on Michell LP by up to $+48.3\%$ with zero splits), and big-$M$-free **Spatial-and-Topology Branching Positivstellensatz Trees** coupled with a **Self-Consistent Weight-Cut Rule** eliminating artificial area upper bounds $A_{\max}$. For **Model Class B** (elastic-compatibility 3-bar trusses with vanishing-bar stress constraints; `KirschSingular`, `certchecktruss --mode kirsch_singular`), we provide an exact symbolic worked proof of Kirsch's (1990) singular optimum over $\mathbb{R}$, proving Euclidean separation $\ge \sqrt{6}$ between the global optimum $W^* = 4$ at $(\sqrt{2}, 0)$ on $A_3 = 0$ and the entire positive-area branch $A_3 > 0$ ($W_{\mathrm{int}} = 40/7$, $+42.86\%$ gap) and certifying global optimality via $A_3 = 0 \lor A_3 > 0$. Using exact force-density/volume coordinates ($q_e = N_e/L_e$, $V_e = L_e A_e$) with conservative rational length lower bounds in `certchecktruss` and symmetric exact-$\mathbb{Q}$ primal feasibility audits with conservative length upper bounds, we certify **11 / 11 benchmarks** (from the rational 3-4-5 Kirsch truss, $W^* = 50$ vs. trapped NLP $571/7$, $+63.14\%$, to 36-bar Michell cantilevers and Warren/Pratt bridges) to $\le 0.40\%$ dual–primal optimality gap ($0.5$–$584$ ms total solve, $0.6$–$364.1$ KB certificates, $40$–$65$ ms Lean 4 checking) while rejecting **5 / 5** tampered certificates.

---

## 1. Model Class A: Equilibrium–Buckling Formulation, Scaling, and Three-Level Duality

In [`CertifiedTrussOpt/TrussModel.lean`](../../CertifiedTrussOpt/TrussModel.lean), Model Class A represents a pin-jointed ground structure `TrussProblem ndof m` without elastic compatibility, specifying equilibrium matrix $B \in \mathbb{R}^{n_{\mathrm{dof}} \times m}$, bar lengths $L_e > 0$, densities $\rho_e > 0$ ($w_e = \rho_e L_e$), yield limits $\sigma_{T,e}, \sigma_{C,e} > 0$, Euler buckling coefficients $c_e = K_{E,e}/L_e^2 > 0$, and loads $f$. A design $(A, N)$ is `BucklingFeasible` iff $A_e \ge 0$, $BN = f$, $N_e \le \sigma_{T,e} A_e$, $-N_e \le \sigma_{C,e} A_e$, and $-N_e \le c_e A_e^2$.

### Theorem 1 (Exact Strut Envelope, $L^2$ Scaling, and $\sqrt{2}$ Parallel-Split Penalty)
Proved in `euler_buckling_convex_envelope_tight` and `buckling_nonconvexity_economy_of_scale`:
1. Every feasible compressed strut satisfies $A \ge A^*(P) = \max(P/\sigma_C, \sqrt{P/c})$, strictly attained.
2. Euler buckling governs strictly iff $P < P_{\mathrm{tr}} = \sigma_C^2/c$, where $V_{\mathrm{buck}} = \sqrt{P/K_E}\,L^2 > (P/\sigma_C) L = V_{\mathrm{Michell}}$.
3. In the buckling-governed regime ($P \le \sigma_C^2/c$), splitting compression $P$ equally across two identical parallel struts multiplies total required area by exact $\sqrt{2}$: $2\sqrt{(P/2)/c} = \sqrt{2}\sqrt{P/c}$.

### Theorem 2 (Global Quadratic-SOS Conic Dual — Zero Branching)
Proved in `buckling_conic_dual_lower_bound` and `buckling_conic_dual_weight_bound` using $W^2 \ge \sum_e w_e^2 A_e^2$ and `quadratic_amgm_sos` ($d_e A_e^2 + \lambda_e^2/(4 d_e) \ge \lambda_e A_e$ for $d_e > 0$): any dual tuple $(\mu_2, \mu_1, u, \tau, \gamma, \beta, \lambda)$ with $\mu_2, \mu_1 \ge 0$, $\mu_2 + \mu_1 > 0$, $\tau_e, \gamma_e, \beta_e \ge 0$ obeying $(B^T u)_e = \tau_e - \gamma_e - \beta_e$, $d_e = \mu_2 w_e^2 - \beta_e c_e \ge 0$ (with $\lambda_e = 0$ whenever $d_e = 0$), and $\tau_e \sigma_{T,e} + \gamma_e \sigma_{C,e} \le \mu_1 w_e + \lambda_e$ certifies
$$\mu_2 W(A)^2 + \mu_1 W(A) \;\ge\; f^T u - \sum_{e : d_e > 0} \frac{\lambda_e^2}{4 d_e}$$
globally across all `BucklingFeasible` designs with zero spatial splits and zero artificial area upper bounds. On the 5-bar cantilever at slenderness $\Lambda = 4.47$, it raises the global lower bound from $13.67$ (Michell LP) to $20.27$ ($+48.3\%$) with zero splits.

### Theorem 3 (Box-Secant Positivstellensatz & Self-Consistent Weight-Cut Trees)
On any interval $a_e \le A_e \le b_e$, `buckling_secant_psatz` proves
$$c_e(a_e + b_e) A_e - c_e a_e b_e + N_e = (c_e A_e^2 + N_e) + c_e(A_e - a_e)(b_e - A_e) \ge 0.$$
In [`CertifiedTrussOpt/BranchTree.lean`](../../CertifiedTrussOpt/BranchTree.lean), `weight_cut_self_consistent_bound` and `weight_cut_tree_sound` prove that to certify $W_{\mathrm{cert}} \le W(A)$ over all unbounded `BucklingFeasible` designs, it suffices to certify $W_{\mathrm{cert}} \le W(A)$ on the compact root box $A_e \le W_{\mathrm{cert}}/w_e$: any big-$M$-free tree $t$ branching on $A_e \le \theta \lor \theta \le A_e$ and $A_e = 0 \lor A_e > 0$ that passes `validPath` with zero area lower bounds, root upper caps $t.\mathrm{bound}/w_e$ (or `none` without weight-cut), and all forced-zero flags false certifies $t.\mathrm{bound} \le W(A)$ globally, while inside [`RatCheckTruss.lean`](../../CertifiedTrussOpt/RatCheckTruss.lean) branch lower bounds $v_{\mathrm{lo},e} \le V_e$ ($W_{\mathrm{lo}} = \sum_e \rho_e v_{\mathrm{lo},e}$) tighten the branch volume cutoff to $V_e \le v_{\mathrm{lo},e} + (W_{\mathrm{cert}} - W_{\mathrm{lo}})/\rho_e$, eliminating artificial $A_{\max}$ constants completely.

**Role of topology splits ($A_e = 0 \lor A_e > 0$):** Beyond clamping primal variables to $(A_e, N_e) = (0, 0)$, marking bar $e$ as forced-zero (`forcedZero e = true` in `BranchTree` and `RatCheckTruss`) deletes bar $e$'s dual equilibrium equation $(B^T u)_e = \tau_e - \gamma_e - \beta_e$ and dual cost constraint on the $A_e = 0$ leaf—allowing dual displacements $u$ to violate bar $e$'s yield/secant slopes freely without degenerate $0 \le V_e \le 0$ constraints. On the active branch ($A_e > 0$), Model Class A has no vanishing-bar stress discontinuity, so tightening the quadratic buckling secant relies on spatial volume splits (`splitVol`); accordingly, all 10 buckling benchmarks in the audit table close using `splitVol` alone (0 `splitTopo` splits), whereas binary topology disjunction directly removes the vanishing-bar discontinuity in elastic stress-singularity problems such as Model Class B.

![Exact yield-to-buckling scaling and 3-level duality hierarchy](figures/fig3_buckling_scaling_and_duality.svg)

---

## 2. Model Class B: Symbolic Worked Example of Kirsch's (1990) Singular Optimum

As a separate elastic-compatibility worked example of known singular-optimum behavior, [`CertifiedTrussOpt/KirschSingular.lean`](../../CertifiedTrussOpt/KirschSingular.lean) formalizes the symmetric 3-bar elastic Kirsch truss ($L_1 = L_2 = \sqrt{2}$, $L_3 = 1$, $F = (1, -1)$, $|\sigma_{1,2}| \le 1$, and $A_3 > 0 \Rightarrow |\sigma_3| \le 1/4$) symbolically over $\mathbb{R}$:

- **Singular Whisker ($A_3 = 0$):** Unique optimum at $(\sqrt{2}, 0)$ with $W^* = 4$ and virtual Bar-3 stress $\sigma_3 = 1$ ($4\times$ over limit).
- **Interior Infimum ($A_3 > 0$):** Exact factorization $W - 40/7 \ge \frac{2(Z-4)(7Z-5)}{7(2Z-1)} \ge 0$ ($Z = x/\sqrt{2} + A_3 \ge 4$), attained at $(4\sqrt{2}/7, 24/7)$ with $W_{\mathrm{int}} = 40/7 \approx 5.7143$ (**exact gap $\Delta W = 12/7$, $+42.86\%$**).
- **Positive-Area Separation (`kirsch_topological_disconnection`):** Every feasible design on the positive-area branch ($A_3 > 0$) obeys $(x - \sqrt{2})^2 + A_3^2 \ge 6$ (Euclidean distance $\ge \sqrt{6} \approx 2.4495$ from the optimal point $(\sqrt{2}, 0)$).
- **Single-Split Repair (`kirsch_singular_optimum_exact_proof`):** Branching on $A_3 = 0 \lor A_3 > 0$ certifies $W \ge 4$ globally.

![Kirsch 3-bar singular whisker and positive-area separation](figures/fig1_kirsch_singular_whisker.svg)

---

## 3. Exact-$\mathbb{Q}$ Verification: Dual Bounds, Primal Feasibility Audit, and Baseline Comparison

[`CertifiedTrussOpt/RatCheckTruss.lean`](../../CertifiedTrussOpt/RatCheckTruss.lean) and [`CertCheckTruss.lean`](../../CertCheckTruss.lean) implement `certchecktruss` in exact rational force-density/volume coordinates ($q_e = N_e/L_e$, $V_e = L_e A_e$, $L_e^2 = \Delta x_e^2 + \Delta y_e^2 \in \mathbb{Q}_{>0}$), using opposite conservative rational length enclosures for dual vs. primal certification:

1. **Dual Lower-Bound Checker (`certchecktruss`, Lean 4):** Supplies a rational *lower* bound $\underline{\ell}_e \in \mathbb{Q}_{>0}$ checked inside Lean via $\underline{\ell}_e^2 \le \Delta x_e^2 + \Delta y_e^2$ (exact on Pythagorean bars; 9-digit floor on irrational diagonals), yielding $c_e^{\mathrm{vol}} = K_{E,e}/(\underline{\ell}_e (L_e^2)^2) \ge K_{E,e}/L_e^5$ so every dual lower bound holds unconditionally for the true irrational truss (`checkTrussCertRat_sound`, `checkKirschCertRat_sound`).
2. **Exact-$\mathbb{Q}$ Primal Feasibility Audit:** Solves $B_{\mathrm{raw}} q = f$ to **exact zero equilibrium residual** via rational RREF, constructs conservative 9-digit rational *upper* bounds $\overline{\ell}_e \in \mathbb{Q}_{>0}$ obeying $\overline{\ell}_e^2 \ge \Delta x_e^2 + \Delta y_e^2$, and verifies exact yield ($-\sigma_{C,e} V_e \le L_e^2 q_e \le \sigma_{T,e} V_e$) and conservative exact buckling ($(-q_e)(L_e^2)^2 \overline{\ell}_e \le K_{E,e} V_e^2$, guaranteeing $-q_e \le K_{E,e} V_e^2 / L_e^5$ since $L_e \le \overline{\ell}_e$). Across all **11/11** benchmarks (including exact $50/1$ on `kirsch_3bar_singular_345`), the audited exact-$\mathbb{Q}$ primal upper bounds match the floating-point `Glob UB` values to $\le 3.9 \times 10^{-7}$, confirming every certified dual–primal optimality gap ($\le 0.4004\%$).

![Michell LP vs Certified Euler-Buckling optimal topologies](figures/fig2_michell_vs_euler_buckling.svg)

| Benchmark | $n/m$ | Michell LP | Cert LB | Exact UB | Naive Rescale | Trapped NLP | Leaves | Gap | Size (KB) | Solve / Lean (ms) | `certchecktruss` Exact Bound |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `kirsch_3bar_singular_345` (Class B) | 4/3 | 50.00 | **50.000** | 50.000 | 81.57* | 81.57* | 2 | 0.00% | 0.6 | 0.5 / 42.7 | `50/1` (`wInt=571/7`) |
| `strut_buckling_1bar` | 2/1 | 4.00 | **5.058** | 5.060 | 5.06 | 5.06 | 1 | 0.03% | 1.9 | 58.1 / 43.0 | `50583/10000` |
| `truss_3bar_cantilever` | 4/3 | 10.00 | **11.449** | 11.455 | 11.45 | 11.45 | 2 | 0.05% | 6.1 | 80.6 / 43.2 | `28623/2500` |
| `truss_5bar_cantilever` | 4/5 | 13.67 | **17.026** | 17.043 | 17.04 | 24.70* | 2 | 0.10% | 8.1 | 68.2 / 48.4 | `34051/2000` |
| `truss_10bar_cantilever_buckling` | 6/10 | 22.00 | **24.151** | 24.200 | 24.20 | 27.75* | 8 | 0.20% | 48.8 | 128.2 / 52.7 | `120757/5000` |
| `truss_10bar_slender_buckling` | 6/10 | 22.00 | **28.092** | 28.162 | 30.19* | 33.57* | 11 | 0.25% | 70.3 | 105.2 / 50.4 | `280917/10000` |
| `michell_15bar_cantilever` | 8/15 | 22.50 | **24.308** | 24.381 | 24.38 | 28.35* | 18 | 0.30% | 166.3 | 234.0 / 58.3 | `6077/250` |
| `michell_25bar_cantilever` | 9/25 | 12.50 | **14.893** | 14.953 | 17.47* | 26.29* | 3 | 0.40% | 42.2 | 223.1 / 46.0 | `14893/1000` |
| `michell_36bar_cantilever` | 12/36 | 20.00 | **22.729** | 22.820 | 31.87* | 49.43* | 17 | 0.40% | 364.1 | 583.6 / 65.1 | `22729/1000` |
| `bridge_warren_11bar` | 7/11 | 25.78 | **30.479** | 30.541 | 30.54 | 30.54 | 16 | 0.20% | 110.0 | 127.8 / 40.3 | `152397/5000` |
| `bridge_pratt_17bar_cables` | 8/17 | 31.62 | **35.647** | 35.736 | 35.74 | 45.59* | 4 | 0.25% | 39.4 | 109.1 / 46.0 | `35647/1000` |

- **Buckling-free Michell LP bound:** Across the 10 buckling benchmarks, the buckling-free Michell LP lower bound lies $7.7\%$–$21.9\%$ below $W^*$ (quantifying a $+8.4\%$ to $+28.0\%$ buckling-induced weight penalty), while naive Michell rescaling overshoots certified feasible designs by up to $+39.7\%$ and interior-initialized local NLP stalls $+15\%$ to $+116.6\%$ high.
- **Pratt bridge slender web (`bridge_pratt_17bar_cables`):** The six X-braced diagonals are modeled as tension-dominated slender web members ($\sigma_T = 18$, low positive compression/buckling capacity $\sigma_C = 1$, $K_E = 2$, vs. $\sigma_T = \sigma_C = 14$, $K_E = 110$ on chords and posts). Positive $(\sigma_C, K_E)$ still permits small diagonal compression in Model Class A rather than strict no-compression ($N_e \ge 0$), though the certified optimum loads two diagonals in pure tension ($+7.071$) and eliminates the other four ($A_e = 0$), certifying $W^* \in [35.647, 35.736]$ ($0.25\%$ gap) in 4 leaves and 46 ms.
- **Timing breakdown & baseline spatial B&B / MILP comparison:** Full Python pipeline times (`0.5`–`584` ms) include multi-start IRLP, the 12-point Clarabel SOS sweep, and exact-$\mathbb{Q}$ dual projection; the pure weight-cut spatial B&B loop takes only `2.4`–`50.8` ms (`1`–`18` leaves). Compared apples-to-apples against fixed-box spatial B&B without weight-cut (artificial caps $V_{\max} \in \{2, 5\} W_{\mathrm{UB}}/\rho_e$), weight-cut B&B removes $A_{\max}$ while cutting leaves on the harder instances (`truss_10bar_slender_buckling`: 11 vs. 19/21 leaves, `20.5` vs. `30.7`/`34.2` ms; `bridge_warren_11bar`: 16 vs. 33/31 leaves, `25.8` vs. `49.7`/`46.2` ms; `michell_36bar_cantilever`: 17 vs. 18/25 leaves, `50.8` vs. `50.5`/`70.0` ms). Against an off-the-shelf SciPy HiGHS disaggregated 12-segment piecewise-linear MILP on quadratic breakpoints in $[0, 1.05 W_{\mathrm{UB}}/\rho_e]$, HiGHS requires `26`–`2449` ms on 3–25 bar instances (`0.25%`–`0.99%` gaps) and hits the `3000` ms limit on `michell_36bar_cantilever` at a `9.22%` gap without emitting an independently auditable rational certificate.

![Global optimality gap audit across all 11 benchmarks](figures/fig4_truss_benchmark_audit.svg)

All 11/11 certificates verify cleanly under `certchecktruss` and all 5/5 negative tampering tests are rejected with exit code 1 via [`scripts/verify-certs-truss.sh`](scripts/verify-certs-truss.sh).
