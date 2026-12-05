# End-to-End Certified Lower Bounds for Non-Associative Cohesive-Frictional Geomechanics: General Dilation Angle $\psi \in [0, \phi]$, Davis Equivalence Breakdown, and Exact-$\mathbb{Q}$ Certification

**Federico Carrone¹˒², Bautista Chesta¹˒², and Diego Kingston¹˒²**

*¹ Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina*  
*² Stabileo*

---

## Abstract

Classical geotechnical limit analysis of slopes, retaining walls, shallow foundations, and jointed rock abutments assumes an associative Mohr–Coulomb flow rule ($\psi = \phi$), where maximizing statically admissible load multipliers $\lambda$ is dual to minimizing the kinematic work functional $\sum_j c_j L_j (\tilde{s}_j^+ + \tilde{s}_j^-) - P_0(\tilde{u})$ over associative trial mechanisms with unit live power ($P_1(\tilde{u}) = 1$). Within our discrete planar multi-block Mohr–Coulomb model, the kinematic work ratio of any associative trial mechanism upper-bounds every statically admissible load multiplier $\lambda$, so the convex associative optimum $\lambda_{\mathrm{assoc}}$ upper-bounds the minimum physical non-associative collapse load $\lambda_{\mathrm{true}} := \inf\{\lambda : \text{non-associative collapse state}\}$ ($0 \le \psi_j < \phi_j$) and is therefore potentially unsafe. To retain linear tractability, engineering practice widely adopts Davis's (1968) coaxiality proxy with reduced associative parameters $(\phi^*, c^*)$. Extending Paper 10's dry zero-dilation masonry framework to cohesive-frictional dilatant geomechanics, we make three contributions:

1. **Machine-Checked Cohesive-Frictional Dilatant Mechanics in Lean 4 (`GeomechanicsLimit`, 32 kernel-audited theorems, zero `sorry`, core axioms `{propext, Classical.choice, Quot.sound}` only):** We formalize Mohr–Coulomb discontinuities with cohesion $c_j \ge 0$, friction $\mu_j = \tan \phi_j > 0$, and arbitrary dilation $\eta_j = \tan \psi_j \in [0, \mu_j]$, proving the non-associative dissipation defect $(\mu_j - \eta_j) N_j$, trial-mechanism associative upper-bound duality, unconditional one-sided slip reduction, the safe dilatant Radenković lower bound ($\phi_{\mathrm{eff}} = \psi$), and *Cohesive-Dilatant Split-Slip Regularization*: cohesion $c_j > 0$ alone bounds $s_j^+ + s_j^-$ at bounded total dissipation even when $N_j = 0$, while dilation $\eta_j > 0$ caps $\eta_j (s_j^+ + s_j^-) \le \min(g_j^+, g_j^-)$.
2. **Exact Two-Sided Breakdown of Davis (1968) Equivalence & Continuous Unsafe Interval (`DavisAndDiscontinuity.lean`):** Formalizing Davis's factor $\beta(\phi, \psi) = \frac{\cos\psi\cos\phi}{1 - \sin\psi\sin\phi}$ over $\mathbb{R}$, we prove strict monotonicity and closed-form collapse loads on a reproducible Pythagorean dipping-toe assembly ($\tan \phi = 3/4$, bedding dip $\tan \alpha = 5/12$, $c = 0$): Lean 4 proves $617/342 < 31/15 < 5021/2226 < 131/51$ between associative loads and subcritical non-associative witnesses ($\lambda_{\mathrm{true}} \le 31/15$ for all $\eta \in [0, 5/12]$), analytically exposing a continuous unsafe Davis region $\psi \in (9.16^\circ, 22.62^\circ]$ ($59.5\%$ of $[0, \alpha]$); pairing with exact-$\mathbb{Q}$ `certcheckgeo` lower-bound certificates ($\lambda \ge 31/15$) confirms exact $\lambda_{\mathrm{true}} = 31/15$ at $\psi = 0$ (Davis $-12.7\%$ conservative), $\psi = \arctan(7/24)$ (Davis **$+9.1\%$ unsafe**), and $\psi = \arctan(5/12)$ (Davis **$+16.24\%$ unsafe**), while associative plasticity overshoots by $+24.3\%$.
3. **End-to-End Exact-$\mathbb{Q}$ Verification (`certcheckgeo`) Across 16 Geotechnical Benchmarks & Footing Refinement Study:** Pairing our compiled native Lean 4 verifier (`CertCheckGeo.lean`, `checkGeoTreeRat_sound`) with a simplex-vertex exact-$\mathbb{Q}$ solver across 16 benchmarks in 4 families (multi-wedge slopes, retaining walls, fixed-fan strip footings with an $N$-wedge refinement study, and anchored rock dams), we certify **16/16** benchmarks in 24–112 ms with $\le 1.3 \times 10^{-5}\%$ dual–witness gap ($0.00\%$ to machine precision on 15/16) while rejecting **4/4** tampered certificates.

