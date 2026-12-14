# Electronic Supplementary Material (Online Resource 1): Numerical Methodology, Convergence Audits, and Parameter Certificates

**Federico Carrone¹˒², Bautista Chesta¹˒², and Diego Kingston¹˒²**

*¹ Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina*  
*² Stabileo*

*Online Resource 1 accompanying "First Yield Sets the Small-Noise Collapse Exponent in Elastoplastic $P$–$\Delta$ Oscillators"*

---

## Abstract

This Electronic Supplementary Material (Online Resource 1) documents the numerical integrators, statistical estimators, classifier and time-step convergence audits, illustrative Lemma 3.2 parameter certificates, and full tabulated numerical data supporting Section 6 of the accompanying article. All mathematical theorems, propositions, lemmas, and proofs in the main article—including Lemma 3.2 and Theorem 2—are purely analytic and completely self-contained; no proof, definition, or constant in the main article relies on this supplement.

For standalone readability, we recall the governing scalar kinetic Moreau sweeping SDE (main-article equation (2.1)) and physical overdamped reflected diffusion (main-article equation (2.8)):
$$\begin{aligned}
m\,\ddot{q}_t^\varepsilon + c\,\dot{q}_t^\varepsilon + g(q_t^\varepsilon, p_t^\varepsilon) &= \sqrt{\varepsilon}\,\dot{W}_t, \qquad c\,dq_t^\varepsilon = -g(q_t^\varepsilon, p_t^\varepsilon)\,dt + \sqrt{\varepsilon}\,dW_t, \\
p_t^\varepsilon &= \mathcal{P}_{q_y}[q^\varepsilon; p_0](t), \qquad g(q, p) = (1-\theta)k q - (1-\alpha)k p,
\end{aligned}$$
with $a = 1-\theta > 0$, $b = \theta - \alpha$, $S_{\mathrm{yield}} = S_y := c(1-\theta)F_y q_y$, $q_{\mathrm{coll}} = \frac{1-\alpha}{\theta-\alpha} q_y$, and $S_{\mathrm{cons}} = \frac{1-\alpha}{\theta-\alpha} S_{\mathrm{yield}}$ for $\alpha < \theta$.

**Contents:** Section S1 (Methods & Archive Locators, Table S1); Section S2 (Scalar Stopping-Time Ensemble & Convergence Audits, Tables S2–S5); Section S3 (Illustrative Lemma 3.2 Parameter Certificates, Table S6); Section S4 (Overdamped Ratio Convergence); Section S5 (Full Kinetic Damping & Fixed-$c$ Sweeps, Tables S7–S8); Section S6 (Critical Crossovers & Hardening Sweep, Tables S9–S10); Section S7 (Two-Story Frame Audits & Per-Noise Data, Tables S11–S12); Section S8 (Finite-Correlation-Time Ornstein–Uhlenbeck Audit, Tables S13–S15).

---

## S1. Numerical Methods, Estimators, and Reproducibility Archive

Running `code/verify_flagship_a.py` regenerates Blocks 0–5 (`code/flagship_a_data.json`). When the deposited `v3_supplemental_checks` block is present, the script preserves it. Running `code/verify_ou_extension.py` independently regenerates the finite-correlation Ornstein–Uhlenbeck audit (`code/ou_extension_data.json`, Section S8). Table S1 identifies all archived supplemental audits and their locations. Every Monte Carlo run across Sections S2–S8 is integrated with no upper simulation time cap and has **zero censored trajectories**. Unit-mass scaling $m = 1$ (scalar) and $m_1 = m_2 = 1$ (two-story frames) is used throughout with $k = 1$ and $q_y = 1$ unless stated otherwise. We abbreviate $S_y := S_{\mathrm{yield}}$ in compact tables, and record numerical passage times at grid crossings of the static thresholds (with zero overshoot offset) unless noted otherwise.

1. **Second-order kinetic SDEs (scalar and two-story).** Main-article systems (2.1) and (5.1) are integrated via the symmetric BAOAB Langevin splitting of Leimkuhler and Matthews [@LeimkuhlerMatthews2013], pairing exact unit-mass Ornstein–Uhlenbeck velocity substeps (O-step: $v \leftarrow e^{-c\,\Delta t} v + \sqrt{\frac{\varepsilon}{2c}(1 - e^{-2c\,\Delta t})}\,Z$, $Z \sim \mathcal{N}(0, 1)$) with velocity-Verlet drift–kick substeps (B- and A-steps) and exact Moreau return mapping ($p \leftarrow \max(p, q - q_y)$ if $q - p > q_y$; $p \leftarrow \min(p, q + q_y)$ if $q - p < -q_y$) after each half-step position update. For the two-story shear frame (5.1) under rank-one base excitation, a single shared draw $Z \sim \mathcal{N}(0, 1)$ is applied identically to both floor velocities in each Ornstein–Uhlenbeck substep ($v_j \leftarrow e^{-c\,\Delta t} v_j + \sqrt{\frac{\varepsilon}{2c}(1 - e^{-2c\,\Delta t})}\,Z$, $j = 1, 2$).
2. **Deterministic runaway-basin classifier and definition of $\widehat{\tau}_b$.** Runaway-basin membership $(q, v, p) \in \mathcal{B}_{\mathrm{runaway}}$ is tested online via an exact energy screening gate followed by an unforced deterministic midpoint Moreau rollout (`classify_runaway_basin_1d`, nominal $\Delta t_{\mathrm{roll}} = 0.01$, horizon $T_{\mathrm{roll}} = 160$). The screening gate invokes the rollout only when $p = 0$ and $\frac{1}{2}v^2 + \frac{1}{2}a q^2 \ge V_{\mathrm{cons}}(q_{\mathrm{coll}})$, or when $p \ne 0$ and either $|p| \ge p_{\mathrm{coll}}$ or $E_{\mathrm{el}}(q, v, p) \ge \min(V_+(p), V_-(p))$ (whenever $|p| < p_{\mathrm{coll}}$ and $E_{\mathrm{el}} < \min(V_+, V_-)$, the unforced orbit stays strictly inside $|q - p| < q_y$ with decreasing elastic energy and cannot yield or escape). On direct entry, a state obeying $|p| < p_{\mathrm{coll}}$ and $E_{\mathrm{el}}(q, v, p) < \min(V_+(p), V_-(p)) - 10^{-12}$ satisfies an exact sufficient trapping inequality (code `0`), and a state obeying the stricter forward-invariant outward-runaway inequality $\{|q| > q_{\mathrm{coll}} + 3.0,\; q v > 0\} \subset \mathcal{U}$ of main-article Section 2.4 satisfies an exact sufficient escape inequality (code `+1`). Otherwise, the classifier advances a midpoint rollout on $[0, T_{\mathrm{roll}}]$ (testing every node including $t = T_{\mathrm{roll}}$), returning the numerical classification `0` on entering $\{|p| < p_{\mathrm{coll}},\; E_{\mathrm{el}} < \min(V_+, V_-) - 10^{-9}\}$, returning the numerical classification `+1` on entering $\{|q| > q_{\mathrm{coll}} + 3.0,\; q v > 0\}$, and flagging unresolved states as `-1` (without a validated enclosure on the midpoint orbit, post-rollout outcomes are numerical classifications rather than interval-certified proofs). In the SDE driver, the numerical basin-entry time $\widehat{\tau}_b$ is defined as the **first monitored SDE grid time at which `classify_runaway_basin_1d` returns `+1`**: an unresolved `-1` call increments the evaluation-ambiguity counter, supplies no positive detection, and monitoring continues.
3. **Bootstrap and Arrhenius estimators.** All means, paired ratios ($\overline{\tau}_b/\overline{\tau}_c$, $\overline{\tau}_c/\overline{\tau}_y$), paired lags ($\overline{\tau_c - \tau_b}$), and inverse-variance weighted least-squares (WLS) Arrhenius slopes $\hat{\Lambda}$ of $\log\overline{\tau}$ on $1/\varepsilon$ (with delta-method weights $w_k = (\mathrm{mean}_k / \mathrm{SE}_k)^2$ over the full $\varepsilon$-window, accompanied by upper-half tail WLS slopes and adjacent local slopes) carry 95% trajectory-level paired nonparametric percentile bootstrap confidence intervals ($B = 5{,}000$, bootstrap seed 2026).
4. **Log-space overdamped quadrature and SDE cross-check.** To evaluate Proposition 2 down to $\varepsilon = 5 \times 10^{-5}$ without floating-point overflow (where $e^{2c V_0/\varepsilon}$ can exceed $10^{6900}$—for example $e^{16000} \approx 10^{6949}$ at $c = 1, \theta = 0.2, \varepsilon = 5 \times 10^{-5}$, and $e^{32000} \approx 10^{13897}$ at $c = 2$), $R(p)$, $J_\pm(p)$, $\phi(p)$, $Q(p)$, $U(p)$, and $A(0)$ are evaluated entirely in log-space using separate Dawson endpoint terms, scaled complementary error functions ($\operatorname{erfcx}$), stretched boundary-layer coordinates, and exponentially fitted fourth-order Simpson integration, audited across grid sizes $N_{\mathrm{bl}} \in \{5{,}000, 10{,}000, 20{,}000, 40{,}000\}$ and boundary-layer cutoff multipliers $m_{\mathrm{cut}} \in \{25, 50, 100, 200\}$ (`bl_mult`) at fixed $h = \varepsilon/c = 5 \times 10^{-5}$. Direct Euler–Maruyama plus Moreau simulation of $c\,dq = -g\,dt + \sqrt{\varepsilon}\,dW$ provides an independent SDE cross-check of Proposition 2.
5. **Two-story deterministic optimal control.** Numerically feasible single-path collapse candidates for $S_{\mathrm{path}}^{(2\text{-DOF})}$ are computed via exact discrete-adjoint reverse-mode gradients of a Strang-split Moreau integrator ($T = 60$, piecewise-constant mesh $h = 0.025$) minimized with multi-start L-BFGS-B under quadratic terminal-penalty continuation, and independently audited by RK4 forward rollout for signed unclipped displacement margins ($\max_t |d_i(t)| - d_{i,\mathrm{coll}} > 0$), fixed-control RK4 substepping ($n_{\mathrm{sub}} \in \{1, 2, 4, 8, 16\}$), horizon sensitivity ($T \in \{40, 60, 80\}$), and control-mesh halving ($h = 0.025 \to 0.0125$).
6. **Overdamped finite-correlation Ornstein–Uhlenbeck integrator.** Main-article system (4.29) is integrated in `code/verify_ou_extension.py` using the exact 2D Gaussian linear transition $\mathbf{\Phi}_{\Delta t} = e^{\mathbf{A}_{\mathrm{od}}\Delta t}$ and exact Cholesky increment covariance $\mathbf{Q}_{\Delta t} = \varepsilon(\boldsymbol{\Sigma}_{\mathrm{od}} - \mathbf{\Phi}_{\Delta t}\boldsymbol{\Sigma}_{\mathrm{od}}\mathbf{\Phi}_{\Delta t}^T)$ around the shifted equilibrium $(\ell p_n, 0)$, followed by exact Moreau play projection onto $|q - p| \le q_y$. This scheme is exact in law inside the elastic strip, preserves discrete-time monotonicity of the plastic response $M_n$ prior to reverse yield, and agrees to machine precision between its pure-NumPy reference and C implementation.

<!-- table-caption keep -->
**Table S1. Reproducibility archive locators in `code/verify_flagship_a.py`, `code/flagship_a_data.json`, `code/verify_ou_extension.py`, and `code/ou_extension_data.json`.**

