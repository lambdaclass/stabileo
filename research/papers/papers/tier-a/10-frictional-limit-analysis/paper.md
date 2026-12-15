# Unloadable Contacts, Split-Slip Discontinuities, and End-to-End Certified Lower Bounds for Non-Associative Frictional Limit Analysis

**Federico Carrone¹˒², Bautista Chesta¹˒², and Diego Kingston¹˒²**

*¹ Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina*  
*² Stabileo*

## Abstract

Increasing the Coulomb friction coefficient $\mu$ can only strengthen a dry-joint rigid-block structure—yet on a two-block buttressed masonry pier, the standard Level-1 Reformulation–Linearization Technique (RLT) convex lower bound on non-associative collapse strength *plunges discontinuously downward* by more than $\Delta L \ge 0.3685$ right at $\mu^* = 1/\sqrt{2}$ (Figure 1). Standard associative (dilatant) limit analysis upper-bounds true zero-dilation strength and is therefore systematically unsafe, whereas computing guaranteed *safe* lower bounds requires relaxing a non-convex bilinear complementarity problem. We explain, cure, and formally certify this paradox in three steps. First, we identify its mechanism—the **Unloadable-Contact Split-Slip Pathology**: strictly loaded contacts ($N_{\min,j} > 0$) enforce an *a priori* bound on split slip $s_j^+ + s_j^- \le (\lambda + P_0(u))/(\mu_j N_{\min,j})$ (Theorem 1), whereas any contact admitting two distinct statically admissible states on its unloaded face ($N_j = 0$) admits a zero-dissipation split-slip perturbation direction in Level-1 RLT (Proposition 1), universally killed by a big-$M$-free local sign disjunction ($s_j^+ = 0 \lor s_j^- = 0$). On the canonical buttressed pier, we construct the exact symbolic $\mathbb{Q}(\sqrt{2})$ threshold dual and explicit analytical right-hand escape family over $\mathbb{R}$ in Lean 4, proving the discontinuous jump at $\mu^* = 1/\sqrt{2}$ and its 2-leaf exact repair at $\mu = 4/5$ (Theorem 2). Second, we pair a Rust exact-$\mathbb{Q}$ nullspace/IRLS RLT solver with a compiled Lean 4 exact-rational Positivstellensatz verifier (`certcheck`, backed by 24 kernel-audited theorems in `FrictionalDuality`, zero `sorry`, standard axioms only) that audits lower-bound trees directly from raw block and joint coordinates. Third, across 19 planar benchmarks in four structural families, our pipeline exposes unsafe $+4.8\%$ to $+61\%$ overshoots by Gilbert–Casapulla–Ahmed (2006) (including the 10-block Ferris–Tin-Loi wall at exact $\lambda = 4/11$ vs. $0.4358$), certifies 19/19 lower bounds in 33–292 ms against verified exact-$\mathbb{Q}$ collapse witnesses (zero gap on 16/19 benchmarks and $0.016\%$–$0.026\%$ safe downward rounding margins on the three Pythagorean-normal curved arches), and rejects 4/4 tampered certificates. A closing section extends the formal duality and exact-rational checking to 3D 6-DOF polyhedral Coulomb contacts.

---

## 1. Introduction

Consider the elementary two-block buttressed stone pier in Figure 1(a): a slender column (Block 0) pushed laterally by a live load $\lambda$ against a heavier buttress (Block 1), with uniform dry Coulomb friction $\mu$ on all three unilateral no-tension joints. Physically, raising $\mu$ monotonically increases the true zero-dilation collapse load $\lambda^*(\mu)$ (navy curve in Figure 1(b)). Yet when one computes the standard Level-1 Reformulation–Linearization Technique (RLT) convex lower bound $L_{\mathrm{RLT}}(\mu)$ with split tangential slip ($v_{t,j} = s_j^+ - s_j^-$, $s_j^\pm \ge 0$), the lower bound tracks $\lambda^*(\mu)$ with zero gap up to $\mu^* = 1/\sqrt{2}$ and then *collapses discontinuously downward* by more than $0.3685$ the instant $\mu$ crosses $1/\sqrt{2}$ (amber curve in Figure 1(b)). Why does adding friction break a convex relaxation of frictional collapse?

Rigid-block limit analysis models dry-joint masonry, voussoir arches, and jointed rock slopes as $n_b$ rigid planar bodies interacting across $n_j$ unilateral no-tension frictional contacts. Under Drucker's associative (dilatant) flow rule, tangential slip is coupled with artificial normal opening, yielding a single linear program (LP) whose optimal load multiplier $\lambda_{\mathrm{assoc}}$ *upper-bounds* true zero-dilation collapse strength [1, 2] and can significantly overestimate safety. Under physical zero-dilation Coulomb friction, collapse states satisfy a non-convex mathematical program with equilibrium constraints (MPEC) [3].

Existing safe and global methods leave a sharp gap. Classical safe lower bounds—Radenković's frictionless bound [1] and Casapulla's minimum-normal-force cohesive bound [4]—are often overly conservative (frequently $\lambda = 0$ on walls and wedges). Conversely, the widely used iterative cohesive-LP heuristic of Gilbert, Casapulla, and Ahmed [5] carries no global lower-bound guarantee and can stall at unsafe local stationary points [6–9]. Recent global methods employ bilinear RLT, MILP branching, or disjunctive convexification [9–11], while proof assistants have enabled formally verified LP certificates [12]; however, numerical MPEC relaxations routinely rely on floating-point tolerances and big-$M$ velocity bounds never audited against the raw mechanical equilibrium equations.