---

## 1. Introduction & Relation to Paper 10

Limit analysis of soil slopes, gravity retaining walls, strip shallow foundations, and jointed rock abutments commonly relies on associative Mohr–Coulomb plasticity ($\psi = \phi$) because normality guarantees dual convex linear programs (LPs) [Terzaghi 1943; Drucker 1954; Chen 1975; Sloan 2013]. Real granular soils and jointed rocks, however, dilate at angles $0 \le \psi < \phi$, rendering associative collapse loads systematic upper bounds that overestimate stability [Drescher & Detournay 1993; Loukidis & Salgado 2009; Krabbenhoft et al. 2012]. Radenković's safe reduced-friction lower bound ($\phi_{\mathrm{eff}} = \psi$) [Radenković 1961; Casapulla 2001] is frequently infeasible or overly conservative, while Davis's (1968) coaxiality proxy $(\phi^*, c^*)$ has no universal lower-bound guarantee on multi-block assemblies.

**Shared Core vs. Geomechanics Extensions Relative to Paper 10:** Our certification pipeline shares its abstract degree-2 bilinear Positivstellensatz and big-$M$-free sign-disjunction soundness engine ([`FrictionalDuality/BilinearRLT.lean`](../../FrictionalDuality/BilinearRLT.lean): `bilinear_rlt_cert_sound`, `bilinear_sign_split_tree_sound`) and exact-$\mathbb{Q}$ RREF/simplex-vertex lifting paradigm with Paper 10's dry zero-dilation masonry framework. Everything specific to cohesive-frictional dilatant geomechanics is newly formalized here in `GeomechanicsLimit` and `certcheckgeo`: (i) cohesive shear intercepts $c_j \ge 0$ ($C_j = c_j L_j$) in the yield cone and dissipation identity; (ii) general nonzero dilation $\eta_j = \tan\psi_j \in [0, \mu_j]$ modifying the opening cone $d_j^\pm = g_j^\pm - \eta_j(s_j^+ + s_j^-)$, the dissipation defect $(\mu_j - \eta_j) N_j$, and the one-sided slip proof; (iii) symbolic formalization of Davis's parameters $(\phi^*, c^*)$ and exact two-sided breakdown proofs; (iv) cohesive-dilatant split-slip regularization theorems; and (v) the dedicated exact-$\mathbb{Q}$ schema and verifier `GeoAssemblyRat` / `certcheckgeo` (`geomechanics-cert.v1`).

---

## 2. Cohesive-Frictional Contact Mechanics with General Dilation $\psi \in [0, \phi]$