| Audit or dataset | Archive locator / identifier | Section |
|:---|:---|:---|
| Deterministic basin classifier | `verify_flagship_a.py`: `classify_runaway_basin_1d` (codes `0`, `+1`, `-1`) | S1, S2 |
| Blocks 0–5 main datasets (regenerated by `verify_flagship_a.py`) | `flagship_a_data.json` (Blocks 0–5) | S2–S7 |
| Archived same-seed 16,500-path outward & step audit | `flagship_a_data.json`: `v3_supplemental_checks.v4_basin_outward_and_step_audit` | S2 |
| Archived five pre-yield fine-step reruns ($\Delta t_{\mathrm{roll}} = 0.0002$) | `flagship_a_data.json`: `v3_supplemental_checks.v4_pre_yield_5_detections_dt0002` | S2 |
| Archived Lemma 3.2 lower-face scan & all-state ceilings | `flagship_a_data.json`: `v3_supplemental_checks`, `v4_table2_all_state_ceilings` | S3 |
| Overdamped ratio & critical/crossover quadrature | `flagship_a_data.json`: `Block 3`, `v3_supplemental_checks` (`bl_mult`) | S4, S6 |
| Archived two-story fixed-control RK4 substepping checks | `flagship_a_data.json`: `v3_supplemental_checks` | S7 |
| Finite-correlation OU Gramian, MC, refinement & drawdown audits (regenerated by `verify_ou_extension.py`) | `ou_extension_data.json`: `analytic_audits`, `main_sweep`, `step_refinement_audit`, `drawdown_diagnostic` | S8 |

---

## S2. Scalar Stopping-Time Ensemble, Classifier, and Time-Step Convergence Audits

Table S2 reports the complete simultaneous measurements of grid-detected first yield $\widehat{\tau}_y$, numerical rollout-detected runaway-basin entry $\widehat{\tau}_b$ (first monitored grid time returning `+1`), and static-threshold collapse crossing $\widehat{\tau}_c$ (grid crossings of $|q_t^\varepsilon| \ge q_{\mathrm{coll}}$, with zero overshoot offset) summarized in Section 6.1 and Figure 6 of the main article ($N = 1{,}500$ trajectories per $\varepsilon$, $\Delta t = 0.02$, $T_{\mathrm{roll}} = 160$, zero censored trajectories, paired bootstrap 95% CIs).

<!-- table-caption keep -->
**Table S2. Simultaneous measurements of mean grid-detected first-yield ($\widehat{\tau}_y$), numerical rollout-detected basin entry ($\widehat{\tau}_b$), and static-threshold collapse crossing ($\widehat{\tau}_c$, zero overshoot offset) times for the kinetic SDE (2.1) ($N = 1{,}500$ trajectories per $\varepsilon$, $\Delta t = 0.02$, $T_{\mathrm{roll}} = 160$, zero censored trajectories, paired bootstrap 95% CIs; UB = one-sided 95% Clopper–Pearson upper bound; WLS = weighted least-squares Arrhenius slope over full and upper-half tail windows).**

| $\varepsilon$ | $\overline{\tau}_y$ | $\overline{\tau}_b$ | $\overline{\tau}_c$ | $\overline{\tau}_b/\overline{\tau}_c$ [95% CI] | $\overline{\tau_c - \tau_b}$ [95% CI] | $\widehat{\tau}_b < \widehat{\tau}_y$ (95% UB) |
|---:|---:|---:|---:|:---|:---|:---|
| **$\theta = 0.5,\; c = 1.0$ ($S_{\mathrm{yield}} = 0.5000,\; S_{\mathrm{cons}} = 1.0000$)** | | | | | | |
| 0.300 | 25.04 | 61.89 | 66.87 | 0.92549 [0.91961, 0.93111] | 4.98 [4.62, 5.36] | 5/1500 (0.33%; UB 0.70%) |
| 0.220 | 45.11 | 121.66 | 126.37 | 0.96273 [0.95979, 0.96558] | 4.71 [4.37, 5.06] | 0/1500 (UB 0.20%) |
| 0.160 | 106.21 | 288.24 | 293.27 | 0.98286 [0.98140, 0.98419] | 5.03 [4.66, 5.41] | 0/1500 (UB 0.20%) |
| 0.120 | 298.36 | 840.48 | 845.35 | 0.99424 [0.99378, 0.99468] | 4.87 [4.54, 5.22] | 0/1500 (UB 0.20%) |
| 0.090 | 1,195.48 | 3,373.50 | 3,378.34 | 0.99857 [0.99845, 0.99868] | 4.83 [4.49, 5.19] | 0/1500 (UB 0.20%) |
| 0.072 | 4,676.07 | 13,523.59 | 13,528.47 | 0.99964 [0.99961, 0.99967] | 4.89 [4.54, 5.27] | 0/1500 (UB 0.20%) |
| *Full WLS* | *0.4964* [0.4910, 0.5020] | *0.5084* [0.5043, 0.5125] | *0.5023* [0.4983, 0.5063] | — | — | — |
| *Tail WLS* | *0.4954* [0.4830, 0.5080] | *0.5001* [0.4908, 0.5092] | *0.4991* [0.4898, 0.5082] | — | — | — |
| **$\theta = 0.2,\; c = 1.0$ ($S_{\mathrm{yield}} = 0.8000,\; S_{\mathrm{cons}} = 4.0000$)** | | | | | | |
| 0.320 | 43.42 | 401.50 | 405.15 | 0.99099 [0.99040, 0.99155] | 3.65 [3.44, 3.87] | 0/1500 (UB 0.20%) |
| 0.240 | 101.86 | 955.62 | 959.38 | 0.99608 [0.99582, 0.99634] | 3.76 [3.54, 3.98] | 0/1500 (UB 0.20%) |
| 0.180 | 308.34 | 3,038.55 | 3,042.65 | 0.99865 [0.99857, 0.99873] | 4.10 [3.88, 4.33] | 0/1500 (UB 0.20%) |
| 0.140 | 1,071.33 | 10,319.73 | 10,323.58 | 0.99963 [0.99960, 0.99965] | 3.86 [3.64, 4.07] | 0/1500 (UB 0.20%) |
| 0.110 | 5,205.40 | 49,272.69 | 49,276.51 | 0.99992 [0.99992, 0.99993] | 3.81 [3.60, 4.03] | 0/1500 (UB 0.20%) |
| *Full WLS* | *0.7999* [0.7895, 0.8102] | *0.8037* [0.7984, 0.8090] | *0.8024* [0.7972, 0.8077] | — | — | — |
| *Tail WLS* | *0.7999* [0.7792, 0.8202] | *0.7889* [0.7782, 0.7997] | *0.7886* [0.7779, 0.7993] | — | — | — |

At $\theta = 0.5$, the full-window $\widehat{\tau}_b$ CI ([0.5043, 0.5125], point estimate 0.5084) explicitly excludes 0.5000 (concurrent with the finite-noise rise in $\overline{\tau}_b/\overline{\tau}_c$ from 0.9255 to 0.9996), whereas all three upper-half tail CIs enclose 0.5000 (0.5001 [0.4908, 0.5092] for $\widehat{\tau}_b$, 0.4991 [0.4898, 0.5082] for $\widehat{\tau}_c$). At $\theta = 0.2$, all three full-window CIs enclose 0.8000, whereas the upper-half tail CIs for $\widehat{\tau}_b$ ([0.7782, 0.7997]) and $\widehat{\tau}_c$ ([0.7779, 0.7993]) explicitly exclude 0.8000; across both regimes, the fitted slopes are sensitive to the noise window, so full- and tail-window fits are reported jointly as finite-noise window-sensitivity diagnostics rather than claiming elimination of finite-noise bias. Likewise, the five positive pre-yield detections at $\theta = 0.5, \varepsilon = 0.300$ and the zero-count upper limits (0/1,500, 95% Clopper–Pearson upper bound 0.20%) provide finite-noise frequency evidence without measuring the asymptotic pre-yield suppression rate $-(S_{\mathrm{cons}} - S_{\mathrm{yield}})$, and the observed paired lag $\overline{\tau_c - \tau_b}$ (4.71–5.03 at $\theta = 0.5$, 3.65–4.10 at $\theta = 0.2$) is an empirical finite-noise observation without asserting an asymptotic $O(1)$-lag theorem.

Because an uncertified fixed-step midpoint continuation can misclassify states lying within discretization error of the separatrix (even though the direct entry inequalities are exact), Table S3 audits rollout horizon, outward criterion, and rollout step size. Throughout, **unresolved auxiliary evaluations** (individual calls to `classify_runaway_basin_1d` returning `-1`, which supply no positive detection while monitoring continues) are distinct from **censored trajectories** (0 censored trajectories across all ensembles): in the main Table S2 ensemble (11 runs, 16,500 trajectories, 0 censored, nominal $\Delta t_{\mathrm{roll}} = 0.01, T_{\mathrm{roll}} = 160$, where en dashes denote first-to-last seed endpoints), the seed ranges are 15500–20095 at $\theta = 0.5$ (0 unresolved evaluations) and 15200–18876 at $\theta = 0.2$ (1–3 unresolved evaluations per $\varepsilon$, totaling **8 unresolved evaluations** at nominal $\Delta t_{\mathrm{roll}} = 0.01$ and **9 unresolved evaluations** upon $4\times$ refinement to $\Delta t_{\mathrm{roll}} = 0.0025$, with 0/16,500 recorded $\widehat{\tau}_b$ detections changed); separately, the independent horizon-sweep ensemble ($N = 1{,}000$, seeds 14101–14102 at $\theta = 0.5$ and 14201–14202 at $\theta = 0.2$, 0 censored) records 1 and 0 unresolved evaluations at $\theta = 0.5$ and 4 and 0 at $\theta = 0.2$ under $T_{\mathrm{roll}} = 160$.

<!-- table-caption keep -->
**Table S3. Rollout-horizon, outward-criterion, and step-refinement audits for the basin classifier (0 censored trajectories across every run; unresolved `-1` evaluations reported separately).**

| Audit test | Parameters and sample | Seeds | Outcome on $\widehat{\tau}_b$ and unresolved evaluations |
|:---|:---|:---|:---|
| Horizon sweep $T_{\mathrm{roll}} \in \{40, 80, 160\}$ ($\Delta t_{\mathrm{roll}} = 0.01$, $\Delta t = 0.02$) | Separate ensemble: $\theta = 0.5$, $\varepsilon \in \{0.16, 0.09\}$, $N = 1{,}000$ | 14101, 14102 | $\max|\Delta\widehat{\tau}_b| = 0.0$ across all three horizons (0 paths changed; all paired lags $\widehat{\tau}_c - \widehat{\tau}_b$ and pre-yield indicators unchanged; 1 and 0 unresolved evaluations at $T_{\mathrm{roll}} = 160$) |
| Horizon sweep $T_{\mathrm{roll}} \in \{40, 80, 160\}$ ($\Delta t_{\mathrm{roll}} = 0.01$, $\Delta t = 0.02$) | Separate ensemble: $\theta = 0.2$, $\varepsilon \in \{0.24, 0.14\}$, $N = 1{,}000$ | 14201, 14202 | $T_{\mathrm{roll}} = 40$ leaves 104 and 136 near-separatrix calls unresolved (93 and 125 exit times shift from 40 to 80); $80 \to 160$ gives $\max|\Delta\widehat{\tau}_b| = 0.0$ (0 paths changed; all paired lags and pre-yield indicators unchanged; 4 and 0 unresolved evaluations at $T_{\mathrm{roll}} = 160$) |
| Outward criterion $|q| > q_{\mathrm{coll}} + 3.0,\; q v > 0$ vs. velocity-unconstrained exterior check | All 11 Table S2 runs ($16{,}500$ trajectories, $\Delta t_{\mathrm{roll}} = 0.01$) | Table S2 seeds (15500–20095; 15200–18876) | 0/16,500 recorded $\widehat{\tau}_b$ detections changed; 0 inward-exterior calls observed |
| $4\times$ rollout-step refinement $\Delta t_{\mathrm{roll}} = 0.01 \to 0.0025$ ($T_{\mathrm{roll}} = 160$, outward criterion) | All 11 Table S2 runs ($16{,}500$ trajectories, 0 censored) | Table S2 seeds | 0/16,500 recorded $\widehat{\tau}_b$ detections changed ($\max|\Delta\widehat{\tau}_b| = 0.0$); unchanged paired lags and pre-yield counts (5/1,500 and 0/1,500); unresolved (`-1`) auxiliary evaluations across all 16,500 paths are 8 (nominal) and 9 (refined), all at $\theta = 0.2$ |
| $50\times$ fine-step recheck $\Delta t_{\mathrm{roll}} = 0.0002$ on all 5 pre-yield detections | Table S2 $\theta = 0.5, \varepsilon = 0.300$ (5 paths) | 15500 | All 5/5 numerical rollouts enter $\{|q| > q_{\mathrm{coll}} + 3.0 = 5.0,\; q v > 0\} \subset \mathcal{U}$ from virgin states with $H_0 \in [1.283, 1.774] > V_{\mathrm{cons}}(q_{\mathrm{coll}}) = 0.500$ in rollout times 11.04–16.97 |