**Contributions.** We resolve the pier paradox and close the certification gap:
1. **A priori mechanism and exact discontinuity (Section 3):** We prove that strictly loaded contacts ($N_{\min,j} > 0$) forbid diverging split slip at bounded dissipation (Theorem 1). A downward jump in Level-1 RLT can be driven by split-slip rays **only when** a contact becomes statically unloadable ($N_j = 0$) with a non-singleton unloaded face, creating a zero-dissipation split-slip perturbation direction in arbitrary planar $N$-block assemblies (Proposition 1; obtaining a fully feasible relaxed escape family requires assembly-specific compensating row updates). On the canonical buttressed pier, we construct the exact symbolic $\mathbb{Q}(\sqrt{2})$ threshold dual and compensating right-branch escape family over $\mathbb{R}$ in Lean 4, proving a discontinuous drop $\Delta L \ge 0.3685$ at $\mu^* = 1/\sqrt{2}$ and its 2-leaf big-$M$-free sign-split repair ($s_0^+ = 0 \lor s_0^- = 0$) at $\mu = 4/5$ (Theorem 2).
2. **End-to-end exact-rational certification (Section 4):** We build `FrictionalDuality` in Lean 4 (24 kernel-audited core theorems, zero `sorry`, standard axioms only) and a compiled verifier `certcheck` that audits exact-$\mathbb{Q}$ Positivstellensatz trees directly from raw block and joint coordinates without trusting external matrix assembly.
3. **Reconciled 19-benchmark audit and 3D scope (Sections 5–6):** Pairing `certcheck` with an exact-$\mathbb{Q}$ nullspace/IRLS Rust solver across 19 planar benchmarks exposes unsafe $+18\%$–$+61\%$ overshoots by Gilbert–Casapulla–Ahmed (2006), publishes verified exact-$\mathbb{Q}$ feasible upper-bound witnesses $U_{\mathrm{feas}}$ alongside separate solve and `certcheck` times, reconciles floating-point LP values with deliberate $0.016\%$–$0.026\%$ downward rational-rounding margins on curved arches, and closes with a clearly scoped extension to 3D 6-DOF polyhedral Coulomb contacts.

---

## 2. Mechanical Model and Bilinear Duality

In our planar rigid-block formulation (`FrictionalDuality/Geometry.lean`), block $k \in \{0,\dots,n_b-1\}$ carries centroid $(c_{x,k}, c_{y,k})$, dead wrench $(f_{0x,k}, f_{0y,k}, m_{0,k})$, and live wrench $(f_{1x,k}, f_{1y,k}, m_{1,k})$. Joint $j \in \{0,\dots,n_j-1\}$ connects ground (`none`) or block $a_j$ to block $b_j$ at midpoint $(x_j, y_j)$ with unit normal $\mathbf{n}_j = (n_{x,j}, n_{y,j})$, tangent $\mathbf{t}_j = (-n_{y,j}, n_{x,j})$, half-length $h_j > 0$, and friction $\mu_j > 0$. Extreme-edge normal reactions $r_j^\pm \ge 0$ act at endpoints $\mathbf{p}_j^\pm = \mathbf{j}_j \pm h_j \mathbf{t}_j$ (total normal $N_j = r_j^+ + r_j^-$), while tangential shear $V_j$ satisfies the Coulomb yield slacks $y_j^\pm = \mu_j N_j \pm V_j \ge 0$. Block velocities $u_k = (v_{x,k}, v_{y,k}, \omega_k)$ induce endpoint opening gaps $g_j^\pm(u) \ge 0$ and tangential slip $v_{t,j}(u) = s_j^+ - s_j^-$ ($s_j^\pm \ge 0$), normalized by unit live power $P_1(u) = \sum_k \mathbf{f}_{1,k}\cdot u_k = 1$ with dead power $P_0(u) = \sum_k \mathbf{f}_{0,k}\cdot u_k$.

A physical non-associative collapse state $(\lambda, r, u, s^+, s^-)$ satisfies static equilibrium $f_0 + \lambda f_1 + B^\top r = 0$, static cone nonnegativity $r_j^\pm, y_j^\pm \ge 0$, kinematic admissibility ($P_1(u) = 1$, $g_j^\pm(u) \ge 0$, $s_j^\pm \ge 0$, $v_{t,j}(u) = s_j^+ - s_j^-$), and exact per-joint complementarity:
$$y_j^+ s_j^+ = y_j^- s_j^- = r_j^+ g_j^+ = r_j^- g_j^- = 0 \qquad (\forall j).$$
Directly from raw coordinates, Lean 4 proves the exact virtual-power identity (`virtual_power_identity`), frictional dissipation $\lambda + P_0(u) = \sum_j \mu_j N_j (s_j^+ + s_j^-)$ (`collapse_dissipation_identity`), and one-sided slip $s_j^+ = 0 \lor s_j^- = 0$ on every loaded contact $N_j > 0$ (`collapse_one_sided_slip`).