In [`GeomechanicsLimit/CohesiveContact.lean`](../../GeomechanicsLimit/CohesiveContact.lean), a planar discrete rigid-block assembly comprises $n_b$ rigid wedges/blocks and $n_j$ straight Mohr–Coulomb discontinuities. Joint $j$ of length $L_j = 2 h_j > 0$ has cohesion $c_j \ge 0$ ($C_j = c_j L_j$), friction tangent $\mu_j = \tan \phi_j > 0$, and dilation tangent $\eta_j = \tan \psi_j \in [0, \mu_j]$. Compressive endpoint reactions $r_j^\pm \ge 0$ ($N_j = r_j^+ + r_j^-$) and tangential shear $V_j$ satisfy:

$$y_j^+ = c_j L_j + \mu_j N_j + V_j \ge 0, \qquad y_j^- = c_j L_j + \mu_j N_j - V_j \ge 0.$$

Together with equilibrium $\mathbf{E}_k(\lambda, r) = \mathbf{0}$, this defines static admissibility (`GeoStaticallyAdmissible`). Block velocities $u_k = (v_{x,k}, v_{y,k}, \omega_k)$ normalized to unit live power ($P_1(u) = 1$) produce endpoint gaps $g_j^\pm(u)$, slip $v_{t,j}(u) = s_j^+ - s_j^-$ ($s_j^\pm \ge 0$), and dilated opening slacks (`GeoKinematicallyAdmissible`):

$$d_j^\pm(u, s^+, s^-) := g_j^\pm(u) - \eta_j (s_j^+ + s_j^-) \ge 0.$$

A physical `GeoCollapseState` in $\mathcal{C}_{\mathrm{NA}}$ enforces static admissibility, kinematic admissibility, and per-joint complementarity $r_j^+ d_j^+ = r_j^- d_j^- = y_j^+ s_j^+ = y_j^- s_j^- = 0$. The critical non-associative collapse load is $\lambda_{\mathrm{true}} := \inf\{\lambda : (\lambda, r, u, s^+, s^-) \in \mathcal{C}_{\mathrm{NA}}\}$, and we certify exact global lower bounds $L \le \lambda$ for all collapse states in $\mathcal{C}_{\mathrm{NA}}$ (hence $L \le \lambda_{\mathrm{true}}$).

### Theorem 1 (Trial-Mechanism Power Comparison, Dissipation Defect & Minimization Bounds)
1. **Exact collapse dissipation identity (`geo_collapse_dissipation_identity`):** On every physical collapse state $(\lambda, r, u, s^+, s^-) \in \mathcal{C}_{\mathrm{NA}}$,
   $$\lambda + P_0(u) = \sum_{j=0}^{n_j - 1} \bigl( c_j L_j + (\mu_j - \eta_j) N_j \bigr) (s_j^+ + s_j^-) \ge 0,$$
   isolating the non-associativity dissipation defect $(\mu_j - \eta_j) N_j$ (vanishing iff $\eta_j = \mu_j$).
2. **Associative trial-mechanism comparison & minimization (`geo_associative_work_bound`, `geo_associative_upper_bound`, `geo_associative_static_lower_bound`):** For *any* statically admissible pair $(\lambda, r)$ and *any* associative trial mechanism $(\tilde{u}, \tilde{s}^+, \tilde{s}^-)$ ($P_1(\tilde{u}) = 1$, $g_j^\pm(\tilde{u}) \ge \mu_j(\tilde{s}_j^+ + \tilde{s}_j^-)$),
   $$\lambda \le \sum_{j=0}^{n_j - 1} c_j L_j (\tilde{s}_j^+ + \tilde{s}_j^-) - P_0(\tilde{u}).$$
   Minimizing the right-hand side over discrete associative trial mechanisms yields $\lambda_{\mathrm{true}} \le \lambda \le \lambda_{\mathrm{assoc}}$ for every collapse state in $\mathcal{C}_{\mathrm{NA}}$. When $\eta_j = \mu_j$ everywhere, every statically admissible $\hat{\lambda}$ obeys $\hat{\lambda} \le \lambda$, yielding exact convex strong duality $\max_{\mathrm{stat}} \hat{\lambda} = \lambda_{\mathrm{assoc}} = \min_{\mathrm{assoc.\,kin.}} (\sum_j c_j L_j (\tilde{s}_j^+ + \tilde{s}_j^-) - P_0(\tilde{u}))$.