Tables S4 and S5 audit time-step discretization sensitivity across the overdamped Euler–Maruyama SDE (against exact Proposition 2 quadrature), the scalar kinetic BAOAB integrator, and both two-story BAOAB frames.

<!-- table-caption keep -->
**Table S4. Overdamped Euler–Maruyama time-step convergence against exact Proposition 2 quadrature ($\theta = 0.2, \alpha = 0, c = 1.5, \varepsilon = 0.35$, grid crossings of static threshold $q_{\mathrm{stop}} = 5.0$ with zero overshoot offset, $N = 4{,}000$ per $\Delta t$; exact references $T_{\mathrm{yield}} = 31.1351$, $T_{\mathrm{coll}} = 307.582$; differences computed from full-precision archived values before rounding).**

| $\Delta t$ | Seed | $T_y$ [95% CI] | Diff from ref. | $T_c$ [95% CI] | Diff from ref. |
|---:|---:|:---|---:|:---|---:|
| 0.0010 | 12000 | 32.280 [31.285, 33.256] | $+1.145$ | 321.01 [316.12, 325.94] | $+13.43$ |
| 0.0005 | 12777 | 32.368 [31.377, 33.350] | $+1.233$ | 316.93 [311.84, 322.22] | $+9.35$ |
| 0.0002 | 13554 | 31.575 [30.638, 32.494] | $+0.440$ | 312.48 [307.70, 317.30] | $+4.89$ |
| 0.0001 | 14331 | 31.882 [30.956, 32.823] | $+0.747$ | 311.47 [306.63, 316.40] | $+3.89$ |

Discrete-time Euler–Maruyama monitoring exhibits positive exit-overshoot bias; at $\Delta t = 0.0001$, both marginal 95% confidence intervals simultaneously contain their exact Proposition 2 references. Fitting the $O(\sqrt{\Delta t})$ bias model $T(\Delta t) = T_0 + c_1\sqrt{\Delta t}$ for this reflected-play observable via WLS yields continuum extrapolations $T_{y,0} = 31.457 \pm 0.621$ ([30.239, 32.675], enclosing 31.1351, with slope $c_1 = 28.9 \pm 29.9$ not statistically resolving a positive coefficient) and $T_{c,0} = 306.53 \pm 3.21$ ([300.24, 312.82], enclosing 307.582, with $c_1 = 457.4 \pm 152.8$).

<!-- table-caption keep -->
**Table S5. Kinetic BAOAB time-step checks for the scalar oscillator ($\theta = 0.5, c = 1.0, \varepsilon = 0.12$, grid crossings of $q_{\mathrm{stop}} = 2.0$ with zero overshoot offset, $N = 4{,}000$) and both two-story frames ($N = 2{,}000$, grid crossings of static collapse thresholds with zero overshoot offset).**

| System and target | $\Delta t$ | Seed | $T_y$ [95% CI] | $T_b$ [95% CI] | $T_c$ [95% CI] | Paired $\overline{\tau_c - \tau_b}$ [95% CI] |
|:---|---:|---:|:---|:---|:---|:---|
| Scalar ($\theta = 0.5, c = 1.0, \varepsilon = 0.12$) | 0.020 | 11000 | 295.23 [286.35, 304.26] | 837.98 [820.01, 856.36] | 842.76 [824.77, 861.30] | 4.789 [4.577, 5.007] |
| Scalar ($\theta = 0.5, c = 1.0, \varepsilon = 0.12$) | 0.010 | 11777 | 296.57 [287.44, 306.09] | 850.02 [831.37, 869.09] | 855.11 [836.47, 874.15] | 5.088 [4.867, 5.323] |
| Scalar ($\theta = 0.5, c = 1.0, \varepsilon = 0.12$) | 0.005 | 12554 | 296.17 [286.75, 305.47] | 828.09 [809.59, 847.41] | 833.37 [814.90, 852.67] | 5.278 [5.048, 5.517] |
| 2-DOF Remark 5.1 ($\varepsilon = 0.115, d_{i,\mathrm{stop}} = 10/9$) | 0.010 | 55001 | 1,313.53 [1,257.52, 1,370.48] | — | 1,539.71 [1,476.53, 1,604.95] | — |
| 2-DOF Remark 5.1 ($\varepsilon = 0.115, d_{i,\mathrm{stop}} = 10/9$) | 0.005 | 55002 | 1,259.98 [1,208.16, 1,314.07] | — | 1,477.23 [1,415.70, 1,539.51] | — |
| 2-DOF Contrast ($\varepsilon = 0.120, d_{1,\mathrm{stop}} = 10/3$) | 0.020 | 65001 | 209.71 [200.55, 218.94] | — | 1,072.37 [1,044.11, 1,101.88] | — |
| 2-DOF Contrast ($\varepsilon = 0.120, d_{1,\mathrm{stop}} = 10/3$) | 0.010 | 65002 | 205.64 [196.71, 214.69] | — | 1,061.35 [1,033.69, 1,088.94] | — |

As a descriptive check (rather than a formal equivalence test), the pairwise 95% confidence intervals for $T_y$, $T_b$, and $T_c$ intersect across every pair of scalar step sizes ($\Delta t \in \{0.020, 0.010, 0.005\}$), and the same pairwise interval overlap holds on both two-story frames. On the scalar paired difference, refining $\Delta t = 0.020 \to 0.010 \to 0.005$ increases the estimated paired lag $\overline{\tau_c - \tau_b}$ from 4.789 [4.577, 5.007] through 5.088 [4.867, 5.323] to 5.278 [5.048, 5.517] (and shifts $\overline{\tau}_b/\overline{\tau}_c$ from 0.99432 [0.99403, 0.99460] through 0.99405 [0.99374, 0.99435] to 0.99367 [0.99335, 0.99397]), documenting finite-noise step-size sensitivity over the tested steps rather than establishing an asymptotic lag scale or exponential clock.

---

## S3. Illustrative Parameter Certificates for Lemma 3.2