Ordering the $4n_j + 1$ static generators $S_p \ge 0$ per joint as $(y_j^+, y_j^-, r_j^+, r_j^-)$ with $S_{4n_j} = 1$, and the $4n_j + 1$ complementary kinematic generators $K_q \ge 0$ as $(s_j^+, s_j^-, g_j^+, g_j^-)$ with $K_{4n_j} = 1$, a **degree-2 bilinear Positivstellensatz certificate** supplies multipliers $c_{p,q}$ ($c_{p,q} \ge 0$ for off-diagonal pairs $p \ne q$, unconstrained sign on complementary diagonals $p = q < 4n_j$) satisfying
$$\lambda - L = \sum_{p,q=0}^{4n_j} c_{p,q}\, S_p K_q$$
identically modulo static equilibrium, kinematic equations, and an active-zero set $Z \subseteq \{0,\dots,4n_j-1\}$ (`dual_positivstellensatz_sound`). Organizing leaves into a binary **sign-disjunction tree** branching solely on $s_j^+ = 0 \lor s_j^- = 0$ certifies $\min_\ell L_\ell \le \lambda$ globally with zero big-$M$ constants (`sign_split_tree_sound`), recovering both Radenković [1] and Casapulla [4] as formal corollaries.

---

## 3. Unloadable-Contact Split-Slip Pathology

### 3.1 Level-1 RLT Domain and Loaded-Joint Bound

We formulate the exact Level-1 RLT optimization domain (`LiftedFeasible` in `Relaxation.lean`) over tuples
$$\bigl(\lambda, r, u, s^+, s^-, (\lambda_{\mathrm{col},q}, r_{\mathrm{col},q})_{q < 4n_j}, (u_{\mathrm{col},p})_{p < 4n_j}\bigr)$$
representing the lifted outer product of static and kinematic variables, subject to five exact linear conditions:
1. *Mean admissibility:* $(\lambda, r)$ is statically admissible and $(u, s^+, s^-)$ is kinematically admissible.
2. *Homogenized column statics & cone:* For each kinematic generator $q < 4n_j$ with scalar value $K_q = K_q(u, s^+, s^-)$, the lifted static column satisfies $K_q f_0 + \lambda_{\mathrm{col},q} f_1 + B^\top r_{\mathrm{col},q} = 0$ and $r_{\mathrm{col},q}^\pm, y_{\mathrm{col},q}^\pm \ge 0$.
3. *Diagonal complementarity:* $S_q(r_{\mathrm{col},q}) = 0$ for all $q < 4n_j$.
4. *Lifted kinematic row compatibility:* For each static generator $p < 4n_j$, the lifted velocity $u_{\mathrm{col},p}$ satisfies live-power scaling $P_1(u_{\mathrm{col},p}) = S_p(r)$, gap consistency $g_j^\pm(u_{\mathrm{col},p}) = S_p(r_{\mathrm{col},g_j^\pm})$, and slip compatibility $v_{t,j}(u_{\mathrm{col},p}) = S_p(r_{\mathrm{col},s_j^+}) - S_p(r_{\mathrm{col},s_j^-})$.
5. *Lifted dissipation identity:*
$$\lambda + P_0(u) = \sum_{j=0}^{n_j-1} \mu_j\bigl(N_j(r_{\mathrm{col},s_j^+}) + N_j(r_{\mathrm{col},s_j^-})\bigr).$$

Minimizing $\lambda$ over `LiftedFeasible` defines the base Level-1 RLT lower bound $L_{\mathrm{RLT}}$.

**Theorem 1 (A Priori Bound on Loaded Joints).** *If contact $j$ is a priori strictly loaded—i.e., $N_j(r) \ge N_{\min,j} > 0$ for every statically admissible state $(\lambda, r)$—then every `LiftedFeasible` state satisfies*
$$s_j^+ + s_j^- \;\le\; \frac{\lambda + P_0(u)}{\mu_j N_{\min,j}}.$$

*Proof.* For any column $q < 4n_j$ with $k_q := K_q > 0$, dividing column $q$'s homogenized static equilibrium and cone inequalities by $k_q$ produces a genuine statically admissible state $(\lambda_{\mathrm{col},q}/k_q, r_{\mathrm{col},q}/k_q)$, which inherits $N_j(r_{\mathrm{col},q}/k_q) \ge N_{\min,j}$ and hence $N_j(r_{\mathrm{col},q}) \ge N_{\min,j} k_q$ (trivially valid when $k_q = 0$ since $N_j \ge 0$; `loaded_joint_penalizes_split_slip`). Applying this to $q \in \{s_j^+, s_j^-\}$ and dropping all other nonnegative terms in the lifted dissipation identity yields $\mu_j N_{\min,j}(s_j^+ + s_j^-) \le \mu_j(N_j(r_{\mathrm{col},s_j^+}) + N_j(r_{\mathrm{col},s_j^-})) \le \lambda + P_0(u)$ (`loaded_joint_bounds_split_slip`). $\square$

Theorem 1 is verifiable *a priori* via $n_j$ small static LPs before solving for any mechanism: strictly loaded contacts cannot sustain diverging split slip ($s_j^+, s_j^- \to +\infty$) at bounded total dissipation.