3. **One-sided slip & safe dilatant lower bound (`geo_collapse_one_sided_slip`, `geo_radenkovic_dilation_lower_bound`):** Every collapse state admits an equivalent state with identical $(\lambda, r, u)$ and $s_j^+ = 0 \lor s_j^- = 0$ at every joint; replacing $\mu_j$ by $\eta_j$ ($|\hat{V}_j| \le c_j L_j + \eta_j \hat{N}_j$) yields a provably safe lower bound $\hat{\lambda} \le \lambda$.

*Three-line power derivation:* (1) Exact virtual power (`geo_virtual_power_identity`) for statically admissible $(\lambda, r)$ and trial $\tilde{u}$ ($P_1(\tilde{u}) = 1$) gives $0 = P_0(\tilde{u}) + \lambda + \sum_j (r_j^+ g_j^+(\tilde{u}) + r_j^- g_j^-(\tilde{u}) + V_j v_{t,j}(\tilde{u}))$. (2) Substituting complementarity on $(u, s^+, s^-)$ gives $r_j^\pm g_j^\pm = \eta_j r_j^\pm (s_j^+ + s_j^-)$ and $V_j(s_j^+ - s_j^-) = -(c_j L_j + \mu_j N_j)(s_j^+ + s_j^-)$, yielding the dissipation identity. (3) For any associative trial mechanism $(\tilde{u}, \tilde{s}^+, \tilde{s}^-)$, adding $\sum_j [r_j^+(g_j^+(\tilde{u}) - \mu_j(\tilde{s}_j^+ + \tilde{s}_j^-)) + r_j^-(g_j^-(\tilde{u}) - \mu_j(\tilde{s}_j^+ + \tilde{s}_j^-)) + y_j^+\tilde{s}_j^+ + y_j^-\tilde{s}_j^-] \ge 0$ eliminates $N_j, V_j$ identically, leaving the trial-mechanism inequality.

![Canonical dipping-toe assembly and two-sided breakdown of Davis (1968)](figures/fig1_mohr_coulomb_and_davis_gap.svg)

---

## 3. Davis (1968) Equivalence Breakdown & Cohesive Split-Slip Regularization

In [`GeomechanicsLimit/DavisAndDiscontinuity.lean`](../../GeomechanicsLimit/DavisAndDiscontinuity.lean), we formalize Davis's reduction:

$$\beta(\phi, \psi) = \frac{\cos\psi \cos\phi}{1 - \sin\psi \sin\phi}, \qquad \tan\phi^* = \beta(\phi, \psi)\tan\phi, \qquad c^* = \beta(\phi, \psi)\, c,$$

proving $0 < \beta(\phi, \psi) < 1$, $0 < \tan\phi^* < \tan\phi$, associative recovery $\beta(\phi, \phi) = 1$, zero-dilation limit $\beta(\phi, 0) = \cos\phi$, and strict monotonicity in $\psi \in [0, \phi]$ (`davis_beta_strict_mono`).