The proof of Lemma 3.2 in Appendix A.4 of the main article is purely analytic and does not depend on numerical verification. As an independent numerical consistency check, Table S6 audits five strictly admissible parameter tuples $(p_0, \delta_*, \delta', \gamma, r, \kappa, \eta, \rho)$ satisfying all 24 inequalities of the parameter hierarchy in Appendix A.4—including the saddle-safety condition $\delta' \le \frac{1}{2}\delta_*$ in (3.8), the virgin-strip exclusion $\sqrt{2/a}\,r < \frac{b}{a}\gamma$, $3 c a p_0 \le \eta/8$, the unit-bridge cap $\le \kappa/8$, and the last-cell cost cap $< S_{\mathrm{yield}}/4$—spanning underdamped ($c = 0.2$), intermediate ($c = 1.0$), and overdamped ($c = 3.0$) damping with $\alpha \in \{0, 0.1\}$. Panel A prints rounded parameter values for legibility; all 24 admissibility inequalities and all RK4 audits are evaluated on the full-precision inputs archived in `code/flagship_a_data.json`.

For each regime, Table S6 compares RK4 quadrature of the ideal Phases 1–2 trajectories against the exact work expression $B_+(p) + 2c W_{\mathrm{pl}}(p, \delta')$ on three legs: core launch $0 \to \frac{3}{2} p_0$, worst outer step $p_0 \to p_0 + \delta'$, and pre-saddle outer step $p_{\mathrm{coll}} - \delta_* \to p_{\mathrm{coll}} - \delta_* + \delta'$. This ideal-leg comparison is distinct from the finite-bridge concatenated inequality (3.9), which additionally includes the truncation/bridge residual $I_{\mathrm{bridge}} - 2c E_{\mathrm{cut}}$ (the worst unit-time cubic Hermite bridge action is independently verified below $\kappa/16$). Across all displayed legs, $|I_{\mathrm{RK4}} - I_{\mathrm{exact}}| \le 4.79 \times 10^{-13}$. Note also that $\max|s|_{\mathrm{P1}}$ reports the maximum over sampled pre-junction times strictly prior to the common Phase-1/Phase-2 yield junction $s(t_1) = +1$, since $\sup_{t < t_1} |s(t)| = 1$ on the continuous open interval.

To verify the last-cell cost cap analytically over *all* states $(q_0, v_0, p) \in \mathcal{N}_r$ with $p \in [p_{\mathrm{coll}} - \delta_*, p_{\mathrm{coll}} + \gamma)$—rather than relying solely on the dense 360-angle lower-face scan on $p = p_{\mathrm{coll}} - \delta_*$ or the box-corner stress test $(q_0, v_0) = (q_{\mathrm{eq}} - \sqrt{2/a}\,r, -\sqrt{2}\,r)$ (which lies outside $\mathcal{N}_r$ at $E_{\mathrm{el}} = 2 r^2$)—write the cubic push on $[0, 2]$ in scaled time $x = t/2 \in [0, 1]$ with span $D := q_{\mathrm{coll}} + 2\gamma - q_0$ as $q(2x) = q_0 + D(3x^2 - 2x^3) + 2 v_0 x(1 - x)^2$. Define the worst-case state and displacement bounds
$$Z := \sqrt{\frac{2}{a}}\,r, \qquad W := \sqrt{2}\,r, \qquad D_{\max} := 2\gamma + \frac{a+b}{a}\delta_* + Z, \qquad D_{\min} := 2\gamma - \frac{a+b}{a}\gamma - Z, \qquad d := (-D_{\min})_+ + \frac{8}{27} W,$$
which certify uniform non-reversal $q(t) - p(t) \ge 0.943 > 0$ across all five rows. Splitting $q'' + c q' = D A_c(x) + v_0 B_c(x)$ into the deterministic basis profiles
$$A_c(x) := \frac{3}{2} - 3x + 3 c x(1 - x), \qquad B_c(x) := 3x - 2 + c(1 - 4x + 3x^2),$$
whose $L^2(0, 1)$ norms equal $\lVert A_c\rVert_{L^2}^2 = \frac{3}{4} + \frac{3}{10} c^2$ and $\lVert B_c\rVert_{L^2}^2 = 1 - \frac{1}{2} c + \frac{2}{15} c^2$, and bounding the restoring force uniformly by $|g(q, p)| \le G := \max\{b\delta_*,\, a(Z + d),\, 2b\gamma + (a+b)d\}$ yields the closed-form all-state ceiling
$$I_2[u] \le \left[D_{\max}\sqrt{\frac{3}{4} + \frac{3}{10}c^2} + W\sqrt{1 - \frac{1}{2}c + \frac{2}{15}c^2} + G\right]^2.$$
Across the five rows, the outward-rounded all-state ceilings are 0.1245, 0.0211, 0.3665, 0.0174 (unrounded 0.017327), and 0.0211—each strictly below $S_{\mathrm{yield}}/4$.

<!-- table-caption keep -->
**Table S6 (Panel A). Illustrative strictly admissible parameter tuples for Lemma 3.2 (rounded values shown; all 24 admissibility inequalities verified at full precision per row).**

| Regime $(\theta, \alpha, c)$ | $S_{\mathrm{yield}}$ | $p_0$ | $\delta_*$ | $\delta'$ | $\gamma$ | $r$ | $\kappa$ | $\eta$ | $\rho$ |
|:---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| $(0.2, 0.0, 1.0)$ | 0.8000 | 0.050 | 0.2000 | $1.125 \times 10^{-3}$ | 0.02500 | $1.98 \times 10^{-3}$ | $5.0 \times 10^{-3}$ | 1.0560 | $1.56 \times 10^{-3}$ |
| $(0.2, 0.0, 0.2)$ | 0.1600 | 0.003 | 0.1000 | $1.406 \times 10^{-5}$ | 0.00866 | $3.42 \times 10^{-4}$ | $6.0 \times 10^{-5}$ | 0.0127 | $9.77 \times 10^{-5}$ |
| $(0.2, 0.0, 3.0)$ | 2.4000 | 0.050 | 0.2000 | $1.125 \times 10^{-3}$ | 0.02500 | $1.98 \times 10^{-3}$ | $1.5 \times 10^{-2}$ | 3.1680 | $1.56 \times 10^{-3}$ |
| $(0.3, 0.1, 0.2)$ | 0.1400 | 0.003 | 0.0875 | $1.607 \times 10^{-5}$ | 0.00854 | $3.61 \times 10^{-4}$ | $6.0 \times 10^{-5}$ | 0.0111 | $9.77 \times 10^{-5}$ |
| $(0.5, 0.0, 1.0)$ | 0.5000 | 0.050 | 0.0500 | $1.125 \times 10^{-3}$ | 0.00625 | $1.56 \times 10^{-3}$ | $1.25 \times 10^{-2}$ | 0.6600 | $6.25 \times 10^{-3}$ |

<!-- table-caption keep -->
**Table S6 (Panel B). Ideal Phases 1–2 RK4 Moreau action audit ($|I_{\mathrm{RK4}} - I_{\mathrm{ex}}| \le 4.79 \times 10^{-13}$) and last-cell push bounds (lower-face 360-angle max / box corner / analytic all-state $L^2$ ceiling vs. $S_y/4$, with $S_y := S_{\mathrm{yield}}$).**

| Regime $(\theta, \alpha, c)$ | Single-scale at $p_0$ | Core launch $0 \to \frac{3}{2} p_0$ ($|I_{\mathrm{RK4}} - I_{\mathrm{ex}}|$) | Outer step $p_0 \to p_0+\delta'$ ($I - S_y$; cap $-2\kappa$) | Sampled $\max|s|_{\mathrm{P1}}$ | Pre-saddle $I_{\mathrm{RK4}}$ | Last push: lower face / box corner / all-state cap ($< S_y/4$) |
|:---|---:|:---|:---|---:|---:|:---|
| $(0.2, 0.0, 1.0)$ | **0.8586** ($> S_y$) | 0.918875 ($1.33 \times 10^{-13}$) | 0.781902 ($-0.01810$; $-0.01000$) | 0.999979 | 0.002090 | 0.106396 / 0.107261 / 0.1245 ($< 0.200$) |
| $(0.2, 0.0, 0.2)$ | **0.1607** ($> S_y$) | 0.161439 ($9.25 \times 10^{-14}$) | 0.159765 ($-0.000235$; $-0.000120$) | 0.999998 | 0.000100 | 0.016853 / 0.016909 / 0.0211 ($< 0.040$) |
| $(0.2, 0.0, 3.0)$ | **2.5759** ($> S_y$) | 2.756625 ($4.13 \times 10^{-13}$) | 2.345707 ($-0.05429$; $-0.03000$) | 0.999980 | 0.006269 | 0.336242 / 0.337954 / 0.3665 ($< 0.600$) |
| $(0.3, 0.1, 0.2)$ | **0.1406** ($> S_y$) | 0.141259 ($1.18 \times 10^{-13}$) | 0.139765 ($-0.000235$; $-0.000120$) | 0.999998 | 0.000088 | 0.013943 / 0.014000 / 0.0174 ($< 0.035$) |
| $(0.5, 0.0, 1.0)$ | 0.4975 ($< S_y$) | 0.572187 ($2.60 \times 10^{-14}$) | 0.452318 ($-0.04768$; $-0.02500$) | 0.999984 | 0.001306 | 0.015903 / 0.016192 / 0.0211 ($< 0.125$) |

Across all four regimes satisfying $\theta < \frac{1+\alpha}{2}$ (rows 1–4 of Table S6), the single-scale step $\delta' = p_0$ costs strictly more than $S_{\mathrm{yield}}$ (confirming main-article equation (3.2)), whereas the admissible two-scale step strictly beats the uniform outer margin $-2\kappa = -c b p_0$ across all five rows. Every audited Phase-1 leg remains strictly elastic on sampled pre-junction times ($\max|s|_{\mathrm{P1}} < 1$, retaining the continuous open-interval distinction $\sup_{t < t_1}|s(t)| = 1$ at the yield junction), every phase avoids reverse yield, the pre-saddle step endpoint $p_{\mathrm{coll}} - \delta_* + \delta' \le p_{\mathrm{coll}} - \frac{1}{2}\delta_*$ remains strictly below $p_{\mathrm{coll}}$, and the last-cell push reaches $\mathcal{B}_{\mathrm{runaway}}$ with its analytic all-state ceiling strictly below $S_{\mathrm{yield}}/4$.

For visual readability in Figure 3 (Section 3.2) of the main article, both panels display illustrative macro-steps outside the full pre-saddle cap (3.8) (where Table S6 row 1 uses $\delta' = 0.001125 < 0.00125$ at $\delta_* = 0.20$): panel (a) uses $p = 1.0, \delta' = 0.0625$ ($\theta = 0.2, \alpha = 0, c = 1.0$), where the Phase-1/Phase-2 junction has $E_{\mathrm{el}}(t_1) = 0.252 > V_+(p + \delta') = 0.216$ while staying inside the non-reversal contour $V_-(p + \delta') = 0.641$ and Phase-3 rebound decays within $E_{\mathrm{el}} \le 0.216 \ll 0.641$; panel (b) sweeps $\delta'/p_0$ at illustrative $p_0 = 0.05$ contrasting $\delta' = p_0$ ($1.073 > 1$) against the illustrative decoupled step $\delta' = \frac{b}{4a} p_0 = 0.003125$ ($0.981 < 0.9875 < 1$), where ideal Phases 1–2 RK4 quadrature agrees with the exact work formula to $1.30 \times 10^{-13}$.

---

## S4. Overdamped Ratio Grid, Cutoff, and Small-Noise Convergence (Theorem 3)

At fixed $h = \varepsilon/c = 5 \times 10^{-5}$, refining the boundary-layer grid $N_{\mathrm{bl}} = 5{,}000 \to 10{,}000 \to 20{,}000 \to 40{,}000$ produces converged eight-digit values 2.83192389 ($\lambda = 1$; grid difference from 20,000 to 40,000 points: $1.64 \times 10^{-14}$), 4.99997542 ($\lambda = 2$; diff $1.07 \times 10^{-13}$), 9.88881760 ($\lambda = 4$; diff $1.10 \times 10^{-13}$), and 23.83048463 ($\lambda = 9$; diff $2.06 \times 10^{-13}$). Independently varying the boundary-layer cutoff multiplier $m_{\mathrm{cut}} \in \{25, 50, 100, 200\}$ (`bl_mult`) at $N_{\mathrm{bl}} = 20{,}000$ shifts the four ratios relative to the reference $m_{\mathrm{cut}} = 50$ by at most $2.05 \times 10^{-12}$, $7.80 \times 10^{-12}$, $6.67 \times 10^{-12}$, and $7.26 \times 10^{-12}$, with full max–min ranges across $\{25, 50, 100, 200\}$ of $2.07 \times 10^{-12}$, $7.88 \times 10^{-12}$, $6.75 \times 10^{-12}$, and $7.37 \times 10^{-12}$.

Across all tested grid-refinement and cutoff-sensitivity checks, the quadrature variations remain below $8 \times 10^{-12}$ (sensitivity diagnostics rather than a certified absolute error bound), resolving the physical $O(\varepsilon/c)$ remainder and exact friction scaling (2.10):
- $\theta = 0.5, c = 1.0$ ($\lambda = 1$, exact $1 + 2G = 2.83193119$): $T_{\mathrm{coll}}/T_{\mathrm{yield}}$ converges from 2.83043990 ($\varepsilon = 10^{-2}$, $\mathrm{err}/h = -0.1491$) through 2.83163805 ($2 \times 10^{-3}$, $-0.1466$) and 2.83185813 ($5 \times 10^{-4}$, $-0.1461$) to 2.83191659 ($10^{-4}$, $-0.1460$) and 2.83192389 ($5 \times 10^{-5}$, $-0.1460$).
- $\theta = 0.5, c = 2.0$ ($\lambda = 1$): 2.83119367 ($\varepsilon = 10^{-2}, h = 5 \times 10^{-3}, \mathrm{err}/h = -0.1475$) $\to$ 2.83178493 ($2 \times 10^{-3}$, $-0.1463$) $\to$ 2.83189468 ($5 \times 10^{-4}$, $-0.1460$) $\to$ 2.83192389 ($10^{-4}$, matching $c = 1.0, \varepsilon = 5 \times 10^{-5}$ to machine precision, confirming (2.10)) $\to$ 2.83192754 ($5 \times 10^{-5}$, $-0.1460$).
- $\theta = 1/3, c = 1.0$ ($\lambda = 2$, exact 5.00000000): 4.99500317 ($10^{-2}$) $\to$ 4.99901369 ($2 \times 10^{-3}$) $\to$ 4.99995083 ($10^{-4}$) $\to$ 4.99997542 ($5 \times 10^{-5}$, $\mathrm{err}/h = -0.4916$).
- $\theta = 0.2, c = 1.0$ ($\lambda = 4$, exact $89/9 = 9.88888889$): 9.87444105 ($10^{-2}$) $\to$ 9.88603007 ($2 \times 10^{-3}$) $\to$ 9.88874630 ($10^{-4}$) $\to$ 9.88881760 ($5 \times 10^{-5}$, $\mathrm{err}/h = -1.4258$).
- $\theta = 0.1, c = 1.0$ ($\lambda = 9$, exact 23.83071119): 23.78487138 ($10^{-2}$) $\to$ 23.82162838 ($2 \times 10^{-3}$) $\to$ 23.83025803 ($10^{-4}$) $\to$ 23.83048463 ($5 \times 10^{-5}$, $\mathrm{err}/h = -4.5313$).

---

## S5. Full Kinetic Damping Sweep, Fixed-$c$ Sweeps, and Matched-$\delta_M$ Pair (Conjecture 1)

Table S7 reports the complete six-column kinetic BAOAB damping sweep supporting Section 6.2 and Conjecture 1 (Section 7) of the main article, recording grid crossings of the static collapse threshold $|q| \ge q_{\mathrm{coll}}$ (with zero overshoot offset) alongside the normalized first-yield impact kinetic energy $\overline{E}_{k,1}/(k_B T)$ (where $k_B T := \varepsilon/(2c)$ and $E_{k,1} := \frac{1}{2} m v_{\widehat{\tau}_y}^2$) and the normalized first-excursion plastic slip $\overline{\delta p}_1/\delta p_{\mathrm{th}}$ together with its coefficient of variation (CV, equal to 1 for an exponential law [@Ditlevsen1986]), where $\delta p_{\mathrm{th}} := k_B T / ((1-\theta) F_y)$. Here $\delta_M = \frac{2\pi c}{m\omega_0}\frac{S_{\mathrm{yield}}}{\varepsilon}$ is the harmonic weak-loss Melnikov–Meshkov parameter [@MelnikovMeshkov1986; @HanggiTalknerBorkovec1990], and the multi-slip burst fraction is the proportion of trajectories executing a second distinct plastic slip (after $|q - p|$ returns below $0.85 q_y$) within $2.5\,T_{\mathrm{nat}}$ ($T_{\mathrm{nat}} = 2\pi/\omega_0$).

<!-- table-caption keep -->
**Table S7. Full kinetic BAOAB damping sweep at fixed barrier height $S_{\mathrm{yield}}/\varepsilon = 6.2$ using grid crossings of $|q| \ge q_{\mathrm{coll}}$ (zero overshoot offset; $N = 2{,}000$ for $c \le 2.0$, $N = 1{,}500$ for $c = 5.0$; $\Delta t = 0.02$ for $c \le 1.0$, $\Delta t = 0.01$ for $c \ge 2.0$; paired bootstrap 95% CIs).**

| $c$ | $\delta_M$ | $\overline{\tau}_c/\overline{\tau}_y$ [95% CI] | $\overline{E}_{k,1}/(k_B T)$ | $\overline{\delta p}_1/\delta p_{\mathrm{th}}$ (CV) | Burst |
|---:|---:|:---|---:|---:|---:|
| **$\theta = 0.5$ ($\lambda = 1,\; C_{\mathrm{od}} = 2.832$)** | | | | | |
| 0.04 | 2.20 | **2.516** [2.428, 2.607] | 0.627 | — | 27.1% |
| 0.10 | 5.51 | **2.589** [2.495, 2.691] | 0.825 | — | 17.2% |
| 0.20 | 11.02 | 2.768 [2.661, 2.879] | 0.921 | — | 7.3% |
| 0.50 | 27.55 | 2.885 [2.777, 3.004] | 1.006 | — | 2.4% |
| 1.00 | 55.09 | 2.886 [2.778, 3.006] | 1.020 | — | 2.1% |
| 2.00 | 110.18 | 2.785 [2.680, 2.897] | 1.107 | — | 3.5% |
| 5.00 | 275.46 | 2.947 [2.821, 3.087] | 1.177 | — | 10.7% |
| **$\theta = 0.2$ ($\lambda = 4,\; C_{\mathrm{od}} = 9.889$)** | | | | | |
| 0.04 | 1.74 | **7.153** [6.875, 7.467] | 0.564 | 0.577 (0.99) | **35.2%** |
| 0.10 | 4.36 | **8.309** [7.953, 8.678] | 0.815 | 0.826 (0.98) | 19.8% |
| 0.20 | 8.71 | **8.752** [8.391, 9.151] | 0.908 | 0.927 (0.99) | 9.2% |
| 0.50 | 21.78 | 9.574 [9.166, 10.029] | 0.980 | 0.980 (0.99) | 2.4% |
| 1.00 | 43.55 | 9.847 [9.406, 10.317] | 1.002 | 1.011 (0.99) | 0.9% |
| 2.00 | 87.11 | 9.583 [9.177, 10.020] | 1.061 | 1.070 (1.02) | 1.7% |
| 5.00 | 217.77 | 9.866 [9.365, 10.404] | 1.169 | 1.088 (1.06) | 6.7% |

For moderate-to-high damping ($\delta_M \gtrsim 20$, $c \in [0.5, 5.0]$), every 95% CI encloses $C_{\mathrm{od}}(\lambda)$ (2.832 at $\lambda = 1$, 9.889 at $\lambda = 4$). In the low-damping regime ($\delta_M \lesssim 10, c \le 0.20$), the ratio drops $27.7\%$ below $C_{\mathrm{od}}(4)$ at $c = 0.04, \theta = 0.2$ (7.153 [6.875, 7.467]; $-11.2\%$ at $\theta = 0.5$), while impact kinetic energy and first-excursion plastic slip are depleted ($\overline{E}_{k,1}/(k_B T) = 0.564$, $\overline{\delta p}_1/\delta p_{\mathrm{th}} = 0.577$) concurrently with the 35.2% burst fraction; these diagnostics are strongly associated with the reduced ratio without isolating the separate causal weights of impact depletion versus post-slip recrossing correlations. At $c = 5.0$ ($\varepsilon = 0.40$–0.65), the operational $2.5\,T_{\mathrm{nat}}$ re-entry fraction rises to 6.7%–10.7% while the passage-time ratio remains consistent with $C_{\mathrm{od}}(\lambda)$; that diagnostic alone does not identify a unique microscopic cause for the high-friction uptick.

Table S8 supplements Table S7 with direct fixed-$c$ small-noise BAOAB sweeps at $\theta = 0.2$ (grid crossings of $|q| \ge 5.0$ with zero overshoot offset, $C_{\mathrm{od}}(4) = 89/9 \approx 9.889$, $\Delta t = 0.02$, $N = 2{,}000$ for $S_{\mathrm{yield}}/\varepsilon \le 7.5$ and $N = 1{,}200$ for $S_{\mathrm{yield}}/\varepsilon = 9.0$).

<!-- table-caption keep -->
**Table S8. Fixed-$c$ small-noise kinetic sweeps at $\theta = 0.2, \alpha = 0$ across $S_{\mathrm{yield}}/\varepsilon \in \{4.5, 6.0, 7.5, 9.0\}$ (grid crossings of $|q| \ge 5.0$ with zero overshoot offset, $\Delta t = 0.02$; endpoint 95% bootstrap CIs at $S_{\mathrm{yield}}/\varepsilon = 9.0$).**

| $c$ | $\delta_M$ ($S_y/\varepsilon = 4.5 \to 9.0$) | $\overline{\tau}_c/\overline{\tau}_y$ ($4.5 \to 6.0 \to 7.5 \to 9.0$ [95% CI]) | $\overline{E}_{k,1}/(k_B T)$ | Burst fraction |
|---:|:---|:---|:---|:---|
| 0.04 | 1.26, 1.69, 2.11, 2.53 | 6.729, 7.167, 7.386, 8.330 [7.868, 8.816] | 0.531, 0.600, 0.633, 0.657 | 42.5%, 35.6%, 31.8%, 27.0% |
| 0.10 | 3.16, 4.21, 5.27, 6.32 | 7.855, 8.118, 8.470, 8.574 [8.103, 9.094] | 0.729, 0.786, 0.833, 0.865 | 27.5%, 21.6%, 15.2%, 11.8% |
| 0.20 | 6.32, 8.43, 10.54, 12.64 | 8.467, 8.829, 9.361, 9.950 [9.378, 10.557] | 0.866, 0.913, 0.900, 0.983 | 17.0%, 10.3%, 7.0%, 4.8% |
| 1.00 | 31.61, 42.15, 52.69, 63.22 | 9.757, 9.899, 9.666, 9.659 [9.138, 10.250] | — | 4.4%, 0.9%, 0.2%, 0.0% |

Because $\delta_M \propto c^2/\varepsilon \to \infty$ as $\varepsilon \downarrow 0$ at fixed $c > 0$, point estimates increase monotonically across the tested noise levels in all three low-damping rows $c \in \{0.04, 0.10, 0.20\}$ (from 6.729 to 8.330 at $c = 0.04$, and from 8.467 to 9.950 [9.378, 10.557]—crossing and enclosing $C_{\mathrm{od}}(4) = 89/9 \approx 9.889$—at $c = 0.20$, while $c = 1.0$ fluctuates around $C_{\mathrm{od}}(4)$ and $\overline{E}_{k,1}/(k_B T)$ at $c = 0.20$ shows a small sampling dip to 0.900 at $S_y/\varepsilon = 7.5$). At the matched pair $\delta_M = 6.32$, $(c = 0.10, S_y/\varepsilon = 9.0)$ gives $\overline{\tau}_c/\overline{\tau}_y = 8.574$ [8.103, 9.094] ($\overline{E}_{k,1}/(k_B T) = 0.865$, burst 11.8%), closely matching $(c = 0.20, S_y/\varepsilon = 4.5)$ at 8.467 [8.114, 8.845] ($\overline{E}_{k,1}/(k_B T) = 0.866$, burst 17.0%), which directly motivates Conjecture 1 in Section 7 of the main article.

---

## S6. Critical Diffusive Law, Crossover Tables, and Hardening Sweep (Theorem 4)

At $\alpha = \theta = 0.2$ and $p_{\mathrm{ult}} = 2.0$, the normalized critical ratio $\bigl(\mathbb{E}_0[\tau_{\mathrm{ult}}]/\mathbb{E}_0[\tau_{\mathrm{yield}}]\bigr)/\bigl[2(c(1-\theta)p_{\mathrm{ult}}/\varepsilon)^2\bigr]$ converges to 1 across all three tested friction values:
- $c = 0.5$: 0.986914 ($\varepsilon = 10^{-2}$) $\to$ 0.998744 ($10^{-3}$) $\to$ 0.999875 ($10^{-4}$) $\to$ 0.999937 ($5 \times 10^{-5}$).
- $c = 1.0$: 0.993609 ($\varepsilon = 10^{-2}$) $\to$ 0.999374 ($10^{-3}$) $\to$ 0.999937 ($10^{-4}$) $\to$ 0.999969 ($5 \times 10^{-5}$).
- $c = 2.0$: 0.996840 ($\varepsilon = 10^{-2}$) $\to$ 0.999687 ($10^{-3}$) $\to$ 0.999969 ($10^{-4}$) $\to$ 0.999984 ($5 \times 10^{-5}$), where $T_{\mathrm{ult}}/T_{\mathrm{yield}} = 8.19187 \times 10^9$ matches the leading asymptotic $2(3.2 / (5 \times 10^{-5}))^2 = 8.19200 \times 10^9$ with relative error $-1.56 \times 10^{-5}$ (0.0016%).

Tables S9 and S10 report the full fixed-variable crossover audit at $c = 1.5$ ($\theta = 0.2, p_{\mathrm{ult}} = 2.0, \Delta\Lambda = 4.80$) and the hardening sweep across $\alpha = \theta = 0.2$ ($c = 1.0, p_{\mathrm{ult}} = 2.0$). On Scale I, absolute errors are reported for $\xi \le 0$ (where $\mathcal{F}_{\mathrm{LD}}(\xi) = 0$) and both absolute and relative errors for $\xi > 0$; on Scale II, $\mathcal{M}(\sigma) \ge 0.30$ throughout the tabulated range.

<!-- table-caption keep -->
**Table S9 (Panel A, Scale I). Verification of the fixed-$\xi$ large-deviation crossover $\mathcal{F}_{\mathrm{LD}}(\xi)$ of Theorem 4 at $c = 1.5, \theta = 0.2, p_{\mathrm{ult}} = 2.0$ ($\Delta\Lambda = 4.80$; $\varepsilon = 10^{-4}$ errors reported explicitly).**

| Scale I: $\xi$ | Exact $\mathcal{F}_{\mathrm{LD}}(\xi)$ | ODE ($10^{-2}$) | ODE ($10^{-3}$) | ODE ($10^{-4}$) | Error at $10^{-4}$ (abs / rel) |
|---:|---:|---:|---:|---:|:---|
| $-10.0$ | 0.000000 | 0.010556 | 0.001596 | 0.000212 | $+2.12 \times 10^{-4}$ / — |
| $-4.0$ | 0.000000 | 0.012698 | 0.001806 | 0.000233 | $+2.33 \times 10^{-4}$ / — |
| $-1.0$ | 0.000000 | 0.015550 | 0.002092 | 0.000262 | $+2.62 \times 10^{-4}$ / — |
| $0.0$ | 0.000000 | 0.024271 | 0.003387 | 0.000435 | $+4.35 \times 10^{-4}$ / — |
| $+0.5$ | 0.240229 | 0.249360 | 0.241383 | 0.240368 | $+1.39 \times 10^{-4}$ / $+0.058\%$ |
| $+1.0$ | 0.433781 | 0.441321 | 0.434776 | 0.433904 | $+1.24 \times 10^{-4}$ / $+0.028\%$ |
| $+4.0$ | 0.826797 | 0.837860 | 0.828144 | 0.826956 | $+1.59 \times 10^{-4}$ / $+0.019\%$ |
| $+10.0$ | 0.930685 | 0.953335 | 0.933187 | 0.930959 | $+2.74 \times 10^{-4}$ / $+0.029\%$ |

<!-- table-caption keep -->
**Table S9 (Panel B, Scale II). Verification of the fixed-$\sigma$ prefactor crossover $\mathcal{M}(\sigma)$ at $c = 1.5, \theta = 0.2, p_{\mathrm{ult}} = 2.0$.**

| Scale II: $\sigma$ | Exact $\mathcal{M}(\sigma)$ | ODE ($10^{-2}$) | ODE ($10^{-3}$) | ODE ($10^{-4}$) | Rel. error at $10^{-4}$ |
|---:|---:|---:|---:|---:|---:|
| $-6.0$ | 0.304664 | 0.303386 | 0.304537 | 0.304651 | $-4.16 \times 10^{-5}$ |
| $-4.0$ | 0.398094 | 0.396423 | 0.397928 | 0.398077 | $-4.16 \times 10^{-5}$ |
| $-2.0$ | 0.577767 | 0.575337 | 0.577526 | 0.577743 | $-4.16 \times 10^{-5}$ |
| $0.0$ | 1.000000 | 0.995771 | 0.999583 | 0.999958 | $-4.17 \times 10^{-5}$ |
| $+1.0$ | 1.445246 | 1.439093 | 1.444642 | 1.445185 | $-4.17 \times 10^{-5}$ |
| $+2.0$ | 2.250801 | 2.241103 | 2.249860 | 2.250707 | $-4.17 \times 10^{-5}$ |
| $+4.0$ | 6.858185 | 6.826999 | 6.855301 | 6.857899 | $-4.17 \times 10^{-5}$ |
| $+6.0$ | 26.982327 | 26.845091 | 26.970834 | 26.981201 | $-4.17 \times 10^{-5}$ |

<!-- table-caption keep -->
**Table S10. Small-$\varepsilon$ convergence sweep across the first-order hardening phase transition at $\alpha = \theta = 0.2$ ($p_{\mathrm{ult}} = 2.0, c = 1.0$; signed residuals $\varepsilon\log T_{\mathrm{ult}} - \Lambda_{\mathrm{od}}(\alpha)$ in parentheses).**

| $\alpha$ | Exact $\Lambda_{\mathrm{od}}(\alpha)$ | $\varepsilon = 10^{-2}$ | $\varepsilon = 5 \times 10^{-4}$ | $\varepsilon = 10^{-4}$ | $\varepsilon = 5 \times 10^{-5}$ | Ratio ($10^{-4} / 5{\times}10^{-5}$) |
|---:|---:|:---|:---|:---|:---|---:|
| 0.00 | 0.8000 | 0.80208 ($+2.08 \times 10^{-3}$) | 0.79935 ($-6.47 \times 10^{-4}$) | 0.79979 ($-2.10 \times 10^{-4}$) | 0.79988 ($-1.22 \times 10^{-4}$) | 1.72 |
| 0.15 | 0.8000 | 0.81734 ($+1.73 \times 10^{-2}$) | 0.80012 ($+1.16 \times 10^{-4}$) | 0.79994 ($-5.72 \times 10^{-5}$) | 0.79995 ($-4.59 \times 10^{-5}$) | 1.25 |
| 0.20 | 0.8000 | 0.88755 ($+8.75 \times 10^{-2}$) | 0.80662 ($+6.62 \times 10^{-3}$) | 0.80157 ($+1.57 \times 10^{-3}$) | 0.80084 ($+8.35 \times 10^{-4}$) | 1.88 |
| 0.21 | 4.0400 | 3.47598 ($-5.64 \times 10^{-1}$) | 4.01105 ($-2.90 \times 10^{-2}$) | 4.03413 ($-5.87 \times 10^{-3}$) | 4.03705 ($-2.95 \times 10^{-3}$) | 1.99 |
| 0.25 | 4.2000 | 4.07208 ($-1.28 \times 10^{-1}$) | 4.19286 ($-7.14 \times 10^{-3}$) | 4.19849 ($-1.51 \times 10^{-3}$) | 4.19923 ($-7.71 \times 10^{-4}$) | 1.96 |
| 0.30 | 4.4000 | 4.32494 ($-7.51 \times 10^{-2}$) | 4.39550 ($-4.50 \times 10^{-3}$) | 4.39902 ($-9.79 \times 10^{-4}$) | 4.39949 ($-5.07 \times 10^{-4}$) | 1.93 |
| 0.40 | 4.8000 | 4.75057 ($-4.94 \times 10^{-2}$) | 4.79678 ($-3.22 \times 10^{-3}$) | 4.79928 ($-7.24 \times 10^{-4}$) | 4.79962 ($-3.79 \times 10^{-4}$) | 1.91 |

Because the prefactor of $T_{\mathrm{ult}}$ contains algebraic powers of $\varepsilon/c$ (such as $\sqrt{\varepsilon/c}$ in $T_{\mathrm{yield}}$ and $\varepsilon^{-2}$ at $\alpha = \theta$), $\varepsilon\log T_{\mathrm{ult}} - \Lambda_{\mathrm{od}}(\alpha)$ carries an $O(\varepsilon\log(1/\varepsilon))$ logarithmic correction, matching the observed halving ratios 1.91–1.99 on the hardening side and 1.25–1.88 on $\alpha \le \theta$ sitting strictly below 2.0.

---

## S7. Two-Story Frame Audit, Per-Noise Data, and Control Validation

The two-story BAOAB ensembles summarized in Section 6.5 and Figure 5 (Section 5.3) of the main article use $N = 2{,}000$ trajectories per noise level recording grid crossings of the static collapse thresholds ($\max(|d_1|/d_{1,\mathrm{coll}}, |d_2|/d_{2,\mathrm{coll}}) \ge 1$, zero overshoot offset, zero censored trajectories):
- **Remark 5.1 counterexample frame** ($m_1 = m_2 = 1, c = 1, k_1 = k_2 = 10, \theta_1 = \theta_2 = 0.9, \alpha = 0, d_{y1} = d_{y2} = 1, d_{1,\mathrm{coll}} = d_{2,\mathrm{coll}} = 10/9$): $\Delta t = 0.01$, $\varepsilon \in \{0.220, 0.165, 0.125, 0.098, 0.078, 0.065\}$, seed ranges 56000–59595 (EP) and 61000–64595 (CONS).
- **Well-separated contrast frame** ($m_1 = m_2 = 1, c = 1, k_1 = k_2 = 1, \theta_1 = 0.30, \theta_2 = 0.15, \alpha = 0, d_{y1} = d_{y2} = 1, d_{1,\mathrm{coll}} = 10/3, d_{2,\mathrm{coll}} = 20/3$): $\Delta t = 0.02$, $\varepsilon \in \{0.220, 0.160, 0.120, 0.090, 0.070, 0.058\}$ (EP, seed range 66000–69595) and $\varepsilon \in \{0.400, 0.300, 0.240, 0.190, 0.160, 0.135\}$ (CONS, seed range 71000–74595).

<!-- table-caption keep -->
**Table S11. Analytical barriers, numerically feasible optimal-control candidates (OptCtrl), and static-threshold direct SDE audit (zero overshoot offset) for both two-story frames ($N = 2{,}000$ per $\varepsilon$, zero censored trajectories, paired bootstrap 95% CIs; EP = elastoplastic, CONS = conservative twin, S1/S2 = Story 1/Story 2, LB = lower bound).**

| Quantity | Remark 5.1 Frame ($\theta = 0.9, k = 10, d_{\mathrm{coll}} = 10/9$) | Contrast Frame ($\theta_1 = 0.30, \theta_2 = 0.15, k = 1, d_{1,\mathrm{coll}} = 10/3$) | Diagnostic / Interpretation |
|:---|:---|:---|:---|
| Exact $S_{y,1}$ (global first-yield action) | **0.647059** ($11/17$) | **0.431175** | Unique weakest story: Story 1 |
| Story-2 unrestricted vs. constrained LB | 2.200000 ($11/5$) vs. **3.142857** ($22/7$) | 2.257468 vs. **4.559847** | Unconstrained minimizer has $d_1 = 1.60$ / $2.04 > 1$ |
| Work–energy bound $S_{\mathrm{CS}}$ (5.4) | 0.555556 ($5/9 < S_{y,1}$) | 1.166667 ($7/6 > S_{y,1}$) | Eq. (5.4) holds on both; $S_{\mathrm{CS}} > S_{\min}$ fails on Rem. 5.1 |
| Instanton energy $H(\mathbf{x}_1^*)$ vs. $\Delta V_1$ | 0.617647 ($21/34$) $> 0.555556$ | 0.417385 $< 1.166667$ | Unforced rollout has $\mathbf{p} \equiv \mathbf{0}$ (Prop. 3) |
| Sampled $\max_{t \ge 0.002}|d_1^{\mathrm{lin}}|$ / $\max_{t > 0}|d_2^{\mathrm{lin}}|$ | 0.999999 / 0.530140 ($< 0.5423$) | 0.999999 / 0.430271 ($< 0.4370$) | $\sup_{t > 0}|d_1^{\mathrm{lin}}| = 1$ by continuity; strictly $< 1$ for $t > 0$ |
| Feasible OptCtrl EP S1 ($h = 0.025$ / $h/2$; $h = 0.025, n_{\mathrm{sub}} = 4$ margin) | **0.686203** / 0.685519 ($+1.641 \times 10^{-3}$) | **1.193953** / 1.192163 ($+6.955 \times 10^{-4}$) | Fixed-control RK4 ($n_{\mathrm{sub}} = 16$): $+1.647 \times 10^{-3}$ / $+6.944 \times 10^{-4}$ |
| Feasible OptCtrl CONS S1 ($h = 0.025$ / $h/2$; $h = 0.025, n_{\mathrm{sub}} = 4$ margin) | **0.686203** / 0.685483 ($+1.640 \times 10^{-3}$) | **1.193851** / 1.192156 ($+6.695 \times 10^{-4}$) | Fixed-control RK4 ($n_{\mathrm{sub}} = 16$): $+1.647 \times 10^{-3}$ / $+6.685 \times 10^{-4}$ |
| Feasible OptCtrl EP / CONS S2 (full-$T{=}60$ rollout signed margins) | 0.689244 ($+7.26 \times 10^2$) / 2.981206 ($+2.25 \times 10^2$) | 2.384756 ($+5.114 \times 10^{-4}$) / 2.428829 ($+8.167 \times 10^{-2}$) | Positive RK4 overshoot over $[0, 60]$ (includes post-saddle runaway on Rem. 5.1); Story 1 yields first |
| Direct SDE $\hat{\Lambda}_{\mathrm{EP}}$ (full WLS / tail [95% CI]) | **0.6481** [0.6437, 0.6527] / 0.6470 [0.6356, 0.6587] | **0.4341** [0.4315, 0.4365] / 0.4279 [0.4218, 0.4341] | All sampled paths yield and collapse in Story 1; contrast tail encloses $S_{y,1}$ |
| Direct SDE $\hat{\Lambda}_{\mathrm{CONS}}$ (full WLS / tail [95% CI]) | **0.6825** [0.6777, 0.6871] / 0.6770 [0.6654, 0.6891] | **1.1795** [1.1691, 1.1899] / 1.1708 [1.1419, 1.1993] | Strictly above $\hat{\Lambda}_{\mathrm{EP}}$ on both frames; contrast tail encloses local CONS S1 candidates |
| Mean collapse-time separation ($\mathbb{E}[\tau_c^{\mathrm{CONS}}] / \mathbb{E}[\tau_c^{\mathrm{EP}}]$) | **1.74** at $\varepsilon = 0.065$ (197,350 vs. 113,311) | **45.3** at $\varepsilon = 0.160$ (19,585.2 vs. 432.2) | Direct matched-$\varepsilon$ mean collapse-time ratio |
| Paired SDE ratio $\mathbb{E}[\tau_c]/\mathbb{E}[\tau_y]$ (EP / CONS) | EP 1.142–1.182 / CONS 1.395 to 2.208 | EP 4.749–5.271 / CONS 15.55 to 554.54 | Exploratory Remark 5.1 reference: $C_{\mathrm{od}}(1/9) = 1.178642$ |

<!-- table-caption keep -->
**Table S12. Per-noise direct BAOAB SDE observations for the well-separated contrast two-story frame ($k_1 = k_2 = 1, \theta_1 = 0.30, \theta_2 = 0.15, c = 1, d_{1,\mathrm{coll}} = 10/3, d_{2,\mathrm{coll}} = 20/3$; $N = 2{,}000$ per $\varepsilon$, $\Delta t = 0.02$, zero censoring, paired bootstrap 95% CIs).**

| $\varepsilon$ | $\mathbb{E}[\tau_{\mathrm{yield}}]$ [95% CI] | $\mathbb{E}[\tau_{\mathrm{coll}}]$ [95% CI] | Paired $\mathbb{E}[\tau_c]/\mathbb{E}[\tau_y]$ [95% CI] | Story-1 Yield / Collapse |
|---:|:---|:---|:---|---:|
| **Elastoplastic (EP; $S_{y,1} = 0.4312$)** | | | | |
| 0.220 | 40.80 [39.17, 42.51] | 193.77 [188.81, 199.02] | 4.749 [4.561, 4.952] | 100.0% / 100.0% |
| 0.160 | 85.90 [82.43, 89.49] | 432.16 [421.31, 443.88] | 5.031 [4.828, 5.250] | 100.0% / 100.0% |
| 0.120 | 205.66 [196.61, 214.72] | 1,080.72 [1,051.93, 1,109.72] | 5.255 [5.028, 5.495] | 100.0% / 100.0% |
| 0.090 | 696.32 [665.88, 726.66] | 3,557.74 [3,464.86, 3,654.18] | 5.109 [4.896, 5.340] | 100.0% / 100.0% |
| 0.070 | 2,633.29 [2,517.07, 2,751.72] | 13,879.50 [13,507.44, 14,256.44] | 5.271 [5.046, 5.515] | 100.0% / 100.0% |
| 0.058 | 9,479.13 [9,067.84, 9,909.84] | 49,010.73 [47,649.37, 50,385.14] | 5.170 [4.952, 5.403] | 100.0% / 100.0% |
| **Conservative twin (CONS; $S_{\mathrm{CS}} = 1.1667$, Story-1 candidate 1.1939)** | | | | |
| 0.400 | 15.22 [14.63, 15.81] | 236.69 [226.62, 246.93] | 15.552 [14.718, 16.445] | 100.0% / 100.0% |
| 0.300 | 24.06 [23.09, 25.08] | 653.41 [624.88, 682.05] | 27.159 [25.566, 28.822] | 100.0% / 100.0% |
| 0.240 | 34.17 [32.83, 35.61] | 1,678.75 [1,601.36, 1,758.71] | 49.125 [46.307, 52.167] | 100.0% / 100.0% |
| 0.190 | 55.95 [53.72, 58.25] | 6,382.37 [6,107.24, 6,661.92] | 114.083 [107.616, 121.119] | 100.0% / 100.0% |
| 0.160 | 84.78 [81.14, 88.39] | 19,585.19 [18,738.58, 20,471.38] | 231.016 [217.573, 246.334] | 100.0% / 100.0% |
| 0.135 | 141.46 [135.32, 147.77] | 78,443.81 [75,004.29, 81,944.88] | 554.535 [520.773, 589.526] | 100.0% / 100.0% |

Detailed rebound, optimal-control validation, and SDE comparisons for both frames:

1. **Remark 5.1 counterexample frame.** Along the unforced rollout from $\mathbf{x}_1^*$, sampled maxima satisfy $\max_{t \ge 0.002}|d_1^{\mathrm{lin}}| = 0.999999$, $\max_{t \ge 0.010}|d_1^{\mathrm{lin}}| = 0.999974$, $\max_{t > 0}|d_2^{\mathrm{lin}}| = 0.530140 < \sqrt{S_{y,1}/S_{y,2}} = 0.542326$, and $\max|p_1| = \max|p_2| = 0$. The numerically feasible Story-1 collapse controls sit at exact piecewise-constant $L^2$ action 0.686203 (0.685519 EP / 0.685483 CONS at $h/2$), $+6.05\%$ ($+5.94\%$) above $S_{y,1}$, varying within 0.024% of $T = 60$ (0.041% total span across $T \in \{40, 60, 80\}$). Independent RK4 substepping of the exact same $h = 0.025$ control ($n_{\mathrm{sub}} = 1 \to 2 \to 4 \to 8 \to 16$, $\Delta t$ down to 0.0015625) preserves a positive signed displacement overshoot of $+1.647 \times 10^{-3}$ (EP and CONS), nearly three orders of magnitude above the $n_{\mathrm{sub}} = 8 \to 16$ peak-displacement change ($1.66 \times 10^{-6}$). Direct SDE runs give $\hat{\Lambda}_{\mathrm{EP}} = 0.6481$ [0.6437, 0.6527] (tail 0.6470 [0.6356, 0.6587], 100.0% Story-1 yield and collapse across 12,000 paths) versus $\hat{\Lambda}_{\mathrm{CONS}} = 0.6825$ [0.6777, 0.6871]; at $\varepsilon = 0.065$, the conservative mean collapse time exceeds the elastoplastic mean collapse time by a factor of 1.74 ($\mathbb{E}[\tau_c^{\mathrm{CONS}}] = 197{,}350$ versus $\mathbb{E}[\tau_c^{\mathrm{EP}}] = 113{,}311$). As an exploratory scalar-to-frame comparison at $\lambda_1 = 1/9$, all four lowest-noise paired EP ratios ($\varepsilon = 0.125, 0.098, 0.078, 0.065$: 1.1699 [1.1476, 1.1941], 1.1816 [1.1575, 1.2070], 1.1803 [1.1584, 1.2042], and 1.1731 [1.1507, 1.1978]) enclose $C_{\mathrm{od}}(1/9) = 1.178642$ inside their 95% CIs.
2. **Well-separated contrast frame.** The Story-1 feasible candidates sit at exact piecewise-constant $L^2$ action 1.193953 (EP; 1.192163 at $h/2$) and 1.193851 (CONS; 1.192156 at $h/2$), varying within 0.015% across $T \in \{40, 60, 80\}$. Fixed-control RK4 substepping to $n_{\mathrm{sub}} = 16$ preserves positive signed displacement overshoots $+6.944 \times 10^{-4}$ (EP, $8 \to 16$ peak-displacement change $3.69 \times 10^{-7}$) and $+6.685 \times 10^{-4}$ (CONS, $8 \to 16$ change $3.57 \times 10^{-8}$). Independently of the WLS fit-window discussion below, 100.0% of simulated paths yield and collapse in Story 1, the paired EP ratio $\mathbb{E}[\tau_c]/\mathbb{E}[\tau_y]$ stays within 4.749–5.271 while the paired CONS ratio increases from 15.552 to 554.535 across the tested noise levels, and at matched $\varepsilon = 0.160$ the conservative mean collapse time exceeds the elastoplastic mean collapse time by a factor of 45.3 ($\mathbb{E}[\tau_c^{\mathrm{CONS}}] = 19{,}585.2$ versus $\mathbb{E}[\tau_c^{\mathrm{EP}}] = 432.2$). Turning to Arrhenius-slope windows, over the full six-point windows the EP CI [0.4315, 0.4365] ($\hat{\Lambda}_{\mathrm{EP}} = 0.4341$) sits slightly above $S_{y,1} = 0.4312$, and the CONS CI [1.1691, 1.1899] ($\hat{\Lambda}_{\mathrm{CONS}} = 1.1795$) lies slightly below both local Story-1 CONS candidates (1.1939 and 1.1922; a local finite-horizon candidate need not equal the asymptotic slope); over the small-noise upper-half tails, both CIs enclose their comparison values (EP tail 0.4279 [0.4218, 0.4341] encloses 0.4312; CONS tail 1.1708 [1.1419, 1.1993] encloses 1.1922 and 1.1939). Pending a validated interval-arithmetic continuous-time enclosure, the optimal-control values are reported strictly as numerically feasible candidates; Proposition 3 in the main article establishes the strict global gap $S_{\mathrm{path}}^{(N\text{-DOF})} > S_{\min}$ independently.

---

## S8. Finite-Correlation-Time Ornstein–Uhlenbeck Audit (Theorem 5)

All numerical checks in this section (summarized in Section 6.4 of the main article) are independently regenerated by `code/verify_ou_extension.py` and archived in `code/ou_extension_data.json` (zero censored trajectories across every ensemble; $c = k = q_y = 1, \theta = 0.5, \alpha = 0$, giving $A = 0.5, B = 0.5, \ell = 2, p_{\mathrm{coll}} = 1, q_{\mathrm{coll}} = 2$). The embedded C kernel agrees with the pure-NumPy reference to exact machine zero ($0.0$ maximum trajectory difference on identical Gaussian draws).

### S8.1 Analytic Gramian, Rebound, and Action-Decomposition Checks

Across $t_c \in \{0.25, 1.0, 4.0\}$ ($S_{\mathrm{yield}}^{\mathrm{od}}(t_c) = A(c + A t_c) q_y^2 \in \{0.5625, 0.7500, 1.5000\}$; $D_{\mathrm{od}}(t_c) \in \{8/9, 2/3, 1/3\}$):
- **Stationary and finite-time Gramians.** Solving $\mathbf{A}_{\mathrm{od}}\boldsymbol{\Sigma} + \boldsymbol{\Sigma}\mathbf{A}_{\mathrm{od}}^T + \mathbf{b}_{\mathrm{od}}\mathbf{b}_{\mathrm{od}}^T = \mathbf{0}$ matches the closed form (4.31) to exact floating-point zero ($0.0$), and $\boldsymbol{\Sigma}_T = \boldsymbol{\Sigma} - e^{\mathbf{A}_{\mathrm{od}} T}\boldsymbol{\Sigma} e^{\mathbf{A}_{\mathrm{od}}^T T}$ matches direct quadrature over $T \in \{0.5, 2.0, 5.0, 20.0\}$ to maximum matrix error $8.05 \times 10^{-16}$. For the kinetic Ornstein–Uhlenbeck system across $m \in \{0.5, 1.0, 2.0\}$, stationary covariances match $D_{\mathrm{kin}}(t_c) = \frac{m + c t_c}{2 c A(m + c t_c + A t_c^2)}$ to $\le 4.44 \times 10^{-16}$ (giving $S_{\mathrm{yield}}^{\mathrm{kin}}(t_c; m=1) \in \{0.5125, 0.6250, 1.3000\}$) and finite-time $D_T$ at $T = 2.0$ matches quadrature to $\le 6.99 \times 10^{-15}$.
- **Unforced rebound and action decomposition.** On $t \in [10^{-3}, 30]$, the unforced conditional-expectation rollouts $e^{\mathbf{A}_{\mathrm{od}} t}\mathbf{x}^*$ stay strictly inside $|q| < q_y$ (peak $|q|$ equals $0.99999900$, $0.99999975$, and $0.99999994$ at $t_c = 0.25, 1.0, 4.0$, and strictly $< 1$ in every kinetic case as well). Across three smooth test controls starting at $\eta(0) = 0$ ($\eta(t) = t^2 e^{-0.3 t}$ on $[0, 5]$, $\sin(1.7 t) + 0.4(1 - \cos(0.9 t))$ on $[0, 6]$, and $1 - e^{-2t}$ on $[0, 4]$), the action identity (4.30) holds to maximum absolute error $2.84 \times 10^{-14}$.

### S8.2 Virgin-Start Paired Monte Carlo and Arrhenius Slopes

Table S13 reports the virgin-start paired first-yield and collapse audit ($N = 4{,}000$ trajectories per level, $\Delta t = 0.02$, zero censored trajectories, recording grid crossings of $|q| \ge 1$ and $|q| \ge 2$ with zero overshoot offset, trajectory-level paired bootstrap 95% CIs with $B = 5{,}000$).

<!-- table-caption keep -->
**Table S13 (Panel A). Virgin-start paired Ornstein–Uhlenbeck yield and collapse audit for (4.29) ($c = k = q_y = 1, \theta = 0.5, \alpha = 0, q_{\mathrm{coll}} = 2$, $N = 4{,}000$ per level, $\Delta t = 0.02$, zero censored trajectories, paired bootstrap 95% CIs).**

| $S_y/\varepsilon$ ($\varepsilon$) | $\overline{\tau}_y$ | $\overline{\tau}_c$ | $\varepsilon\log\overline{\tau}_y$ | $\varepsilon\log\overline{\tau}_c$ | Paired $\overline{\tau}_c/\overline{\tau}_y$ [95% CI] | Paired $\varepsilon\log(\overline{\tau}_c/\overline{\tau}_y)$ [95% CI] |
|:---|---:|---:|---:|---:|:---|:---|
| **$t_c = 0.25$ ($S_{\mathrm{yield}}^{\mathrm{od}} = 0.5625$, seeds 800000–1200000)** | | | | | | |
| 4 (0.14062) | 147.42 | 387.01 | 0.7022 | 0.8379 | 2.625 [2.553, 2.699] | 0.1357 [0.1318, 0.1396] |
| 5 (0.11250) | 394.34 | 1,017.72 | 0.6724 | 0.7791 | 2.581 [2.511, 2.652] | 0.1067 [0.1036, 0.1097] |
| 6 (0.09375) | 1,029.35 | 2,695.86 | 0.6503 | 0.7406 | 2.619 [2.549, 2.691] | 0.0903 [0.0877, 0.0928] |
| 7 (0.08036) | 2,763.25 | 7,331.62 | 0.6368 | 0.7152 | 2.653 [2.583, 2.726] | 0.0784 [0.0763, 0.0806] |
| 8 (0.07031) | 7,443.48 | 19,393.35 | 0.6268 | 0.6942 | 2.605 [2.534, 2.677] | 0.0673 [0.0654, 0.0692] |
| **$t_c = 1.00$ ($S_{\mathrm{yield}}^{\mathrm{od}} = 0.7500$, seeds 1300000–1700000)** | | | | | | |
| 4 (0.18750) | 259.21 | 588.05 | 1.0421 | 1.1957 | 2.269 [2.209, 2.329] | 0.1536 [0.1486, 0.1585] |
| 5 (0.15000) | 704.85 | 1,664.16 | 0.9837 | 1.1126 | 2.361 [2.297, 2.424] | 0.1289 [0.1247, 0.1328] |
| 6 (0.12500) | 1,864.69 | 4,385.25 | 0.9414 | 1.0483 | 2.352 [2.292, 2.418] | 0.1069 [0.1037, 0.1104] |
| 7 (0.10714) | 5,233.69 | 12,397.81 | 0.9175 | 1.0099 | 2.369 [2.307, 2.435] | 0.0924 [0.0896, 0.0953] |
| 8 (0.09375) | 13,685.95 | 33,302.23 | 0.8929 | 0.9763 | 2.433 [2.369, 2.502] | 0.0834 [0.0808, 0.0860] |
| **$t_c = 4.00$ ($S_{\mathrm{yield}}^{\mathrm{od}} = 1.5000$, seeds 1800000–2200000)** | | | | | | |
| 4 (0.37500) | 528.95 | 963.88 | 2.3516 | 2.5766 | 1.822 [1.779, 1.868] | 0.2250 [0.2160, 0.2344] |
| 5 (0.30000) | 1,440.52 | 2,659.74 | 2.1818 | 2.3658 | 1.846 [1.801, 1.894] | 0.1840 [0.1765, 0.1915] |
| 6 (0.25000) | 3,957.36 | 7,323.37 | 2.0708 | 2.2247 | 1.851 [1.805, 1.895] | 0.1539 [0.1477, 0.1598] |
| 7 (0.21429) | 10,343.79 | 19,780.40 | 1.9809 | 2.1198 | 1.912 [1.866, 1.961] | 0.1389 [0.1336, 0.1443] |
| 8 (0.18750) | 27,870.87 | 54,939.58 | 1.9191 | 2.0464 | 1.971 [1.924, 2.022] | 0.1272 [0.1227, 0.1321] |

<!-- table-caption keep -->
**Table S13 (Panel B). Full-window ($\{4,5,6,7,8\}$), upper-half tail ($\{6,7,8\}$), and adjacent two-point Arrhenius slope estimates with trajectory-level 95% bootstrap CIs ($B = 5{,}000$).**

| $t_c$ (Exact $S_y^{\mathrm{od}}$) | Event | Full WLS [95% CI] | Tail WLS [95% CI] | Adjacent slopes ($4\to 5$, $5\to 6$, $6\to 7$, $7\to 8$) |
|:---|:---|:---|:---|:---|
| 0.25 (0.5625) | $\widehat{\tau}_y$ | 0.5508 [0.5453, 0.5563] | 0.5564 [0.5445, 0.5683] | 0.5534, 0.5397, 0.5555, 0.5574 |
| 0.25 (0.5625) | $\widehat{\tau}_c$ | 0.5515 [0.5476, 0.5555] | 0.5549 [0.5461, 0.5637] | 0.5439, 0.5480, 0.5628, 0.5472 |
| 1.00 (0.7500) | $\widehat{\tau}_y$ | 0.7453 [0.7379, 0.7526] | 0.7472 [0.7308, 0.7636] | 0.7503, 0.7296, 0.7740, 0.7209 |
| 1.00 (0.7500) | $\widehat{\tau}_c$ | 0.7560 [0.7501, 0.7619] | 0.7600 [0.7476, 0.7729] | 0.7802, 0.7267, 0.7795, 0.7411 |
| 4.00 (1.5000) | $\widehat{\tau}_y$ | 1.4851 [1.4703, 1.4990] | 1.4640 [1.4310, 1.4955] | 1.5028, 1.5159, 1.4412, 1.4868 |
| 4.00 (1.5000) | $\widehat{\tau}_c$ | 1.5139 [1.5013, 1.5263] | 1.5115 [1.4837, 1.5388] | 1.5225, 1.5193, 1.4904, 1.5323 |

Trajectory-level 95% bootstrap CIs for the four adjacent two-point collapse slopes ($4\to 5$, $5\to 6$, $6\to 7$, $7\to 8$) are:
- $t_c = 0.25$: $[0.5256, 0.5618]$, $[0.5302, 0.5653]$, $[0.5440, 0.5809]$, $[0.5305, 0.5650]$;
- $t_c = 1.00$: $[0.7533, 0.8052]$, $[0.7011, 0.7526]$, $[0.7533, 0.8050]$, $[0.7158, 0.7668]$;
- $t_c = 4.00$: $[1.4669, 1.5770]$, $[1.4648, 1.5741]$, $[1.4340, 1.5447]$, $[1.4800, 1.5885]$ (matching yield adjacent CIs are archived in `code/ou_extension_data.json`).

As in Section S2, the fitted slopes are sensitive to the noise window over $S_y/\varepsilon \in [4, 8]$: all three tail collapse CIs enclose their exact exponents $S_{\mathrm{yield}}^{\mathrm{od}}(t_c)$, whereas full-window CIs (at $t_c = 0.25$, full $\widehat{\tau}_c$ at $t_c = 1.0$, and full $\widehat{\tau}_y, \widehat{\tau}_c$ plus tail $\widehat{\tau}_y$ at $t_c = 4.0$) exhibit small $1\text{–}2.4\%$ finite-noise deviations reflecting sub-exponential prefactors and window sensitivity.

### S8.3 Step-Size Refinement and Drawdown-Monotonicity Mechanism Diagnostics

Table S14 documents the $4\times$ step-size refinement audit ($\Delta t \in \{0.02, 0.01, 0.005\}$ at $S_y/\varepsilon \in \{5, 7\}$, $N = 4{,}000$ per run, zero censored trajectories), and Table S15 reports the pathwise drawdown-monotonicity audit of Lemma A.1 starting from the locked equilibrium $(q_0, \eta_0, p_0) = (\ell p_i, 0, p_i) = (0.5, 0, 0.25)$ ($p_i = p_{\mathrm{coll}}/4$).

<!-- table-caption keep -->
**Table S14. Overdamped Ornstein–Uhlenbeck step-size refinement audit ($\Delta t \in \{0.02, 0.01, 0.005\}$, $N = 4{,}000$ per run, zero censored trajectories; shifts computed from $\Delta t = 0.02$ to $0.005$).**

| Regime ($t_c,\; S_y/\varepsilon$) | $\overline{\tau}_c$ ($0.02 / 0.01 / 0.005$) | $\varepsilon\log\overline{\tau}_c$ ($0.02 / 0.01 / 0.005$) | Shift $\Delta(\varepsilon\log\overline{\tau}_c)$ | Shift $\Delta(\varepsilon\log(\overline{\tau}_c/\overline{\tau}_y))$ |
|:---|:---|:---|---:|---:|
| $t_c = 0.25,\; S_y/\varepsilon = 5$ | 1,020.77 / 1,004.94 / 995.86 | 0.7794 / 0.7777 / 0.7767 | $-0.00278$ | $-0.00217$ |
| $t_c = 0.25,\; S_y/\varepsilon = 7$ | 7,235.66 / 7,118.82 / 7,249.44 | 0.7141 / 0.7128 / 0.7143 | $+0.00015$ | $-0.00054$ |
| $t_c = 1.00,\; S_y/\varepsilon = 5$ | 1,668.72 / 1,627.51 / 1,627.74 | 1.1130 / 1.1092 / 1.1092 | $-0.00373$ | $-0.00187$ |
| $t_c = 1.00,\; S_y/\varepsilon = 7$ | 12,431.46 / 12,047.84 / 12,162.77 | 1.0101 / 1.0068 / 1.0078 | $-0.00234$ | $+0.00218$ |
| $t_c = 4.00,\; S_y/\varepsilon = 5$ | 2,653.96 / 2,595.48 / 2,593.10 | 2.3651 / 2.3585 / 2.3582 | $-0.00696$ | $-0.00159$ |
| $t_c = 4.00,\; S_y/\varepsilon = 7$ | 20,536.22 / 19,885.21 / 19,685.48 | 2.1278 / 2.1209 / 2.1188 | $-0.00907$ | $-0.00471$ |

<!-- table-caption keep -->
**Table S15. Drawdown-monotonicity diagnostic (Lemma A.1) initialized at locked equilibrium $p_i = p_{\mathrm{coll}}/4 = 0.25$ ($q_0 = 0.5, \eta_0 = 0$; required thresholds: frozen drawdown $G(s_*) - G(\tau_{\mathrm{rev}}) \ge 2 q_y = 2.0$ with $M(\tau_{\mathrm{rev}}) - M(s_*) \ge 0$ when $p > p_i$, and $-G(\tau_{\mathrm{rev}}) \ge q_y + (\ell - 1)p_i = 1.25$ when $p = p_i$).**

| Setting ($S_y/\varepsilon,\; \Delta t,\; N$) | $t_c$ | Reverse hits (rate) | $p = p_i$ hits: $\min(-G)$ (viol.) | $p > p_i$ hits: $\min\Delta G$ / med. (viol.) | $\min\Delta M$ (viol.) |
|:---|---:|:---|:---|:---|:---|
| 2.5, 0.005, 8,000 | 0.25 | 915 (11.44%) | 733: 1.250003 (0) | 182: 2.000947 / 2.1061 (0) | 0.000611 (0) |
| 2.5, 0.005, 8,000 | 1.00 | 836 (10.45%) | 680: 1.250000 (0) | 156: 2.002521 / 2.0782 (0) | 0.001167 (0) |
| 2.5, 0.005, 8,000 | 4.00 | 826 (10.32%) | 707: 1.250000 (0) | 119: 2.001421 / 2.0536 (0) | 0.001048 (0) |
| 4.0, 0.010, 4,000 | 0.25 | 107 (2.67%) | 78: 1.250001 (0) | 29: 2.004604 / 2.0658 (0) | 0.001538 (0) |
| 4.0, 0.010, 4,000 | 1.00 | 96 (2.40%) | 76: 1.250009 (0) | 20: 2.005274 / 2.0360 (0) | 0.002405 (0) |
| 4.0, 0.010, 4,000 | 4.00 | 96 (2.40%) | 82: 1.250010 (0) | 14: 2.005121 / 2.0392 (0) | 0.004590 (0) |
| 6.0, 0.010, 4,000 | 0.25 | 12 (0.30%) | 10: 1.250114 (0) | 2: 2.128273 / 2.1561 (0) | 0.123114 (0) |
| 6.0, 0.010, 4,000 | 1.00 | 12 (0.30%) | 7: 1.250124 (0) | 5: 2.010601 / 2.0330 (0) | 0.010425 (0) |
| 6.0, 0.010, 4,000 | 4.00 | 13 (0.33%) | 11: 1.250015 (0) | 2: 2.021154 / 2.0352 (0) | 0.020914 (0) |

---

## References