**Proposition 1 (General $N$-Block Unloadable-Contact Perturbation and Elimination).** *In any planar $n_b$-block, $n_j$-joint assembly, suppose contact $j_0$ admits two statically admissible states $(\lambda^{(1)}, r^{(1)})$ and $(\lambda^{(2)}, r^{(2)})$ on its unloaded face $\{N_{j_0} = 0\}$ (where all four static slacks at $j_0$ vanish). For every $p \ge 0$, shifting $(s_{j_0}^+, s_{j_0}^-) \mapsto (s_{j_0}^+ + p, s_{j_0}^- + p)$ and adding $+p(\lambda^{(1)}, r^{(1)})$ and $+p(\lambda^{(2)}, r^{(2)})$ to the lifted columns for $s_{j_0}^+$ and $s_{j_0}^-$ preserves mean kinematics, column-wise static equilibrium, cone nonnegativity, diagonal complementarity, and lifted dissipation identically, while injecting the zero-dissipation transfer $p(S_q(r^{(1)}) - S_q(r^{(2)}))$ into the lifted slip-compatibility row for each non-constant generator $q$ (`unloadable_face_ray_preserves_lifted_constraints`; nonzero iff $p > 0$ and $S_q(r^{(1)}) \ne S_q(r^{(2)})$). Constructing compensating row updates to obtain a fully feasible relaxed escape family is assembly-specific (proved below for the pier). Conversely, imposing either branch of $s_{j_0}^+ = 0 \lor s_{j_0}^- = 0$ universally forces $p = 0$, killing every positive split-slip ray (`sign_split_kills_split_slip_ray`).*

### 3.2 Exact Symbolic Discontinuity on the Buttressed Pier

**Theorem 2 (Exact Discontinuity at $\mu^* = 1/\sqrt{2}$).** *Consider the canonical two-block buttressed pier (Figure 1(a): Block 0 $[0,1]\times[0,3]$, $W_0 = 3$, horizontal live load $\lambda$ at centroid $(1/2, 3/2)$; Block 1 $[1,3]\times[0,3/2]$, $W_1 = 3$; joints $0, 1, 2$ are Block 0 base, Block 1 base, and the vertical head joint at $x = 1$, all with friction $\mu > 0$).*
1. *At $\mu = 1/\sqrt{2}$, an explicit 35-multiplier $\mathbb{Q}(\sqrt{2})$ dual proves $L_{\mathrm{RLT}}(1/\sqrt{2}) = \lambda^*(1/\sqrt{2}) = \frac{41 + 24\sqrt{2}}{23} \approx 3.25831$.*
2. *For every $\mu \in (1/\sqrt{2}, 1)$, Joint 0 becomes statically unloadable and an explicit analytical `LiftedFeasible` family with diverging split slip*
   $$p(\mu) = \frac{\mu(2\mu - 1)(\mu + 2)(7 - 6\mu)}{(2\mu^2 - 1)(15 + 19\mu - 18\mu^2)} \xrightarrow[\mu \to (1/\sqrt{2})^+]{} +\infty$$
   *achieves $L_{\mathrm{right}}(\mu) = \frac{21 + 37\mu + 18\mu^2}{15 + 19\mu - 18\mu^2} \to \frac{343 + 348\sqrt{2}}{289} \approx 2.88978$, proving a strict downward discontinuity of at least $\Delta L \ge \frac{41 + 24\sqrt{2}}{23} - \frac{343 + 348\sqrt{2}}{289} \approx 0.36853$ (Figure 1(b)).*
3. *At $\mu = 4/5$, where base RLT drops to $1553/467 \approx 3.32548$, a single big-$M$-free split ($s_0^+ = 0 \lor s_0^- = 0$) yields a 2-leaf exact certificate proving $\lambda \ge 4 = \lambda^*(4/5)$.*

*Proof of Theorem 2 (`PierPhaseTransition.lean`).* The machine-checked proof consists of four steps mirroring the formal sections in Lean 4.

*(i) Unloading threshold (`pier_floor0_unloadable_iff`).* Solving the six equilibrium equations expresses all joint reactions linearly in four parameters $(\lambda, H, V, Q)$ with $N_0 = 3 + V$, $V_0 = \lambda - H$, $N_1 = 3 - V$, and $V_1 = H$. Unloading Joint 0 ($N_0 = 0$) forces $r_0^+ = r_0^- = V_0 = 0$, hence $V = -3$, $H = \lambda$, and $N_1 = 6$. The remaining Coulomb inequalities $y_2^+ = \mu H + V \ge 0$ and $y_1^- = \mu N_1 - V_1 \ge 0$ reduce to $3/\mu \le \lambda \le 6\mu$, which is feasible if and only if $2\mu^2 \ge 1$, i.e. $\mu \ge 1/\sqrt{2}$. At $\mu^* = 1/\sqrt{2}$ the unloaded face is a singleton ($\lambda = 3\sqrt{2}$); for $\mu > 1/\sqrt{2}$ it expands to the non-singleton interval $[3/\mu, \min(6\mu, 7)]$, parameterized by unloaded force states $r_{\mathrm{unld}}(x)$ with $x = \lambda = H$.

*(ii) Threshold dual over $\mathbb{Q}(\sqrt{2})$ (`pier_threshold_dual_exact`).* Because the unloaded face at $\mu^* = 1/\sqrt{2}$ is a singleton, Proposition 1 generates zero transfer. Exhibiting 35 explicit nonzero multipliers in $\mathbb{Q}(\sqrt{2})$ (`pierThresholdCoeff`, with off-diagonal nonnegativity certified algebraically via $1414/1000 < \sqrt{2} < 1415/1000$) verifies the Positivstellensatz identity identically modulo equilibrium and kinematics at $L = 41/23 + (24/23)\sqrt{2}$, matching the Branch-2 rocking–sliding collapse witness $\lambda^* = (4 + 3\mu)/(4 - 3\mu)$ (`pier_min_branch2`).