### Reproducible Dipping-Toe Specification & Exact Witnesses
- **Blocks:** Block 0 centroid $(1/2, 3/2)$, dead wrench $(0, -3, 0)$, live wrench $(1, 0, 0)$; Block 1 centroid $(11/5, 1/2)$, dead wrench $(0, -5, 0)$, live wrench $(0, 0, 0)$.
- **Joints** ($c = 0$, $\mu = 3/4$, general $\eta \in [0, 3/4]$): Joint 0 (`ground` $\to$ B0) midpoint $(1/2, 0)$, normal $(0, 1)$, $h_0 = 1/2$; Joint 1 (`ground` $\to$ B1, bedding dip $\tan\alpha = 5/12$) midpoint $(11/5, -1/2)$, unit normal $(5/13, 12/13)$, $h_1 = 13/10$; Joint 2 (B0 $\to$ B1) midpoint $(1, 3/4)$, normal $(1, 0)$, $h_2 = 3/4$.
- **Exact subcritical collapse witness ($\forall \eta \in [0, 5/12]$, $\lambda = 31/15$):** Static reactions $(r^+, r^-, V)$ are $r_0 = (0, 19/5, 1)$, $r_1 = (106/195, 38/13, 13/5)$, $r_2 = (16/15, 0, 4/5)$; kinematic velocities are $u_0 = (1, 1/3, -2/3)$, $u_1 = \bigl(\frac{12 + 5\eta}{12(1+\eta^2)}, \frac{12\eta - 5}{12(1+\eta^2)}, 0\bigr)$, with $s^+ = (0, 0, 0)$ and $s^- = \bigl(0, \frac{13}{12(1+\eta^2)}, \frac{5 - 12\eta}{12(1+\eta^2)}\bigr) \ge 0$.

### Theorem 2 (Exact Two-Sided Davis Breakdown & Continuous Unsafe Interval)
On `dippingToeAssembly` ($c = 0$, $\tan\phi = 3/4$, $\tan\alpha = 5/12$):
- **Exact Associative Load (`dippingToe_assoc_exact`):** For every $\mu \in [3/5, 3/4]$, every associative collapse state satisfies $\lambda = \lambda_{\mathrm{assoc}}(\mu) = 1 + \frac{5(12\mu - 5)}{12 + 10\mu - 12\mu^2}$, yielding $\lambda_{\mathrm{assoc}}(3/4) = \mathbf{131/51 \approx 2.5686}$.
- **Subcritical Non-Associative Witness (`dippingToe_subcritical_witness`):** For every $\eta = \tan\psi \in [0, 5/12]$, the explicit witness above attains $\lambda = \mathbf{31/15 \approx 2.0667}$ (so $\lambda_{\mathrm{true}}(\psi) \le 31/15$, associative excess $\ge 128/527 \approx +24.3\%$ unsafe).
- **Two-Sided Breakdown (`davis_pythagorean_values`, `davis_exact_strict_gap`, `davis_exact_5_12_counterexample`):** At $\psi = 0$ ($\tan\phi^* = 3/5$), $\lambda_{\mathrm{Davis}}(0) = \mathbf{617/342 \approx 1.8041}$; at $\psi = \arctan(7/24) \approx 16.26^\circ$ ($\tan\phi^* = 9/13$), $\lambda_{\mathrm{Davis}} = \mathbf{5021/2226 \approx 2.2556}$; at $\psi = \arctan(5/12)$ ($\tan\phi^* = 18/25$), $\lambda_{\mathrm{Davis}} = \mathbf{1499/624 \approx 2.4022}$. Pairing Lean's strict chain $617/342 < 31/15 < 5021/2226 < 131/51$ with `certcheckgeo` lower bounds ($\lambda \ge 31/15$) proves exact $\lambda_{\mathrm{true}} = 31/15$ at $\psi = 0$ (Davis $-12.7\%$ conservative), $\psi = \arctan(7/24)$ (Davis **$+9.1\%$ unsafe**), and $\psi = \arctan(5/12)$ (Davis **$+16.24\%$ unsafe**).
- **Analytical Continuous Unsafe Interval:** Since $\lambda_{\mathrm{assoc}}'(\mu)$ has strictly positive numerator $5((12\mu - 5)^2 + 169) > 0$, solving $\lambda_{\mathrm{assoc}}(\mu^*_{\mathrm{crit}}) = 31/15$ gives $\mu^*_{\mathrm{crit}} = (-185 + \sqrt{61441})/96 \approx 0.654927$ and $\psi_{\mathrm{crit}} \approx 9.164^\circ$ ($\psi_{\mathrm{crit}}/\phi \approx 0.2486$). Hence Davis is analytically proved *strictly unsafe* across the entire continuous interval $\psi \in (9.164^\circ, 22.620^\circ]$ (**59.5%** of $[0, \alpha]$). Independent `certcheckgeo` certificates at 9 additional rational grid points ($\eta \in \{1/10, 1/6, 1/4, 1/3, 5/12\}$ certifying `31/15`; $\eta \in \{11/24, 1/2, 5/8, 3/4\}$ certifying `131/51`; 24–40 ms each; Fig. 1b) confirm the step transition across $\psi = \alpha$.