*(iii) Compensating row updates and escape family on $(1/\sqrt{2}, 1)$ (`pier_right_branch_from_params`, `pier_rlt_discontinuity_at_inv_sqrt2`).* Set $h := 6/(3 + 4\mu)$ and choose the blending weight
$$d := \frac{3(2\mu - 1)(\mu + 2)}{15 + 19\mu - 18\mu^2} \in (0, 1)$$
so that the combined force state $r_Z := r_A + d r_{\mathrm{ov}}$—blending a scaled rocking–sliding state $r_A$ (weight $1 - d$, $\lambda_A = (1-d)(1+h)$, $H_A = (1-d)h$, $V_A = (1-d)\mu h$, $Q_A = \frac{3}{2}(1-d)h$) with whole-pier overturning ($\Delta\lambda = \Delta H = 7d$, $\Delta V = -3d$, $\Delta Q = 9d$)—saturates buttress sliding $y_{1,Z}^- = 0$ identically. Assign mean velocity $u_0 = (1, \frac{1}{3}(1-d), -\frac{2}{3}(1-d))$, $u_1 = (1, 0, 0)$ and mean slips $s_0^+ = p$, $s_0^- = d + p$, $s_1^- = 1$, leaving only five nonzero lifted static columns: unloaded-face endpoints $r_{F3} = p\,r_{\mathrm{unld}}(3/\mu)$ on $s_0^+$ and $r_{F6} = (d+p)\,r_{\mathrm{unld}}(6\mu)$ on $s_0^-$, $\frac{2}{3} r_A$ on $g_0^+$, $r_Z$ on $s_1^-$, and $r_A$ on $g_2^-$. Selecting $p(\mu) = d(7 - 6\mu)\mu/(3(2\mu^2 - 1))$ enforces the single matching equation
$$(d + p)(6\mu) = 7d + p(3/\mu),$$
under which the unloaded-face column difference cancels the state-difference vector across **all 12** non-constant static generators simultaneously:
$$S_q(r_{F3}) - S_q(r_{F6}) = -\bigl(S_q(r_Z) - S_q(r_A)\bigr) \qquad (\forall q < 12).$$
Defining the compensating lifted row velocities $u_{\mathrm{col},q}$ to apply $S_q(r_Z)$ to rigid horizontal translation and $S_q(r_A)$ to Block 0 rocking satisfies every live-power, gap, slip-compatibility, column-statics, diagonal-complementarity, and lifted-dissipation equation identically (`pier_right_branch_lifted_feasible`). The resulting objective $\lambda_Z = (1-d)(1+h) + 7d$ simplifies identically to $L_{\mathrm{right}}(\mu) = (21 + 37\mu + 18\mu^2)/(15 + 19\mu - 18\mu^2) \to (343 + 348\sqrt{2})/289 < 289/100$, proving $L_{\mathrm{RLT}}(\mu) \le L_{\mathrm{right}}(\mu)$ and hence $\Delta L \ge (41 + 24\sqrt{2})/23 - (343 + 348\sqrt{2})/289 \approx 0.36853$.

*(iv) Two-leaf repair at $\mu = 4/5$ (`pier_sign_split_repair_at_four_fifths`).* Branching once on $s_0^+ = 0 \lor s_0^- = 0$ eliminates $p > 0$ on both leaves and produces two explicit 36-term exact-$\mathbb{Q}$ Positivstellensatz certificates (`pierFourFifthsCertL`, `pierFourFifthsCertR`), each certifying $\lambda \ge 4 = \lambda^*(4/5)$ identically. $\square$

---

## 4. End-to-End Exact Certification Architecture

To eliminate trust in floating-point LP solvers and external matrix assembly, `FrictionalDuality` (`RatCheck.lean`, `CertCheck.lean`) verifies exact-$\mathbb{Q}$ Positivstellensatz trees directly from raw block and joint coordinates:
1. **Raw-geometry verification (`checkTreeRat_sound`):** Given a `frictional-cert.v1` JSON file encoding raw rational geometry (`AssemblyRat`) and a sparse `SignSplitTreeRat` of rational multiplier lists `(multC, multEq, multKinEq, multZeroK)`, the verified Lean 4 function `checkTreeRat` independently constructs every static equilibrium row, kinematic row, and generator from raw coordinates, checks off-diagonal nonnegativity of `multC`, accumulates the dense $n_s \times n_k$ bilinear residual in $\mathbb{Q}$, and requires exact zero cancellation on every entry. Theorem `checkTreeRat_sound` proves over $\mathbb{R}$ that every real `CollapseState` of the raw geometry satisfies `tree.bound ≤ cs.lam`.
2. **Kernel audit and explicit trust boundary:** Running `scripts/check-axioms.sh` audits all **24 core theorems** across the 2D and 3D libraries (`FrictionalDuality` and `FrictionalDuality3D`, summarized in Table 2), confirming zero `sorry`, zero `admit`, zero `@[extern]`/`@[implemented_by]`, zero `ofReduceBool`, and exclusive reliance on `{Classical.choice, Quot.sound, propext}`. Running the compiled native binary `certcheck` trusts Lean 4's compiler/runtime, GMP integer arithmetic, and the JSON parser wrapper in `CertCheck.lean`, while all mechanical duality and certificate-checking soundness proofs live inside Lean's kernel.
3. **Exact-$\mathbb{Q}$ solver and projection (`solver/`):** Our standalone Rust solver computes exact-$\mathbb{Q}$ RREF nullspace bases $P_S, P_K$ (eliminating floating-point rank-deficiency `NaN` failures at $\mu = 1.2$), solves the reduced Level-1 RLT LP via Clarabel, branches selectively on *a priori* non-singleton unloadable contacts, sparsifies degenerate interior-point duals via perturbed $\ell_1$ / iteratively reweighted $\ell_1$ vertex LPs (collapsing 4,334 nonzeros on the 10-block wall to a 606-column exact vertex), solves the basis by sparse Markowitz exact-$\mathbb{Q}$ elimination, and lifts to raw equality multipliers via exact pivot-block inversion. When the floating-point bound snaps to a simple rational (denominator $\le 10^4$), projection certifies the exact optimum; otherwise (`exact.rs`, Case C), it intentionally backs off by a safe downward margin $\lfloor (L - 10^{-5})\cdot 10^5 \rfloor / 10^5$ so the rational dual remains strictly feasible.