### Theorem 3 (Cohesive & Dilatant Split-Slip Regularization)
Suppose $N_{\min, j_0} \ge 0$ satisfies $N_{j_0}(r) \ge N_{\min, j_0}$ for every statically admissible $(\lambda, r)$:
1. **`cohesive_loaded_forbids_split_slip`**: In every Level-1 RLT feasible state (`GeoLiftedFeasible`), $(c_{j_0} L_{j_0} + (\mu_{j_0} - \eta_{j_0}) N_{\min, j_0})(s_{j_0}^+ + s_{j_0}^-) \le \lambda + P_0(u)$. Positive cohesion $c_{j_0} > 0$ alone bounds split slip at bounded dissipation even when $N_{\min, j_0} = 0$, and forbids simultaneous yield (`cohesive_no_simultaneous_yield`).
2. **`dilatant_gap_bounds_split_slip`**: Positive dilation $\eta_{j_0} > 0$ geometrically bounds $\eta_{j_0}(s_{j_0}^+ + s_{j_0}^-) \le \min(g_{j_0}^+(u), g_{j_0}^-(u))$.
3. **`cohesive_rlt_discontinuity_repair`**: At bounded $\lambda + P_0(u)$ and normal gaps, diverging split slip requires $c_{j_0} = \eta_{j_0} = N_{\min, j_0} = 0$, and big-$M$-free sign disjunction $s^+ + p = 0 \lor s^- + p = 0$ rules out any positive increment $p > 0$.

---

## 4. End-to-End Certification, 16-Benchmark Audit & Footing Refinement

[`GeomechanicsLimit/RatCheckGeo.lean`](../../GeomechanicsLimit/RatCheckGeo.lean) and [`CertCheckGeo.lean`](../../CertCheckGeo.lean) compile into the native verifier `certcheckgeo` (`checkGeoTreeRat_sound`). All **32 core theorems** pass `scripts/check-axioms.sh` with zero `sorry`, zero warnings, and exclusive dependence on `{propext, Classical.choice, Quot.sound}`. For the associated and reduced-cone *continuum* counterpart (2D Mohr–Coulomb & 3D Drucker–Prager bounded-box footings via exact-$\mathbb{Q}$ SOCP post-projection), see [`ContinuumFEM/ContinuumLimitAnalysis.lean`](../../ContinuumFEM/ContinuumLimitAnalysis.lean) and `certchecklimit` in Paper 8.

![Fixed-fan discrete footing strength vs. continuum bearing capacity across phi and psi](figures/fig2_bearing_capacity_Ngamma.svg)

![Certified multi-wedge slope, active seismic wall, and anchored dam mechanisms](figures/fig3_slope_and_retaining_wall_mechanisms.svg)

| Benchmark | $n_b/n_j$ | $\phi/\psi\ (^\circ)$ | $c$ | Rad. LB | Davis (1968) | Base RLT | **Cert. $L$** | $U_{\mathrm{feas}}$ | Assoc. UB | Lvs | Exact-$\mathbb{Q}$ `certcheckgeo` (ms) |
|---|:---:|:---:|---:|---:|---:|---:|---:|---:|---:|:---:|:---:|
| `slope_dipping_c0_psi0` | 2/3 | 36.9 / 0.0 | 0.00 | infeas | 1.8041 | 2.0667 | **2.0667** | 2.0667 | 2.5686\* | 1 | `31/15` (25 ms) |
| `slope_dipping_c0_psi16` | 2/3 | 36.9 / 16.3 | 0.00 | infeas | 2.2556\* | 2.0667 | **2.0667** | 2.0667 | 2.5686\* | 1 | `31/15` (30 ms) |
| `slope_dipping_coh_psi16` | 2/3 | 36.9 / 16.3 | 0.25 | 1.1162 | 2.9347\* | 2.5928 | **2.5928** | 2.5928 | 3.3143\* | 1 | `1802/695` (29 ms) |
| `slope_3bench_coh_psi0` | 3/5 | 36.9 / 0.0 | 0.20 | infeas | 6.0066 | 8.4114 | **8.4114** | 8.4114 | 9.1539\* | 1 | `1472/175` (36 ms) |
| `slope_3bench_coh_psi16` | 3/5 | 36.9 / 16.3 | 0.20 | 2.8072 | 7.7583 | 8.6563 | **8.6563** | 8.6563 | 9.1539\* | 1 | `10604/1225` (36 ms) |
| `wall_buttress_c0_psi0` | 2/3 | 36.9 / 0.0 | 0.00 | 0.0000 | 3.6000\* | 3.0784 | **3.5714** | 3.5714 | 4.5000\* | 2 | `25/7` (24 ms) |
| `wall_buttress_coh_psi0` | 2/3 | 36.9 / 0.0 | 0.25 | 0.7500 | 4.2000 | 4.3593 | **4.7143** | 4.7143 | 5.2500\* | 2 | `33/7` (24 ms) |
| `wall_active_seismic_psi0` | 2/3 | 36.9 / 0.0 | 0.00 | -0.5714 | 0.3196 | 0.3913 | **0.3913** | 0.3913 | 0.4437\* | 1 | `9/23` (26 ms) |
| `wall_active_seismic_coh_psi14` | 2/3 | 36.9 / 14.0 | 0.10 | -0.0677 | 0.4202 | 0.4675 | **0.4675** | 0.4675 | 0.4675 | 1 | `187/400` (30 ms) |
| `footing_prandtl_phi27_psi0` | 4/7 | 26.6 / 0.0 | 0.00 | -0.0004 | 25.3030 | 35.5852 | **35.5852** | 35.5852 | 35.5852 | 1 | exact $\mathbb{Q}^\dagger$ (55 ms) |
| `footing_prandtl_phi31_psi14` | 4/7 | 31.0 / 14.0 | 0.00 | 7.8702 | 59.3333 | 73.1289 | **73.1289** | 73.1289 | 73.1289 | 1 | `3656443/50000`‡ (39 ms) |
| `footing_prandtl_coh_phi31_psi0` | 4/7 | 31.0 / 0.0 | 0.25 | 3.0315 | 53.5759 | 95.6007 | **95.6007** | 95.6007 | 95.6007 | 1 | exact $\mathbb{Q}^\dagger$ (112 ms) |
| `footing_layered_inclined_psi0` | 2/3 | 36.9 / 0.0 | 0.10 | infeas | 3.5316 | 3.8224 | **3.8224** | 3.8224 | 4.8212\* | 1 | `2389/625` (26 ms) |
| `dam_keyed_c0_psi0` | 3/5 | 36.9 / 0.0 | 0.00 | infeas | 4.2472 | 4.4764 | **4.4764** | 4.4764 | 4.9144\* | 1 | `1231/275` (24 ms) |
| `dam_keyed_anchored_psi16` | 3/5 | 36.9 / 16.3 | 0.25 | 4.5479 | 6.2471\* | 6.0199 | **6.0199** | 6.0199 | 6.6014\* | 1 | `14237/2365` (30 ms) |
| `dam_keyed_anchored_psi27` | 3/5 | 36.9 / 26.6 | 0.25 | 5.4130 | 6.4960 | 6.6014 | **6.6014** | 6.6014 | 6.6014 | 1 | `18517/2805` (39 ms) |