---

## 5. Benchmark Evaluation and Exact Witnesses

Table 1, Figure 2, and Figure 3 report all 19 planar benchmarks across four structural families: (i) the buttressed pier sweep ($\mu \in [0.40, 1.20]$), (ii) 5-block and 10-block running-bond masonry walls [3, 5], (iii) a 3-block flat arch, a 5-block portal, and 8- and 12-voussoir semicircular arches with exact Pythagorean rational normals ($n_x^2 + n_y^2 = 1$), and (iv) a 2-block rock slope wedge.

| Benchmark | $n_b/n_j$ | Casap. | Base RLT | Split $L$ | Lvs | Gilbert | Exact $U_{\mathrm{feas}}$ | Assoc. | Solve (ms) | Check (ms) | Lean `certcheck` |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `pier_mu_0.40` | 2/3 | 2.0059 | 2.03448 | 2.03448 | 1 | 2.4000* | 2.03448 | 2.4000 | 7.6 | 35.0 | `59/29` |
| `pier_mu_0.60` | 2/3 | 2.1110 | 2.63636 | 2.63636 | 1 | 3.6000* | 2.63636 | 3.6000 | 8.7 | 38.8 | `29/11` |
| `pier_mu_0.70` | 2/3 | 1.4917 | 3.21053 | 3.21053 | 1 | 4.2000* | 3.21053 | 4.2000 | 9.3 | 36.4 | `61/19` |
| `pier_mu_0.72` | 2/3 | 1.4226 | *2.94443* | 3.34783 | 2 | 4.3200* | 3.34783 | 4.3200 | 19.9 | 45.8 | `77/23` |
| `pier_mu_0.75` | 2/3 | 1.4400 | *3.07843* | 3.57143 | 2 | 4.5000* | 3.57143 | 4.5000 | 22.7 | 55.7 | `25/7` |
| `pier_mu_0.80` | 2/3 | 1.4634 | *3.32548* | 4.00000 | 2 | 4.8000* | 4.00000 | 4.8000 | 17.4 | 48.2 | `4/1` |
| `pier_mu_0.90` | 2/3 | 1.4917 | *3.93151* | 5.15385 | 2 | 5.4000* | 5.15385 | 5.4000 | 17.6 | 44.2 | `67/13` |
| `pier_mu_1.00` | 2/3 | 1.5000 | *4.75000* | 6.00000 | 2 | 6.0000 | 6.00000 | 6.0000 | 17.5 | 40.8 | `6/1` |
| `pier_mu_1.20` | 2/3 | 1.8000 | 7.00000 | 7.00000 | 1 | 7.0000 | 7.00000 | 7.0000 | 3.3 | 43.7 | `7/1` |
| `wall_5block_0.65` | 5/9 | 0.1099 | 0.33333 | 0.33333 | 1 | 0.3333 | 0.33333 | 0.4691 | 119.5 | 55.4 | `1/3` |
| `wall_5block_0.80` | 5/9 | 0.0880 | 0.33333 | 0.33333 | 1 | 0.5374* | 0.33333 | 0.5856 | 122.6 | 41.2 | `1/3` |
| `ferris_tin_loi_4x2` | 10/20 | 0.0000 | 0.36364 | 0.36364 | 1‡ | 0.4358* | 0.36364 | 0.4571 | 15035.9 | 207.3 | `4/11` |
| `flat_arch_3block` | 3/4 | 0.0000 | 3.50000 | 3.50000 | 1 | 3.5000 | 3.50000 | 3.5000 | 8.7 | 46.8 | `7/2` |
| `portal_5block` | 5/6 | 0.1636 | 0.39796 | 0.39796 | 1 | 0.3980 | 0.39796 | 0.3980 | 25.9 | 46.4 | `39/98` |
| `arch_8v_mu_0.35` | 8/9 | 0.0262 | 0.07609 | 0.07609 | 1 | 0.07609 | 0.07609 | 0.07609 | 113.5 | 95.2 | `951/12500`† |
| `arch_8v_mu_0.40` | 8/9 | 0.0689 | 0.11078 | 0.11078 | 1 | 0.11078 | 0.11078 | 0.11078 | 113.9 | 97.4 | `2769/25000`† |
| `arch_12v_mu_0.35` | 12/13 | 0.0151 | 0.07575 | 0.07575 | 1 | 0.07575 | 0.07575 | 0.07575 | 394.0 | 291.5 | `7573/100000`† |
| `rock_wedge_0.50` | 2/3 | 0.0000 | 20.0000 | 20.0000 | 1 | 20.0000 | 20.0000 | 20.0000 | 5.0 | 33.1 | `20/1` |
| `rock_wedge_0.60` | 2/3 | 0.0000 | 53.7500 | 53.7500 | 1 | 53.7500 | 53.7500 | 53.7500 | 5.6 | 37.2 | `215/4` |