*\* Asterisks mark unsafe overshoots above $U_{\mathrm{feas}}$. On 15/16 rows, `certcheckgeo` exact-$\mathbb{Q}$ bound $L$ matches $U_{\mathrm{feas}}$ to $< 10^{-13}\%$; on ‡`footing_prandtl_phi31_psi14`, simplex backoff yields `3656443/50000` $= 73.128860$ vs. $U_{\mathrm{feas}} = 73.128869$ ($1.2 \times 10^{-5}\%$ gap). † Exact reduced rational bounds are `490200308396842219/13775416170291984` (17-digit den.) and `1150739828396577616450403757907/12036942753955906534976067840` (29-digit den.).*

### Fixed-Fan Footing Strength vs. Continuum Capacity & Wedge-Refinement Sensitivity

Each `certcheckgeo` bound certifies the exact discrete collapse load of a **fixed** $N$-wedge rigid-block assembly—**not** continuum Prandtl/Terzaghi bearing capacity, where slip surfaces freely refine, form symmetric two-sided mechanisms, and re-orient as $\psi$ decreases below $\phi$. Our 4-wedge benchmarks model a **one-sided** active triangle under the full width $B = 2$ driving a single radial fan (whereas symmetric two-sided continuum collapse mobilizes two half-scale fans of width $B/2$), and without internal shear reversal on a fixed monotonic fan the discrete non-associative load coincides with the fixed-fan associative load (`Cert. L = Assoc.`).

Refining the one-sided radial fan from $N = 3$ to $16$ wedges ($n_j = 2N - 1$ joints, $c = 0$) quantifies discretization sensitivity directly:
- **$\phi = \arctan(1/2) \approx 26.57^\circ, \psi = 0^\circ$** (two-sided continuum: Vesić $N_\gamma = 13.59$, Meyerhof $8.80$): on the fixed $18^\circ$ fan, `certcheckgeo` certifies $N_\gamma = 42.5003$ ($N = 3$, 52 ms), $17.7926$ ($N = 4$, 70 ms), and $16.2870$ ($N = 6$, 130 ms, $-8.5\%$ from $N = 4$); on the $\alpha_{\mathrm{fan}} = \phi$ log-spiral, $N \in \{3, 4, 6, 8, 12, 16\}$ converges monotonically as $33.15 \to 19.58 \to 18.39 \to 18.20 \to 18.11 \to 18.09$.
- **$\phi = \arctan(3/5) \approx 30.96^\circ, \psi = 14.04^\circ$** (Vesić $25.85$, Meyerhof $18.45$): on the $20^\circ$ fan, `certcheckgeo` certifies $N_\gamma = 36.5644$ ($N = 4$, 50 ms) and $32.6575$ ($N = 5$, 122 ms, $-10.7\%$), reaching $31.82$ at $N = 6$; on the $\alpha_{\mathrm{fan}} = \phi$ log-spiral, $N \in \{3, 4, 6, 8, 12, 16\}$ converges monotonically as $100.52 \to 39.49 \to 36.17 \to 35.67 \to 35.43 \to 35.36$.

![16-benchmark safety and tightness audit across four geotechnical families](figures/fig4_benchmark_audit_geomech.svg)

Running `./scripts/verify-certs-geo.sh` independently verifies **16/16** exported exact-$\mathbb{Q}$ certificates through Lean 4 `certcheckgeo` (24–112 ms, 10–380 KB) and rejects **4/4** tampered certificates (upward bound shift, negated off-diagonal Positivstellensatz multiplier, invalid dilation $\eta > \mu$, and inflated raw cohesion).