*\*Unsafe Gilbert–Casapulla–Ahmed (2006) overshoots above exact $U_{\mathrm{feas}}$. †On the three Pythagorean-normal curved arches, exact-$\mathbb{Q}$ feasible collapse witnesses equal `27215917017/357663801688` ($0.0760936$), `323981363281864/2924595994624531` ($0.1107782$), and `100150869940/1322129700137` ($0.0757497$, rounding to $0.07575$ at 5 decimals); `exact.rs` deliberately rounds the certified rational lower bound safely downward (`0.07608`, `0.11076`, `0.07573`—margins of $0.018\%$, $0.016\%$, $0.026\%$) because the exact LP vertex denominators exceed $10^4$. ‡Root RLT certifies exact `4/11` in 1 leaf; 1 split extracts the primal witness.*

**Reconciling floating-point bounds, exact witnesses, and certified rationals.** We independently verify an exact-$\mathbb{Q}$ zero-residual non-associative collapse witness $U_{\mathrm{feas}}$ for every benchmark, so exactness is never inferred from rounded tables:
- **16/19 exact zero-gap matches:** On all nine pier runs (symbolic branches `59/29` through `7/1`), both 5-block walls (pure overturning of top-right half-block `B4` about `(2, 3/2)` at exact `1/3`), the 10-block Ferris–Tin-Loi wall (rigid clockwise overturning of the 4-block upper-right triangle `{B4, B6, B8, B9}` about `(4, 7/4)` with open staircase joints at exact `4/11`), the flat arch (`7/2`), portal (`39/98`), and rock wedges (`20/1`, `215/4`), Lean `certcheck` proves the **exact** rational collapse load $L_{\mathrm{cert}} = U_{\mathrm{feas}}$ with zero gap.
- **Curved-arch rational rounding margin ($0.016\%$–$0.026\%$):** On `arch_8v_mu_0.35`, `arch_8v_mu_0.40`, and `arch_12v_mu_0.35`, exact Pythagorean rational normals produce 12–16 digit exact-$\mathbb{Q}$ feasible collapse witnesses ($0.0760936$, $0.1107782$, and $0.0757497$). The floating-point LP Split $L$ matches these to five decimals ($0.07609$, $0.11078$, $0.07575$), while exact-$\mathbb{Q}$ certificate projection (`exact.rs`, Case C) backs off safely downward to `951/12500` ($0.07608$, $-0.018\%$), `2769/25000` ($0.11076$, $-0.016\%$), and `7573/100000` ($0.07573$, $-0.026\%$).

**Diagnostic, safety, and runtime findings.** Across the pier sweep, the *a priori* unloadable-contact count jumps from `1/0` at $\mu = 0.70$ to `2/0` at $\mu = 0.72$, coinciding with the base RLT drop ($3.21053$ to $2.94443$), which a single sign split repairs in 2 leaves across $\mu \in [0.72, 1.00]$. On `wall_5block_0.80` and `ferris_tin_loi_4x2` (Figure 2(a)), Gilbert–Casapulla–Ahmed (2006) stalls at unsafe $+61.2\%$ ($0.5374$ vs. $1/3$) and $+19.8\%$ ($0.4358$ vs. $4/11$) overestimates. Separate timing in Table 1 shows that Lean `certcheck` verifies every certificate in 33.1–291.5 ms—even on the 10-block Ferris–Tin-Loi wall (207.3 ms verification vs. 15.0 s Rust RLT solve, a $72\times$ speedup over solving)—while rejecting 4/4 tampered certificates (bound shift $+10^{-3}$, negated off-diagonal `multC`, dropped `multEq` row, altered block weight) with exit code 1.

---

## 6. 3D Polyhedral Extension, Scope, and Limitations

To confirm that bilinear Positivstellensatz duality and *a priori* loaded-joint bounds are not artifacts of 2D geometry, we formalize full 3D 6-DOF rigid-block assemblies in `FrictionalDuality/Geometry3D.lean` (`FrictionalDuality3D`). Each 3D block carries a 6-DOF twist $(\mathbf{v}_k, \boldsymbol{\omega}_k)$ and dead/live wrenches $(\mathbf{F}, \mathbf{M})$; each joint $j$ carries an $n_v$-vertex contact polygon with nonnegative vertex reactions $r_{j,i} \ge 0$ ($N_j = \sum_i r_{j,i}$) and an $n_f$-facet polyhedral Coulomb cone with yield slacks $y_{j,d} = \mu_j N_j + \mathbf{V}_j \cdot \mathbf{t}_{j,d} \ge 0$ paired with facet slips $s_{j,d} \ge 0$. Lean 4 proves 3D virtual power (`virtual_power_identity_3d`), 3D frictional dissipation (`collapse_dissipation_identity_3d`), 3D degree-2 Positivstellensatz soundness (`dual_positivstellensatz_sound_3d`), the 3D *a priori* loaded-joint bound $\mu_{j_0} N_{\min,j_0}\sum_d s_{j_0,d} \le \lambda + P_0(u)$ (`loaded_joint_bounds_slip_3d`), and raw-coordinate exact-$\mathbb{Q}$ verification soundness (`checkCert3DRat_sound`). A prototype compiled verifier `certcheck3d` verifies 3 canonical 3D exact-$\mathbb{Q}$ certificates (`block3d_slide_tilt` at `4/1` in 31.3 ms, `block3d_torsion_4pad` at `2/1` in 43.6 ms, `pier3d_2block_corner` at `29/11` in 50.1 ms) and rejects 2/2 tampered 3D certificates (`scripts/verify-certs-3d.sh`).

**Scope, limitations, and reproducibility.** Our 19-benchmark Rust sign-split solver targets planar quasi-static collapse under dry no-tension Coulomb friction (not continuum Mohr–Coulomb plasticity, large-scale 3D automated branching, or finite-displacement dynamic rocking). Full Level-1 RLT grows quadratically in $(n_b, n_j)$; scaling beyond $\sim 25$ blocks will require lazy cut generation or sparse decomposition prior to exact rational projection. All Lean 4 kernel audits, exact-rational certificate verifications, tamper checks, and numerical benchmarks are deterministically reproducible via `scripts/check-axioms.sh`, `scripts/verify-certs.sh`, `scripts/verify-certs-3d.sh`, and `cargo run --release` inside `solver/` (all 19 planar and 5 3D JSON certificates plus `code/generate_figures.py` are deposited in the repository).

### Table 2: Kernel-Audited Core Theorem Inventory (24 theorems, `{propext, Classical.choice, Quot.sound}` only)

| Paper Result | Lean 4 Module | Kernel-Audited Core Theorems |
|---|---|---|
| Sec. 2 (Planar duality) | `Geometry.lean`, `Relaxation.lean` | `virtual_power_identity`, `collapse_dissipation_identity`, `collapse_one_sided_slip`, `dual_positivstellensatz_sound`, `sign_split_tree_sound`, `radenkovic_yields_degree2_cert`, `casapulla_lower_bound` |
| Thm. 1 (Loaded bound) | `BilinearRLT.lean`, `Relaxation.lean` | `bilinear_rlt_cert_sound`, `bilinear_sign_split_tree_sound`, `loaded_joint_bounds_split_slip`, `unloaded_split_slip_zero_cost_transfer` |
| Prop. 1 ($N$-block ray) | `GeneralDiscontinuity.lean` | `unloadable_face_ray_preserves_lifted_constraints`, `sign_split_kills_split_slip_ray` |
| Thm. 2 (Pier jump) | `PierPhaseTransition.lean` | `pier_threshold_lower_bound`, `pier_right_branch_lifted_feasible`, `pier_rlt_discontinuity_at_inv_sqrt2`, `pier_four_fifths_exact_lower_bound` |
| Sec. 4 (2D `certcheck`) | `RatCheck.lean` | `checkTreeRat_sound` |
| Sec. 6 (3D extension) | `Geometry3D.lean`, `RatCheck3D.lean` | `virtual_power_identity_3d`, `collapse_dissipation_identity_3d`, `dual_positivstellensatz_sound_3d`, `loaded_joint_bounds_slip_3d`, `checkCert3DRat_sound`, `checkCert3DRat_unconditional_sound` |

---

## References

1. D. Radenković, *Théorèmes limites pour un matériau de Coulomb*, C. R. Acad. Sci. Paris **252** (1961), 4103–4104.
2. J. Heyman, *The stone skeleton*, Int. J. Solids Struct. **2**(2) (1966), 249–279.
3. M. C. Ferris and F. Tin-Loi, *Limit analysis of frictional block assemblies as a mathematical program with complementarity constraints*, Int. J. Mech. Sci. **43**(1) (2001), 209–224.
4. C. Casapulla, *Dry rigid block masonry: safe solutions in presence of Coulomb friction*, Advances in Earthquake Resistant Engineering Structures III, WIT Press (2001), 251–261.
5. M. Gilbert, C. Casapulla, and H. M. Ahmed, *Limit analysis of masonry block structures with non-associative frictional joints using linear programming*, Comput. Struct. **84**(13–14) (2006), 873–887.
6. F. Trentadue and G. Quaranta, *Limit analysis of masonry structures with non-associative friction*, Int. J. Solids Struct. (2013).
7. N. A. Nodargi, C. Intrigila, and P. Bisegna, *A variational-based fixed-point algorithm for the limit analysis of dry-masonry block structures with non-associative Coulomb friction*, Int. J. Mech. Sci. **161–162** (2019), 105078.
8. G. Cocchetti and E. Rizzi, *Non-associative frictional limit analysis of masonry block assemblies*, Comput. Methods Appl. Mech. Eng. (2024).
9. F. Trentadue, D. De Tommasi, and G. Marasciuolo, *Global lower bounds for non-associative frictional limit analysis*, Structures **76** (2025), 108895.
10. T. T. Nguyen, J.-P. P. Richard, and M. Tawarmalani, *Deriving convex hulls through lifting and projection*, Math. Program. (2021).
11. M. Tawarmalani, *Convexification of bilinear and complementarity-constrained programs*, Math. Program. (2026).
12. S. Obua, *Proving bounds for real linear programs in Isabelle/HOL*, TPHOLs 2005, LNCS 3603, 227–244.
