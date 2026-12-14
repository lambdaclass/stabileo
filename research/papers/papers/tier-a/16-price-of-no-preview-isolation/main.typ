#import "../../_template/article.typ": *

#show: article.with(
  title: [The Price of Having No Preview in Stroke-Limited Seismic Isolation],
  short-title: [The Price of Having No Preview in Stroke-Limited Seismic Isolation],
  venue: [Manuscript prepared for submission to the *SIAM Journal on Control and Optimization*],
  abstract: [
    We study the minimax cost of causality for finite-horizon linear systems subject to hard state constraints $|x(t)| <= D$ and peak actuator effort $norm(u)_infinity$, motivated by stroke-limited seismic base isolation. Under a unified information horizon $tau_p in (-T, T]$ spanning preview ($tau_p > 0$), zero-preview causality ($tau_p = 0$), and delayed disturbance observation ($tau_p = -tau_d < 0$), we synthesize a continuous-time viability and convex separation framework for worst-case causal effort $U^*(cal(W), D, tau_p)$ and the minimax competitive ratio $gamma^*(cal(W), D, tau_p)$ against a noncausal oracle $J^*(w; D)$. Our central analytical result characterizes delay-induced feasibility breakdown on a $C^2$ equal-energy uncertain-reversal pulse continuum $cal(W)_"usr"$. Under the positive-slope blind-window condition (4.2), blind divergence creates a sharp stroke threshold $D_* = D_"blind" (tau_d)$ where optimal two-branch stopping yields the exact $1/delta$ effort blowup $lim_(delta arrow.b 0^+) delta U_2^*(D_* + delta, -tau_d) = v^2 / 8$ on the extreme pair. Under the additional short-blind-window hypothesis (4.8) ($tau_d <= d_r + d_(h, "min")$), sliding reversal times prevent midpoint velocity pre-positioning and double the asymptotic continuum effort constant *exactly* to $lim_(delta arrow.b 0^+) delta U^*(cal(W)_"usr", D_* + delta, -tau_d) = v^2 / 4$; whenever the uniform threshold oracle-positivity condition $inf_(r in [t_1, t_2]) J^*(w_r; D_*) > 0$ holds, this yields a continuum competitive-ratio $liminf$/$limsup$ sandwich whose lower bound exceeds $2.028times$--$2.084times$ the extreme-pair limit across three benchmark curves (conditional on the archived numerical oracle enclosures). At nonnegative preview on $cal(W)_"usr"$, an exact rational three-branch measure certificate proves independently of any parameter cover that continuum nonanticipativity exceeds the pure-inertia extreme pair at $(0.25" m", 0)$ by at least $+19.80\%$ ($gamma_3^* >= 1.911879 > 1.5958851 > gamma_2^*$), complemented by verified extreme-pair frontiers for pure inertia and a damped base isolator. Finally, in double-precision continuous-time numerical evaluations on 83 held-out processed earthquake records (11 earthquakes), comparing a zero-preview soft-constrained MPC configuration against a $2.0" s"$ supplied-preview configuration at $D = 0.30" m"$ (where prediction horizon, continuation model, and Dev-selected tuning vary jointly with preview) lowers the conditional feasible strong-motion effort ratio from $[8.58, 8.65]$ ($n = 9$) to $[1.53, 1.56]$ ($n = 10$), and descriptively from $[14.85, 15.04]$ to $[1.87, 1.90]$ on the shared feasible strong cohort ($n = 4$ records from 2 earthquakes).
  ],
  keywords: [minimax optimal control, nonanticipative policies, competitive ratio, state constraints, preview control, delayed observation, seismic base isolation, interval enclosures],
  msc: [49N70, 49K15, 93C05, 93C15, 93C41, 93D99, 70Q05, 65G40],
)

// =============================================================================
// Section 1: Introduction
// =============================================================================
= 1. Introduction

Active and semi-active seismic base isolation protects superstructures by decoupling them from ground motion across a compliant interface, while requiring the base displacement $x(t)$ to stay within a physical moat clearance $|x(t)| <= D$ @Kelly1997 @NaeimKelly1999 @SpencerNagarajaiah2003 @Narasimhan2006. Under intense near-fault pulse ground motions, excessive base displacement creates a trade-off between isolation effectiveness and moat clearance @MakrisChang2000, while contact with the moat wall produces impulsive pounding loads that excite higher modes and bypass the isolation layer @Komodromos2007. Practical actuators simultaneously face hard peak-force limits, naturally measured in continuous time by the $L^infinity$ control norm $norm(u)_infinity$ (normalized by isolated mass, in $"m/s"^2$).

This physical trade-off motivates a quantitative control-theoretic question: *how much additional peak actuator force—or additional moat clearance—must a causal controller expend solely because future ground acceleration is unknown?* Given complete foreknowledge of a disturbance $w$ on $[0, T]$, a noncausal oracle can pre-position the isolator before an intense pulse arrives and exploit the full symmetric corridor $[-D, D]$ to attain the minimum feasible peak effort $J^*(w; D)$. By contrast, a controller with preview horizon $tau_p >= 0$, or observation delay $tau_p = -tau_d < 0$, must apply identical controls to any two disturbances sharing a prefix until their histories diverge.

== 1.1 Relation to Existing Literature

Several bodies of control theory address disturbance lookahead, nonanticipativity, and state constraints, each differing structurally from the continuous-time hard-constrained $L^infinity$ minimax problem studied here.

*Preview and $H_infinity$ control.* Classical preview control in continuous and discrete time quantifies performance gains from finite disturbance lookahead under quadratic (LQ) or $L^2$-induced ($H_infinity$) criteria @Tomizuka1975 @KojimaIshijima2003 @HazellLimebeer2008. Because those formulations impose no hard state clearance parameter $D$, lack of preview cannot produce a clearance-boundary feasibility breakdown or an algebraic $1/delta$ singularity near a viability threshold.

*Regret-optimal and competitive control.* Recent discrete-time work compares causal policies against a noncausal offline benchmark under either *additive regret* (minimizing worst-case cost difference over unit-energy disturbances) @SabagGoelLaleHassibi2021 @GoelHassibi2023 or *multiplicative competitive ratio* (minimizing worst-case cost ratio) @GoelHassibi2021, with constrained and stochastic extensions using system-level synthesis @MartinFurieri2022 and scenario-based semidefinite relaxations @MartinFurieri2024. Although quadratic competitive control can already involve a disturbance-dependent offline denominator, the distinctive structural feature here is a continuous-time oracle defined by hard-corridor minimum *peak $L^infinity$ effort* $J^*(w; D)$, which vanishes identically on slack disturbances (creating zero-cost ratio breakdown), varies nonlinearly across an uncountable pulse family, and undergoes strict loss of causal viability at a positive clearance threshold under delayed observation.

*Preview safety control, controlled invariance, reachability, and $L^infinity$ optimal control.* Closest to our hard-corridor setting are four distinct literatures: set-theoretic controlled invariance @BlanchiniMiani2015 and recent discrete-time quantifications of finite disturbance preview for safety control via maximal robust controlled invariant sets (RCIS) and safety-regret margins @LiuOzay2025 (which analyze invariance and preview safety margins under fixed actuator limits and bounded disturbance sets); continuous-time trajectory-tube reachability under imperfect information @KurzhanskiVaraiya2014 (which propagates set-valued state tubes under estimation and disturbance uncertainty); and continuous-time $L^infinity$ / supremum-cost Hamilton--Jacobi and relaxed state-constrained optimal control @BarronIshii1989 @BarronJensen1996 (which study value functions and relaxations for maximum-cost and pathwise-constrained problems). None of these frameworks compares continuous-time nonanticipative peak effort across $tau_p in (-T, T]$ against a disturbance-dependent hard-corridor offline oracle $J^*(w; D)$ over a structured equal-energy shared-prefix continuum $cal(W)_"usr"$. In our finite-horizon setting ($|x(t)| <= D$ on $[0, T]$, objective $U^*$ or $gamma^*$), the limiting quantities are the exact $1/delta$ delay-blowup constants as $D arrow.b D_*^+$—distinguishing the extreme pair from the full continuum by an exact factor of $2$—and exact finite-branch continuum separation at zero preview.

*Differential games, viability, and nonanticipative optimization.* Our definition of $tau_p$-nonanticipative policies parallels Elliott--Kalton causal strategies in differential games @ElliottKalton1972, hard corridor maintenance is an instance of finite-horizon viability @Aubin1991, shared-prefix coupling extends multistage nonanticipativity constraints @RockafellarWets1991 to continuous-time continua, and our lower-bound certificates use Radon-measure multipliers dual to pointwise state constraints in $C([0, T])$ @Vinter2000 @Rudin1991. Section 2 synthesizes these established functional-analytic tools for the hard-corridor $L^infinity$ information pattern, yielding the scalar prefix-minimum dual denominator (Corollary 2.6) that drives our exact rational three-branch continuum separation under a disturbance-dependent peak-effort oracle (Theorem 3.2(3)); by contrast, our sharp pair-versus-continuum factor-of-two delay amplification results (Theorems 4.2--4.3) proceed directly via shared-history equality, the LTI difference equation, mean-value localization, and constructive stopping policies.

== 1.2 Summary of Contributions

The paper develops four linked contributions:

+ *Delayed observation: exact $1/delta$ blowup and factor-of-two continuum amplification (Section 4).* After recording a finite zero-delay effort ceiling under matched disturbances (Proposition 4.1), we show that delayed disturbance observation $tau_d > 0$ satisfying the positive-slope blind-window condition (4.2) creates a sharp blind-divergence stroke threshold $D_* = D_"blind" (tau_d)$. Above $D_*$, optimal two-branch stopping yields the exact extreme-pair limits $lim_(delta arrow.b 0^+) delta U_2^* = v^2 / 8$ and (when $J_-^*(D_*), J_+^*(D_*) > 0$) $lim_(delta arrow.b 0^+) delta gamma_2^* = v^2 / [4 (J_-^* + J_+^*)]$ (Theorem 4.2). Under the additional short-blind-window hypothesis (4.8) ($tau_d <= d_r + d_(h, "min")$), sliding reversal times double the asymptotic continuum effort constant *exactly* to $lim_(delta arrow.b 0^+) delta U^*(cal(W)_"usr", D_* + delta, -tau_d) = v^2 / 4$; uniform threshold oracle positivity $inf_(r in [t_1, t_2]) J^*(w_r; D_*) > 0$ then yields a continuum competitive-ratio $liminf$/$limsup$ sandwich whose lower bound strictly exceeds twice the extreme-pair limit whenever the oracle comparison of Theorem 4.3(2) holds ($inf_(r in [t_1, t_2 - tau_d]) J^*(w_r; D_*) < (1/2)(J_-^*(D_*) + J_+^*(D_*))$), attaining amplification factors of at least $2.028times$, $2.044times$, and $2.084times$ across three benchmark curves (conditional on archived numerical oracle enclosures).

+ *Exact rational three-branch separation and extreme-pair frontiers (Section 3).* We introduce a $C^2$ continuum $cal(W)_"usr"$ of equal-energy, constant-PGA ground-motion pulses sharing an identical initial prefix (assuming noiseless branch identification). At $(D, tau_p) = (0.25" m", 0)$, a self-contained exact rational three-branch measure certificate proves that continuum nonanticipativity strictly exceeds the pure-inertia extreme pair by at least $+19.80\%$ ($gamma_3^* >= 1.911879 > 1.5958851 > gamma_2^*$; Theorem 3.2(3)). On the extreme pair $cal(W)_"usr"^((2)) = {w_(t_1), w_(t_2)}$, we also characterize the exact pure-inertia frontier across $Omega_2$ via interval Krawczyk and 1D boundary-saturation proofs (Theorem 3.2(2)) and verify continuous-time damped-oscillator extreme-pair brackets across 12 oracle configurations and 36 causal parameter points via directed-rounding interval replay (Theorem 3.3).

+ *Functional-analytic synthesis for hard-corridor peak-effort nonanticipativity (Section 2).* For finite-dimensional linear time-varying (LTV) systems with nonempty closed convex state constraints and arbitrary $tau_p in (-T, T]$, we synthesize bounded-ball weak-$*$-to-norm compactness and oracle attainment (Lemma 2.1), finite-subset convex separation (Theorem 2.3), finite-subset minimax reduction for arbitrary disturbance classes (Theorem 2.4), monotonicity, convexity, and right-continuity properties (Theorem 2.5), constructive Radon-measure lower bounds with the shared-prefix minimum-oracle denominator (Corollary 2.6), and a two-axis taxonomy separating cap-feasibility regimes (Axis A) from zero-oracle-cost breakdown (Axis B).

+ *Empirical preview benchmark on 149 processed earthquake records (Section 5).* In double-precision continuous-time numerical evaluations across 149 processed first-order-hold (FOH) strong-motion records (10 development events, 11 held-out test events), we compare soft-constrained receding-horizon MPC configurations with supplied exact preview against passive and semi-active benchmark laws and continuous-time numerical oracle brackets, reporting conditional, fixed-cohort paired, and descriptive event-cluster statistics.

// =============================================================================
// Section 2: Mathematical Formulation and Minimax Viability Theory
// =============================================================================
= 2. Mathematical Formulation and Minimax Viability Theory

== 2.1 Dynamics, Constraints, and Information Horizons

Fix a finite horizon $T > 0$ and consider the linear time-varying system
#num-eq("2.1")[$
  dot(z)(t) = A(t) z(t) + B(t) u(t) + E(t) w(t), quad t in [0, T], quad z(0) = z_0 in RR^n,
$]
with $A in L^1 (0, T; RR^(n times n))$, $B in L^1 (0, T; RR^(n times m))$, and $E in L^1 (0, T; RR^(n times p))$. For each control $u in L^infinity (0, T; RR^m)$ and disturbance $w in L^infinity (0, T; RR^p)$, let $z(dot; u, w) in W^(1, 1) (0, T; RR^n) subset C([0, T]; RR^n)$ be the unique Carathéodory solution of (2.1), written via the state-transition matrix $Phi(t, s)$ as
#num-eq("2.2")[$
  z(t; u, w) = z_"free" (t; w) + (cal(L) u)(t),
$]
where $z_"free" (t; w) = Phi(t, 0) z_0 + integral_0^t Phi(t, s) E(s) w(s) dif s$ and $(cal(L) u)(t) = integral_0^t Phi(t, s) B(s) u(s) dif s$.

Hard pathwise and terminal state constraints are defined by an output matrix $C in C([0, T]; RR^(q times n))$, a nonempty closed convex set $cal(D) subset RR^q$, and a nonempty closed convex terminal set $cal(Z)_T subset RR^n$:
#num-eq("2.3")[$
  C(t) z(t; u, w) in cal(D) quad forall t in [0, T], wide z(T; u, w) in cal(Z)_T.
$]
Peak actuator effort is measured by $norm(u)_infinity := "ess" sup_(t in [0, T]) |u(t)|_infinity$ (for scalar controls $m = 1$, $|u(t)|_infinity = |u(t)|$).

*Physical units and base-isolation specialization.* In Sections 3--5, $z = (x, dot(x))^top in RR^2$ represents isolator displacement $x(t)$ (in $"m"$) and relative velocity $dot(x)(t)$ (in $"m/s"$), obeying
#num-eq("2.4")[$
  dot.double(x)(t) + 2 zeta omega_0 dot(x)(t) + omega_0^2 x(t) = u(t) - w(t), quad x(0) = dot(x)(0) = 0,
$]
with natural frequency $omega_0 = (2 pi) / T_"iso"$ (or pure inertia $omega_0 = 0$), damping ratio $zeta in [0, 1)$, control force per unit mass $u(t)$ in $"m/s"^2$, ground acceleration $w(t) = a_g (t) = -f(t)$ in $"m/s"^2$, symmetric stroke constraint $|x(t)| <= D$ ($C = [1, 0]$, $cal(D) = [-D, D]$), and $cal(Z)_T = RR^2$. Squared-acceleration energy integrals $E_0 = integral_0^T w(t)^2 dif t$ are reported in $"m"^2"/s"^3$ (conventional Arias intensity scales this integral by $pi / (2 g)$).

For a fixed disturbance $w in L^infinity (0, T; RR^p)$, the *noncausal oracle cost* is
#num-eq("2.5")[$
  J^*(w; D) := inf { norm(u)_infinity : u in L^infinity (0, T; RR^m) " satisfies (2.3) for " w },
$]
with $inf emptyset = +infinity$.

To treat preview, zero-preview causality, and observation delay uniformly, fix an information horizon $tau_p in (-T, T]$ and define the *information-cutoff function*
#num-eq("2.6")[$
  alpha(t, tau_p) := min(T, max(0, t + tau_p)), quad t in [0, T].
$]
Throughout the paper, every disturbance class $cal(W) subset L^infinity (0, T; RR^p)$ is assumed nonempty. A *policy* is an arbitrary map $pi : cal(W) -> L^infinity (0, T; RR^m)$, written $u_w := pi(w)$ (no joint measurability in $w$ and no feedback-realization theorem are imposed on $Pi(cal(W), tau_p)$, which is pertinent when interpreting the Tychonoff attainment in Theorem 2.4). A policy $pi$ is *$tau_p$-nonanticipative* ($pi in Pi(cal(W), tau_p)$) if for every pair $w, tilde(w) in cal(W)$ and every $t in [0, T]$,
#num-eq("2.7")[$
  w = tilde(w) " a.e. on " [0, alpha(t, tau_p)] quad ==> quad pi(w) = pi(tilde(w)) " a.e. on " [0, t].
$]
Here $tau_p > 0$ models lookahead preview, $tau_p = 0$ models zero-preview causality (allowing instantaneous disturbance observation, in contrast to strict causality), and $tau_p = -tau_d < 0$ models disturbance observation delayed by $tau_d$ (no disturbance information is available on $[0, tau_d]$, where $alpha(t, -tau_d) = 0$).

Let $Pi_"feas" (cal(W), D, tau_p)$ denote the set of policies in $Pi(cal(W), tau_p)$ whose responses satisfy (2.3) for every $w in cal(W)$. We study the worst-case causal effort
#num-eq("2.8")[$
  U^*(cal(W), D, tau_p) := inf_(pi in Pi_"feas" (cal(W), D, tau_p)) sup_(w in cal(W)) norm(pi(w))_infinity,
$]
and, adopting the convention $0 / 0 := 1$ and $c / 0 := +infinity$ for $c > 0$, the *minimax competitive ratio*
#num-eq("2.9")[$
  gamma^*(cal(W), D, tau_p) := inf_(pi in Pi_"feas" (cal(W), D, tau_p)) sup_(w in cal(W)) (norm(pi(w))_infinity) / (J^*(w; D)).
$]
Note that on an infinite class $cal(W)$, $U^*(cal(W), D, tau_p) = +infinity$ can reflect either absence of any feasible policy ($Pi_"feas" = emptyset$) or absence of a *uniformly bounded* feasible policy ($sup_(w in cal(W)) norm(pi(w))_infinity = +infinity$ for every $pi in Pi_"feas"$); whenever we assert complete infeasibility we specify $Pi_"feas" = emptyset$ explicitly.

#remark-block([Remark 2.1 (Information structures, feedback realization, and delay architectures).])[
  Condition (2.7) encodes *disturbance-history information* with horizon $tau_p$ for a known plant (2.1) and known initial state $z_0$, benchmarked against the unrestricted noncausal oracle (2.5). Three physical architectures should be separated explicitly:
  + *Delayed disturbance observation ($tau_p = -tau_d < 0$):* The controller observes $w|_([0, max(0, t - tau_d)])$ (and knows the plant and its own past commands) and applies $u(t)$ immediately. Note that deterministic *state-history-only* feedback cannot implement an arbitrary $0$-nonanticipative disturbance policy when $u$ cancels $w$ exactly (leaving $x equiv 0$ uninformative about $w$); direct disturbance sensing (such as a base accelerometer) is required in that regime. The sharp matching thresholds and exact asymptotic constants in Theorem 4.2 and (under the short-blind-window condition $tau_d <= d_r + d_(h, "min")$) Theorem 4.3 apply specifically to delayed disturbance observation (2.7).
  + *Physical input/actuator delay:* If the controller observes $w$ causally (or with delay) but the actuator delivers $u(t - tau_d)$ with zero command on $[0, tau_d)$, then every admissible control is additionally constrained to vanish on $[0, tau_d)$ relative to the unrestricted oracle (2.5). Since any such policy is a fortiori $(-tau_d)$-nonanticipative, every lower bound and infeasibility threshold under (2.7) remains a valid lower bound under physical input delay, whereas exact matching upper bounds depend on open-loop drift during $[0, tau_d)$ (Remark 4.2).
  + *Zero-order hold (ZOH) sampled control:* On continuous disturbance inputs (such as the $C^2$ USR family in Section 3 or processed FOH waveforms in Section 5, where point evaluation at sample instants is well-defined—as distinct from arbitrary $L^infinity$ equivalence classes), if $u$ is piecewise constant on $[k Delta t, (k + 1) Delta t)$ using disturbance measurements up to $k Delta t$, then two disturbances matching on $[0, k Delta t]$ force the controller to share the same *control sequence* through the entire blind interval $[0, (k + 1) Delta t)$. Remark 4.2 states the resulting shifted-pair lower bound with adjusted blind window and denominator.
]

== 2.2 Compactness, Convex Separation, and Finite-Subset Reduction

Complete proofs of the results in this subsection are given in Appendix A.1--A.4.

#statement-block([Lemma 2.1 (Bounded-ball compactness of the control-to-state map and oracle attainment).])[
  The linear operator $cal(L) : L^infinity (0, T; RR^m) -> C([0, T]; RR^n)$ in (2.2) is norm-compact and weak-$*$ to norm continuous on every norm-bounded ball ${ u in L^infinity (0, T; RR^m) : norm(u)_infinity <= R }$ ($R > 0$). Consequently, for every $w in L^infinity (0, T; RR^p)$, whenever the feasible set for (2.3) is nonempty, the infimum $J^*(w; D)$ in (2.5) is attained by an optimal control $u_w^* in L^infinity (0, T; RR^m)$.
]

#statement-block([Lemma 2.2 (Closedness of $tau_p$-nonanticipativity).])[
  For any nonempty disturbance class $cal(W) subset L^infinity (0, T; RR^p)$ and $tau_p in (-T, T]$, the space $Pi(cal(W), tau_p)$ is weak-$*$ closed in the product space $product_(w in cal(W)) L^infinity (0, T; RR^m)$ equipped with the product weak-$*$ topology.
]

Fix a positive weight function $rho : cal(W) -> (0, infinity)$ ($rho equiv 1$ yields $U^*$; when $J^*(w; D) in (0, infinity)$ for all $w in cal(W)$, $rho(w) = J^*(w; D)$ yields $gamma^*$). For each budget $eta >= 0$, define the weighted feasibility set
$
  cal(F)_rho (cal(W), D, tau_p; eta) := { pi in Pi_"feas" (cal(W), D, tau_p) : norm(pi(w))_infinity <= eta rho(w) " for all " w in cal(W) },
$
and the weighted minimax value $V_rho^* (cal(W), D, tau_p) := inf { eta >= 0 : cal(F)_rho (cal(W), D, tau_p; eta) != emptyset }$.

For a finite subset $F = {w_1, dots, w_K} subset cal(W)$, define the Banach space $cal(X)_F := product_(k=1)^K C([0, T]; RR^q) times (RR^n)^K$, its closed convex target set $cal(K)_F := product_(k=1)^K C([0, T]; cal(D)) times cal(Z)_T^K$, and the weak-$*$ compact convex control set
$
  cal(U)_(F, rho) (eta) := { u = (u_1, dots, u_K) in Pi(F, tau_p) : norm(u_k)_infinity <= eta rho(w_k), k = 1, dots, K }.
$
Let $cal(A)_F u := ((C cal(L) u_k)_(k=1)^K, ((cal(L) u_k)(T))_(k=1)^K)$ and $g_F := ((C z_"free" (dot; w_k))_(k=1)^K, (z_"free" (T; w_k))_(k=1)^K)$. By the Riesz representation theorem @Rudin1991, the dual space $cal(X)_F^*$ consists of tuples $Lambda = ((mu_k)_(k=1)^K, (nu_k)_(k=1)^K)$ with finite regular Borel vector measures $mu_k in cal(M)([0, T]; RR^q)$ and $nu_k in RR^n$. Write $sigma_(cal(K)_F) (Lambda) := sup_(y in cal(K)_F) chevron.l Lambda, y chevron.r$.

#statement-block([Theorem 2.3 (Viability and convex separation for finite disturbance sets).])[
  For every finite subset $F = {w_1, dots, w_K} subset cal(W)$ and every $eta >= 0$, the image $cal(A)_F (cal(U)_(F, rho) (eta))$ is norm-compact and convex in $cal(X)_F$. Hence $cal(F)_rho (F, D, tau_p; eta) != emptyset$ if and only if
  #num-eq("2.10")[$
    inf_(Lambda in cal(X)_F^*) [ sigma_(cal(K)_F) (Lambda) - chevron.l Lambda, g_F chevron.r + sup_(u in cal(U)_(F, rho) (eta)) chevron.l cal(A)_F^* Lambda, u chevron.r ] >= 0
  $]
  (where the unnormalized infimum takes value $0$ when feasible and $-infinity$ when infeasible, provided $cal(K)_F != emptyset$). Equivalently, $eta < V_rho^* (F, D, tau_p)$ if and only if there exists a separating multiplier $Lambda in cal(X)_F^*$ satisfying
  #num-eq("2.11")[$
    chevron.l Lambda, g_F chevron.r - sigma_(cal(K)_F) (Lambda) > sup_(u in cal(U)_(F, rho) (eta)) chevron.l cal(A)_F^* Lambda, u chevron.r.
  $]
]

Applying Tychonoff's theorem in the product weak-$*$ topology reduces arbitrary uncountable disturbance classes to finite subsets. We refer to this result as a *finite-subset characterization*, reserving *duality* for the separation certificates of Theorem 2.3 and Corollary 2.6.

#statement-block([Theorem 2.4 (Finite-subset minimax characterization).])[
  Let $cal(W) subset L^infinity (0, T; RR^p)$ be an arbitrary nonempty (possibly uncountable) disturbance class, $rho : cal(W) -> (0, infinity)$, and $tau_p in (-T, T]$. Then:
  + For every $eta >= 0$, $cal(F)_rho (cal(W), D, tau_p; eta) != emptyset$ if and only if $cal(F)_rho (F, D, tau_p; eta) != emptyset$ for every finite subset $F subset cal(W)$.
  + Whenever $V_rho^* (cal(W), D, tau_p) < infinity$, the infimum is attained by an optimal policy $pi^* in Pi_"feas" (cal(W), D, tau_p)$, and
    #num-eq("2.12")[$
      V_rho^* (cal(W), D, tau_p) = sup_(F subset cal(W) " finite") V_rho^* (F, D, tau_p).
    $]
  In particular, both $U^*(cal(W), D, tau_p)$ and $gamma^*(cal(W), D, tau_p)$ (when $J^*(w; D) in (0, infinity)$ on $cal(W)$) are attained whenever finite and equal their suprema over all finite subsets of $cal(W)$.
]

#statement-block([Theorem 2.5 (Monotonicity, convexity, and right-continuity).])[
  Suppose $cal(D)(D) = D cal(D)_1$ and $cal(Z)_T (D) = D cal(Z)_1$ for $D > 0$, where $cal(D)_1 subset RR^q$ and $cal(Z)_1 subset RR^n$ are closed convex sets containing $0$ (in particular, $cal(D)(D) = [-D, D]^q$ and $cal(Z)_T = RR^n$). Then:
  + For each $w in cal(W)$, $D |-> J^*(w; D)$ is convex, nonincreasing, and lower semicontinuous on $(0, infinity)$, hence continuous on the interior of its effective domain and right-continuous at $D_"oracle" (w) := inf { D > 0 : J^*(w; D) < infinity }$ whenever $D_"oracle" (w) in (0, infinity)$ (for general LTV plants, the effective domain can be empty, in which case $D_"oracle" (w) = +infinity$).
  + For each fixed $tau_p in (-T, T]$, $D |-> U^*(cal(W), D, tau_p)$ is convex, nonincreasing, and lower semicontinuous on $(0, infinity)$, so every sublevel set ${ D > 0 : U^*(cal(W), D, tau_p) <= U_"max" }$ is relatively closed in $(0, infinity)$.
  + For each fixed $D > 0$, $tau_p |-> U^*(cal(W), D, tau_p)$ and $tau_p |-> gamma^*(cal(W), D, tau_p)$ are nonincreasing on $(-T, T]$. At full preview $tau_p = T$, $U^*(cal(W), D, T) = S := sup_(w in cal(W)) J^*(w; D)$ (including when $S = +infinity$), and $gamma^*(cal(W), D, T) = 1$ whenever $J^*(w; D) in (0, infinity)$ on $cal(W)$.
  + For every fixed $D > 0$ and $tau_p in (-T, T)$, $U^*(cal(W), D, tau_p)$ is right-continuous in $tau_p$: $lim_(h arrow.b 0^+) U^*(cal(W), D, tau_p + h) = U^*(cal(W), D, tau_p)$. The same holds for $gamma^*(cal(W), D, tau_p)$ whenever $J^*(w; D) in (0, infinity)$ on $cal(W)$.
]

== 2.3 Constructive Measure-Valued Lower-Bound Certificates

For the scalar isolation plant (2.4) with impulse response $h(t) = omega_d^(-1) e^(-zeta omega_0 t) sin(omega_d t)$ ($omega_d := omega_0 sqrt(1 - zeta^2)$, or $h(t) = t$ when $omega_0 = 0$) and free response $x_"free" (t; w) = -integral_0^t h(t - s) w(s) dif s$, the adjoint of $u |-> x(dot; u, w) - x_"free" (dot; w)$ acting on a signed Radon measure $mu_k in cal(M)([0, T])$ is the continuous influence function
#num-eq("2.13")[$
  psi_k (s) := integral_s^T h(t - s) dif mu_k (t), quad s in [0, T].
$]
For a finite subset $F = {w_1, dots, w_K}$, let $cal(G)(s)$ be the partition of ${1, dots, K}$ into equivalence classes of disturbances matching a.e. on $[0, alpha(s, tau_p)]$. Because $cal(G)(s)$ is constant on each of finitely many open subintervals partitioning $[0, T]$, membership $u in Pi(F, tau_p)$ implies that on each such subinterval there is a common control $u_C$ with $u_k = u_C$ a.e. for all $k in C in cal(G)(s)$; whenever $u$ also belongs to the weighted budget set $cal(U)_(F, rho) (eta)$, this common control satisfies $|u_C (s)| <= eta min_(k in C) rho(w_k)$ a.e. on that subinterval. Evaluating the supremum in (2.11) explicitly gives a closed-form continuous-time lower bound (proved in Appendix A.4 by first restricting any feasible policy to $F$).

#statement-block([Corollary 2.6 (Measure-valued lower-bound certificates).])[
  Let $F = {w_1, dots, w_K} subset cal(W)$ and choose signed Radon measures $mu_1, dots, mu_K in cal(M)([0, T])$ with total variations $norm(mu_k)_"TV"$ and adjoint functions $psi_k$ in (2.13). Define the numerator
  #num-eq("2.14")[$
    Phi(mu; D) := sum_(k=1)^K ( integral_0^T x_"free" (t; w_k) dif mu_k (t) - D norm(mu_k)_"TV" ),
  $]
  and the nonanticipative denominators
  #num-eq("2.15")[$
    D_U (mu) := integral_0^T sum_(C in cal(G)(s)) abs(sum_(k in C) psi_k (s)) dif s, wide
    D_gamma (mu; D) := integral_0^T sum_(C in cal(G)(s)) (min_(k in C) J^*(w_k; D)) abs(sum_(k in C) psi_k (s)) dif s,
  $]
  where $D_gamma (mu; D)$ is defined strictly on finite-cost subsets satisfying $J^*(w_k; D) in (0, infinity)$ for all $k in {1, dots, K}$. Then:
  + If $D_U (mu) > 0$, then $U^*(cal(W), D, tau_p) >= (Phi(mu; D)) / (D_U (mu))$; if $Phi(mu; D) > 0$ and $D_U (mu) = 0$, then $U^*(cal(W), D, tau_p) = +infinity$ (with $Pi_"feas" (cal(W), D, tau_p) = emptyset$).
  + If $J^*(w_k; D) in (0, infinity)$ for all $k$ and $D_gamma (mu; D) > 0$, then $gamma^*(cal(W), D, tau_p) >= (Phi(mu; D)) / (D_gamma (mu; D))$.
]

Equation (2.15) reveals the exact mechanism behind multi-branch continuum escalation in Section 3.2: on any shared prefix class $C in cal(G)(s)$, $D_gamma (mu; D)$ weights $abs(sum_(k in C) psi_k (s))$ by the *minimum* oracle cost $min_(k in C) J^*(w_k; D)$ across the indistinguishable branches. Introducing an intermediate branch with lower oracle cost shrinks the shared prefix control budget without reducing the conflicting terminal wall demands of the extreme branches.

== 2.4 Structural Taxonomy: Cap-Feasibility (Axis A) vs. Zero-Oracle Breakdown (Axis B)

When a finite actuator capacity $U_"max" in (0, infinity)$ is specified alongside the clearance $D$, causality separates from the oracle along two distinct qualitative axes. Writing $S := sup_(w in cal(W)) J^*(w; D)$:

*Axis A (Disjoint finite-cap feasibility regimes for oracle-cap-feasible problems $S <= U_"max" < infinity$ at fixed $(cal(W), D, tau_p, U_"max")$):*
- *Regime (A1) (Jointly cap-feasible):* $U^*(cal(W), D, tau_p) <= U_"max"$ (both oracle and causal controller are cap-feasible; causality incurs an effort premium $U^* - S >= 0$ and competitive ratio $gamma^* >= 1$).
- *Regime (A2) (Cap-induced causal infeasibility):* $S <= U_"max" < U^*(cal(W), D, tau_p) < infinity$ (every disturbance is oracle-feasible under $U_"max"$, yet no $tau_p$-nonanticipative policy maintains $|x(t)| <= D$ under $|u(t)| <= U_"max"$).
- *Regime (A3) (Unconditional causal infeasibility):* $S <= U_"max" < infinity$ while $U^*(cal(W), D, tau_p) = +infinity$ (no uniformly bounded causal policy suffices; when $Pi_"feas" = emptyset$, no finite actuator capacity suffices even pointwise).

(When $U_"max" < S$, the problem is already oracle-cap-infeasible; together with (A1)--(A3), these four cases are strictly disjoint and exhaustive for every finite $U_"max" in (0, infinity)$.)

*Axis B (Zero-oracle-cost competitive-ratio breakdown):*
- *Property (B):* $Pi_"feas" (cal(W), D, tau_p) != emptyset$, and there exists $w_0 in cal(W)$ with $J^*(w_0; D) = 0$ (zero control already satisfies $|x_"free" (t; w_0)| <= D$), yet every feasible policy $pi in Pi_"feas" (cal(W), D, tau_p)$ satisfies $norm(pi(w_0))_infinity > 0$, forcing $gamma^*(cal(W), D, tau_p) = +infinity$.

Axes A and B describe distinct structural mechanisms, though they are not logically independent across all three A-regimes: requiring $Pi_"feas" != emptyset$ makes Property (B) incompatible with complete infeasibility ($Pi_"feas" = emptyset$ in Regime (A3)), whereas Property (B) is compatible with Regime (A1) ($U_"max" >= U^*$), Regime (A2) ($S <= U_"max" < U^* < infinity$), and oracle-cap-infeasible capacities ($U_"max" < S$). Appendix A.5 gives an explicit unmatched-velocity double-integrator construction ($dot(x)_1 = x_2 - w$, $dot(x)_2 = u$, $w_0 = +2$ on $(1, 2]$) with $J^*(w_0; 1) = 0$, $S = 1/2$, and $U^* in [1, 3/2]$, realizing Property (B) alongside Regime (A2) at $U_"max" = 1/2$ (and alongside Regime (A1) at $U_"max" >= 3/2$).

// =============================================================================
// Section 3: Exact Preview-Stroke-Effort Frontiers on Uncertain-Reversal Pulses
// =============================================================================
= 3. Exact Preview--Stroke--Effort Frontiers on Uncertain-Reversal Pulses

We now specialize to a smooth, equal-energy family of pulse-like ground motions whose reversal time is unknown to a causal controller, obtaining exact continuous-time frontiers and proving strict separation between two-branch and multi-branch uncertainty.

== 3.1 The $C^2$ Uncertain-Reversal Pulse Family $cal(W)_"usr"$

Let $S(xi) := 10 xi^3 - 15 xi^4 + 6 xi^5$ ($xi in [0, 1]$) be the quintic Hermite step satisfying $S(0) = S'(0) = S''(0) = 0$, $S(1) = 1$, and $S'(1) = S''(1) = 0$. Given amplitudes $A_1, A_2 > 0$, reversal window $[t_1, t_2]$ ($0 < t_1 < t_2$), transition widths $d_r, d_e > 0$, minimum negative hold $d_(h, "min") > 0$, and horizon $T >= max_(r in [t_1, t_2]) (r + d_r + d_h (r) + d_e)$, define for each reversal time $r in [t_1, t_2]$ the energy-matched negative plateau duration
#num-eq("3.1")[$
  d_h (r) := d_(h, "min") + (A_1^2) / (A_2^2) (t_2 - r),
$]
and the $C^2$ forcing waveform $f_r := -w_r in C^2 ([0, T])$ by
#num-eq("3.2")[$
  f_r (t) := cases(
    A_1 S(t / t_1) & quad t in [0, t_1),
    A_1 & quad t in [t_1, r),
    A_1 - (A_1 + A_2) S((t - r) / d_r) & quad t in [r, r + d_r),
    -A_2 & quad t in [r + d_r, r + d_r + d_h (r)),
    -A_2 (1 - S((t - t_"eh" (r)) / d_e)) & quad t in [t_"eh" (r), t_"eh" (r) + d_e),
    0 & quad t in [t_"eh" (r) + d_e, T],
  )
$]
where $t_"eh" (r) := r + d_r + d_h (r)$ (so $T >= max_(r in [t_1, t_2]) (t_"eh" (r) + d_e)$ ensures every pulse completes recovery inside $[0, T]$). Every pair of disturbances in $cal(W)_"usr" := { w_r : r in [t_1, t_2] }$ satisfies exact prefix identity:
#num-eq("3.3")[$
  w_r (t) = w_(r') (t) quad forall t in [0, min(r, r')], wide r, r' in [t_1, t_2].
$]
Furthermore, because $A_1^2 (r - t_1) + A_2^2 d_h (r) = A_1^2 (t_2 - t_1) + A_2^2 d_(h, "min")$ is independent of $r$ and every pulse terminates within $[0, T]$, every waveform in $cal(W)_"usr"$ has identical peak ground acceleration $norm(w_r)_infinity = max(A_1, A_2)$ and identical squared-acceleration energy $E_0 = integral_0^T w_r (t)^2 dif t$ (using $integral_0^1 S(xi) dif xi = 1/2$ and $integral_0^1 S(xi)^2 dif xi = 181/462$).

We denote the *extreme pair* by $cal(W)_"usr"^((2)) := {w_(t_1), w_(t_2)}$, and abbreviate its exact extreme-branch oracle costs and optimal causal metrics by
$
  J_-^*(D) := J^*(w_(t_1); D), quad J_+^*(D) := J^*(w_(t_2); D), quad
  U_2^*(D, tau_p) := U^*(cal(W)_"usr"^((2)), D, tau_p), quad
  gamma_2^*(D, tau_p) := gamma^*(cal(W)_"usr"^((2)), D, tau_p).
$
For the pure-inertia model ($omega_0 = 0$, Section 3.2), we fix $(t_1, t_2, A_1, A_2, d_r, d_(h, "min"), d_e, T) = (0.4, 1.2, 1.0, 1.5, 0.2, 0.3, 0.2, 3.2)$ (in $"s"$ and $"m/s"^2$), yielding $norm(w_r)_infinity = 1.5" m/s"^2$, exact energy $E_0 = 879 / 440 approx 1.9977" m"^2"/s"^3$, and peak ground velocity $"PGV"(w_r) = max_(t in [0, T]) |integral_0^t w_r (s) dif s| = max_(t in [0, T]) |V_r (t)| in [0.53267, 1.06228]" m/s"$ across $r in [0.4, 1.2]$ (enclosed by exact rational bisection in Suite 1 and derived in Appendix A.7, where $V_r (t) := integral_0^t f_r (s) dif s$ is the free isolator velocity and the ground velocity is $integral_0^t w_r (s) dif s = -V_r (t)$). Two idealizations of this synthetic family should be noted explicitly: first, exact noiseless branch identification occurs immediately once $f_r$ departs from $A_1$ at $t = r$ (delayed by $tau_d$ under Section 4); second, matching squared-acceleration energy across $r$ leaves a nonzero terminal ground velocity $-V_r (T) = 33/20 - (5/3) r$ whenever $r != 99/100$ (including both extreme branches), which models a finite-horizon pulse rather than a zero-residual-velocity record. Figure 1 illustrates the base-isolation model, the extreme USR pair, and the optimal zero-preview both-wall causal trajectories versus the noncausal oracles.

#figure(
  image("figures/fig1_isolation_and_usr_family.svg", width: 100%),
  caption: [
    *(a)* Stroke-limited seismic base-isolation model with hard moat clearance $|x(t)| <= D$, control force per unit mass $u(t)$, ground acceleration $w(t) = a_g (t) = -f(t)$, and $tau_p$-nonanticipative information cutoff $alpha(t, tau_p)$.
    *(b)* Exact $C^2$ uncertain-reversal extreme pair $f_(0.4), f_(1.2)$ ($E_0 = 879/440" m"^2"/s"^3$, identical prefix on $[0, t_1] = [0, 0.4]" s"$) and pure-inertia trajectories at $D = 0.25" m"$: noncausal oracles $x_(1.2)^"or", x_(0.4)^"or"$ ($gamma = 1$) versus the optimal zero-preview extreme-pair causal trajectories $x_(1.2)^*, x_(0.4)^*$ ($gamma_2^* approx 1.5959$, prefix switch $theta approx 0.2375" s"$, first tangent contacts $s_+ approx 1.4573" s"$ and $s_- approx 2.1799" s"$).
  ],
) <fig1>

== 3.2 Pure-Inertia Exact Extreme-Pair Frontier and Continuum Separation

Let $F_r (t) := integral_0^t (t - s) f_r (s) dif s$ and $V_r (t) := F_r'(t) = integral_0^t f_r (s) dif s$ denote the pure-inertia free displacement and free velocity under $w_r = -f_r$. Because $f_r$ is piecewise polynomial of degree at most $5$, $F_r$ and $V_r$ are piecewise polynomials on each knot interval, with exact rational coefficients at all rational parameter and reversal values used below. In particular, on $[131/90, 3.2]$ (after $f_(0.4)$ terminates), $F_(0.4) (t) = c_0 + c_v t$ with exact rational constants $c_0 = 82237 / 75600$ and $c_v = -59 / 60$; on the negative plateau $[1.4, 1.7]$ of $f_(1.2)$, $F_(1.2) (t) = f_a + v_a t - (3/4) t^2$ with $f_a = -366 / 175$ and $v_a = 61 / 20$.

#statement-block([Lemma 3.1 (Exact pure-inertia extreme-branch oracles).])[
  For every stroke clearance $D in [0.22, 0.34]" m"$, the noncausal oracle costs and unique forced first tangent wall-contact times of the extreme pair $cal(W)_"usr"^((2)) = {w_(0.4), w_(1.2)}$ are given in closed rational form by
  #num-eq("3.4")[$
    J_-^*(D) = (c_v^2) / (2 (D + c_0)), wide t_-^*(D) = - (2 (D + c_0)) / (c_v) in (2.659, 2.905)" s",
  $]
  #num-eq("3.5")[$
    J_+^*(D) = (v_a^2) / (2 (D - f_a)) - 3 / 2, wide t_+^*(D) = (2 (D - f_a)) / (v_a) in (1.515, 1.595)" s",
  $]
  where $J_-^*(D) < J_+^*(D)$ on $[0.22, 0.34]" m"$. Piecewise-constant optimal oracle policies attain exact primal--dual matching against the single-point Dirac measures $mu_- = -delta_(t_-^*(D))$ and $mu_+ = +delta_(t_+^*(D))$ (post-contact continuations are nonunique on both branches: the exhibited early oracle in Appendix A.7 holds $x_-^"or" equiv -D$ on $[t_-^*(D), 3.2]$ via $u_-^"or" equiv 0$, though a sufficiently small inward command on $(t_-^*(D), 3.2]$ preserves optimal peak effort; similarly, post-contact controls on $(t_+^*(D), 3.2]$ for $w_(1.2)$ are nonunique).
]

Explicit verification of these piecewise-constant oracle trajectories across all of $[0.22, 0.34]" m"$ (two constant-control pieces on $w_(0.4)$, and three constant-control pieces on $w_(1.2)$ counting the final zero hold on $[t_"ret"^"or", 3.2]$)—including exact one-sided contact quadratics, post-contact return segments on $w_(1.2)$, and strict wall slacks on every exterior knot piece—is given in Appendix A.7 and independently executed across 48 exact rational $D$-intervals in 35-digit working-precision `mpmath.iv` in `code/independent_verifier.py` (Suite 2b).

For causal control of the extreme pair $cal(W)_"usr"^((2))$ with preview $tau_p in [0, t_1)$, both branches are indistinguishable on $[0, d]$ where $d := t_1 - tau_p in (0, 0.4]" s"$ is the causal divergence time. On the verified both-wall contact regions established in Theorem 3.2(2)—namely all of $Omega_2$ for $gamma_2^*$, and the verified interior region $Omega_2^(U, "int")$ for $U_2^*$ (whereas $U_2^*$ saturates identically at $J_+^*(D)$ on $Omega_2^(U, "bnd")$ via a 1D boundary policy and monotonicity, and the narrow wedge $0.20 < tau_p < tau_p^"bnd" (D)$ has no verified 2D contact branch)—the optimal policy shares a bang-bang prefix switching at $theta in (0, d)$ between $-U_0$ on $[0, theta)$ and $+U_0$ on $[theta, d)$, where $U_0 := min(b_-, b_+)$ and $(b_-, b_+) = (eta J_-^*(D), eta J_+^*(D))$ for $gamma_2^*$ (with $eta = gamma_2^*$, where $J_-^*(D) < J_+^*(D)$ forces $U_0 = b_-$) or $(b_-, b_+) = (eta, eta)$ for $U_2^*$ (with $eta = U_2^*$). After divergence at $t = d$, branch $w_(0.4)$ applies $+b_-$ on $[d, s_-)$ to graze $-D$ tangentially at $s_- in (131/90, 3.2)$ and then coasts at zero velocity, while branch $w_(1.2)$ applies $-b_+$ on $[d, s_+)$ to graze $+D$ tangentially at $s_+ in (1.4, 1.7)$ and then brakes to rest at $+b_+$ on $[s_+, t_"ret")$ after $t = 1.90" s"$ and before $t = 3.2" s"$. Writing the shared-prefix impulse contributions
#num-eq("3.6")[$
  I_x (t; U_0, theta, d) := U_0 (t (d - 2 theta) - 1 / 2 d^2 + theta^2), wide
  I_v (U_0, theta, d) := U_0 (d - 2 theta),
$]
the four unknowns $(eta, theta, s_-, s_+)$ satisfy the algebraic both-wall contact system
#num-eq("3.7")[$
  cases(
    F_(0.4) (s_-) + I_x (s_-; U_0, theta, d) + 1 / 2 b_- (s_- - d)^2 + D = 0,
    V_(0.4) (s_-) + I_v (U_0, theta, d) + b_- (s_- - d) = 0,
    F_(1.2) (s_+) + I_x (s_+; U_0, theta, d) - 1 / 2 b_+ (s_+ - d)^2 - D = 0,
    V_(1.2) (s_+) + I_v (U_0, theta, d) - b_+ (s_+ - d) = 0,
  )
$]
which is polynomial in $(eta, theta, s_-, s_+)$ on the knot region $s_- in (131/90, 3.2)$, $s_+ in (1.4, 1.7)$, with coefficients that are rational functions of $(D, d)$ via (3.4)--(3.5). Matching dual measures $mu_- = -lambda_- delta_(s_-)$ and $mu_+ = +lambda_+ delta_(s_+)$ have adjoints $psi_- (s) = -lambda_- (s_- - s)_+$ and $psi_+ (s) = +lambda_+ (s_+ - s)_+$; choosing $lambda_+ / lambda_- = (s_- - theta) / (s_+ - theta) > 0$ places the unique zero of $psi_- + psi_+$ at $theta in (0, d)$, while the explicitly verified ordering $s_- > s_+$ guarantees $lambda_+ > lambda_-$ and hence the exact sign orientation $psi_+ + psi_- > 0$ on $[0, theta)$ (matching $u = -U_0$) and $psi_+ + psi_- < 0$ on $(theta, d]$ (matching $u = +U_0$), closing the continuous-time duality gap identically to zero.

For worst-case effort $U_2^*$, increasing preview $tau_p$ pushes the prefix switch $theta$ up to $d$, where the causal effort saturates at the dominant oracle cost $J_+^*(D)$ along the exact boundary curve
#num-eq("3.8")[$
  tau_p^"bnd" (D) := t_1 - (c_v + sqrt(1 / 2 c_v^2 + J_+^*(D) (c_0 + D))) / (J_+^*(D)) in [0.22113, 0.27450]" s", quad D in [0.22, 0.34]" m".
$]
Exhibiting the feasible boundary policy on $tau_p = tau_p^"bnd" (D)$ (where $theta = d$, $u_(0.4) = -J_+^*$ on $[0, d)$ and $+J_+^*$ on $[d, s_-)$, and $u_(1.2) = u_+^"or"$) proves $U_2^*(D, tau_p) equiv J_+^*(D)$ for every $tau_p >= tau_p^"bnd" (D)$ by preview monotonicity (Theorem 2.5(3)) and the oracle lower bound $U_2^* >= J_+^*(D)$ (Appendix A.7 also gives the two-line necessity argument showing $U_2^*(D, tau_p) > J_+^*(D)$ for every $tau_p < tau_p^"bnd" (D)$, confirming that (3.8) is the exact saturation onset even inside the excluded wedge).

#statement-block([Theorem 3.2 (Pure-inertia continuum floor, extreme-pair frontier, and 3-branch separation).])[
  Consider the pure-inertia isolator ($omega_0 = 0$) on $cal(W)_"usr"$ with parameters $(t_1, t_2, A_1, A_2, d_r, d_(h, "min"), d_e, T) = (0.4, 1.2, 1.0, 1.5, 0.2, 0.3, 0.2, 3.2)$, and let $Omega_2 := [0.22, 0.34]" m" times [0.00, 0.35]" s"$.
  + *Algebraic continuum oracle floor:* For every $r in [0.4, 1.2]$ and every $D < m_"free" := 0.35176933" m"$,
    #num-eq("3.9")[$
      inf_(r in [0.4, 1.2]) J^*(w_r; D) >= J_"floor" (D) := (m_"free" - D) / (T^2 / 2) = (0.35176933 - D) / 5.12 > 0,
    $]
    established by a purely algebraic two-point bound showing $min_(r in [0.4, 1.2]) max_(t in [0, 3.2]) |F_r (t)| >= 98881 / 280000 > m_"free"$.
  + *Extreme-pair frontier on verified subregions of $Omega_2$:*
    - Across all of $Omega_2$, the both-wall algebraic system (3.7) admits a unique globally smooth verified optimal contact branch $(gamma_2^*, theta, s_-, s_+)$ satisfying $0 < theta < d$, $s_+ in (1.4, 1.7)$, $s_- in (131/90, 3.2)$, $s_- > s_+$, $J_-^*(D) < J_+^*(D)$, and $0 < gamma_2^* J_+^* < 3/2$, whose primal--dual matching yields the exact continuous-time extreme-pair competitive ratio $gamma_2^*(D, tau_p)$.
    - For worst-case extreme-pair effort $U_2^*(D, tau_p)$, the same verified optimal contact branch holds with $U_2^* > J_+^*$ across $Omega_2^(U, "int") := [0.22, 0.34]" m" times [0.00, 0.20]" s"$, while on the entire saturated region $Omega_2^(U, "bnd") := { (D, tau_p) : D in [0.22, 0.34]" m", tau_p >= tau_p^"bnd" (D) }$ we have $U_2^*(D, tau_p) equiv J_+^*(D)$. The narrow intermediate wedge $0.20 < tau_p < tau_p^"bnd" (D)$ is excluded from the 2D cover (bracketed by monotonicity in $tau_p$, with exact onset (3.8) proved in Appendix A.7). At $tau_p = t_1 = 0.40" s"$ ($d = 0$), distinct branches have distinguishable histories at every $t > 0$, so $gamma_2^*(D, 0.40) = 1$ and $U_2^*(D, 0.40) = J_+^*(D)$ exactly.
  + *Exact rational 3-branch separation:* At $(D, tau_p) = (0.25" m", 0)$, adding the single interior branch $w_(0.8) in cal(W)_"usr"$ yields an exact rational continuous-time lower bound from Corollary 2.6:
    #num-eq("3.10")[$
      gamma^*(cal(W)_"usr", 0.25, 0) >= gamma^*({w_(0.4), w_(0.8), w_(1.2)}, 0.25, 0) >= (Phi) / (hat(D)_gamma) = (282244347718348129171250) / (147626650313124235128477) > 1.9118793735,
    $]
    strictly exceeding the extreme-pair value $gamma_2^*(0.25, 0) in (1.5958850, 1.5958851)$ by at least $+19.80\%$ ($1.911879 > 1.5958851$), completely self-contained in exact rational arithmetic independently of the 2D Krawczyk cover.
]

*Proof structure and independent verification of Theorem 3.2.* Complete derivations appear in Appendix A.7. For Part (1), elementary monotonicity of $r |-> F_r (3.2)$ and $r |-> F_r (1.28)$ reduces the continuum peak to two exact rational evaluations at $r = 0.75" s"$ ($F_(0.75) (3.2) = -2011 / 5600$ and $F_(0.75) (1.28) = 98881 / 280000 > m_"free"$), and Corollary 2.6 with a single Dirac atom gives (3.9). For Part (2), the independent checker `code/independent_verifier.py` (no imports from the generators; Suite 2b) executes a self-contained 35-digit working-precision `mpmath.iv` proof from scratch @Neumaier1990 using exact outward rational tile hulls, directed interval contraction row sums, and rational time-grid endpoints: exact rational dyadic area tiling of $Omega_2$ ($1789$ boxes, $max norm(I - Y J_G)_infinity < 0.646$ [actual $0.6458$]) and $Omega_2^(U, "int")$ ($622$ boxes, $max norm(I - Y J_G)_infinity < 0.850$ [actual $0.8498 < 0.85$]) checking strict Krawczyk self-map inclusion $K(X; B) subset "int"(X)$, explicit $J_-^*(D) < J_+^*(D)$ and $s_- > s_+$, strict knot/switch ordering, $0 < b_+ < 3/2$, strict wall slacks on the exterior grid pieces, and analytical one-sided contact quadratics and post-contact monotonicity on all remaining pieces; uniqueness and smooth patching of the verified optimal contact branch across shared box faces follow from primal--dual optimality of $eta$ and strict monotonicity of $x_-(s_-)$ in $theta$ (Appendix A.7). On $Omega_2^(U, "bnd")$, Suite 2b verifies the 1D boundary policy at $tau_p = tau_p^"bnd" (D)$ across 48 exact rational $D$-intervals (minimum exterior wall slack $0.1097" m"$ on $[0, 131/90]$, with zero slack at tangent contact $s_-^"bnd" > 131/90$), and Theorem 2.5(3) extends saturation to all $tau_p >= tau_p^"bnd" (D)$. (Regarding nodes near the excluded wedge $0.20 < tau_p < tau_p^"bnd" (D)$: Table 3.1 row $(0.25, 0.25)$ lies in $Omega_2^(U, "bnd")$ since $tau_p^"bnd" (0.25) approx 0.2321" s"$, whereas the archived interior-effort point $(0.30, 0.25)$—not displayed in Table 3.1—lies inside the wedge since $tau_p^"bnd" (0.30) approx 0.2518" s"$.) For Part (3), exact rational degree-$<= 7$ Bernstein bounds (exact quadratic vertices on degree-$<= 2$ pieces; Suite 2) certify (i) both exact rational extreme-oracle trajectories ($J_-^*(1/4) = 73101 / 202274$, $J_+^*(1/4) = 6379 / 13112$) alongside their matching one-atom duals (allowing exact wall equality), (ii) the middle-branch two-segment witness $b_"wit" = 1997 / 10000$ switching at $t = 1066 / 1000$ staying strictly inside $[-0.24972, +0.24995]" m" subset (-1/4, 1/4)$ (giving $J^*(w_(0.8); 0.25) <= 1997 / 10000$ and the exact rational quotient (3.10) from Corollary 2.6), and (iii) the extreme-pair bounds $1.5958850 < gamma_2^*(0.25, 0) < 1.5958851$ (using $eta = 1.5958851$, $theta = 0.237455496$ with strict interior slack—hence strict inequality by control scaling—and rational 2-atom duals for the lower bound), making the $+19.80\%$ separation 100% self-contained independently of Suite 2b.

Tables 3.1 and 3.2 report slices of the exact extreme-pair frontier and numerical Regime (A2) cap-feasibility stroke-threshold evaluations $[D_"oracle" (U_"max"), D_"caus" (U_"max", tau_p))$. Figure 2 displays the extreme-pair frontier on $Omega_2$, the damped-oscillator verified grid brackets, and the discrete-time LP $K$-branch escalation curves alongside the exact continuous-time 3-branch separation (3.10).

#captioned-table(
  breakable: false,
  [*Table 3.1.* Pure-inertia extreme-pair exact frontier on $Omega_2 = [0.22, 0.34]" m" times [0.00, 0.35]" s"$ (plus the boundary identification row marked #super[\*] at $tau_p = t_1 = 0.40" s"$, $d = 0$, outside $Omega_2$, separated below the dashed rule). Switching times $(theta, s_-, s_+)$ correspond to the optimal $gamma_2^*$ policy; $J_"floor" (D)$ is strictly outward-rounded downward from (3.9).],
  table(
    columns: (auto, auto, auto, auto, auto, auto, auto, auto, auto, auto),
    align: (right, right, right, right, right, right, right, right, right, right),
    [*$D$ (m)*], [*$tau_p$ (s)*], [*$J_-^*$*], [*$J_+^*$*], [*$J_"floor"$*], [*$gamma_2^*$*], [*$U_2^*$*], [*$theta$ (s)*], [*$s_-$ (s)*], [*$s_+$ (s)*],
    [0.22], [0.00], [0.369686], [0.512284], [0.025736], [1.616875], [0.684127], [0.23668], [2.11845], [1.43344],
    [0.22], [0.20], [0.369686], [0.512284], [0.025736], [1.243580], [0.526335], [0.12651], [2.39193], [1.47541],
    [0.22], [0.35], [0.369686], [0.512284], [0.025736], [1.052456], [0.512284], [0.03293], [2.59320], [1.50591],
    [0.25], [0.00], [0.361396], [0.486501], [0.019876], [1.595885], [0.650670], [0.23746], [2.17988], [1.45728],
    [0.25], [0.10], [0.361396], [0.486501], [0.019876], [1.396289], [0.569411], [0.18434], [2.31737], [1.47714],
    [0.25], [0.20], [0.361396], [0.486501], [0.019876], [1.237011], [0.504576], [0.12668], [2.45297], [1.49705],
    [0.25], [0.25], [0.361396], [0.486501], [0.019876], [1.168990], [0.486501], [0.09634], [2.52027], [1.50687],
    [0.25], [0.30], [0.361396], [0.486501], [0.019876], [1.107337], [0.486501], [0.06507], [2.58733], [1.51654],
    [0.25], [0.35], [0.361396], [0.486501], [0.019876], [1.051235], [0.486501], [0.03294], [2.65420], [1.52605],
    [0.30], [0.00], [0.348375], [0.444967], [0.010111], [1.562875], [0.599285], [0.23841], [2.28286], [1.49690],
    [0.30], [0.20], [0.348375], [0.444967], [0.010111], [1.226473], [0.470561], [0.12681], [2.55503], [1.53306],
    [0.34], [0.00], [0.338616], [0.412970], [0.002298], [1.538037], [0.561699], [0.23886], [2.36583], [1.52850],
    [0.34], [0.20], [0.338616], [0.412970], [0.002298], [1.218375], [0.445213], [0.12675], [2.63699], [1.56182],
    [0.34], [0.35], [0.338616], [0.412970], [0.002298], [1.047720], [0.412970], [0.03287], [2.83746], [1.58643],
    table.hline(stroke: (dash: "dashed", paint: navy, thickness: 0.6pt)),
    [0.25], [0.40#super[\*]], [0.361396], [0.486501], [0.019876], [1.000000], [0.486501], [0.00000], [2.72093], [1.53536],
  )
)

#captioned-table(
  breakable: false,
  [*Table 3.2.* Numerical continuous-time Regime (A2) stroke-threshold brackets for $D_"oracle" (U_"max")$ and $D_"caus" (U_"max", tau_p)$ (in meters) on the pure-inertia extreme pair $cal(W)_"usr"^((2))$ under actuator cap $U_"max"$, computed numerically by `code/verify_w3.py` (several rows lie outside the Lemma 3.1 / Theorem 3.2(2) Krawczyk cover $[0.22, 0.34]" m"$, and these cap-threshold intervals are numerical evaluations rather than proofs verified by `code/independent_verifier.py`). Where the two displayed brackets coincide (at $tau_p = 0.30" s"$), the conservative gap $[D_"oracle"^"UB", D_"caus"^"LB")$ is empty, consistent with effort saturation $U_2^*(D, 0.30) = J_+^*(D)$ on $[0.22, 0.34]" m"$ since $tau_p^"bnd" (D) <= 0.2745 < 0.30" s"$. Raw numerical bracket width is at most $5.1 times 10^(-5)" m"$ across all entries ($5.0415 times 10^(-5)" m"$ at $U_"max" = 0.55, tau_p = 0$).],
  table(
    columns: (auto, auto, auto, auto, auto, auto),
    align: (right, center, center, center, center, center),
    [*$U_"max"$ ($"m/s"^2$)*], [*$D_"oracle"$ (m)*], [*$D_"caus"$ ($tau_p = 0$)*], [*$D_"caus"$ ($tau_p = 0.10$)*], [*$D_"caus"$ ($tau_p = 0.20$)*], [*$D_"caus"$ ($tau_p = 0.30$)*],
    [0.42], [[0.33109, 0.33110]], [[0.52530, 0.52536]], [[0.45553, 0.45559]], [[0.38239, 0.38245]], [[0.33109, 0.33110]],
    [0.45], [[0.29382, 0.29383]], [[0.48057, 0.48062]], [[0.40814, 0.40820]], [[0.33225, 0.33231]], [[0.29382, 0.29383]],
    [0.48], [[0.25768, 0.25769]], [[0.43912, 0.43918]], [[0.36420, 0.36426]], [[0.28572, 0.28578]], [[0.25768, 0.25769]],
    [0.50], [[0.23419, 0.23420]], [[0.41311, 0.41317]], [[0.33662, 0.33668]], [[0.25649, 0.25655]], [[0.23419, 0.23420]],
    [0.55], [[0.17746, 0.17748]], [[0.35311, 0.35317]], [[0.27292, 0.27297]], [[0.18896, 0.18902]], [[0.17746, 0.17748]],
  )
)

#figure(
  image("figures/fig2_frontier_and_escalation.svg", width: 100%),
  caption: [
    *(a)* Exact pure-inertia extreme-pair frontier $gamma_2^*(D, tau_p)$ across $Omega_2$ (inset: 2D Krawczyk cover region $Omega_2^(U, "int")$ and saturated region $Omega_2^(U, "bnd")$—verified via 1D boundary intervals on $tau_p = tau_p^"bnd" (D)$ and preview monotonicity—leaving the narrow unverified orange wedge $0.20 < tau_p < tau_p^"bnd" (D)$), together with verified damped-oscillator extreme-pair grid brackets at $D = 0.25" m"$ (points with error bars; dotted segment is a visual guide only). At $tau_p = t_1 = 0.40" s"$ ($d = 0$), the pure-inertia pair reaches $gamma_2^* = 1$ (and the oscillator pair at $t_1 = 0.50" s"$ reaches $gamma_2^* = 1$ in Table 3.3).
    *(b)* Discrete-time $K$-branch LP escalation values ($Delta t = 0.005" s"$, both pure inertia and damped oscillator) versus the exact rational continuous-time 3-branch lower bound (3.10), proving strict separation $gamma_3^* >= 1.911879 > 1.5958851 > gamma_2^*$ ($>= +19.80\%$).
  ],
) <fig2>

== 3.3 Damped-Oscillator Extreme-Pair Verified Grid Brackets

To verify that preview sensitivity persists with realistic bearing stiffness and damping, we evaluate the damped base isolator (2.4) with period $T_"iso" = 2.5" s"$ ($omega_0 = (2 pi) / 2.5 approx 2.5133" rad/s"$) and damping $zeta = 0.05$ on a stronger $C^2$ USR family with $(t_1, t_2, A_1, A_2, d_r, d_(h, "min"), d_e, T) = (0.50, 1.15, 2.5, 4.5, 0.15, 0.15, 0.15, 3.5)$ (constant PGA $= 4.5" m/s"^2$, exact squared-acceleration energy $E_0 = 395707 / 36960 approx 10.7064" m"^2"/s"^3$).

Because the impulse response $h(t) = omega_d^(-1) e^(-zeta omega_0 t) sin(omega_d t)$ oscillates, the free-response convolution $x_"free" (t; w_r) = integral_0^t h(t - s) f_r (s) dif s$ is evaluated in *exact analytical closed form* via polynomial--exponential integration by parts in 80-digit working-precision interval arithmetic (`mpmath.iv`, zero quadrature truncation error; for example, $F_(1.15) (1.285)$ is enclosed to 60 digits as $0.6604180028178617902562...$, independently cross-checked by a separate truncated power-series impulse response with geometric tail majorant in `code/independent_verifier.py`). To verify continuous-time upper and lower bounds at all 12 oracle configurations and 36 causal parameter points on the $6 times 6$ grid ${0.20, 0.25, 0.30, 0.35, 0.40, 0.50}" m" times {0.00, 0.10, 0.20, 0.30, 0.40, 0.50}" s"$ in pure directed-rounding `mpmath.iv` arithmetic (Suite 3 of `code/independent_verifier.py`, no binary64 rounding model):
- *Continuous-time upper bounds ($J_"UB"^*, U_"UB"^*, gamma_"UB"^*$):* A piecewise-constant witness control $u$ (serialized as double-precision values on the control grid, with literal byte-identical shared prefixes on $[0, d]$) is lifted sample-by-sample to its exact rational value `Fraction(u_k)` and replayed entirely in 30-digit working-precision directed-rounding `mpmath.iv` against outward-rounded 35-digit working-precision `mpmath.iv` piecewise particular-solution + damped-sinusoid free-response tables (derived directly from the exact piecewise ODE at every grid node and cross-checked for exact interval inclusion against the independent 80-digit Taylor series at six interior time indices per branch). On each substep $[t_j, t_(j+1)]$ of length $h = 1/1600" s"$, propagating $(q_j, dot(q)_j)$ via the exact `mpmath.iv` transition/input matrices $(A_d (h), B_d (h))$ and writing outward interval endpoint bounds $X_j := max(|x_j|, |x_(j+1)|)$, $V_j := max(|dot(x)_j|, |dot(x)_(j+1)|)$, and $F_j := |u_j| + norm(f_r)_infinity$, the second-derivative curvature inequalities $sup |x| <= X_j + (1/8) M_j h^2$ and $sup |dot(x)| <= V_j + (1/2) M_j h$ combine with $|dot.double(x)| <= F_j + 2 zeta omega_0 |dot(x)| + omega_0^2 |x|$ to yield the closed acceleration bootstrap
  $
    M_j := (F_j + 2 zeta omega_0 V_j + omega_0^2 X_j) / (1 - zeta omega_0 h - (1/4) omega_0^2 h^2)
  $
  (using the conservative denominator $1 - zeta omega_0 h - (1/4) omega_0^2 h^2 > 1/2$), checking $X_j + (1/8) M_j h^2 <= D$ directly in `mpmath.iv` against the exact rational clearance $D$. Competitive-ratio upper bounds divide the exact rational branch peak effort by the verified oracle *lower* bound in outward `mpmath.iv` arithmetic: $gamma_"UB"^* = max_k (norm(u_k)_infinity / J_(k, "LB")^*)$.
- *Continuous-time lower bounds ($J_"LB"^*, U_"LB"^*, gamma_"LB"^*$):* Atomic dual measures $mu_k = sum_j c_(k, j) delta_(t_j)$ extracted from LP duals are aggregated over duplicate atom indices in exact `Fraction` arithmetic so that the *identical* rational-weighted signed Radon measure is passed to both the numerator/total-variation evaluation and the adjoint integral in Corollary 2.6, executed entirely in outward-rounded 30-digit working-precision `mpmath.iv`. Oracle dual numerators use the 35-digit piecewise `mpmath.iv` grid enclosures, while the two-atom causal dual numerators evaluate the independent 80-digit Taylor series directly at each atom time; integration cells are split at all atom locations and scenario-partition changes so that the signed adjoint sum $Psi(s) := sum_(k in C) psi_k (s)$ is smooth on every subcell $[s_a, s_b]$ of length $h_s = s_b - s_a$ and obeys the homogeneous adjoint ODE $Psi''(s) - 2 zeta omega_0 Psi'(s) + omega_0^2 Psi(s) = 0$. Exact smooth cell-side left limits initialize backward propagation via the exact `mpmath.iv` matrix $A_"osc" (h_s)$. Letting $ell(s) := ((s_b - s) / h_s) Psi(s_a) + ((s - s_a) / h_s) Psi(s_b)$ be the linear interpolant of the smooth signed sum $Psi$, the Peano interpolation error satisfies $|Psi(s) - ell(s)| <= (1/2) M_psi (s - s_a)(s_b - s)$ for any uniform bound $M_psi >= sup_(s in [s_a, s_b]) |Psi''(s)|$; applying the triangle inequality and convexity of $|dot|$ *before* integration gives $|Psi(s)| <= |ell(s)| + |Psi(s) - ell(s)| <= ((s_b - s) / h_s) |Psi(s_a)| + ((s - s_a) / h_s) |Psi(s_b)| + (1/2) M_psi (s - s_a)(s_b - s)$, and integrating yields $integral_(s_a)^(s_b) |Psi(s)| dif s <= (h_s / 2)(|Psi(s_a)| + |Psi(s_b)|) + (1/12) M_psi h_s^3$, valid across zero crossings of $Psi$. Writing outward endpoint bounds $P_"end" := max(|Psi(s_a)|, |Psi(s_b)|)$ and $V_"end" := max(|Psi'(s_a)|, |Psi'(s_b)|)$, Suite 3 evaluates the closed-form outward bound
  $
    M_psi := (omega_0^2 P_"end" + (2 zeta omega_0 + (1/2) omega_0^2 h_s) V_"end") / (1 - zeta omega_0 h_s - (1/4) omega_0^2 h_s^2) >= sup_(s in [s_a, s_b]) |Psi''(s)|
  $
  (checking $1 - zeta omega_0 h_s - (1/4) omega_0^2 h_s^2 > 1/2$). Competitive-ratio lower bounds substitute verified oracle *upper* bounds $J_(k, "UB")^*$ into $D_gamma (mu; D)$ in (2.15) with outward-rounded `mpmath.iv` division. Every archived endpoint across all 12 oracles and all 36 causal rows—including oracle-field consistency across all 36 rows, row uniqueness, relative width, and all 13 displayed Table 3.3 rows—is verified one-sided with *zero* tolerance ($L_"proved" >= L_"archived"$ and $U_"proved" <= U_"archived"$) in Suite 3.

#statement-block([Theorem 3.3 (Verified damped-oscillator extreme-pair brackets).])[
  For the damped isolator ($T_"iso" = 2.5" s", zeta = 0.05$) on the extreme pair ${w_(0.50), w_(1.15)}$, all 12 oracle configurations and 36 causal parameter points on the $6 times 6$ grid ${0.20, 0.25, 0.30, 0.35, 0.40, 0.50}" m" times {0.00, 0.10, 0.20, 0.30, 0.40, 0.50}" s"$ (comprising 12 single-branch oracle controls and 72 two-branch causal policy witnesses, i.e., 144 branch controls) are enclosed in continuous time against the exact $C^2$ quintic forcing with relative bracket width $(U_"UB" - U_"LB") / U_"LB" < 0.09\%$ (maximum $0.0810\%$ relative to the lower endpoint, $0.0809\%$ relative to the upper endpoint) on every entry (selected rows in Table 3.3).
]

(All 12 oracle controls, 72 two-branch causal policies with byte-identical prefixes, and matching dual atoms are archived in `code/theorem2b_witnesses.json`, whose SHA-256 digest is recorded in `code/verified_w3_data.json` and independently verified in Suite 3 of `code/independent_verifier.py`.)

#captioned-table(
  breakable: false,
  [*Table 3.3.* Selected rows of the 36-point grid of verified continuous-time extreme-pair brackets for the damped base isolator ($T_"iso" = 2.5" s", zeta = 0.05$) against exact $C^2$ quintic forcing ($t_1 = 0.50" s"$). All 13 displayed rows are verified directly in Suite 3 via outward-rounded pure `mpmath.iv` replay ($L_"printed" <= L_"proved"$, $U_"proved" <= U_"printed"$, zero tolerance); at $tau_p = 0.50" s" = t_1$, the extreme pair satisfies $gamma_2^* = 1$ exactly (the tiny positive upper bracket width reflects oracle bracket uncertainty in $J_"UB"^* / J_"LB"^*$).],
  table(
    columns: (auto, auto, auto, auto, auto, auto),
    align: (right, right, center, center, center, center),
    [*$D$ (m)*], [*$tau_p$ (s)*], [*$J_-^*$ ($"m/s"^2$)*], [*$J_+^*$ ($"m/s"^2$)*], [*$gamma_2^*(D, tau_p)$*], [*$U_2^*(D, tau_p)$ ($"m/s"^2$)*],
    [0.20], [0.00], [[1.45234, 1.45242]], [[1.56569, 1.56584]], [[1.21440, 1.21462]], [[1.82934, 1.82954]],
    [0.20], [0.10], [[1.45234, 1.45242]], [[1.56569, 1.56584]], [[1.07689, 1.07709]], [[1.61245, 1.61262]],
    [0.20], [0.20], [[1.45234, 1.45242]], [[1.56569, 1.56584]], [[1.01068, 1.01087]], [[1.56570, 1.56586]],
    [0.25], [0.00], [[1.29648, 1.29655]], [[1.39567, 1.39577]], [[1.19141, 1.19165]], [[1.59626, 1.59650]],
    [0.25], [0.10], [[1.29648, 1.29655]], [[1.39567, 1.39577]], [[1.06736, 1.06758]], [[1.42239, 1.42260]],
    [0.25], [0.20], [[1.29648, 1.29655]], [[1.39567, 1.39577]], [[1.01012, 1.01032]], [[1.39567, 1.39586]],
    [0.25], [0.30], [[1.29648, 1.29655]], [[1.39567, 1.39577]], [[1.00548, 1.00568]], [[1.39567, 1.39586]],
    [0.25], [0.40], [[1.29648, 1.29655]], [[1.39567, 1.39577]], [[1.00346, 1.00367]], [[1.39567, 1.39586]],
    [0.25], [0.50], [[1.29648, 1.29655]], [[1.39567, 1.39577]], [[1.00000, 1.00014]], [[1.39567, 1.39586]],
    [0.30], [0.00], [[1.14122, 1.14125]], [[1.22564, 1.22570]], [[1.17062, 1.17091]], [[1.37547, 1.37574]],
    [0.30], [0.20], [[1.14122, 1.14125]], [[1.22564, 1.22570]], [[1.00964, 1.00986]], [[1.22564, 1.22586]],
    [0.40], [0.00], [[0.83258, 0.83265]], [[0.88558, 0.88561]], [[1.13436, 1.13481]], [[0.96458, 0.96491]],
    [0.50], [0.00], [[0.52672, 0.52679]], [[0.54552, 0.54563]], [[1.10302, 1.10387]], [[0.58680, 0.58717]],
  )
)

As on pure inertia, discrete-time multi-branch LP evaluations ($Delta t = 0.005" s"$) at $D = 0.25" m", tau_p = 0$ (Figure 2b) exhibit escalation beyond the extreme pair (discrete LP values $gamma_2^"LP" approx 1.1915$ to $gamma_9^"LP" approx 1.3553$), driven by lower-cost interior reversal branches ($J^*(w_(0.825); 0.25) approx 0.9659" m/s"^2 < J_-^* approx 1.2965" m/s"^2$).

// =============================================================================
// Section 4: Matched-Disturbance Ceiling and Delay-Induced 1/delta Blowup
// =============================================================================
= 4. Matched-Disturbance Ceiling and Delay-Induced $1/delta$ Blowup

Section 3 demonstrated finite, smooth causal penalties at $tau_p >= 0$. We now show why zero-delay matched disturbances satisfying the zero-trajectory hypothesis never trigger Regime (A3) unconditional infeasibility, and prove that delayed disturbance observation $tau_d > 0$ satisfying the positive-slope blind-window condition (4.2) creates a sharp blind-divergence threshold $D_*$ with exact $1/delta$ blowup—and under the additional short-blind-window hypothesis (4.8) ($tau_d <= d_r + d_(h, "min")$), an exact factor-of-two amplification from the extreme pair to the full continuum.

== 4.1 Zero-Delay Matched-Disturbance Ceiling

#statement-block([Proposition 4.1 (Zero-delay matched-disturbance ceiling).])[
  In the LTV system (2.1), suppose $z_0 = 0$, $0 in cal(D)$, $0 in cal(Z)_T$ (so the zero trajectory $z equiv 0$ satisfies $C(t) z(t) = 0 in cal(D)$ and $z(T) = 0 in cal(Z)_T$), and the disturbance is matched: there exists $K in L^infinity (0, T; RR^(m times p))$ such that $E(t) = B(t) K(t)$ a.e. on $[0, T]$. Let $M := sup_(w in cal(W)) norm(K w)_infinity < infinity$. Then for every $tau_p >= 0$,
  #num-eq("4.1")[$
    U^*(cal(W), D, tau_p) <= M < infinity,
  $]
  so Regime (A3) cannot occur under zero-delay disturbance observation. If in addition $J_"floor" := inf_(w in cal(W)) J^*(w; D) > 0$, then $gamma^*(cal(W), D, tau_p) <= M / J_"floor" < infinity$.
]

*Proof.* The causal cancellation policy $u_w (t) := -K(t) w(t)$ is $0$-nonanticipative (hence $tau_p$-nonanticipative for every $tau_p >= 0$), yields $z(dot; u_w, w) equiv 0$ (satisfying $C z = 0 in cal(D)$ and $z(T) = 0 in cal(Z)_T$), and obeys $norm(u_w)_infinity <= M$. Note that positivity of $J_"floor"$ is required only for the competitive-ratio bound, not for the effort ceiling (4.1). #h(1fr) #qed-mark

== 4.2 Extreme-Pair Delay Threshold and Matching $1/delta$ Blowup

Now consider delayed disturbance observation $tau_p = -tau_d < 0$ (Remark 2.1(1)) on the scalar base isolator (2.4) with impulse response $h(t)$ ($h(t) = t$ if $omega_0 = 0$; $h(t) = omega_d^(-1) e^(-zeta omega_0 t) sin(omega_d t)$ if $omega_0 > 0, zeta in [0, 1)$) and the $C^2$ USR family $cal(W)_"usr"$ of (3.2). Impose the positive-slope blind-window condition
#num-eq("4.2")[$
  0 < tau_d < min(t_2 - t_1, T - t_2) wide "and" wide h'(s) > 0 quad forall s in (0, tau_d).
$]
For pure inertia ($omega_0 = 0$), $h'(s) equiv 1 > 0$ holds unconditionally; for a damped oscillator ($omega_0 > 0, zeta in [0, 1)$), $h'(s) = e^(-zeta omega_0 s) (cos(omega_d s) - (zeta / sqrt(1 - zeta^2)) sin(omega_d s)) > 0$ holds for all $s in (0, tau_d^"max")$, where $tau_d^"max" := omega_d^(-1) arctan(sqrt(1 - zeta^2) / zeta)$ for $zeta in (0, 1)$ and $tau_d^"max" := pi / (2 omega_0)$ at $zeta = 0$ by continuity ($tau_d^"max" approx 0.6059" s"$ for $T_"iso" = 2.5" s", zeta = 0.05$).

Define the *blind divergence time* of the extreme pair $t_d := t_1 + tau_d < t_2$, the positive forcing separation $Delta f(s) := f_(t_2) (s) - f_(t_1) (s) >= 0$ on $[t_1, t_d]$ (strictly positive on $(t_1, t_d]$), and the blind open-loop displacement and velocity separations
#num-eq("4.3")[$
  Delta x(t_d) := integral_(t_1)^(t_d) h(t_d - s) Delta f(s) dif s > 0, wide
  v := Delta v(t_d) := integral_(t_1)^(t_d) h'(t_d - s) Delta f(s) dif s > 0,
$]
together with the *blind-divergence stroke threshold*
#num-eq("4.4")[$
  D_* := D_"blind" (tau_d) := 1 / 2 Delta x(t_d) > 0.
$]
Because any $(-tau_d)$-nonanticipative policy applies identical controls to $w_(t_1)$ and $w_(t_2)$ throughout $[0, t_d]$, linearity cancels the control contribution in the state difference:
#num-eq("4.5")[$
  x_(t_2) (t_d) - x_(t_1) (t_d) = Delta x(t_d) = 2 D_*, wide dot(x)_(t_2) (t_d) - dot(x)_(t_1) (t_d) = v.
$]

#statement-block([Theorem 4.2 (Extreme-pair delay threshold and exact $1/delta$ blowup).])[
  Consider the isolator (2.4) on the extreme pair $cal(W)_"usr"^((2)) = {w_(t_1), w_(t_2)}$ under delayed disturbance observation $tau_p = -tau_d < 0$ satisfying (4.2), and let $D_* = D_"blind" (tau_d)$ and $v = Delta v(t_d)$ be given by (4.3)--(4.4).
  + *Sharp viability threshold:* For every $D <= D_*$, $cal(W)_"usr"^((2))$ is causally infeasible ($U_2^*(D, -tau_d) = +infinity$; whenever $U_"max" >= max(J_-^*(D), J_+^*(D))$, Regime (A3) holds on $(0, D_*]$). Conversely, for every $D > D_*$, $U_2^*(D, -tau_d) < infinity$.
  + *Exact extreme-pair effort blowup:* Writing $delta := D - D_* > 0$,
    #num-eq("4.6")[$
      lim_(delta arrow.b 0^+) delta dot U_2^*(D_* + delta, -tau_d) = (v^2) / 8.
    $]
  + *Exact extreme-pair competitive-ratio blowup:* Suppose *both* extreme oracle costs are strictly positive at the threshold: $J_-^*(D_*) > 0$ and $J_+^*(D_*) > 0$. Then
    #num-eq("4.7")[$
      lim_(delta arrow.b 0^+) delta dot gamma_2^*(D_* + delta, -tau_d) = (v^2) / (4 (J_-^*(D_*) + J_+^*(D_*))).
    $]
]

*Proof sketch (complete proof in Appendix A.6).* At $D = D_* + delta$, (4.5) leaves a total combined clearance margin of $2 delta$ between the two walls at $t_d$: $(D - x_(t_2) (t_d)) + (x_(t_1) (t_d) + D) = 2 delta$. Simultaneously, the two velocities separate by $v$, so asymptotically optimal stopping chooses the midpoint arrival velocity $dot(x)_(t_2) (t_d) = v / 2$, $dot(x)_(t_1) (t_d) = -v / 2$ for equal effort $U_2^*$, or oracle-weighted split velocities $v_+ / v_- = (J_+^*(D)) / (J_-^*(D))$ for $gamma_2^*$ (converging to the threshold ratio $(J_+^*(D_*)) / (J_-^*(D_*))$ as $delta arrow.b 0^+$). Propagating the difference state over the common test time $epsilon = (4 delta) / v$ yields the finite-margin lower bound $delta (b_+ + b_-) >= v^2 / 4 - C_0 delta$, giving $U_2^* >= v^2 / (8 delta) - C_0 / 2$ from $b_+, b_- <= U_2^*$ and $gamma_2^* >= (v^2 / (4 delta) - C_0) / (J_-^*(D) + J_+^*(D))$ from $b_plus.minus <= gamma_2^* J_plus.minus^*(D)$ (yielding (4.6)--(4.7) after multiplying by $delta$ and letting $delta arrow.b 0^+$). Matching constructive policies pre-position smoothly to $c = (1 - 2 alpha_+) D$ on $[0, t_1]$, track $x_+ = c + alpha_+ q$ and $x_- = c - alpha_- q$ via the identical blind control on $[t_1, t_d]$, and brake each branch smoothly via feedback linearization after $t_d$.

#remark-block([Remark 4.1 (Sufficient positivity hypothesis on both extreme branches).])[
  In Theorem 4.2(3), requiring positivity of *both* $J_-^*(D_*) > 0$ and $J_+^*(D_*) > 0$ provides the sufficient positivity hypothesis ensuring that both oracle weights remain strictly positive near $D_*$ in the weighted competitive-ratio proof (so $J_-^*(D_* + delta) -> J_-^*(D_*) > 0$ and $J_+^*(D_* + delta) -> J_+^*(D_*) > 0$). By contrast, if one branch satisfies $J^*(D_*) = 0$ (hence $J^*(D_* + delta) = 0$ for all $delta > 0$) and every feasible policy is forced to exert nonzero control on that branch at small $delta > 0$, then $gamma_2^*(D_* + delta, -tau_d) = +infinity$ despite $v^2 / [4 (J_-^* + J_+^*)]$ being finite; checking whether nonzero effort is forced requires inspecting the zero-cost branch's free state directly rather than (4.5) alone. Below we certify uniform positivity $inf_(r in [t_1, t_2]) J^*(w_r; D_*) > 0$ analytically on all three numerical curves.
]

#remark-block([Remark 4.2 (Physical input delay and zero-order hold sampled control).])[
  Under *physical input delay* (Remark 2.1(2)), where $u$ is constrained to vanish on $[0, tau_d)$, every admissible policy is $(-tau_d)$-nonanticipative; hence under (4.2), $U_"in"^* (D, tau_d) >= U_2^*(D, -tau_d) = +infinity$ ($Pi_"feas" = emptyset$) for $D <= D_*$, and $liminf_(delta arrow.b 0^+) delta U_"in"^* (D_* + delta, tau_d) >= v^2 / 8$ (and $>= v^2 / 4$ on $cal(W)_"usr"$ whenever the short-blind-window hypothesis (4.8) of Theorem 4.3 also holds). Under *zero-order hold* with sampling step $Delta t > 0$ (Remark 2.1(3)), two continuous branches agreeing through sample time $k_1 Delta t := floor(t_1 / (Delta t)) Delta t$ must share the same control sequence throughout $[0, (k_1 + 1) Delta t)$; setting $t_"ZOH" := (k_1 + 1) Delta t$, whenever $t_"ZOH" < T$ and the open-loop branch separation satisfies $Delta x(t_"ZOH") > 0$ and $Delta v(t_"ZOH") > 0$ (for the chosen branch ordering, e.g., when $t_"ZOH" <= t_2$ and $h' > 0$ on $(0, t_"ZOH" - t_1)$), replacing $D_*$ by $D_"ZOH" := (1/2) Delta x(t_"ZOH")$ and $v$ by $v_"ZOH" := Delta v(t_"ZOH")$ yields infeasibility for $D <= D_"ZOH"$ and the asymptotic lower bound $liminf_(delta arrow.b 0^+) delta dot U_"ZOH"^* (D_"ZOH" + delta) >= v_"ZOH"^2 / 8$ (more explicitly, $U_"ZOH"^* (D_"ZOH" + delta) >= v_"ZOH"^2 / (8 delta) - O(1)$ on every margin $delta > 0$ satisfying $t_"ZOH" + (4 delta) / v_"ZOH" <= T$ and $h > 0$ on $(0, (4 delta) / v_"ZOH"]$).
]

== 4.3 Full-Continuum Factor-of-Two Delay Amplification

A natural question is whether the extreme-pair constant $v^2 / 8$ captures the worst-case delay singularity on the entire continuum $cal(W)_"usr"$. Remarkably, under the short-blind-window condition (4.8)—which guarantees that the blind forcing profile on $[r, r + tau_d]$ is an exact time translate across *every* branch $r in [t_1, t_2]$, because trailing recovery begins at reversal-relative age $d_r + d_h (r) >= d_r + d_(h, "min")$—sliding the reversal time continuously across $[t_1, t_2]$ eliminates the controller's ability to pre-position the velocity at the midpoint $v / 2$, *doubling* the asymptotic effort constant exactly.

#statement-block([Theorem 4.3 (Full-continuum factor-of-two delay amplification).])[
  Consider the isolator (2.4) (either pure inertia $omega_0 = 0$ or damped oscillator $omega_0 > 0, zeta in [0, 1)$) on the full continuum $cal(W)_"usr" = {w_r : r in [t_1, t_2]}$ under delayed disturbance observation $tau_p = -tau_d < 0$ satisfying (4.2) and the short-blind-window condition
  #num-eq("4.8")[$
    tau_d <= d_r + d_(h, "min"),
  $]
  with $D_* = D_"blind" (tau_d)$ and $v = Delta v(t_d)$ from (4.3)--(4.4).
  + *Exact factor-of-two effort amplification:*
    #num-eq("4.9")[$
      lim_(delta arrow.b 0^+) delta dot U^*(cal(W)_"usr", D_* + delta, -tau_d) = (v^2) / 4 = 2 lim_(delta arrow.b 0^+) delta dot U_2^*(D_* + delta, -tau_d).
    $]
  + *Continuum competitive-ratio $liminf$/$limsup$ sandwich:* Suppose $inf_(r in [t_1, t_2]) J^*(w_r; D_*) > 0$. Then
    #num-eq("4.10")[$
      (v^2) / (4 inf_(r in [t_1, t_2 - tau_d]) J^*(w_r; D_*))
      <= liminf_(delta arrow.b 0^+) delta dot gamma^*(cal(W)_"usr", D_* + delta, -tau_d)
      <= limsup_(delta arrow.b 0^+) delta dot gamma^*(cal(W)_"usr", D_* + delta, -tau_d)
      <= (v^2) / (4 inf_(r in [t_1, t_2]) J^*(w_r; D_*)).
    $]
    Relative to the extreme-pair limit $c_(gamma, 2) = v^2 \/ [4 (J_-^*(D_*) + J_+^*(D_*))]$ of (4.7), the continuum asymptotic lower bound in (4.10) amplifies $c_(gamma, 2)$ by the factor $(J_-^*(D_*) + J_+^*(D_*)) \/ inf_(r in [t_1, t_2 - tau_d]) J^*(w_r; D_*)$, which strictly exceeds $2$ whenever $inf_(r in [t_1, t_2 - tau_d]) J^*(w_r; D_*) < (1/2) (J_-^*(D_*) + J_+^*(D_*))$.
]

*Proof.* We prove Theorem 4.3 for both pure inertia and damped oscillators using the variation-of-constants and uniform-oracle-convergence (Dini) estimates of Appendix A.6.

*Step 1 (Continuum lower bound via shift-invariance and mean-value localization).* Fix $D = D_* + delta$ ($delta > 0$) and any feasible $(-tau_d)$-nonanticipative policy $pi in Pi_"feas" (cal(W)_"usr", D, -tau_d)$ with branch effort bounds $b_r := norm(pi(w_r))_infinity$. Fix any closed nondegenerate subinterval $[a, b] subset [t_1 + tau_d, t_2]$ of length $L := b - a > 0$. For every $s in [a, b]$, set $r(s) := s - tau_d in [t_1, t_2 - tau_d]$. Because $w_(t_2)$ and $w_(r(s))$ coincide on $[0, r(s)]$, $(-tau_d)$-nonanticipativity forces $pi(w_(t_2)) = pi(w_(r(s)))$ a.e. on $[0, s]$. Moreover, because (4.8) ensures $tau_d <= d_r + d_(h, "min") <= d_r + d_h (r(s))$, the trailing recovery of $f_(r(s))$ starts at or after $s$; hence on the entire blind interval $[r(s), s]$, $f_(t_2) (t) - f_(r(s)) (t) = A_1 - f_(r(s)) (t) = Delta f(t_1 + (t - r(s)))$ is an exact time translate of the extreme-pair blind difference. By LTI shift-invariance of (2.4), for *every* $s in [a, b]$:
#num-eq("4.11")[$
  x_(t_2) (s) - x_(r(s)) (s) = Delta x(t_d) = 2 D_*, wide dot(x)_(t_2) (s) - dot(x)_(r(s)) (s) = v.
$]
Since $|x_(r(s)) (s)| <= D = D_* + delta$ and $x_(t_2) (s) <= D$, the first identity in (4.11) traps the unreversed trajectory inside a $2 delta$-corridor along the upper wall throughout $[a, b]$:
#num-eq("4.12")[$
  D - 2 delta <= x_(t_2) (s) <= D quad forall s in [a, b].
$]
Because $x_(t_2) in C^1 ([0, T])$, the mean value theorem yields a point $s_* in (a, b)$ satisfying $|dot(x)_(t_2) (s_*)| = abs(x_(t_2) (b) - x_(t_2) (a)) / L <= (2 delta) / L$. Writing $r_* := s_* - tau_d in (a - tau_d, b - tau_d)$ and $tilde(v) := v - (2 delta) / L > 0$ (for small $delta$ at fixed $L$) and inserting $s = s_*$ into (4.11) gives
#num-eq("4.13")[$
  x_(r_*) (s_*) <= -D + 2 delta, wide dot(x)_(r_*) (s_*) <= -tilde(v).
$]
Thus branch $w_(r_*)$ arrives within $2 delta$ of the lower wall $-D$ carrying essentially the *full* separation speed $v$ (rather than $v / 2$). Integrating (2.4) forward from $s_*$ to $s_* + epsilon$ with $epsilon := (4 delta) / tilde(v)$ (valid for small $delta$ at fixed $L$ since $s_* + epsilon < T$ and $h > 0$ on $(0, epsilon]$) via variation of constants (Appendix A.6, (A.1)), the requirement $x_(r_*) (s_* + epsilon) >= -D$ forces
$
  tilde(v) (epsilon - C_h epsilon^2) <= 2 delta + C_g D epsilon^2 + (1 / 2) (b_(r_*) + M_f) epsilon^2,
$
where $M_f := max(A_1, A_2)$, so $delta dot b_(r_*) >= tilde(v)^2 / 4 - O(delta)$ at fixed $L$. Letting $delta arrow.b 0^+$ at fixed $L = b - a$ yields $liminf_(delta arrow.b 0^+) delta dot b_(r_*) >= v^2 / 4$. Taking $[a, b] = [t_1 + tau_d, t_2]$ proves $liminf_(delta arrow.b 0^+) delta U^*(cal(W)_"usr", D_* + delta, -tau_d) >= v^2 / 4$. For $gamma^*$, fix any $r_0 in (t_1, t_2 - tau_d)$ and any $eta_0 > 0$ small enough that $[a, b] := [r_0 + tau_d - eta_0, r_0 + tau_d + eta_0] subset [t_1 + tau_d, t_2]$: by matched-cancellation Lipschitz continuity $|J^*(w_r; D) - J^*(w_(r'); D)| <= norm(f_r - f_(r'))_infinity$ and Dini's theorem (Appendix A.6), taking *first* $delta arrow.b 0^+$ at fixed $eta_0 > 0$ gives $liminf_(delta arrow.b 0^+) delta gamma^*(cal(W)_"usr", D_* + delta, -tau_d) >= v^2 \/ [4 sup_(|r - r_0| <= eta_0) J^*(w_r; D_*)]$, and *then* letting $eta_0 arrow.b 0^+$ (by continuity of $r |-> J^*(w_r; D_*)$) and taking the supremum over $r_0 in (t_1, t_2 - tau_d)$ proves the lower bound in (4.10).

*Step 2 (Matching constructive continuum policy).* To achieve $v^2 / 4$ asymptotically across *every* $r in [t_1, t_2]$, define the explicit four-phase $(-tau_d)$-nonanticipative policy:
- *Phase I ($t in [0, t_1]$):* Pre-position smoothly along $x(t) := D S(t / t_1)$ via feedback linearization $u(t) = -f_(t_1) (t) + D ((S''(t / t_1)) / t_1^2 + 2 zeta omega_0 (S'(t / t_1)) / t_1 + omega_0^2 S(t / t_1))$, arriving at $(x(t_1), dot(x)(t_1)) = (+D, 0)$ with $O(1)$ effort independent of $delta$. (This phase depends only on the known common prefix $f_r |_([0, t_1]) equiv A_1 S(t / t_1)$.)
- *Phase II ($t > t_1$ while no reversal has yet been observed on $[t_1, max(t_1, t - tau_d)]$):* Because immediately after $t_1$ the delayed observation time $t - tau_d$ may still lie in $[0, t_1]$ (on the initial rising ramp), Phase II is triggered by the clock ($t > t_1$) and continues while $f_r$ has not dropped strictly below $A_1$ on $[t_1, max(t_1, t - tau_d)]$, i.e., throughout $(t_1, r + tau_d]$. Apply the constant holding control $u_"hold" := -A_1 + omega_0^2 D$ (verified directly from (2.4): $dot.double(x) + 2 zeta omega_0 dot(x) + omega_0^2 x = u_"hold" + A_1 = omega_0^2 D$). This holds $x_r equiv +D$ identically on $[t_1, r]$. On $[r, r + tau_d]$, condition (4.8) guarantees that $e(t) := x_r (t) - D$ satisfies $dot.double(e) + 2 zeta omega_0 dot(e) + omega_0^2 e = f_r (t) - A_1 = -Delta f(t_1 + (t - r))$ with $e(r) = dot(e)(r) = 0$. Since $h >= 0$ and $h' >= 0$ on $[0, tau_d]$ by (4.2), $e(t)$ decreases monotonically from $0$ to $-2 D_*$, so $x_r (t) in [-D + 2 delta, +D]$ throughout $[r, r + tau_d]$ and arrives at identification time $t_"id" (r) := r + tau_d$ at $(x_r (t_"id"), dot(x)_r (t_"id")) = (-D + 2 delta, -v)$ for *every* $r in [t_1, t_2]$.
- *Phase III ($t in (t_"id" (r), t_"stop" (r)]$, where $t_"stop" (r) := t_"id" (r) + (4 delta) / v < T$ for small $delta$):* For every $t > t_"id" (r)$, the delayed observation $f_r |_([0, t - tau_d])$ drops strictly below $A_1$ on $(r, t - tau_d]$ and uniquely identifies $r$ (identification for $t > t_"id" (r)$ suffices for an a.e. $L^infinity$ control). Apply constant braking deceleration $a_"brake" := v^2 / (4 delta)$ via feedback linearization $u_r (t) = -f_r (t) + omega_0^2 x_r (t) + 2 zeta omega_0 dot(x)_r (t) + a_"brake"$. Then $dot(x)_r (t) = -v + a_"brake" (t - t_"id" (r)) <= 0$ rises monotonically to $0$ while $x_r (t)$ descends monotonically from $-D + 2 delta$ to $-D$, reaching $(-D, 0)$ at $t_"stop" (r)$ with peak effort $v^2 / (4 delta) + O(1)$.
- *Phase IV ($t in (t_"stop" (r), T]$):* Hold $(x_r, dot(x)_r) equiv (-D, 0)$ via $u_r (t) = -f_r (t) - omega_0^2 D = O(1)$.

Because the Phase I--IV effort is $v^2 / (4 delta) + O(1)$ uniformly over $r in [t_1, t_2]$, multiplying by $delta$ and letting $delta arrow.b 0^+$ yields $limsup_(delta arrow.b 0^+) delta U^*(cal(W)_"usr", D_* + delta, -tau_d) <= v^2 / 4$, completing (4.9). Dividing by $inf_(r in [t_1, t_2]) J^*(w_r; D_* + delta)$ and invoking uniform convergence $J^*(w_r; D_* + delta) -> J^*(w_r; D_*)$ on $[t_1, t_2]$ yields the upper bound in (4.10). #h(1fr) #qed-mark

== 4.4 Verification on Pure-Inertia and Damped-Oscillator Delay Curves

We test Theorems 4.2 and 4.3 on three configurations: Curve A (pure inertia, $tau_d = 0.15" s" <= d_r + d_(h, "min") = 0.50" s"$), Curve B (pure inertia, $tau_d = 0.20" s" <= 0.50" s"$), and Curve C (damped oscillator $T_"iso" = 2.5" s", zeta = 0.05$, $tau_d = 0.15" s" <= d_r + d_(h, "min") = 0.30" s"$), all strictly satisfying both (4.2) and (4.8). All blind-window constants $D_*$, $v$, $v^2 / 8$, $v^2 / 4$, and the explicit oscillator curvature constant $C_"osc" := ((1 + 2 zeta) omega_0) / (2 sqrt(1 - zeta^2)) integral_(t_1)^(t_1 + tau_d) Delta f(s) dif s$ (`C_osc_explicit_decimal_iv_60d`) are computed in exact rational arithmetic (Curves A, B) or via exact closed-form polynomial--exponential primitives in 80-digit working-precision `mpmath.iv` (Curve C: internal width of $D_*$ is $< 1.58 times 10^(-75)$, and exported 60-significant-digit outward decimal string intervals in `code/verified_w3_data.json` have width $10^(-61)$ for $D_*, v^2/8, v^2/4$ and $10^(-60)$ for $v, C_"osc"$).

We distinguish sharply between quantities verified *independently from scratch* in Suite 4 of `code/independent_verifier.py` (50/80-digit working-precision `mpmath.iv`, exact piece-intersection USR interval hulls, zero tolerance) and quantities *conditional on archived numerical oracle or adaptive-LP witnesses* from `code/certify_exact_osc_and_delay.py`:
- *Verified independently from scratch (oracle-independent):* all Curve A/B/C constants (exact rational equality on Curves A/B; two-sided 60-digit interval enclosures on Curve C via an independent 80-digit Taylor-series impulse response with geometric tail majorant), $tau_d <= d_r + d_(h, "min")$, single-atom uniform continuum oracle positivity at $D_*$ and the exact outward uniform-floor $limsup$ upper bounds in (4.10) (exact rational $7/88$ on Curve B), all 18/18 finite-margin pair constructive effort upper bounds $U_2^"UB"$ and 18/18 continuum Phase I--IV constructive effort upper bounds $U_"cont"^"UB"$ (one-sided $U_"proved" <= U_"arch"$), and 17/18 finite-margin effort lower bounds via one-sided zero-tolerance soundness inequalities. On pure inertia (Curves A and B, all 12 tested margins, where $t_d + epsilon < t_2 < T$ and $f_(t_2) - f_(t_1) >= 0$ on $[t_d, t_2]$ justify $L_"can" >= v^2 / (8 delta)$), we distinguish three valid lower endpoints: (i) the exact canonical retained-forcing witness $L_"can"$ of (A.4) at $s = t_d + (4 delta) / v$ (giving $approx 43.504859$ and $approx 170.645256$ on Curve A at $D / D_* = 1.020, 1.005$, and $895/16 = 55.9375$ and $220$ exactly on Curve B, where retained forcing adds $5/4$ on every tested margin); (ii) the conservative coarse-grid archived endpoint $U_2^("LB", "arch")$ (`U_LB_ct`) from `code/certify_exact_osc_and_delay.py` (maximum of $v^2 / (8 delta)$ and (A.3) over a uniform 15,000-point grid on $[t_d + 10^(-5), 3.2]$, step $approx 1.73$--$1.77 times 10^(-4)" s"$, yielding $43.389567, 170.166979$ on Curve A and $55.930420, 218.750000$—the $v^2 / (8 delta)$ fallback exported downward by 1 binary64 ULP as `218.74999999999997`—on Curve B), which is the exact average-effort input entering $gamma_2^("LB", "arch")$; and (iii) the 4-decimal outward-rounded endpoint $U_2^("LB", "print")$ in Table 4.1 ($43.3895, 170.1669, 55.9304, 218.7499$), verified one-sided ($U_2^("LB", "print") <= U_2^("LB", "arch") <= L_"avg"^"S4"$) at zero tolerance against Suite 4's adaptive $10^(-5)" s"$ rational bound $L_"avg"^"S4"$ (Appendix A.6). On Curve C, the Taylor average-effort bound $L_"avg" := v^2 / (8 delta) - C_"osc"$ (A.5) verifies all 5 margins $D / D_* <= 1.3$ one-sided ($U_2^("LB", "arch") <= L_"avg"$) after checking $t_d + epsilon <= t_2$ and $epsilon <= pi / omega_d$.
- *Conditional on archived numerical oracle/LP witnesses (`code/certify_exact_osc_and_delay.py`):* the threshold and interior oracle brackets ($J_-^*(D_*), J_+^*(D_*), J^*(w_(t_2 - tau_d); D_*)$), the 18 finite-margin oracle brackets (including Curve C's $D / D_* = 2.0$ peak-effort lower bound, where the archived dominant single-branch oracle lower bound $J_-^"LB"$—stored as `J0_LB_ct` $approx 3.40449$—supersedes $L_"avg" approx 2.2584$ in the effort column only), all finite-margin pair competitive-ratio brackets $[delta gamma_2^"LB", delta gamma_2^"UB"]$ (using strictly the average-effort lower bound—$2 U_2^("LB", "arch") / (J_-^"UB" + J_+^"UB")$ on Curves A/B and $2 L_"avg" / (J_-^"UB" + J_+^"UB")$ from (A.5) on Curve C, never substituting Curve C's single-branch $J_-^"LB"$ into the ratio formula—so $gamma_2^"LB" = 1$ binds on Curve C at $D / D_* = 2.0$, paired with adaptive-LP `gamma_LP_ct_UB` at $D / D_* = 2.0$ and Suite-4-recomputed oracle-conditional `gamma_constructive_UB_ct` for $D / D_* <= 1.3$), the pair-limit ratio enclosures (distinguishing the point estimate `exact_limit_delta_gamma` from its two-sided enclosure), and the continuum $liminf$ ratio lower bounds ($>= 2.028times$, $>= 2.044times$, $>= 2.084times$ the extreme-pair limit).

*Analytical single-point verification of uniform continuum positivity.* To prove $inf_(r in [t_1, t_2]) J^*(w_r; D_*) > 0$ on all three curves without any interval subdivision over $r$, observe that every branch $w_r in cal(W)_"usr"$ coincides identically on $[0, t_1]$ with free displacement $F_"pre" := x_"free" (t_1; w_(t_1)) > D_*$. Testing Corollary 2.6 with the single atom $+delta_(t_1)$ immediately proves $inf_(r in [t_1, t_2]) J^*(w_r; D_*) >= (F_"pre" - D_*) \/ integral_0^(t_1) |h(s)| dif s$ (where $integral_0^(t_1) |h(s)| dif s = (1 - g(t_1)) / omega_0^2$ for Curve C since $t_1 = 0.5 < pi / omega_d$):
- *Curve A:* $F_"pre" = 4/175$, $D_* = 5589 / 2293760$, yielding $inf_r J^*(w_r; D_*) >= 33457 / 131072 > 0.25525" m/s"^2$ and exact uniform-floor $limsup$ upper bound in (4.10) $= 1108809 / 68519936 <= 0.016183" m"$.
- *Curve B:* $F_"pre" = 4/175$, $D_* = 1 / 140$, yielding $inf_r J^*(w_r; D_*) >= 11 / 56 > 0.19642" m/s"^2$ and exact uniform-floor $limsup$ upper bound $= 7 / 88 <= 0.079546" m"$.
- *Curve C:* $F_"pre" approx 0.082393" m"$, $D_* approx 0.011107" m"$, yielding $inf_r J^*(w_r; D_*) >= 0.67842" m/s"^2$ and uniform-floor $limsup$ upper bound $<= 0.097742" m"$.

Substituting the archived numerical continuous-time oracle upper bound $J_"UB"^* (w_(t_2 - tau_d); D_*)$ into the left-hand denominator of (4.10) yields downward-rounded asymptotic lower bounds on $liminf_(delta arrow.b 0^+) delta gamma^*(cal(W)_"usr", D_* + delta, -tau_d)$ exceeding the extreme-pair limit $c_(gamma, 2)$ by at least $2.028times$, $2.044times$, and $2.084times$ on Curves A, B, and C, respectively (conditional on the archived oracle enclosures). Table 4.1 and Figure 3 display the finite-margin extreme-pair brackets, the independently verified constructive Phase I--IV continuum upper bounds $U_"cont"^"UB" (delta)$, and these asymptotic bounds.

#captioned-table(
  breakable: false,
  [*Table 4.1.* Delay-blowup verification across Curves A, B, and C under (4.2) and (4.8) (Theorems 4.2 and 4.3). Exact rational constants are shown for Curves A and B; Curve C constants are enclosed to 60 digits via exact polynomial--exponential primitives ($approx$ denotes rounded display). Pair constructive effort upper bounds $U_2^"UB"$, continuum Phase I--IV upper bounds $U_"cont"^"UB"$ (exact Curve B rational values: $59/16, 187/8, 887/8, 439$), and 17/18 finite-margin effort lower endpoints $U_2^("LB", "print")$ are verified one-sided at zero tolerance in Suite 4 (outward-rounded). On Curves A and B, $U_2^("LB", "print")$ outward-rounds the conservative coarse-grid archived endpoint $U_2^("LB", "arch")$ entering $gamma_2^"LB"$, reconciled against the tighter canonical witness $L_"can"$ of (A.4) in Section 4.4 and Appendix A.6; on Curve C at $D / D_* = 2.000$, the effort column uses the archived single-branch oracle lower bound $J_-^"LB"$ = `J0_LB_ct` while $gamma_2^"LB" = 1$ uses $L_"avg"$ from (A.5). Pair competitive-ratio brackets $[delta gamma_2^"LB", delta gamma_2^"UB"]$ (adaptive-LP `gamma_LP_ct_UB` at $D / D_* = 2.000$, constructive `gamma_constructive_UB_ct` for $D / D_* <= 1.100$), pair limits $c_(gamma, 2)$, and continuum ratio $liminf$ lower bounds ($>= 2.028times, 2.044times, 2.084times$) are conditional on archived numerical oracle/LP witnesses from `code/certify_exact_osc_and_delay.py`. At $D / D_* = 0.950$, all three curves are causally infeasible ($U^* = +infinity$, $Pi_"feas" = emptyset$).],
  table(
    columns: (auto, auto, auto, auto, auto, auto),
    align: (left, right, right, center, right, center),
    [*Curve & exact limits*], [*$D / D_*$*], [*$D$ (m)*], [*Pair $U_2^*$ ($"m/s"^2$)*], [*Cont. $U_"cont"^"UB"$*], [*Pair $delta gamma_2^*$ (m)*],
    [*Curve A* (DI, $tau_d = 0.15" s"$)], [2.000], [$approx 0.004873$], [[2.0577, 2.3477]], [3.1953], [[0.003872, 0.003892]],
    [$D_* = 5589/2293760$, $v = 1053/8192$], [1.100], [$approx 0.002680$], [[9.6125, 9.8072]], [18.4524], [[0.001705, 0.001731]],
    [Pair $c_(U, 2) = 1108809/536870912$], [1.020], [$approx 0.002485$], [[43.3895, 43.6418]], [86.2620], [[0.001531, 0.001539]],
    [Cont. $c_(U, "cont") = 1108809/268435456$], [1.005], [$approx 0.002449$], [[170.1669, 170.7701]], [340.5477], [[0.001499, 0.001505]],
    [Pair $c_(gamma, 2) in [0.001493, 0.001494]$; Cont. $liminf >= 0.003030$ ($>= 2.028times$)], [0.950], [$approx 0.002315$], [infeasible], [infeasible], [infeasible],
    table.hline(stroke: 0.45pt + slate-rule),
    [*Curve B* (DI, $tau_d = 0.20" s"$)], [2.000], [$approx 0.014286$], [[2.3437, 2.5938]], [3.6876], [[0.015695, 0.015758]],
    [$D_* = 1/140$, $v = 1/4$], [1.100], [$approx 0.007857$], [[12.1874, 12.4376]], [23.3751], [[0.007233, 0.007298]],
    [Pair $c_(U, 2) = 1/128 = 0.0078125$], [1.020], [$approx 0.007286$], [[55.9304, 56.1876]], [110.8751], [[0.006549, 0.006565]],
    [Cont. $c_(U, "cont") = 1/64 = 0.015625$], [1.005], [$approx 0.007179$], [[218.7499, 220.2501]], [439.0001], [[0.006388, 0.006429]],
    [Pair $c_(gamma, 2) in [0.006382, 0.006383]$; Cont. $liminf >= 0.013052$ ($>= 2.044times$)], [0.950], [$approx 0.006786$], [infeasible], [infeasible], [infeasible],
    table.hline(stroke: 0.45pt + slate-rule),
    [*Curve C* (Osc. $2.5" s", 5\%$, $tau_d = 0.15" s"$)], [2.000], [$approx 0.022215$], [[3.4044, 7.3510]], [10.4700], [[0.011107, 0.024630]],
    [$D_* approx 0.011107" m"$, $v approx 0.515018" m/s"$], [1.100], [$approx 0.012218$], [[29.1232, 34.2727]], [64.1366], [[0.009670, 0.011204]],
    [Pair $c_(U, 2) approx 0.0331554$], [1.020], [$approx 0.011330$], [[148.5227, 153.6778]], [302.9300], [[0.009695, 0.010000]],
    [Cont. $c_(U, "cont") approx 0.0663108$], [1.005], [$approx 0.011163$], [[596.2707, 601.4269]], [1198.4249], [[0.009698, 0.009776]],
    [Pair $c_(gamma, 2) in [0.009700, 0.009702]$; Cont. $liminf >= 0.020223$ ($>= 2.084times$)], [0.950], [$approx 0.010552$], [infeasible], [infeasible], [infeasible],
  )
)

#figure(
  image("figures/fig3_delay_blowup_matching.svg", width: 100%),
  caption: [
    *(a)* Log--log scaling of causal effort $U^*(delta)$ against clearance margin $delta = D - D_"blind" (tau_d)$ across Curves A, B, and C (all satisfying (4.2) and (4.8)): solid curves show extreme-pair brackets $U_2^*(delta)$ converging to $v^2 / (8 delta)$ (dotted asymptotes), while dashed open-marker curves show the Phase I--IV continuum upper bound $U_"cont"^"UB" (delta)$ converging to the exact factor-of-two continuum limit $v^2 / (4 delta)$ (dash-dot asymptotes).
    *(b)* Convergence of scaled extreme-pair competitive-ratio brackets $delta dot gamma_2^*(delta)$ to $v^2 / [4 (J_-^* + J_+^*)]$ (dotted lines), contrasted with the downward-rounded continuum $liminf$ lower bounds from (4.10) (dash-dot markers at left edge: $>= 2.028times$, $>= 2.044times$, and $>= 2.084times$ the pair limits; ratio brackets and factors are conditional on the archived numerical oracle/LP witnesses).
  ],
) <fig3>

// =============================================================================
// Section 5: Empirical Preview Benchmark on 149 Records from 21 Earthquakes
// =============================================================================
= 5. Empirical Preview Benchmark on 149 Records from 21 Earthquakes

The theorems of Sections 2--4 characterize minimax limits on structured pulse continua. We next test whether finite preview delivers comparable effort reductions on real strong-motion earthquake accelerograms under concrete controller configurations. Throughout this section, preview is *supplied exact future ground acceleration* of the archived processed first-order-hold (FOH) waveform over $[t, t + tau_p]$; all oracle brackets, MPC stroke enclosures, and empirical failure audits are *double-precision continuous-time numerical evaluations* on those processed waveforms (distinct from the formal rational and directed-interval proofs of Sections 3--4), reporting conditional and paired empirical performance statistics rather than estimating the minimax competitive ratio $gamma^*$ or modeling sensor-array estimation noise.

== 5.1 Catalog, Numerical Oracle Evaluation, and Complete Controller Specification

*Catalog, data provenance, and event-disjoint chronologically interleaved split.* The catalog comprises 149 unique horizontal acceleration records (in $"m/s"^2$; 149 distinct SHA-256 hashes archived in `code/benchmark_149_manifest.json`) from 21 historical earthquakes spanning 1999--2023, sourced from five open strong-motion repositories: INGV/ORFEUS Engineering Strong-Motion Database (ESM v3.0 @ESMv3, 74 records manually processed following @Luzi2016 @Paolucci2011, native step $0.005" s"$, archived at $0.01" s"$), GeoNet New Zealand FDSN (30 records), EarthScope/IRIS FDSN (22 records), SCEDC Caltech FDSN (13 records), and NCEDC UC Berkeley FDSN (10 records). The 75 FDSN records span native acquisition intervals of $0.005" s"$ (44 records), $0.01" s"$ (27), $0.0125" s"$ (2, 2004 Parkfield, $40" Hz"$ Nyquist), and $0.02" s"$ (2, 2021 Chignik, $25" Hz"$ Nyquist), processed via StationXML instrument-gain removal to $"m/s"^2$, linear detrending, and 4th-order zero-phase bandpass filtering ($0.05$--$40" Hz"$ when Nyquist exceeds $40" Hz"$, capped strictly below Nyquist on lower-rate channels) and archived at $0.01" s"$ (71 records), $0.0125" s"$ (2), and $0.02" s"$ (2); all four records with $Delta t > 0.01" s"$ have free displacement peak $< 0.05" m"$ and are zero-cost at all three clearances. Causality throughout Section 5 is strictly relative to the *archived processed FOH waveform*: zero-phase bandpass filtering and FOH interpolation between acquisition samples are offline preprocessing steps that require separate real-time causal filtering in physical deployment. Earthquakes are ordered chronologically by `(earliest_date, event_name)` as $e_0, dots, e_20$ and split strictly by earthquake to prevent event leakage in an event-disjoint, chronologically interleaved design: *Development (Dev)* consists of the 10 even-indexed earthquakes ${e_0, e_2, dots, e_18}$ (66 records: 1999 Izmit, 1999 Düzce, 2009 L'Aquila, 2010 Darfield, 2014 Iquique, 2015 Illapel, 2016 Norcia, 2018 Anchorage, 2020 Samos--Izmir, 2022 Ferndale), and *Held-Out Test* consists of the remaining 11 earthquakes ${e_1, e_3, dots, e_19, e_20}$ (83 records: 1999 Chi-Chi, 2004 Parkfield, 2010 El Mayor--Cucapah, 2011 Christchurch, 2014 South Napa, 2016 Amatrice, 2016 Kaikoura, 2019 Ridgecrest, 2021 Chignik, and—placing $e_20$ alongside $e_19$ so both 2023-02-06 Kahramanmaraş mainshocks stay together in Test—Pazarcık and Elbistan). Related earthquake sequences and two horizontal components per station remain relevant when interpreting empirical uncertainty. Each record is modeled in continuous time as the exact FOH (piecewise linear) interpolant of its archived samples, terminated by a 1-sample linear ramp to zero followed by a $T_"tail" = 5.0" s"$ zero-forcing plant coast (distinct from the $1.40" s"$ MPC prediction tail below), driving the primary damped isolator (2.4) with $T_"iso" = 2.5" s"$ and $zeta = 0.05$ across stroke limits $D in {0.20, 0.30, 0.40}" m"$.

*Continuous-time numerical oracle evaluation and active-record definition.* For each record and stroke $D$, we compute continuous-time double-precision numerical oracle brackets $[J_"LB"^*, J_"UB"^*]$ against the exact FOH ground-motion trajectory:
- *Zero-cost classification:* We first evaluate the exact FOH zero-control trajectory $x_"free" (t; w)$ and compute its intersample peak upper bound $x_"free, ub"$ via the curvature bootstrap (Section 3.3). A record is classified *zero-cost* ($J^* = 0$) whenever $x_"free, ub" <= D$; it is classified *active* whenever it is not zero-cost and satisfies $J_"LB"^* > 10^(-6)" m/s"^2$, and *strongly active* under the plant- and clearance-dependent threshold $J_"LB"^* >= 0.20" m/s"^2$.
- *Numerical oracle brackets:* $J_"LB"^*$ is obtained via Corollary 2.6 from atomic LP dual measures on the control grid $Delta t_c = 0.05" s"$ with 10-substep Peano-remainder bounds; $J_"UB"^*$ is obtained via iterative margin-tightened LP solutions whose ZOH controls satisfy $x_"ub" <= D$ under exact FOH+ZOH propagation and curvature enclosures. Across all 149 records and all three strokes, 149/149 oracles are feasible with discrete LP primal--dual gap $< 1.1 times 10^(-14)$ (measuring finite-dimensional LP solver accuracy, distinct from continuous-time bracket width). Over all active records in the 149-record catalog ($n = 64, 43, 23$ at $D = 0.20, 0.30, 0.40" m"$), the median continuous-time relative oracle bracket width $(J_"UB"^* - J_"LB"^*) / J_"UB"^*$ is $0.840\%, 0.950\%, 0.722\%$ (maxima $48.3\%, 6.14\%, 11.1\%$, occurring on near-zero-cost borderline records). As numerical diagnostics on the 12 strongest held-out Test records at $D = 0.30" m"$, independent adaptive `DOP853` integration lies strictly inside every $x_"ub"$ and $Delta t_c = 0.025" s"$ refinement agrees within $1.2\%$.

*Exact specification of the soft-constrained receding-horizon MPC.* Control runs across the entire simulation horizon $T_"tot" = ceil((T_"sig" + T_"tail") / (Delta t_c)) Delta t_c$ (so active control *continues throughout the $5.0" s"$ zero-forcing plant coast tail*). At each control instant $t_k = k Delta t_c$ ($Delta t_c = 0.05" s"$), given current state $(x_k, v_k)$ and supplied preview $H_p := "round"(tau_p / (Delta t_c))$ steps ahead, the controller forms a prediction horizon $H := max(H_p + 28, 28)$ steps (providing a $H_"tail" = 28 equiv 1.40" s"$ prediction tail beyond the preview window, separate from the $5.0" s"$ plant coast), sets an inner soft threshold $D_"tube" := (1 - beta_"tube") D$ and an outer soft safety-margin threshold $D_"hard" := 0.98 D$, and computes the zero-control predicted stroke vector $x_"free" in RR^H$ over $t_(k+1), dots, t_(k+H)$:
- For $H_p > 0$: exact continuous-time FOH disturbance increments $d_k, dots, d_(k_"end" - 1)$ with horizon-end truncation $k_"end" := min(N, k + H_p)$ (zero forcing beyond $T_"sig"$) are used over $[t_k, t_k + tau_p]$ (evaluated directly from the continuous FOH signal), followed by zero disturbance ($d_j = 0$) beyond $t_k + tau_p$.
- For $H_p = 0$ ($tau_p = 0$): the continuous FOH sample $a_g (t_k)$ is propagated as ZOH step forcing $-a_g (t_k) e^(-(j Delta t_c) / tau_"hold")$ across $j = 0, dots, H - 1$ mapped through the exact discrete input matrix $B_d$ when $tau_"hold" > 0$ (or held for one step $j = 0$ with zero future forcing when $tau_"hold" = 0$).

If $norm(x_"free")_infinity <= D_"tube"$, a deadband outputs $u_k = 0$. Otherwise, the controller solves the linear program in SciPy `1.18.1` (bundled HiGHS solver, NumPy `2.5.4`, `linprog(..., method="highs")` with explicit unbounded signed control bounds `bounds=[(None, None)]*H + [(0.0, None)]*3` and default tolerances)
#num-eq("5.1")[$
  min_(u_(0:H-1) in RR^H, overline(u), s_"tube", s_"hard" >= 0) quad overline(u) + w_"tube" s_"tube" + 600 s_"hard"
$]
subject to
#num-eq("5.2")[$
  |u_j| <= overline(u), wide
  |x_"free" + G u_(0:H-1)| <= D_"tube" bold(1) + s_"tube" bold(1), wide
  |x_"free" + G u_(0:H-1)| <= D_"hard" bold(1) + s_"hard" bold(1),
$]
where $G in RR^(H times H)$ is the exact ZOH control-to-displacement Toeplitz matrix for (2.4) at step $Delta t_c$. Because $s_"tube", s_"hard" >= 0$ are unbounded above and no invariant disturbance-error tube, ancillary feedback law, or terminal constraint is imposed, (5.1)--(5.2) is a *soft-constrained nominal receding-horizon MPC* (guaranteeing LP feasibility, with fallback $u_k = 0$ if `res.success` is false; note that on degenerate LPs, tie-breaking of the first command $u_0^*$ can depend on solver implementation). Only $u_k := u_0^*$ is applied via ZOH on $[t_k, t_(k+1))$. Because the closed-loop MPC plant is linear with FOH disturbance and ZOH control, every feasible MPC peak stroke is evaluated continuously in double precision via the exact FOH+ZOH curvature enclosure ($x_"ub" <= D$). Conversely, because $x_"ub" > D$ alone could reflect enclosure conservatism, we audited all 18 reported MPC Test failures across $D in {0.20, 0.30, 0.40}" m"$ on an $8times$-refined exact analytical FOH+ZOH subgrid in `code/verify_w3.py`: all 18/18 record a point displacement strictly exceeding $D$ (minimum stored excess $1.14 times 10^(-5)" m"$ on `pazarcik2023_TK_3138_HNE` at $D = 0.40" m", tau_p = 0.10" s"$, archived in `mpc_failure_lower_witness_audit`, with exact key-set match against `failed_record_ids` verified in Suite 5).

*Passive and semi-active causal baselines (numerical RK4 evaluation).* For empirical comparison, we implement two representative zero-preview nonlinear damping laws motivated by passive and semi-active structural-isolation designs @SpencerNagarajaiah2003 @Narasimhan2006: a smooth viscous--friction damper and a dissipative quadratic-barrier damper:
- *Passive viscous--friction damper:* $u_"pass" (x, v) = -2 zeta_"sup" omega_0 v - f_c tanh(v / 0.02)$.
- *Semi-active dissipative barrier damper:* $u_"sa" (x, v) = "clip"(u_"raw", -U_"cap", U_"cap")$ with $U_"cap" = 14" m/s"^2$, $D_"tr" = 0.55 D$, and
$
  u_"raw" (x, v) = cases(
    -(c_0 + c_"bar" max(0, abs(x) / D_"tr" - 1)^2) v - f_"sky" tanh(v / 0.02) & quad x v >= 0,
    -c_"in" v & quad x v < 0,
  )
$
satisfying $u_"sa" (x, v) v <= 0$ identically (verified max dissipation violation $0.0$). Because these laws are nonlinear, their closed-loop responses are integrated with classical RK4 capped at $Delta t_"cap" = 0.0025" s"$ (step-halving to $0.00125" s"$ on the 5 strongest $D = 0.30" m"$ Test records shifts peak stroke by at most $5.4 times 10^(-6)" m"$ for Passive and at most $2.0 times 10^(-5)" m"$—specifically $1.942 times 10^(-5)" m"$—for Semi-Active, and peak force by at most $7.6 times 10^(-5)$ and $4.9 times 10^(-3)" m/s"^2$). Accordingly, Passive and Semi-Active peak strokes, failures, and effort ratios are *numerical RK4 estimates* rather than continuous-time enclosures.

*Development tuning protocol and causality audit.* Every controller is tuned strictly on the 66 Dev records by lexicographically minimizing `(n_dev_violations, median_dev_ratio_vs_J_UB)`: violations are counted over active Dev records (MPC) or all 66 Dev records (Passive and Semi-Active), while the tie-breaking median ratio against $J_"UB"^*$ is *always* computed strictly over feasible active Dev records (never dividing by zero-oracle records):
- *MPC grids $(beta_"tube", w_"tube", tau_"hold")$:* 4 triples at $tau_p = 0$ (`(0.30, 15, 0.10)`, `(0.35, 18, 0.15)`, `(0.40, 20, 0.15)`, `(0.35, 15, 0.05)`); 3 triples at $tau_p in {0.10, 0.25}$ (`(0.15, 12, 0)`, `(0.22, 15, 0)`, `(0.28, 18, 0)`); 2 triples at $tau_p = 0.50$ (`(0.08, 10, 0)`, `(0.14, 14, 0)`); 2 triples at $tau_p in {1.00, 2.00}$ (`(0.04, 10, 0)`, `(0.08, 12, 0)`). Dev selection picks `(0.40, 20, 0.15)` at $(0.20, 0)$, `(0.35, 15, 0.05)` at $(0.30, 0)$ and $(0.40, 0)$, `(0.28, 18, 0)`, `(0.15, 12, 0)`, and `(0.22, 15, 0)` at $tau_p = 0.10" s"$ for $D = 0.20, 0.30, 0.40" m"$, respectively, and `(0.15, 12, 0)`, `(0.08, 10, 0)`, `(0.04, 10, 0)` at $tau_p = 0.25, 0.50, >= 1.00" s"$ across all three strokes.
- *Passive grid:* 49 pairs $zeta_"sup" in {0.10, 0.20, 0.30, 0.45, 0.60, 0.80, 1.00} times f_c in {0.0, 0.3, 0.6, 1.0, 1.5, 2.2, 3.0}$ (Dev selects $(1.0, 0.0)$, $(0.6, 0.0)$, $(0.2, 0.6)$ at $D = 0.20, 0.30, 0.40" m"$).
- *Semi-Active grid:* 36 tuples $(c_0, c_"bar", f_"sky", c_"in")$ with $c_0 in {1.5, 3.0, 4.8}$, $c_"bar" in {0, 20, 50}$, $f_"sky" in {0.0, 0.5}$, and $c_"in" in {0.4 c_0, 1.0 c_0}$ (Dev selects $(3.0, 50, 0.5, 3.0)$, $(1.5, 20, 0.5, 1.5)$, $(1.5, 20, 0.0, 1.5)$).

Structurally, every MPC step accesses only archived FOH ground-motion values up to $t_k + tau_p$, and Passive/Semi-Active access only $(x(t), v(t))$; as an implementation sanity check on a single $0.01" s"$ Test record (`christchurch2011_NZ_HVSC_HN2`, leaving a 1-sample margin past the cutoff), `code/verified_w3_data.json` archives 6 suffix-perturbation MPC traces (one per preview level) and 10 Passive/Semi-Active traces across 5 Test records with identical pre-cutoff control histories (`max_diff = 0.0`).

== 5.2 Held-Out Test Results, Paired Cohorts, and Sensitivity

Because different controllers fail stroke constraints on different severe Test records—especially at small $tau_p$ or tight clearance $D = 0.20" m"$—reporting only *conditional feasible* medians can suffer from survivorship bias. We therefore report *both* conditional feasible medians (over records feasible for that controller) *and* *fixed paired-cohort* medians as a descriptive comparison restricted to the exact shared subset of active Test records feasible for *every* tested controller at a given stroke (not an isolated preview-only causal ablation; at $D = 0.30" m"$, $n = 28$ all-active across 8 earthquakes and $n = 4$ strongly active across 2 earthquakes, 1999 Chi-Chi and 2023 Pazarcık; at $D = 0.20" m"$, $n = 36$ across 8 earthquakes and $n = 8$ strong across 3 earthquakes; at $D = 0.40" m"$, $n = 18$ across 5 earthquakes and $n = 5$ strong across 3 earthquakes). Table 5.1 summarizes all held-out Test metrics across all three stroke clearances; Figure 4 visualizes both conditional and paired trajectories together with the event-level breakdown.

#captioned-table(
  breakable: true,
  [*Table 5.1.* Held-out Test performance (83 processed FOH records, 11 earthquakes; $T_"iso" = 2.5" s", zeta = 0.05$; double-precision continuous-time numerical evaluations). Ratio brackets $[norm(u)_infinity / J_"UB"^*, norm(u)_infinity / J_"LB"^*]$ are outward-rounded against numerical continuous-time oracle brackets (for Passive and Semi-Active, numerator $norm(u)_infinity$ and stroke failures are RK4 estimates; all 18 MPC failures have numerical subgrid violation witnesses exceeding $D$). IQRs are nearest-rounded descriptive statistics (vs. $J_"UB"^*$). "$J^* = 0$ Nonzero" counts zero-cost Test records ($37, 49, 64$ at $D = 0.20, 0.30, 0.40" m"$) exceeding the reporting threshold $norm(u)_infinity > 10^(-6)" m/s"^2$. Peak force median $tilde(u)_"act"$ is a descriptive median over all active Test records (including infeasible ones), while ratio medians are over feasible records only.],
  table(
    columns: (auto, auto, auto, auto, auto, auto, auto, auto),
    align: (left, right, right, center, center, center, center, right),
    table.header(
      [*Controller*], [*Fail*], [*$J^*=0$ Nonzero*], [*Cond. Strong $[J_"ctrl"/J_"UB"^*, J_"ctrl"/J_"LB"^*]$ ($n$, IQR)*], [*Paired Strong*], [*Cond. All-Active*], [*Paired All-Active*], [*$tilde(u)_"act"$*],
    ),
    table.cell(colspan: 8, align: left, fill: tint)[*$D = 0.20" m"$* (46 active / 37 zero-cost Test records; paired cohort: $n = 36$ all-active, $n = 8$ strong from 3 events)],
    [Passive (RK4)], [3], [37/37], [[5.31, 5.36] (15; 4.01--7.58)], [[6.75, 6.80]], [[13.47, 13.57] (43)], [[21.25, 21.61]], [2.31],
    [Semi-Active (RK4)], [0], [37/37], [[7.70, 7.77] (18; 5.83--9.30)], [[6.39, 6.45]], [[12.89, 12.99] (46)], [[22.44, 22.72]], [2.04],
    [MPC $tau_p = 0.00" s"$], [1], [24/37], [[6.86, 6.91] (17; 5.26--11.92)], [[7.62, 7.68]], [[15.88, 15.96] (45)], [[24.00, 24.06]], [2.66],
    [MPC $tau_p = 0.10" s"$], [9], [13/37], [[7.06, 7.09] (9; 5.11--7.71)], [[7.30, 7.37]], [[13.62, 13.86] (37)], [[14.11, 14.26]], [1.88],
    [MPC $tau_p = 0.25" s"$], [2], [9/37], [[3.31, 3.34] (16; 3.04--4.37)], [[3.67, 3.70]], [[7.03, 7.08] (44)], [[8.67, 8.73]], [1.08],
    [MPC $tau_p = 0.50" s"$], [1], [7/37], [[2.36, 2.38] (17; 2.19--2.80)], [[2.69, 2.72]], [[4.84, 4.90] (45)], [[5.82, 5.85]], [0.78],
    [MPC $tau_p = 1.00" s"$], [0], [6/37], [[1.85, 1.87] (18; 1.58--2.20)], [[2.14, 2.16]], [[3.71, 3.78] (46)], [[4.92, 4.96]], [0.63],
    [MPC $tau_p = 2.00" s"$], [0], [6/37], [[1.27, 1.31] (18; 1.17--1.41)], [[1.40, 1.42]], [[2.34, 2.38] (46)], [[3.04, 3.06]], [0.39],
    table.hline(stroke: 0.45pt + slate-rule),
    table.cell(colspan: 8, align: left, fill: tint)[*$D = 0.30" m"$* (34 active / 49 zero-cost Test records; paired cohort: $n = 28$ all-active, $n = 4$ strong from 2 events)],
    [Passive (RK4)], [1], [49/49], [[5.39, 5.43] (9; 4.44--6.45)], [[6.75, 6.81]], [[18.71, 18.77] (33)], [[22.05, 22.40]], [1.94],
    [Semi-Active (RK4)], [5], [49/49], [[7.84, 7.95] (5; 5.36--8.92)], [[8.37, 8.49]], [[22.32, 22.39] (29)], [[23.70, 23.77]], [1.73],
    [MPC $tau_p = 0.00" s"$], [1], [19/49], [[8.58, 8.65] (9; 7.83--18.35)], [[14.85, 15.04]], [[19.09, 19.34] (33)], [[23.97, 24.19]], [1.91],
    [MPC $tau_p = 0.10" s"$], [3], [12/49], [[10.06, 10.13] (7; 6.72--12.37)], [[12.36, 12.47]], [[14.93, 14.99] (31)], [[16.19, 16.31]], [1.65],
    [MPC $tau_p = 0.25" s"$], [0], [12/49], [[4.61, 4.66] (10; 3.72--5.29)], [[5.29, 5.34]], [[8.79, 8.83] (34)], [[11.03, 11.20]], [0.96],
    [MPC $tau_p = 0.50" s"$], [0], [10/49], [[3.25, 3.29] (10; 2.50--3.59)], [[3.72, 3.76]], [[5.83, 5.92] (34)], [[7.45, 7.57]], [0.74],
    [MPC $tau_p = 1.00" s"$], [0], [9/49], [[2.39, 2.42] (10; 1.98--2.78)], [[2.83, 2.88]], [[4.34, 4.37] (34)], [[5.58, 5.64]], [0.57],
    [MPC $tau_p = 2.00" s"$], [0], [9/49], [[1.53, 1.56] (10; 1.42--1.84)], [[1.87, 1.90]], [[3.12, 3.15] (34)], [[3.50, 3.52]], [0.37],
    table.hline(stroke: 0.45pt + slate-rule),
    table.cell(colspan: 8, align: left, fill: tint)[*$D = 0.40" m"$* (19 active / 64 zero-cost Test records; paired cohort: $n = 18$ all-active, $n = 5$ strong from 3 events)],
    [Passive (RK4)], [1], [64/64], [[5.36, 5.38] (5; 4.94--6.78)], [[5.36, 5.38]], [[13.64, 13.76] (18)], [[13.64, 13.76]], [1.42],
    [Semi-Active (RK4)], [1], [64/64], [[13.88, 13.99] (5; 8.57--16.30)], [[13.88, 13.99]], [[16.98, 17.14] (18)], [[16.98, 17.14]], [1.84],
    [MPC $tau_p = 0.00" s"$], [0], [31/64], [[10.18, 10.37] (6; 8.59--12.89)], [[9.23, 9.29]], [[18.78, 18.92] (19)], [[18.86, 18.97]], [2.45],
    [MPC $tau_p = 0.10" s"$], [1], [23/64], [[8.50, 8.54] (5; 7.82--9.83)], [[8.50, 8.54]], [[18.47, 18.62] (18)], [[18.47, 18.62]], [1.85],
    [MPC $tau_p = 0.25" s"$], [0], [18/64], [[5.68, 5.71] (6; 4.65--7.02)], [[6.62, 6.65]], [[10.42, 10.47] (19)], [[10.65, 10.72]], [0.98],
    [MPC $tau_p = 0.50" s"$], [0], [14/64], [[3.48, 3.51] (6; 3.24--4.28)], [[3.55, 3.57]], [[6.91, 6.97] (19)], [[7.19, 7.27]], [0.80],
    [MPC $tau_p = 1.00" s"$], [0], [12/64], [[2.81, 2.84] (6; 2.65--3.81)], [[2.92, 2.94]], [[5.17, 5.21] (19)], [[5.43, 5.49]], [0.59],
    [MPC $tau_p = 2.00" s"$], [0], [12/64], [[1.84, 1.85] (6; 1.73--2.44)], [[1.91, 1.93]], [[3.51, 3.55] (19)], [[3.55, 3.58]], [0.34],
  )
)

Three empirical patterns stand out clearly in Table 5.1:
+ *Consistent preview reduction across conditional and paired cohorts:* Comparing the zero-preview MPC configuration ($tau_p = 0$) against the $tau_p = 2.0" s"$ supplied-preview configuration at $D = 0.30" m"$ (noting that prediction horizon, forcing continuation, and Dev-selected tuning change jointly with $tau_p$ rather than as an isolated preview-only ablation), the conditional feasible strong-motion ratio falls from $[8.58, 8.65]$ ($n = 9$) to $[1.53, 1.56]$ ($n = 10$), the descriptive paired strong-motion ratio ($n = 4$ records from 2 earthquakes feasible under every tested controller) falls from $[14.85, 15.04]$ to $[1.87, 1.90]$, and the paired all-active ratio ($n = 28$) falls from $[23.97, 24.19]$ to $[3.50, 3.52]$, with no observed stroke violations on the held-out Test records at $D = 0.30" m"$ for $tau_p >= 0.25" s"$ (by contrast, at the tighter clearance $D = 0.20" m"$, the tested MPC configuration incurs 2 failures at $tau_p = 0.25" s"$ and 1 at $0.50" s"$, reaching zero failures for $tau_p >= 1.00" s"$; at $D = 0.40" m"$, zero failures occur for $tau_p >= 0.25" s"$). At $tau_p = 0.10" s"$ on $D = 0.20" m"$ and $0.30" m"$, the tested MPC configuration incurs 9 and 3 stroke failures respectively; because changing $tau_p$ from $0$ to $0.10" s"$ simultaneously alters Dev-selected tuning, prediction horizon, and the post-preview forcing model (exponential hold vs. zero-forcing coast), isolating the dominant factor would require a dedicated ablation.
+ *Actuation on zero-oracle-cost records:* On zero-cost Test records ($J^* = 0$), the tested Passive and Semi-Active controllers exceed the $10^(-6)" m/s"^2$ reporting threshold on 100% of records (37/37, 49/49, 64/64), whereas the previewed MPC configurations stay at or below the $10^(-6)" m/s"^2$ threshold on $81.25\%$--$83.78\%$ of zero-cost records at $tau_p >= 1.0" s"$ (31/37, 40/49, and 52/64 across $D = 0.20, 0.30, 0.40" m"$). Note that nonzero effort by these specific controllers on zero-cost records is an empirical property of the chosen control laws rather than a proof of Property (B) (which quantifies over all feasible policies).
+ *Descriptive event-level cluster sensitivity and event-paired contrasts (Table 5.2):* To assess within-earthquake correlation as a descriptive sensitivity analysis on these selected active events, we compute each active event's median ratio against $J_"UB"^*$ and run a cluster bootstrap (NumPy `default_rng(20260401)`, 2000 draws with replacement, linear-interpolated 2.5th and 97.5th percentiles outward-rounded). At $D = 0.30" m"$, 8 of the 11 held-out earthquakes contain active records (Parkfield, Amatrice, and Chignik have $J^* = 0$ on all records and contribute no ratio information; at $D = 0.40" m"$, 5 of 11 events are active). Because the two 2023-02-06 Kahramanmaraş mainshocks (Pazarcık and Elbistan) occurred nine hours apart on the same fault system, Table 5.2 also reports a true *pooled-record* 7-cluster sensitivity check that pools all feasible active Test records from both mainshocks ($n = 11$ at $tau_p = 0$, $n = 12$ at $tau_p >= 0.50" s"$) before taking the combined Turkish cluster median (exact Turkish record ratios and ordered cluster vectors are archived in `code/verified_w3_data.json`). Beyond separate marginal CIs, jointly resampling the same event clusters across controller configurations yields *event-paired* fold-reduction contrasts (ratios of medians across event summaries, where within-event feasible record sets can differ across controllers, distinct from Table 5.1's fixed record cohorts) from $tau_p = 0$ to $tau_p = 0.50" s"$ and $2.00" s"$ of $3.41times$ (`[2.67, 4.96]`) and $6.73times$ (`[5.37, 11.47]`) under 8 clusters, and $3.70times$ (`[2.69, 4.62]`) and $7.38times$ (`[6.11, 11.47]`) under the pooled 7-cluster grouping.

#captioned-table(
  breakable: false,
  [*Table 5.2.* Descriptive event-level held-out Test median ratios (against $J_"UB"^*$) and 95% cluster-bootstrap CIs at $D = 0.30" m"$ across the 8 contributing active earthquakes (of 11 held-out; 3 zero-active events contribute no ratio) and under the pooled-record 7-cluster sensitivity merging all feasible records from the two Feb. 2023 Kahramanmaraş mainshocks before taking the cluster median (`default_rng(20260401)`, 2000 draws; CIs outward-rounded; paired contrasts in text).],
  table(
    columns: (auto, auto, auto, auto, auto),
    align: (left, right, center, right, center),
    [*Controller ($D = 0.30" m"$)*], [*8-Ev. Med.*], [*8-Cluster 95% CI*], [*7-Ev. Med. (Pooled)*], [*7-Cluster 95% CI*],
    [Passive (RK4)], [26.16], [[9.26, 55.51]], [---], [---],
    [Semi-Active (RK4)], [26.23], [[18.11, 55.37]], [---], [---],
    [MPC $tau_p = 0.00" s"$], [25.01], [[16.73, 63.99]], [30.77], [[18.11, 63.99]],
    [MPC $tau_p = 0.50" s"$], [7.34], [[3.86, 13.86]], [8.33], [[4.54, 13.86]],
    [MPC $tau_p = 1.00" s"$], [6.07], [[3.28, 9.22]], [7.47], [[3.54, 9.22]],
    [MPC $tau_p = 2.00" s"$], [3.72], [[2.08, 5.58]], [4.17], [[2.14, 5.58]],
  )
)

*Period sensitivity ($T_"iso" = 3.0" s", D = 0.30" m"$).* Table 5.3 evaluates a softer $T_"iso" = 3.0" s", zeta = 0.05$ isolator ($n = 47$ active records overall, $36$ active in Test across the same 8 active Test events) using a fixed predetermined MPC parameter schedule `(0.35, 18, 0.15)`, `(0.20, 15, 0)`, `(0.12, 12, 0)`, and `(0.06, 10, 0)` at $tau_p = 0, 0.25, 0.50, 1.00" s"$ (archived explicitly in `code/verified_w3_data.json`; neither re-tuned on Dev nor copied verbatim from $T_"iso" = 2.5" s"$). All four preview levels observe 0/83 stroke violations on the held-out Test records: strong-motion median ratios ($n = 14$) fall from $[7.99, 8.04]$ at $tau_p = 0$ to $[2.48, 2.51]$ at $tau_p = 1.00" s"$, while the 8-event median of per-event active medians (Table 5.3) falls from $25.19$ to $5.59$ with non-overlapping descriptive 8-cluster 95% CIs (`[16.99, 36.21]` vs. `[4.15, 8.23]`).

#captioned-table(
  breakable: false,
  [*Table 5.3.* Isolation-period sensitivity at $T_"iso" = 3.0" s", zeta = 0.05, D = 0.30" m"$ (36 active / 47 zero-cost Test records across 8 contributing active events; predetermined MPC parameter triples shown explicitly and archived in `code/verified_w3_data.json`; CIs outward-rounded).],
  table(
    columns: (auto, auto, auto, auto, auto, auto, auto),
    align: (left, center, right, right, center, center, center),
    [*MPC $tau_p$*], [*$(beta_"tube", w_"tube", tau_"hold")$*], [*Fail*], [*$J^*=0$ Nonzero*], [*Strong Ratio ($n = 14$)*], [*All-Active Ratio ($n = 36$)*], [*8-Ev. Med. [95% CI]*],
    [0.00 s], [(0.35, 18, 0.15)], [0], [29/47], [[7.99, 8.04]], [[25.39, 25.51]], [25.19 [16.99, 36.21]],
    [0.25 s], [(0.20, 15, 0.00)], [0], [16/47], [[4.71, 4.76]], [[11.62, 11.79]], [13.19 [8.85, 20.93]],
    [0.50 s], [(0.12, 12, 0.00)], [0], [13/47], [[3.10, 3.12]], [[7.13, 7.24]], [7.66 [5.89, 11.34]],
    [1.00 s], [(0.06, 10, 0.00)], [0], [13/47], [[2.48, 2.51]], [[4.97, 4.99]], [5.59 [4.15, 8.23]],
  )
)

#figure(
  image("figures/fig4_earthquake_benchmark.svg", width: 100%),
  caption: [
    *(a)* Held-out Test median effort ratios $norm(u)_infinity / J^*$ versus supplied preview horizon $tau_p$ across strokes $D in {0.20, 0.30, 0.40}" m"$, displaying both conditional feasible strongly active curves and shared fixed-cohort paired curves at $D = 0.30" m"$ (with RK4 Passive and Semi-Active strong-motion baselines).
    *(b)* Per-event median ratios against $J_"UB"^*$ at $D = 0.30" m"$ across the 8 contributing active held-out earthquakes, explicit annotation of the 3 zero-cost-only held-out earthquakes (Parkfield, Amatrice, Chignik), and descriptive 8-event cluster-bootstrap 95% confidence intervals.
  ],
) <fig4>

// =============================================================================
// Section 6: Conclusions and Design Implications
// =============================================================================
= 6. Conclusions and Design Implications

We established a continuous-time minimax theory quantifying the price of nonanticipativity for stroke-limited linear systems under peak-effort control. Four structural findings connect the mathematical theory to seismic isolation engineering:

+ *Information horizons govern feasibility qualitatively.* Under zero-delay matched disturbances satisfying the zero-trajectory and uniform-bound hypotheses of Proposition 4.1, causal control always admits a finite peak-effort ceiling, so infeasibility under finite capacity $U_"max" >= S$ is purely cap-induced (Regime (A2)). By contrast, under delayed disturbance observation $tau_d > 0$ on $cal(W)_"usr"$ satisfying the positive-slope blind-window condition (4.2), a hard blind-divergence clearance threshold $D_* = D_"blind" (tau_d)$ emerges below which no finite actuator force can prevent moat impact ($Pi_"feas" = emptyset$, Regime (A3)) and above which peak effort diverges as $1 / (D - D_*)$ (Theorem 4.2), doubling in leading constant from $v^2 / 8$ to $v^2 / 4$ across $cal(W)_"usr"$ under the additional short-blind-window hypothesis (4.8) (Theorem 4.3).
+ *Continuum nonanticipativity is strictly harder than extreme-branch uncertainty.* Both at zero preview—where an exact rational three-branch certificate raises the competitive ratio by at least $+19.80\%$ over the extreme pair at $(0.25" m", 0)$ (Theorem 3.2(3))—and under delayed observation satisfying (4.2) and (4.8)—where sliding reversal times double the asymptotic blowup constant exactly from $v^2 / 8$ to $v^2 / 4$ (Theorem 4.3)—multi-branch uncertainty cannot be reduced to its two extremal disturbances. Note that characterizing the exact continuous-time continuum limit on $cal(W)_"usr"$ at $tau_p >= 0$ involves two distinct steps: Theorem 2.4 gives convergence of the net over *all* finite subsets $F subset cal(W)_"usr"$ (while convergence along a prescribed nested sequence of grids $F_K$ additionally requires a density-and-extension argument), separate from letting the numerical time-discretization step $Delta t arrow.b 0$ converge to continuous time.
+ *Short supplied preview reduces effort across tested controller configurations on processed earthquake records.* In double-precision continuous-time numerical evaluations on the 149-record benchmark (Section 5), comparing the zero-preview MPC configuration against the $0.5" s"$--$2.0" s"$ supplied-preview configurations (with a $1.40" s"$ zero-forcing prediction tail)—noting that prediction horizon, forcing continuation, and Dev-selected tuning change jointly with preview across configurations rather than as an isolated preview-only ablation—the $0.5" s"$--$2.0" s"$ supplied-preview configurations incur no stroke violations on the held-out Test records at $D = 0.30, 0.40" m"$ (versus 1 failure at $D = 0.30" m"$ for zero-preview MPC) and lower held-out active peak accelerations (normalized by isolated mass, in $"m/s"^2$) from $1.91" m/s"^2$ median at $tau_p = 0$ down to $0.74" m/s"^2$ at $tau_p = 0.5" s"$ and $0.37" m/s"^2$ at $tau_p = 2.0" s"$ ($D = 0.30" m"$).
+ *Open directions.* Extending the exact continuum analysis to noisy or uncertain preview (bounded prediction errors on $[t, t + tau_p]$), multi-degree-of-freedom superstructures with acceleration limits, ablations of short-preview receding-horizon formulations, and closed-loop actuator dynamics with physical input delay (closing the gap between lower and upper bounds in Remark 4.2) are natural directions for future work.

// =============================================================================
// Appendix A: Complete Proofs and Verification Architecture
// =============================================================================
= Appendix A. Complete Proofs and Verification Artifacts

== A.1 Proof of Lemmas 2.1 and 2.2

*Proof of Lemma 2.1.* Since $A, B in L^1 (0, T)$, the transition matrix $Phi(t, s)$ is continuous on $[0, T]^2$ with $M_Phi := sup_(t, s) |Phi(t, s)| < infinity$. Fix $R > 0$ and let $(u_alpha)$ be any net in the norm-bounded ball $B_R := { u in L^infinity (0, T; RR^m) : norm(u)_infinity <= R }$ converging weakly-$*$ to $u in B_R$. For every $t in [0, T]$, the kernel $s |-> bold(1)_([0, t]) (s) Phi(t, s) B(s)$ belongs to $L^1 (0, T; RR^(n times m))$, so $(cal(L) u_alpha)(t) -> (cal(L) u)(t)$ pointwise. Moreover, for $0 <= t_1 < t_2 <= T$,
$
  |(cal(L) u_alpha)(t_2) - (cal(L) u_alpha)(t_1)| <= R integral_(t_1)^(t_2) |Phi(t_2, s) B(s)| dif s + R integral_0^(t_1) |Phi(t_2, s) - Phi(t_1, s)| dot |B(s)| dif s,
$
which vanishes uniformly in $alpha$ as $t_2 - t_1 -> 0$ by absolute continuity of the Lebesgue integral and uniform continuity of $Phi$. Hence ${ cal(L) u_alpha }$ is uniformly bounded and equicontinuous; by Arzelà--Ascoli, $(cal(L) u_alpha)$ converges to $cal(L) u$ in the uniform norm of $C([0, T]; RR^n)$. Because $B_R$ is weak-$*$ compact by Banach--Alaoglu, $cal(L)(B_R)$ is norm-compact in $C([0, T]; RR^n)$, proving that $cal(L)$ is norm-compact and weak-$*$ to norm continuous on every norm-bounded ball. For fixed $w$, if $J^*(w; D) < infinity$, choose a minimizing sequence $(u_k)$ with $norm(u_k)_infinity <= J^*(w; D) + 1/k <= J^*(w; D) + 1 =: R$. Because the predual $L^1 (0, T; RR^m)$ is separable, the weak-$*$ topology on $B_R$ is compact and metrizable, so a subsequence $(u_(k_j))$ converges weakly-$*$ to some $u^* in B_R$ with $norm(u^*)_infinity <= J^*(w; D)$; bounded-ball weak-$*$ to norm continuity yields $z(dot; u_(k_j), w) -> z(dot; u^*, w)$ uniformly on $[0, T]$, preserving the closed state constraints (2.3) and proving attainment. #h(1fr) #qed-mark

*Proof of Lemma 2.2.* By definition (2.7), $pi in Pi(cal(W), tau_p)$ if and only if for every pair $w, tilde(w) in cal(W)$, every $t in [0, T]$ with $w = tilde(w)$ a.e. on $[0, alpha(t, tau_p)]$, and every test function $phi in L^1 (0, t; RR^m)$, the continuous weak-$*$ linear functional $pi |-> integral_0^t chevron.l phi(s), pi(w)(s) - pi(tilde(w))(s) chevron.r dif s$ vanishes. As an intersection of kernels of weak-$*$-continuous linear functionals, $Pi(cal(W), tau_p)$ is weak-$*$ closed. #h(1fr) #qed-mark

== A.2 Proof of Theorem 2.3

By Lemma 2.2, $cal(U)_(F, rho) (eta)$ is a weak-$*$ closed subset of the weak-$*$ compact, norm-bounded product ball $product_(k=1)^K { u_k : norm(u_k)_infinity <= eta rho(w_k) }$, hence weak-$*$ compact, convex, and centrally symmetric ($-u in cal(U)_(F, rho) (eta)$ whenever $u in cal(U)_(F, rho) (eta)$). Applying Lemma 2.1 on each norm-bounded coordinate ball, $cal(A)_F : cal(U)_(F, rho) (eta) -> cal(X)_F$ is weak-$*$ to norm continuous, so $cal(S) := g_F + cal(A)_F (cal(U)_(F, rho) (eta))$ is norm-compact and convex in $cal(X)_F$. Feasibility $cal(F)_rho (F, D, tau_p; eta) != emptyset$ is equivalent to $cal(S) inter cal(K)_F != emptyset$. Since $cal(K)_F$ is closed and convex while $cal(S)$ is compact and convex, the Hahn--Banach strict separation theorem @Rudin1991 @Rockafellar1970 states that $cal(S) inter cal(K)_F = emptyset$ if and only if there exists $Lambda in cal(X)_F^*$ with $inf_(x in cal(S)) chevron.l Lambda, x chevron.r > sup_(y in cal(K)_F) chevron.l Lambda, y chevron.r = sigma_(cal(K)_F) (Lambda)$. By central symmetry of $cal(U)_(F, rho) (eta)$,
$
  inf_(u in cal(U)_(F, rho) (eta)) chevron.l cal(A)_F^* Lambda, u chevron.r = -sup_(u in cal(U)_(F, rho) (eta)) chevron.l cal(A)_F^* Lambda, u chevron.r,
$
so $inf_(x in cal(S)) chevron.l Lambda, x chevron.r = chevron.l Lambda, g_F chevron.r - sup_(u in cal(U)_(F, rho) (eta)) chevron.l cal(A)_F^* Lambda, u chevron.r$. Thus $cal(F)_rho (F, D, tau_p; eta) = emptyset$ if and only if there exists $Lambda in cal(X)_F^*$ satisfying (2.11), and equivalently $cal(F)_rho (F, D, tau_p; eta) != emptyset$ if and only if (2.10) holds (by positive homogeneity in $Lambda$, the infimum in (2.10) equals $0$ when feasible and $cal(K)_F != emptyset$, attained at $Lambda = 0$, and $-infinity$ when infeasible). Finally, when $V_rho^* (F, D, tau_p) < infinity$, weak-$*$ compactness of $cal(U)_(F, rho) (eta)$ yields attainment at the critical budget $eta = V_rho^* (F, D, tau_p)$, so $eta < V_rho^* (F, D, tau_p)$ holds if and only if $cal(F)_rho (F, D, tau_p; eta) = emptyset$. #h(1fr) #qed-mark

== A.3 Proof of Theorem 2.4

For each budget $eta >= 0$, set $B_eta := product_(w in cal(W)) { u in L^infinity (0, T; RR^m) : norm(u)_infinity <= eta rho(w) }$, which is compact in the product weak-$*$ topology by Banach--Alaoglu and Tychonoff's theorem. For every finite subset $F subset cal(W)$, define $E_F (eta) := { pi in B_eta : pi|_F in cal(F)_rho (F, D, tau_p; eta) }$. By Lemmas 2.1 and 2.2, each $E_F (eta)$ is closed in $B_eta$. Since $E_(F_1) (eta) inter dots inter E_(F_r) (eta) supset E_(F_1 union dots union F_r) (eta)$, the family ${ E_F (eta) : F subset cal(W) " finite" }$ has the finite intersection property whenever every finite subset is feasible. By compactness of $B_eta$, $inter_(F " finite") E_F (eta) = cal(F)_rho (cal(W), D, tau_p; eta)$ is nonempty, proving (1).

For (2), let $V_"fin" := sup_(F " finite") V_rho^* (F, D, tau_p) <= V_rho^* (cal(W), D, tau_p)$. If $V_"fin" = +infinity$, (2.12) holds trivially. If $V_"fin" < +infinity$, then for every $epsilon > 0$ and every finite $F subset cal(W)$, $cal(F)_rho (F, D, tau_p; V_"fin" + epsilon) != emptyset$ by Theorem 2.3 (in fact, even at $epsilon = 0$ since $cal(F)_rho (F, D, tau_p; V_rho^* (F, D, tau_p)) != emptyset$ by compactness of $cal(U)_(F, rho)$). Applying part (1) at $eta = V_"fin"$ yields $pi^* in cal(F)_rho (cal(W), D, tau_p; V_"fin")$, establishing both (2.12) and exact attainment. #h(1fr) #qed-mark

== A.4 Proof of Theorem 2.5 and Corollary 2.6

*Proof of Theorem 2.5.*
+ *Convexity, monotonicity, and l.s.c. of $J^*$ and $U^*$ in $D > 0$:* Scaling $cal(D)(D) = D cal(D)_1$ with $0 in cal(D)_1$ implies $cal(D)(D_1) subset cal(D)(D_2)$ for $0 < D_1 <= D_2$, so $J^*$ and $U^*$ are nonincreasing. If $pi_i in Pi_"feas" (cal(W), D_i, tau_p)$ ($i = 1, 2$) and $lambda in [0, 1]$, then $lambda pi_1 + (1 - lambda) pi_2 in Pi(cal(W), tau_p)$ satisfies $C z(t) in lambda D_1 cal(D)_1 + (1 - lambda) D_2 cal(D)_1 = (lambda D_1 + (1 - lambda) D_2) cal(D)_1$ by convexity of $cal(D)_1$ (and similarly for $cal(Z)_T$), proving convexity of $U^*$ and $J^*$ on $(0, infinity)$. To prove lower semicontinuity on $(0, infinity)$, let $D_k -> D > 0$ with $U^*(cal(W), D_k, tau_p) <= M < infinity$; by Theorem 2.4 there exist $pi_k in cal(F)_1 (cal(W), D_k, tau_p; M) subset B_M$. By Tychonoff compactness of $B_M$, the sequence $(pi_k)$ has a cluster point $pi in B_M$ in the product weak-$*$ topology (equivalently, a convergent subnet $pi_(k_alpha) -> pi$). By Lemma 2.2, $pi in Pi(cal(W), tau_p)$, and for each fixed $w in cal(W)$, Lemma 2.1 yields $C z(t; pi_(k_alpha)(w), w) -> C z(t; pi(w), w)$ uniformly on $[0, T]$. Since $D_(k_alpha) -> D > 0$ and $cal(D)_1$ is closed, $D_(k_alpha)^(-1) C z(t; pi_(k_alpha)(w), w) in cal(D)_1$ passes to $D^(-1) C z(t; pi(w), w) in cal(D)_1$ (similarly for $cal(Z)_1$). Hence $pi in cal(F)_1 (cal(W), D, tau_p; M)$, proving $U^*(cal(W), D, tau_p) <= M$ and relative closedness of every sublevel set in $(0, infinity)$. Every convex l.s.c. nonincreasing function on $(0, infinity)$ is continuous on the interior of its effective domain and right-continuous at its left endpoint @Rockafellar1970.
+ *Monotonicity and full preview ($tau_p = T$):* Larger $tau_p$ gives a larger $alpha(t, tau_p)$ and therefore a weaker constraint (2.7), so $Pi(cal(W), tau_(p, 1)) subset Pi(cal(W), tau_(p, 2))$ for $tau_(p, 1) <= tau_(p, 2)$, yielding monotonicity. At $tau_p = T$, $alpha(t, T) = T$ for all $t$, so (2.7) imposes no coupling between distinct disturbances (only identical a.e. disturbances share controls). If $S := sup_(w in cal(W)) J^*(w; D) = +infinity$, then $U^*(cal(W), D, T) >= sup_w J^*(w; D) = +infinity = S$; if $S < +infinity$, assigning to each equivalence class of $w$ an optimal oracle control $u_w^*$ from Lemma 2.1 gives $U^*(cal(W), D, T) = S$ (and $gamma^*(cal(W), D, T) = 1$ when $J^*(w; D) in (0, infinity)$ on $cal(W)$).
+ *Right-continuity in $tau_p$:* Fix $D > 0$ and $tau_p in (-T, T)$, and let $h_k arrow.b 0^+$ with $tau_p + h_k <= T$. Set $V_+ := lim_(k -> infinity) V_rho^* (cal(W), D, tau_p + h_k) <= V_rho^* (cal(W), D, tau_p)$. If $V_+ = +infinity$, equality holds trivially. Otherwise, for each $k$ choose $pi_k in cal(F)_rho (cal(W), D, tau_p + h_k; V_+ + 1/k) subset B_(V_+ + 1)$. Because $B_(V_+ + 1)$ is compact in the product weak-$*$ topology (even for uncountable $cal(W)$), the tails ${ pi_j : j >= m }$ ($m >= 1$) have a common cluster point $pi in B_(V_+ + 1)$, which by closedness of $B_(V_+ + 1/m)$ satisfies $pi in B_(V_+)$ and is feasible for (2.3) on every $w in cal(W)$ by Lemma 2.1. To check $pi in Pi(cal(W), tau_p)$, let $w = tilde(w)$ a.e. on $[0, alpha(t, tau_p)]$ for some $t in (0, T]$. For any $epsilon in (0, t)$, choose $m$ large enough that $h_m <= epsilon$; then for every $j >= m$, $alpha(t - epsilon, tau_p + h_j) = min(T, max(0, t - epsilon + tau_p + h_j)) <= alpha(t, tau_p)$, so $pi_j (w) = pi_j (tilde(w))$ a.e. on $[0, t - epsilon]$. Passing to the cluster point $pi$ preserves equality a.e. on $[0, t - epsilon]$ for every $epsilon > 0$, hence a.e. on $[0, t]$. Thus $pi in cal(F)_rho (cal(W), D, tau_p; V_+)$, proving $V_rho^* (cal(W), D, tau_p) <= V_+$. #h(1fr) #qed-mark

*Proof of Corollary 2.6.* Because $F = {w_1, dots, w_K}$ is finite, there are only finitely many unordered pairs ${w_i, w_j}$, each having a single maximal shared-prefix time; hence $[0, T]$ decomposes (up to finitely many endpoints) into finitely many open subintervals $I_1, dots, I_M$ on each of which the equivalence partition $cal(G)(s) equiv cal(G)_m$ is constant. Consider first any policy $pi in Pi_"feas" (cal(W), D, tau_p)$ with finite effort $eta := sup_(w in cal(W)) norm(pi(w))_infinity < infinity$ (for part (1), setting $rho equiv 1$ on $F$), or with finite competitive ratio $eta := sup_(w in cal(W)) norm(pi(w))_infinity / J^*(w; D) < infinity$ (for part (2), where $J^*(w_k; D) in (0, infinity)$ is assumed on $F$; if no such policy exists, the minimax value is $+infinity$ and the bound holds trivially). Restricting $pi$ to $F$ yields $u = (u_1, dots, u_K) := (pi(w_1), dots, pi(w_K)) in cal(F)_rho (F, D, tau_p; eta) subset cal(U)_(F, rho) (eta)$, with $rho(w_k) equiv 1$ in part (1) and $rho(w_k) = J^*(w_k; D) in (0, infinity)$ on $F$ in part (2). Since $|x_k (t)| = |x_"free" (t; w_k) + (C cal(L) u_k)(t)| <= D$, integrating against $mu_k$ yields $integral_0^T x_k (t) dif mu_k (t) <= D norm(mu_k)_"TV"$ and Fubini's theorem gives
$
  Phi(mu; D) = sum_(k=1)^K ( integral_0^T x_"free" (t; w_k) dif mu_k (t) - D norm(mu_k)_"TV" )
  <= -sum_(k=1)^K integral_0^T (C cal(L) u_k)(t) dif mu_k (t)
  = -integral_0^T sum_(k=1)^K psi_k (s) u_k (s) dif s.
$
On each constant-partition subinterval $I_m$, membership $u in Pi(F, tau_p)$ yields for every class $C in cal(G)_m$ a common measurable control $u_C in L^infinity (I_m)$ such that $u_k = u_C$ a.e. on $I_m$ for all $k in C$; additionally, membership $u in cal(U)_(F, rho) (eta)$ enforces $|u_C (s)| <= eta min_(k in C) rho(w_k)$ for a.e. $s in I_m$. Grouping terms over $C in cal(G)_m$ on each $I_m$ and summing over $m$ yields $Phi(mu; D) <= eta integral_0^T sum_(C in cal(G)(s)) (min_(k in C) rho(w_k)) |sum_(k in C) psi_k (s)| dif s$, giving both quotient bounds directly (and the support function in (2.11) is attained by a common measurable sign choice on each $I_m$). Finally, when $Phi(mu; D) > 0$ and $D_U (mu) = 0$, if any feasible policy $pi in Pi_"feas" (cal(W), D, tau_p)$ existed, restricting $pi$ to the finite set $F$ would yield a finite maximum branch norm $eta_F := max_(1 <= k <= K) norm(pi(w_k))_infinity < infinity$, contradicting $0 < Phi(mu; D) <= eta_F D_U (mu) = 0$; hence $Pi_"feas" (cal(W), D, tau_p) = emptyset$ and $U^*(cal(W), D, tau_p) = +infinity$. #h(1fr) #qed-mark

== A.5 Explicit Coexistence Examples for Axis A and Axis B

Consider the unmatched-velocity double integrator $dot(x)_1 = x_2 - w$, $dot(x)_2 = u$ on $[0, 2]$ with $x_1 (0) = x_2 (0) = 0$, stroke limit $|x_1 (t)| <= D = 1$, and zero preview $tau_p = 0$.
+ *Zero-oracle-cost branch (coexistence of Property (B) with Regimes (A1) and (A2)):* Take $cal(W)_a = {w_0, w_"step"}$ with $w_0 (t) = -1$ on $[0, 1]$, $w_0 (t) = +2$ on $(1, 2]$, and $w_"step" (t) equiv -1$ on $[0, 2]$. Under zero control, $x_(1, "free") (t; w_0) = t$ on $[0, 1]$ and $3 - 2 t in [-1, 1]$ on $[1, 2]$, so $J^*(w_0; 1) = 0$. For $w_"step"$, $u equiv -1/2$ yields $x_1 (t) = t - t^2 / 4 in [0, 1]$, while testing $x_1 (2) = 2 + integral_0^2 (2 - s) u(s) dif s <= 1$ forces $J^*(w_"step"; 1) >= 1/2$, hence $S = J^*(w_"step"; 1) = 1/2$. Subtracting $x_1 (2; u_"step", w_"step") <= 1$ and $x_1 (2; u_0, w_0) >= -1$ cancels the shared prefix $[0, 1]$ and yields $3 - 2 <= integral_1^2 (2 - s)(u_0 (s) - u_"step" (s)) dif s <= U$, so $U^*(cal(W)_a, 1, 0) >= 1$. Conversely, the causal policy $u equiv -1/2$ on $[0, 1]$, followed by $u_"step" equiv -1/2$ ($x_1 in [3/4, 1]$) and $u_0 equiv +3/2$ ($x_1$ strictly decreasing from $3/4$ to $-1$), achieves $U^*(cal(W)_a, 1, 0) <= 3/2$. Thus $S = 1/2 < 1 <= U^* <= 3/2 < infinity$, yet any policy with $gamma < infinity$ must satisfy $u = 0$ a.e. on $[0, 1]$ (since $J^*(w_0; 1) = 0$), arriving at $(x_1, x_2)(1) = (1, 0)$ and giving $x_1 (1 + epsilon; u_"step", w_"step") >= 1 + epsilon - (1/2) norm(u_"step")_infinity epsilon^2 > 1$ for small $epsilon > 0$; hence $gamma^*(cal(W)_a, 1, 0) = +infinity$. Taking $U_"max" = 1/2$ (or any $U_"max" in [1/2, 1)$) realizes Property (B) and Regime (A2) simultaneously; $U_"max" >= 3/2$ realizes Property (B) with Regime (A1).
+ *Strictly positive oracle cost on every branch with $inf_w J^*(w) = 0$:* On the same plant, let $cal(W)_b = {w_"step"} union {w_epsilon : epsilon in (0, 1)}$ where $w_epsilon (t) = -1$ on $[0, 1]$ and $-epsilon$ on $(1, 2]$. Since $x_(1, "free") (2; w_epsilon) = 1 + epsilon > 1$, every branch satisfies $0 < J^*(w_epsilon; 1) <= epsilon$ (via $u_epsilon = -epsilon bold(1)_([0, 1])$), while $u = -1$ on $[0, 1]$ followed by $0$ (for $w_"step"$) or $1 - epsilon$ (for $w_epsilon$) certifies $U^*(cal(W)_b, 1, 0) <= 1 < infinity$. Yet any finite $gamma$ requires $norm(pi(w_"step"))_(L^infinity (0, 1)) = norm(pi(w_epsilon))_(L^infinity (0, 1)) <= gamma epsilon$ for all $epsilon > 0$, forcing $pi(w_"step") = 0$ a.e. on $[0, 1]$ and $gamma^*(cal(W)_b, 1, 0) = +infinity$.

== A.6 Complete Proof of Theorems 4.2 and 4.3 (Delay Blowup and Continuum Amplification)

Let $g(tau) := e^(-zeta omega_0 tau) (cos(omega_d tau) + (zeta / sqrt(1 - zeta^2)) sin(omega_d tau))$ (or $g(tau) equiv 1$ when $omega_0 = 0$) and $h(tau) := omega_d^(-1) e^(-zeta omega_0 tau) sin(omega_d tau)$ (or $h(tau) = tau$ when $omega_0 = 0$) be the fundamental solutions of (2.4) satisfying $g(0) = 1, g'(0) = 0$ and $h(0) = 0, h'(0) = 1$. On any interval $[t_0, t_0 + epsilon]$ with $epsilon > 0$ and $h(tau) > 0$ on $(0, epsilon]$, standard bounds on $g'' = -omega_0^2 h'$ and $h'' = -2 zeta omega_0 h' - omega_0^2 h$ give
#num-eq("A.1")[$
  |g(epsilon) - 1| <= C_g epsilon^2, wide |h(epsilon) - epsilon| <= C_h epsilon^2, wide integral_0^epsilon h(tau) dif tau <= 1 / 2 epsilon^2,
$]
with $C_g = omega_0^2 / (2 sqrt(1 - zeta^2))$, $C_h = (2 zeta omega_0 + omega_0^2 / omega_d) / (2 sqrt(1 - zeta^2))$ (and $C_g = C_h = 0$ when $omega_0 = 0$). Write $M_f := max(A_1, A_2) = norm(f_r)_infinity$.

*Proof of Theorem 4.2.*
+ *Infeasibility for $D <= D_*$:* By (4.5), any $(-tau_d)$-nonanticipative policy obeys $x_(t_2) (t_d) - x_(t_1) (t_d) = 2 D_*$ and $dot(x)_(t_2) (t_d) - dot(x)_(t_1) (t_d) = v > 0$. If $D < D_*$, then $max(|x_(t_1) (t_d)|, |x_(t_2) (t_d)|) >= D_* > D$ immediately. If $D = D_*$, feasibility at $t_d$ forces $x_(t_2) (t_d) = +D_*$ and $x_(t_1) (t_d) = -D_*$; because $dot(x)_(t_2) (t_d) - dot(x)_(t_1) (t_d) = v > 0$, either $dot(x)_(t_2) (t_d) > 0$ (so $x_(t_2) (t_d + epsilon) > D_*$ for small $epsilon > 0$) or $dot(x)_(t_1) (t_d) < 0$ (so $x_(t_1) (t_d + epsilon) < -D_*$ for small $epsilon > 0$). Hence $Pi_"feas" (cal(W)_"usr"^((2)), D, -tau_d) = emptyset$ and $U_2^*(D, -tau_d) = +infinity$ for all $D <= D_*$.
+ *Lower bounds for $D = D_* + delta$ ($delta > 0$):* Let $pi in Pi_"feas" (cal(W)_"usr"^((2)), D, -tau_d)$ have branch controls $u_- := pi(w_(t_1))$ and $u_+ := pi(w_(t_2))$ with $b_- := norm(u_-)_infinity$ and $b_+ := norm(u_+)_infinity$. Propagate the *difference trajectory* $y(t) := x_(t_2) (t) - x_(t_1) (t)$ from $t_d$ to $t_d + epsilon$ using the common test time $epsilon := (4 delta) / v$ (which satisfies $t_d + epsilon < T$ and $h > 0$ on $(0, epsilon]$ for all sufficiently small $delta > 0$, since $t_d < t_2 < T$). By (4.5), $y(t_d) = 2 D_*$ and $dot(y)(t_d) = v$, while feasibility $|x_(t_k) (t_d + epsilon)| <= D = D_* + delta$ forces $y(t_d + epsilon) <= 2 D_* + 2 delta$. Because $dot.double(y) + 2 zeta omega_0 dot(y) + omega_0^2 y = (u_+ - u_-) + (f_(t_2) - f_(t_1))$ with $|u_+ - u_-| <= b_+ + b_-$ and $|f_(t_2) - f_(t_1)| <= 2 M_f$, variation of constants from $t_d$ gives
  $
    2 D_* g(epsilon) + v h(epsilon) - (b_+ + b_- + 2 M_f) integral_0^epsilon h(tau) dif tau <= y(t_d + epsilon) <= 2 D_* + 2 delta.
  $
  Applying (A.1) yields
  $
    v epsilon - 2 delta <= 1 / 2 (b_+ + b_- + 2 M_f + 4 C_g D_* + 2 C_h v) epsilon^2 = 1 / 2 (b_+ + b_- + C_0) epsilon^2,
  $
  where $C_0 := 2 M_f + 4 C_g D_* + 2 C_h v$ is independent of $delta$. Substituting $epsilon = (4 delta) / v$ gives $v epsilon - 2 delta = 2 delta$ and $(1/2) epsilon^2 = (8 delta^2) / v^2$, hence
  #num-eq("A.2")[$
    delta (b_+ + b_-) >= (v^2) / 4 - C_0 delta.
  $]
  For any feasible policy with peak effort $U$, we have $b_+, b_- <= U$, so (A.2) gives $2 delta U >= v^2 / 4 - C_0 delta$; taking the infimum over feasible policies yields $liminf_(delta arrow.b 0^+) delta U_2^*(D_* + delta, -tau_d) >= v^2 / 8$. Similarly, for any feasible policy with competitive ratio $gamma$, we have $b_plus.minus <= gamma J_plus.minus^*(D_* + delta)$, so (A.2) yields $delta gamma (J_-^*(D_* + delta) + J_+^*(D_* + delta)) >= v^2 / 4 - C_0 delta$; taking the infimum over feasible policies and using right-continuity $J_plus.minus^*(D_* + delta) -> J_plus.minus^*(D_*) > 0$ (Theorem 2.5(1)) gives $liminf_(delta arrow.b 0^+) delta gamma_2^*(D_* + delta, -tau_d) >= v^2 / [4 (J_-^*(D_*) + J_+^*(D_*))]$.
+ *Matching upper bounds for $D = D_* + delta$ and feasibility for all $D > D_*$:* Fix weights $rho_-, rho_+ > 0$ ($rho_- = rho_+ = 1$ for $U_2^*$; $rho_plus.minus = J_plus.minus^*(D)$ for $gamma_2^*$, both positive for small $delta > 0$ by right-continuity since $J_plus.minus^*(D_*) > 0$). Define the split weights $alpha_plus.minus := rho_plus.minus / (rho_- + rho_+) in (0, 1)$ ($alpha_+ + alpha_- = 1$), target margins $delta_plus.minus := 2 alpha_plus.minus delta$, target velocities $v_plus.minus := alpha_plus.minus v$, and pre-positioning offset $c := (1 - 2 alpha_+) D = (alpha_- - alpha_+) D in (-D, D)$. Let
  $
    q(t) := integral_(t_1)^t h(t - s) Delta f(s) dif s, quad t in [t_1, t_d],
  $
  be the known open-loop blind displacement difference on $[t_1, t_d]$, which satisfies $q(t_1) = dot(q)(t_1) = 0$, $q(t_d) = 2 D_*$, $dot(q)(t_d) = v$, and $dot(q)(t) = integral_(t_1)^t h'(t - s) Delta f(s) dif s >= 0$ on $[t_1, t_d]$ by (4.2), so $q(t)$ increases monotonically from $0$ to $2 D_*$. Construct the explicit $(-tau_d)$-nonanticipative policy as follows:
  - *Pre-positioning ($t in [0, t_1]$):* Prescribe the common $C^2$ trajectory $x(t) := c S(t / t_1) in [-abs(c), abs(c)] subset (-D, D)$ via feedback linearization $u(t) = -f_(t_1) (t) + c ((S''(t / t_1)) / t_1^2 + 2 zeta omega_0 (S'(t / t_1)) / t_1 + omega_0^2 S(t / t_1))$, arriving at $(x(t_1), dot(x)(t_1)) = (c, 0)$ with $O(1)$ effort independent of $delta$.
  - *Blind interval ($t in (t_1, t_d]$):* Prescribe the two branch trajectories
    $
      x_+ (t) := c + alpha_+ q(t), wide x_- (t) := c - alpha_- q(t).
    $
    Because $x_+ (t) - x_- (t) = (alpha_+ + alpha_-) q(t) = q(t)$ solves the open-loop difference equation $dot.double(q) + 2 zeta omega_0 dot(q) + omega_0^2 q = f_(t_2) - f_(t_1)$ with $x_+ (t_1) = x_- (t_1) = c$ and $dot(x)_+ (t_1) = dot(x)_- (t_1) = 0$, *both* trajectories are generated by the *identical* common $C^2$ control $u_"blind" (t) := dot.double(x)_+ (t) + 2 zeta omega_0 dot(x)_+ (t) + omega_0^2 x_+ (t) - f_(t_2) (t) equiv dot.double(x)_- (t) + 2 zeta omega_0 dot(x)_- (t) + omega_0^2 x_- (t) - f_(t_1) (t)$, whose peak norm is $O(1)$ uniformly as $delta arrow.b 0^+$. Moreover, since $q(t) in [0, 2 D_*]$ is nondecreasing, $x_+ (t) in [c, c + 2 alpha_+ D_*] = [c, D - delta_+] subset (-D, D)$ and $x_- (t) in [c - 2 alpha_- D_*, c] = [-D + delta_-, c] subset (-D, D)$ throughout $[t_1, t_d]$, delivering the exact terminal states $(x_+ (t_d), dot(x)_+ (t_d)) = (D - delta_+, +v_+)$ and $(x_- (t_d), dot(x)_- (t_d)) = (-D + delta_-, -v_-)$ at $t = t_d$.
  - *Post-identification braking and hold ($t in (t_d, T]$):* For every $t > t_d$, the branches are distinguished, and for small $delta > 0$ we have $t_"stop" := t_d + 2 delta_plus.minus \/ v_plus.minus = t_d + 4 delta \/ v < T$. Each branch applies constant feedback-linearized deceleration $a_plus.minus := v_plus.minus^2 \/ (2 delta_plus.minus) = alpha_plus.minus v^2 \/ (4 delta) = rho_plus.minus v^2 \/ [4 delta (rho_- + rho_+)]$ on $(t_d, t_"stop"]$ to reach $(plus.minus D, 0)$ monotonically, then holds $(plus.minus D, 0)$ through $T$ with $O(1)$ effort.

  Peak branch effort is $a_plus.minus + O(1)$, so $norm(u_plus.minus)_infinity / rho_plus.minus <= v^2 / [4 delta (rho_- + rho_+)] + O(1)$, matching the lower bounds in (4.6) and (4.7) identically as $delta arrow.b 0^+$. Finally, since $D |-> U_2^*(D, -tau_d)$ is nonincreasing (Theorem 2.5(2)), feasibility for arbitrarily small $delta > 0$ implies $U_2^*(D, -tau_d) < infinity$ for every $D > D_*$. #h(1fr) #qed-mark

*Sharper finite-margin blind-history lower bounds (used in Section 4.4 and Suite 4).* Because $u_+ = u_-$ a.e. on $[0, t_d]$ and $f_(t_2) equiv f_(t_1)$ on $[0, t_1]$, expanding the difference trajectory at any test instant $s = t_d + epsilon in (t_d, T]$ ($epsilon > 0$) gives
$
  x_+ (t_d + epsilon) - x_- (t_d + epsilon) = integral_(t_1)^(t_d) h(t_d + epsilon - tau) Delta f(tau) dif tau + integral_(t_d)^(t_d + epsilon) h(t_d + epsilon - tau) (f_(t_2) (tau) - f_(t_1) (tau)) dif tau + integral_(t_d)^(t_d + epsilon) h(t_d + epsilon - tau) (u_+ (tau) - u_- (tau)) dif tau,
$
where the sum of the first two integrals equals the exact free-response difference $F_(t_2)(s) - F_(t_1)(s)$. Combining with $x_+ (s) - x_- (s) <= 2 D$ yields two sharp finite-margin bounds:
+ *Pure inertia ($omega_0 = 0$, $h(tau) = tau$, Curves A and B):* Since $integral_0^(s - t_d) h(tau) dif tau = (1/2)(s - t_d)^2$ is exact, testing at any $s in (t_d, T]$ (Corollary 2.6 with $mu_(t_2) = +delta_s$, $mu_(t_1) = -delta_s$) gives the exact one-point bound
  #num-eq("A.3")[$
    (b_+ + b_-) / 2 >= L(s) := (F_(t_2)(s) - F_(t_1)(s) - 2 D) / ((s - t_d)^2).
  $]
  Whenever $t_d + epsilon <= T$ for the canonical test time $s = t_d + epsilon$ with $epsilon = (4 delta) / v$ (where the first integral equals $2 D_* + v epsilon$ identically), (A.3) yields the retained-forcing canonical witness
  #num-eq("A.4")[$
    (b_+ + b_-) / 2 >= L_"can" := L(t_d + epsilon) = (v^2) / (8 delta) + 1 / epsilon^2 integral_0^epsilon (epsilon - sigma) [f_(t_2)(t_d + sigma) - f_(t_1)(t_d + sigma)] dif sigma, wide epsilon = (4 delta) / v.
  $]
  Unconditionally from (A.3), any finite candidate set $cal(S) subset (t_d, T]$ satisfies $(b_+ + b_-) / 2 >= max_(s in cal(S)) L(s)$. Taking the further maximum with the fallback $v^2 / (8 delta)$—i.e., $max(v^2 / (8 delta), max_(s in cal(S)) L(s))$—is valid whenever $delta > 0$ satisfies both $t_d + (4 delta) / v <= T$ and nonnegativity of the retained weighted forcing integral in (A.4) (so $L_"can" >= v^2 / (8 delta)$; without these hypotheses, $v^2 / (8 delta)$ is not a valid unrestricted finite-margin bound). All 12 tested Curve A and Curve B rows ($D / D_* <= 2$) satisfy both conditions: $t_d + (4 delta) / v <= 0.55 + 69/910 < 0.625825" s"$ on Curve A and $t_d + (4 delta) / v <= 5/7 < 0.714286" s"$ on Curve B, both strictly before $t_2 = 1.2" s" < T = 3.2" s"$ with $f_(t_2) - f_(t_1) >= 0$ throughout $[t_d, t_2]$. On Curve B ($t_d = 0.60" s" = t_1 + d_r$), $f_(t_2)(t_d + sigma) - f_(t_1)(t_d + sigma) equiv A_1 + A_2 = 5/2$ on $[0, epsilon]$ for all tested margins $D / D_* <= 2$, adding $5/4$ to $v^2 / (8 delta)$ identically (yielding $L_"can" = 75/32 = 2.34375$ at $D / D_* = 2$, $195/16 = 12.1875$ at $1.100$, $895/16 = 55.9375$ at $1.020$, and $220$ exactly at $1.005$). On Curve A ($t_d = 0.55" s"$), $L_"can"$ gives $approx 43.504859$ at $1.020$ and $approx 170.645256$ at $1.005$ (while optimizing $s > t_d + epsilon$ at $D / D_* = 2$ gives $approx 2.057789$ vs. $L_"can" approx 2.057453$). Because `code/certify_exact_osc_and_delay.py` computed archived pure-inertia endpoints $U_2^("LB", "arch")$ (`U_LB_ct`) on a uniform 15,000-point grid over $[t_d + 10^(-5), 3.2]$ (step $approx 1.73$--$1.77 times 10^(-4)" s"$, floored by $v^2 / (8 delta)$, valid on all 12 tested margins) and fed $U_2^("LB", "arch")$ into $gamma_2^("LB", "arch") = max(1, 2 U_2^("LB", "arch") / (J_-^"UB" + J_+^"UB"))$, the four narrow-margin archived values ($43.389567, 170.166979$ on Curve A; $55.930420, 218.750000$ [exported downward by 1 binary64 ULP as `218.74999999999997`] on Curve B) and printed Table 4.1 endpoints ($43.3895, 170.1669, 55.9304, 218.7499$) are strictly valid conservative weaker lower bounds verified one-sided ($U_2^("LB", "print") <= U_2^("LB", "arch") <= L_"avg"^"S4"$) at zero tolerance in Suite 4 against an adaptive $10^(-5)" s"$ rational candidate grid (`s_cands` over $[t_d + max(10^(-5), 0.25 epsilon), min(T, t_d + 2.5 epsilon + 0.002)]$ with stride $max(10^(-5), epsilon / 250)$ plus $plus.minus 50 times 10^(-5)" s"$ local refinement, yielding $L_"avg"^"S4" = 43.504639, 170.644351, 55.937308, 219.998626$).
+ *Damped oscillator ($omega_0 > 0$, Curve C):* When $epsilon := (4 delta) / v$ satisfies $t_d + epsilon <= t_2$ and $epsilon <= pi / omega_d$ (verified across all 6 Curve C margins in Suite 4), $h >= 0$ and $f_(t_2) equiv A_1 >= f_(t_1)$ on $[t_d, t_d + epsilon]$, so the second integral is nonnegative. On $[t_1, t_d]$, Taylor's theorem gives $h(t_d + epsilon - tau) = h(t_d - tau) + epsilon h'(t_d - tau) + (1/2) epsilon^2 h''(xi_tau)$ with $|h''(s)| <= (1 + 2 zeta) omega_0 / sqrt(1 - zeta^2)$, yielding $integral_(t_1)^(t_d) h(t_d + epsilon - tau) Delta f(tau) dif tau >= 2 D_* + v epsilon - C_"osc" epsilon^2$ where $C_"osc" := ((1 + 2 zeta) omega_0) / (2 sqrt(1 - zeta^2)) integral_(t_1)^(t_d) Delta f(tau) dif tau$. Since $h(s) <= s$ gives $integral_0^epsilon h(s) dif s <= (1/2) epsilon^2$, discarding the nonnegative second integral yields
  #num-eq("A.5")[$
    (b_+ + b_-) / 2 >= L_"avg" := (v^2) / (8 delta) - C_"osc",
  $]
  verifying Curve C's archived $U_2^("LB", "arch") <= L_"avg"$ one-sided and oracle-independently for all 5 margins $D / D_* <= 1.3$ and supplying $L_"avg"$ to $gamma_2^"LB" := max(1, 2 L_"avg" / (J_-^"UB" + J_+^"UB"))$ across all 6 Curve C margins (at $D / D_* = 2.0$, $L_"avg" approx 2.2584$ gives $gamma_2^"LB" = 1$ in the ratio column, while the archived dominant single-branch oracle lower bound $J_-^"LB" =$ `J0_LB_ct` $approx 3.40449$ supersedes $L_"avg"$ in the peak-effort column only and is never substituted into the ratio formula).

*Supplement to Proof of Theorem 4.3 (variation-of-constants estimate and uniform oracle convergence).* In Step 1 of Theorem 4.3, from (4.13) at $s_* in (a, b)$ we have $x_(r_*) (s_*) <= -D + 2 delta$ and $dot(x)_(r_*) (s_*) <= -v + (2 delta) / (b - a) =: -tilde(v)$, where $tilde(v) := v - (2 delta) / (b - a) > 0$ (and hence $-tilde(v) < 0$) for small $delta$. Applying variation of constants on $[s_*, s_* + epsilon]$ with $epsilon := (4 delta) / tilde(v)$ (satisfying $s_* + epsilon < T$ for small $delta$ since $s_* < t_2 < T$) and using (A.1) together with $x_(r_*) (s_* + epsilon) >= -D$ gives
$
  tilde(v) (epsilon - C_h epsilon^2) <= 2 delta + C_g D epsilon^2 + 1 / 2 (b_(r_*) + M_f) epsilon^2.
$
Substituting $epsilon = (4 delta) / tilde(v)$ yields $(b_(r_*) + M_f + 2 C_g D + 2 C_h tilde(v)) >= tilde(v)^2 / (4 delta)$, so $liminf_(delta arrow.b 0^+) delta b_(r_*) >= v^2 / 4$. For the competitive-ratio sandwich (4.10), note that for any $r, r' in [t_1, t_2]$ and any oracle-optimal control $u_r^*$ of $w_r$, the matched-shift control $u_(r') := u_r^* + (w_(r') - w_r)$ produces the identical trajectory $x(dot; u_(r'), w_(r')) equiv x(dot; u_r^*, w_r)$ and therefore satisfies $J^*(w_(r'); D) <= norm(u_(r'))_infinity <= J^*(w_r; D) + norm(f_r - f_(r'))_infinity$. Swapping $r, r'$ yields $|J^*(w_r; D) - J^*(w_(r'); D)| <= norm(f_r - f_(r'))_infinity$, which vanishes continuously as $r' -> r$ since $f_r$ is continuous on $[0, T] times [t_1, t_2]$. Thus $r |-> J^*(w_r; D)$ is continuous on the compact interval $[t_1, t_2]$, and since $D |-> J^*(w_r; D)$ increases monotonically to $J^*(w_r; D_*)$ as $delta arrow.b 0^+$ (Theorem 2.5(1)), Dini's theorem guarantees uniform convergence $sup_(r in [t_1, t_2]) |J^*(w_r; D_* + delta) - J^*(w_r; D_*)| -> 0$, completing (4.10). #h(1fr) #qed-mark

== A.7 Pure-Inertia Exact Rational Derivations, Algebraic Floor, and 3-Branch Proof

*Exact rational constants and PGV derivation.* For the canonical pure-inertia parameters $(t_1, t_2, A_1, A_2, d_r, d_(h, "min"), d_e, T) = (0.4, 1.2, 1.0, 1.5, 0.2, 0.3, 0.2, 3.2)$, integrating $S(xi) = 10 xi^3 - 15 xi^4 + 6 xi^5$ yields $S_1 (xi) := integral_0^xi S = (5/2) xi^4 - 3 xi^5 + xi^6$ ($S_1 (1) = 1/2$) and $S_2 (xi) := integral_0^xi S_1 = (1/2) xi^5 - (1/2) xi^6 + (1/7) xi^7$ ($S_2 (1) = 1/7$). Summing the five polynomial segments of (3.2) in exact rational arithmetic gives:
- For $w_(0.4)$ ($d_h (0.4) = 59/90$, pulse ends at $b_5 (0.4) = 131/90$): for all $t >= 131/90$, $F_(0.4) (t) = c_0 + c_v t$ with $c_0 = 82237 / 75600$ and $c_v = -59 / 60$.
- For $w_(1.2)$ ($d_h (1.2) = 3/10$, negative plateau $[1.4, 1.7]$, pulse ends at $b_5 (1.2) = 1.90$): on $[1.4, 1.7]$, $F_(1.2) (t) = f_a + v_a t - (3/4) t^2$ with $f_a = -366 / 175$ and $v_a = 61 / 20$; at $t = 1.90$, $F_(1.2) (1.90) = 2813 / 2800$ and $V_(1.2) (1.90) = 7 / 20$.
- *Continuum PGV:* Here $V_r (t) = integral_0^t f_r (s) dif s$ is the free isolator velocity, while ground velocity is $integral_0^t w_r (s) dif s = -V_r (t)$, so $"PGV"(w_r) = max_(t in [0, T]) |V_r (t)|$. Because $f_r (t)$ changes sign exactly once, at $t_0 (r) = r + d_r xi_0$ where $xi_0 approx 0.44625410$ is the unique root in $(0, 1)$ of $S(xi_0) = A_1 / (A_1 + A_2) = 2/5$, $V_r (t)$ rises on $[0, t_0 (r)]$ to $V_r (t_0 (r)) = r + c_"pos"$ ($c_"pos" = -0.2 + 0.2 (xi_0 - 2.5 S_1 (xi_0)) approx -0.13772404$) and then falls to $V_r (T) = (5/3) r - 33/20$ (so terminal ground velocity is $-V_r (T) = 33/20 - (5/3) r$). Thus $"PGV"(w_r) = max(r + c_"pos", |5 r / 3 - 33/20|)$, which achieves its minimum at $r_"bal" = (3/8)(33/20 - c_"pos") approx 0.67039652" s"$ ($"PGV"_"min" approx 0.53267247" m/s"$) and its maximum at $r = 1.2" s"$ ($"PGV"_"max" approx 1.06227596" m/s"$; enclosed rigorously via 60-step exact rational bisection of $S(xi) = 2/5$ in Suite 1).

*Four-line purely algebraic proof of the continuum oracle floor (Theorem 3.2(1)).* Split $[0.4, 1.2]$ at $r = 3/4 = 0.75$:
- For all $r in [0.4, 0.75]$: since $b_5 (r) = (5/9) r + 37/30 <= 1.90 < 3.2$, every segment of $f_r$ lies inside $[0, 3.2]$ with affine-in-$r$ knot endpoints ($r$, $r + d_r$, $b_4 (r)$, $b_5 (r)$) and constant ramp durations ($t_1, d_r, d_e$); integrating $(3.2 - s) f_r (s)$ over each segment yields constant-plus-linear terms on the fixed-width ramps (whose integrands depend on $r$ only through the linear shift in $3.2 - s$) and quadratic-in-$r$ integrals over the two constant-amplitude plateaus $[t_1, r]$ and $[r + d_r, b_4 (r)]$. Thus $r |-> F_r (3.2)$ is an exact polynomial of degree at most $2$ on $[0.4, 1.2]$, and exact piecewise integration gives $F_r (3.2) = -36179 / 8400 + (217 / 36) r - (55 / 54) r^2$, whose derivative $(dif F_r (3.2)) / (dif r) = 217 / 36 - (55 / 27) r >= 9 / 2 > 0$ on $[0.4, 0.75]$. Hence $F_r (3.2) <= F_(0.75) (3.2) = -2011 / 5600 approx -0.35910714 < -0.35176933 = -m_"free"$.
- For all $r in [0.75, 1.2]$: the trailing recovery begins at $b_4 (r) = (5/9) r + 31/30 >= b_4 (0.75) = 29 / 20 = 1.45 > 1.28$, so on $[0, 1.28]$ the waveform $f_r (s)$ never reaches its trailing ramp and shifts its downward transition $A_1 -> -A_2$ monotonically right with $r$. Hence $f_r (s)$ is pointwise nondecreasing in $r$ on $[0, 1.28]$, and since $1.28 - s >= 0$, $F_r (1.28) >= F_(0.75) (1.28) = 98881 / 280000 approx 0.35314643 > 0.35176933 = m_"free"$.
Therefore $min_(r in [0.4, 1.2]) max_(t in [0, 3.2]) |F_r (t)| >= 98881 / 280000 > m_"free"$. For any control $u$ with $|F_r (t) + q(t)| <= D$ ($q(t) := integral_0^t (t - s) u(s) dif s$), the one-time test $|q(t)| <= norm(u)_infinity t^2 / 2 <= norm(u)_infinity T^2 / 2 = 5.12 norm(u)_infinity$ immediately proves $J^*(w_r; D) >= (m_"free" - D) / 5.12$ for all $r in [0.4, 1.2]$ and $D < m_"free"$.

*Explicit pure-inertia oracle, causal policies, one-sided contact analysis, global patching, and saturation (Lemma 3.1 and Theorem 3.2(2)).*
- *Oracle for $w_(0.4)$:* Apply $u_-^"or" (t) = +J_-^*(D)$ on $[0, t_-^*(D))$ and $0$ on $[t_-^*(D), 3.2]$; then $x_-^"or" (t_-^*) = -D$ and $dot(x)_-^"or" (t_-^*) = 0$, staying identically at $-D$ for $t >= t_-^*$ since $f_(0.4) equiv 0$ beyond $131/90 < t_-^*$ (so the contact set of this exhibited oracle is $[t_-^*(D), 3.2]$, while any sufficiently small inward command on $(t_-^*(D), 3.2]$ preserves optimal peak effort).
- *Oracle for $w_(1.2)$:* Apply $u_+^"or" (t) = -J_+^*(D)$ on $[0, t_+^*(D))$, $+J_+^*(D)$ on $[t_+^*(D), t_"ret"^"or")$, and $0$ on $[t_"ret"^"or", 3.2]$, where the post-pulse velocity at $t = 1.90" s"$ (when $f_(1.2)$ terminates) is $v_1^"or" (1.90) := V_(1.2) (1.90) + J_+^*(D)(1.90 - 2 t_+^*(D)) < 0$, and $t_"ret"^"or" := 1.90 - (v_1^"or" (1.90)) / (J_+^*(D)) in (1.90, 2.41)" s"$ stops the isolator smoothly before $T = 3.2" s"$.
- *Both-wall causal policy and exact piece-by-piece feasibility across $[0, 3.2]$:* Given a root $(eta, theta, s_-, s_+)$ of (3.7) with amplitudes $(b_-, b_+, U_0)$ satisfying $0 < theta < d$, $s_- in (131/90, 3.2)$, $s_+ in (1.4, 1.7)$, and $0 < b_+ < 3/2$, apply $-U_0$ on $[0, theta)$ and $+U_0$ on $[theta, d)$; after $d = 0.4 - tau_p$, branch $w_(0.4)$ applies $+b_-$ on $[d, s_-)$ and $0$ on $[s_-, 3.2]$, while branch $w_(1.2)$ applies $-b_+$ on $[d, s_+)$, $+b_+$ on $[s_+, t_"ret")$, and $0$ on $[t_"ret", 3.2]$, where $v_1 (1.90) := V_(1.2) (1.90) + I_v (U_0, theta, d) + b_+ (1.90 + d - 2 s_+) < 0$ and
#num-eq("A.6")[$
  t_"ret" := 1.90 - (v_1 (1.90)) / (b_+) <= 2.413" s" < 3.2" s".
$]
Every time piece of $[0, 3.2]$ on both branches is verified rigorously in Suite 2b of `code/independent_verifier.py` (35-digit working-precision `mpmath.iv`, exact outward rational tile hulls, directed interval contraction row sums, rational time-grid endpoints, and exact rational dyadic area tiling: $1789$ boxes on $Omega_2$ with $max norm(I - Y J_G)_infinity < 0.646$ [actual $0.6458$], and $622$ boxes on $Omega_2^(U, "int")$ with $max norm(I - Y J_G)_infinity < 0.850$ [actual $0.8498 < 0.85$], verifying strict self-map inclusion $K(X; B) subset "int"(X)$, $J_-^*(D) < J_+^*(D)$, and $s_- > s_+$ on every box; all archived extrema in `code/verified_w3_data.json["theorem2_pure_inertia"]["omega2_2d_krawczyk_cert"]` are generated directly from this run):
  + *Early branch $w_(0.4)$:* On the exterior piece $[0, 131/90]$, interval midpoint--curvature enclosures establish $|x_- (t)| < D$ with strict exterior slacks (minimum upper slack $0.02788" m"$ on $Omega_2$ and $0.10506" m"$ on $Omega_2^(U, "int")$; minimum lower slack $0.11520" m"$ and $0.07081" m"$). On $[131/90, s_-)$, $f_(0.4) equiv 0$ and $u_- = +b_- > 0$, so $x_- (t) = -D + (1/2) b_- (s_- - t)^2$ has exact one-sided left curvature $dot.double(x)_- (s_-^-) = +b_- > 0$, staying strictly in $(-D, max(x_- (131/90), -D)] subset (-D, D)$. On $[s_-, 3.2]$, $u_- equiv 0$ gives $dot.double(x)_- (s_-^+) = 0$ and holds $x_- (t) equiv -D$ identically (exact zero wall slack on the contact set $[s_-, 3.2]$).
  + *Late branch $w_(1.2)$:* On the exterior piece $[0, 1.30]$, interval enclosures establish $|x_+ (t)| < D$ (minimum upper slack $5.15 times 10^(-5)" m"$ on $Omega_2$ and $1.43 times 10^(-4)" m"$ on $Omega_2^(U, "int")$). On $[1.30, s_+]$, $f_(1.2) (t) <= f_(1.2) (1.30) = -1/4 < 0$ and $u_+ = -b_+ < 0$ force $dot.double(x)_+ (t) < 0$ identically; since $dot(x)_+ (s_+) = 0$, we have $dot(x)_+ (t) > 0$ on $[1.30, s_+)$ and therefore $-D < x_+ (1.30) < x_+ (t) < x_+ (s_+) = +D$ (with exact one-sided left quadratic $dot.double(x)_+ (s_+^-) = -3/2 - b_+ < 0$ on $[1.4, s_+)$). On $(s_+, 1.7]$, $f_(1.2) equiv -3/2$ and $u_+ = +b_+ < 3/2$ give the exact one-sided right quadratic $x_+ (t) = +D + (1/2)(-3/2 + b_+)(t - s_+)^2 < +D$ with $dot.double(x)_+ (s_+^+) = -3/2 + b_+ < 0$, decreasing strictly to $x_+ (1.7)$. On $[1.7, 1.9]$, interval enclosures verify $dot(x)_+ (1.7) < 0$ and $dot(x)_+ (1.9) < 0$; because $f_(1.2)$ is nondecreasing on $[1.7, 1.9]$, $dot.double(x)_+ = f_(1.2) + b_+$ is nondecreasing, so $dot(x)_+$ is convex and obeys $dot(x)_+ (t) <= max(dot(x)_+ (1.7), dot(x)_+ (1.9)) < 0$ throughout $[1.7, 1.9]$, keeping $x_+$ strictly decreasing inside $[x_+ (1.9), x_+ (1.7)]$. Finally, on $[1.9, t_"ret"]$, $f_(1.2) equiv 0$ and $u_+ = +b_+ > 0$ brake $dot(x)_+$ monotonically to $0$ at $x_+ (t_"ret") > -D$ (minimum lower slack across $[0, 1.30]$ and the return vertex $x_+ (t_"ret")$: $0.15062" m"$ on $Omega_2$ and $0.16619" m"$ on $Omega_2^(U, "int")$), and $u_+ equiv 0$ holds $x_+ equiv x_+ (t_"ret") in (-D, D)$ on $[t_"ret", 3.2]$. The identical piece decomposition proves Lemma 3.1 across 48 exact rational $D$-intervals on $[0.22, 0.34]" m"$ (minimum exterior slack $0.02278" m"$ on $[0, 131/90]$ and $[0, 1.30]$ plus return vertex).
- *Uniqueness and patching of the verified optimal contact branch across box boundaries:* On every box $B_k$, each root $z = (eta, theta, s_-, s_+) in K(X_k; B_k)$ realizes both a feasible primal policy of objective $eta$ and a matching two-atom dual lower bound equal to $eta$ (using the explicitly verified $J_-^*(D) < J_+^*(D)$ and $s_- > s_+$), uniquely determining $eta = gamma_2^*(D, tau_p)$ (or $U_2^*$) globally. At fixed $(D, tau_p, eta)$ with $s_-$ eliminated by the second equation of (3.7), the early contact residual $r_- (theta) := x_- (s_- (theta)) + D$ satisfies $(partial r_-) / (partial theta) = -2 U_0 (s_- - theta) < 0$ strictly on $(0, d)$, uniquely pinning $theta$ and hence $(s_-, s_+)$ along the verified optimal contact branch. Therefore solutions from adjacent boxes agree identically on every shared boundary face, and invertibility of $D G$ ($norm(I - Y D G)_infinity < 1$) yields a single globally real-analytic optimal contact branch across all of $Omega_2$ (and $Omega_2^(U, "int")$).
- *Saturated effort region $Omega_2^(U, "bnd")$ and exact saturation onset:* On the exact boundary curve $tau_p = tau_p^"bnd" (D)$ of (3.8) ($d = d_"bnd" (D) := t_1 - tau_p^"bnd" (D)$), setting $u_(0.4) = -J_+^*(D)$ on $[0, d_"bnd")$, $+J_+^*(D)$ on $[d_"bnd", s_-^"bnd")$, $0$ on $[s_-^"bnd", 3.2]$ (with $s_-^"bnd" = 2 d_"bnd" - c_v / J_+^* in (131/90, 3.2)$) and $u_(1.2) = u_+^"or"$ (which equals $-J_+^*(D)$ on $[0, d_"bnd") subset [0, t_+^*)$) yields a feasible causal policy of peak effort $J_+^*(D)$; Suite 2b verifies corridor feasibility of $w_(0.4)$ across 48 exact rational 1D intervals covering $D in [0.22, 0.34]" m"$ (minimum slack $0.1097" m"$ on the exterior piece $[0, 131/90]$, with zero slack at the tangent contact $s_-^"bnd"$). By preview monotonicity (Theorem 2.5(3)) and $U_2^* >= J_+^*(D)$, $J_+^*(D) <= U_2^*(D, tau_p) <= U_2^*(D, tau_p^"bnd" (D)) <= J_+^*(D)$ holds identically for every $tau_p >= tau_p^"bnd" (D)$ (reusing the boundary policy itself preserves early-wall contact at $s_-^"bnd"$). Conversely, (3.8) is the *exact* saturation onset even inside the excluded wedge (and for negative horizons): first, for any nonnegative preview $0 <= tau_p < tau_p^"bnd" (D)$ (so $d_"bnd" < d = t_1 - tau_p <= 0.4 < 131/90 < s_-^"bnd"$), any feasible causal policy of peak effort $J_+^*(D)$ must satisfy $u_(1.2) = -J_+^*(D)$ a.e. on $[0, t_+^*)$ by equality in the one-atom oracle bound of Lemma 3.1, hence $u_(0.4) = -J_+^*(D)$ a.e. on the entire shared prefix $[0, d]$; even under the maximally accelerating early continuation $u_(0.4) equiv +J_+^*(D)$ on $(d, 3.2]$, the control differs from the boundary policy by $-2 J_+^*(D) < 0$ on $(d_"bnd", d)$ and $0$ elsewhere on $[0, s_-^"bnd"]$, which strictly lowers $x_(0.4) (s_-^"bnd")$ below $-D$ since $s_-^"bnd" > 131/90 > 0.4 >= d$, forcing $U_2^*(D, tau_p) > J_+^*(D)$. For negative horizons $tau_p < 0$, preview monotonicity (Theorem 2.5(3)) immediately extends the conclusion: $U_2^*(D, tau_p) >= U_2^*(D, 0) > J_+^*(D)$.

*Exact rational 3-branch separation and self-contained pair comparison (Theorem 3.2(3)).* At $(D, tau_p) = (1/4, 0)$, Lemma 3.1 gives exact rational extreme-branch oracle candidates $J_0 = 73101 / 202274$ and $J_1 = 6379 / 13112$ with rational contact and return times $t_-^*, t_+^*, t_"ret"^"or"$; Suite 2 verifies *both* exact rational oracle lower bounds (exact one-atom duals at $t_-^*, t_+^*$) and *both* exact rational oracle upper bounds (running the piecewise-constant rational oracle controls for $w_(0.4)$ and $w_(1.2)$ through the exact degree-$<= 7$ rational Bernstein evaluator, allowing exact wall equality $|x| <= 1/4$), proving $J_-^*(1/4) = J_0$ and $J_+^*(1/4) = J_1$ completely independently of Suite 2b. On the middle branch $w_(0.8)$, the two-segment control $u_(0.8) = -1997 / 10000$ on $[0, 1066 / 1000)$ and $+1997 / 10000$ on $[1066 / 1000, 3.2]$ is verified by the same exact rational Bernstein evaluator (8 subdivisions per knot/switch piece, exact quadratic vertices on degree-$<= 2$ pieces, zero floating-point rounding) to remain strictly inside $[-0.24972, +0.24995]" m" subset (-1/4, 1/4)$, establishing $J^*(w_(0.8); 1/4) <= b_"wit" := 1997 / 10000$. Applying Corollary 2.6 to ${w_(0.4), w_(0.8), w_(1.2)}$ with exact rational Dirac atoms $mu_(0.4) = -lambda_- delta_(s_-)$, $mu_(0.8) = 0$, $mu_(1.2) = +lambda_+ delta_(s_+)$ at
$
  theta = 3842 / 10000, quad s_- = 20265 / 10000, quad s_+ = 14406 / 10000, quad
  lambda_+ = 16423 / 10000, quad lambda_- = 10564 / 10000
$
yields the exact rational numerator
$
  Phi = lambda_+ (F_(1.2) (s_+) - 1/4) + lambda_- (-F_(0.4) (s_-) - 1/4) = 284690192333231 / 189000000000000 approx 1.5062973139,
$
and the four exact rational piecewise integrals of the adjoint $psi$:
$
  integral_0^(0.4) |psi_+ (s) + psi_- (s)| dif s = 10828844019 / 250000000000, wide
  integral_(0.4)^(0.8) |psi_+ (s)| dif s = 69025869 / 125000000,
$
$
  integral_(0.8)^(s_+) |psi_+ (s)| dif s = 168486989407 / 500000000000, wide
  integral_(0.4)^(s_-) |psi_- (s)| dif s = 27947085769 / 20000000000.
$
Weighting $[0, 0.4]$ and $(0.4, 0.8]$ by $b_"wit" >= J^*(w_(0.8); 1/4)$, $(0.8, s_+]$ by $J_+^*(1/4)$, and $(0.4, s_-]$ by $J_-^*(1/4)$ gives the exact rational denominator upper bound
$
  D_gamma <= hat(D)_gamma = 781093387900128228193 / 991408750000000000000 approx 0.7878621082,
$
whose exact rational quotient is (3.10): $Phi / hat(D)_gamma = 282244347718348129171250 / 147626650313124235128477 > 1.9118793735$. Independently of Suite 2b, Suite 2 also certifies the extreme-pair upper bound $gamma_2^*(1/4, 0) < 1.5958851$ in exact rational Bernstein arithmetic using $eta = 15958851 / 10000000$, $theta = 237455496 / 1000000000$: because both trajectories stay *strictly* inside $(-1/4, 1/4)$, scaling both branch controls simultaneously by $1 - epsilon$ for sufficiently small $epsilon > 0$ preserves their shared prefix on $[0, 0.4]$ and feasibility in $[-1/4, 1/4]$ while strictly reducing the ratio below $1.5958851$. Combined with the exact rational two-atom dual lower bound $gamma_2^*(1/4, 0) > 1.5958850$ at $(s_-, s_+, theta) = (2.17987768, 1.45728160, 0.23745550)$, this proves the $+19.80\%$ separation completely self-contained in exact rational arithmetic.

== A.8 Computational Verification Architecture and Companion Artifacts

To separate numerical generation from independent auditing—and to distinguish formal exact/interval proofs from numerical evaluations—the companion artifacts in `code/` and `NoPreviewIsolation/` are organized into three layers and archived in the public repository `https://github.com/unbalancedparentheses/research-structural-engineering` (`papers/tier-a/16-price-of-no-preview-isolation/` and `NoPreviewIsolation/`) as well as the accompanying Zenodo release archive `sicon-r4-archive` (bundling waveforms, manifest, generators, verifier, Lean 4 sources, typesetting template, and figures; numerical library versions: Python `3.14`, `mpmath 1.4.1`, NumPy `2.5.4`, SciPy `1.18.1` with bundled HiGHS; internal-to-manuscript theorem-key mapping and documentation of legacy JSON field names such as `n_certified_true_violations_via_exact_foh_zoh_subgrid_point`, `strict_infeasibility_intervals_2wall`, and `n_active_certified` are recorded in `code/verified_w3_data.json["metadata"]`; exact SHA-256 digests: `code/independent_verifier.py` = `bf47aa38779b5384...8f8c1ba55db8ecae`, `code/verified_w3_data.json` = `a4b9d3dbc18d9d57...6ddf9a4f47e4b4b0`, `code/theorem2b_witnesses.json` = `a4533bf04f40bab4...4afc42431ccb6fe8`, `code/benchmark_149_manifest.json` = `2f489c4bc689b672...a0797f0dc3351964`, with all 6/6 suites passing at exit status 0):
- *Numerical optimizer and earthquake benchmark runner:* `code/verify_w3.py` computes discrete-time multi-branch LP curves, the Table 3.2 numerical cap-threshold evaluations, and the 149-record earthquake benchmark (`real_catalog_waveforms.npz`). All Section 5 empirical outputs (oracle brackets, MPC stroke enclosures, 18/18 subgrid failure audits, and RK4 Passive/Semi-Active trajectories) are double-precision continuous-time numerical evaluations rather than formally verified interval proofs.
- *Exact-primitive and witness generators:* `code/certify_exact_osc_and_delay.py`, `code/upgrade_archive_and_verify.py`, `code/patch_r2_archive.py`, and `code/patch_r3_archive.py` evaluate 80-digit working-precision polynomial--exponential primitives, export the 60-digit outward decimal intervals, canonicalize byte-exact shared causal prefixes across all 12 oracle and 36 causal damped-oscillator points in `code/theorem2b_witnesses.json`, compute the archived numerical threshold/interior oracle brackets and $D / D_* = 2.0$ adaptive-LP ratio upper bounds in Table 4.1, audit all 18/18 MPC Test failure witnesses, and record the pooled 7-cluster and event-paired bootstrap statistics in `code/verified_w3_data.json`. Catalog metadata, SHA-256 hashes, Dev/Test split, and the 12 strongest held-out Test oracle witnesses are stored in `code/benchmark_149_manifest.json`.
- *Independent from-scratch verifier (no imports from the generators):* `code/independent_verifier.py` imports *only* the Python standard library, `mpmath`, and `numpy`, uses unconditional `RuntimeError` checks safe under `python3 -O`, and validates `--suites` strictly (rejecting unknown, empty, or repeated suite names; Suites `1, 2, 2b, 4, 5` run independently of `theorem2b_witnesses.json`). Its six suites verify:
  + *Suite 1 (Exact rational):* Pulse energies ($879/440$, $395707/36960$), contact polynomials, 60-step exact rational bisection PGV enclosure, and the 4-line algebraic continuum floor ($98881/280000$).
  + *Suite 2 (Self-contained exact rational Bernstein at $(1/4, 0)$):* Exact rational Bernstein primal + 1-atom dual certification of both extreme oracles ($J_-^*(1/4) = 73101/202274$, $J_+^*(1/4) = 6379/13112$), exact rational Bernstein feasibility of $u_(0.8)$ inside $[-0.24972, +0.24995]" m"$, 3-branch quotient (3.10), and extreme-pair upper/lower bounds proving $>= +19.80\%$ completely independently of Suite 2b.
  + *Suite 2b (35-digit working-precision `mpmath.iv` Krawczyk & 1D saturation):* Lemma 3.1 across 48 exact rational $D$-intervals, the 1D boundary saturation policy on $tau_p = tau_p^"bnd" (D)$ across 48 $D$-intervals, and full 2D Krawczyk covers of $Omega_2$ ($1789$ boxes, max contraction $< 0.646$) and $Omega_2^(U, "int")$ ($622$ boxes, max contraction $< 0.850$, actual $0.8498 < 0.85$) using exact outward rational tile hulls, directed interval contraction row sums, explicit $J_-^*(D) < J_+^*(D)$ and $s_- > s_+$, rational time-grid endpoints, strict $K(X; B) subset "int"(X)$, exterior wall slacks, and archive reconciliation.
  + *Suite 3 (Pure directed-rounding `mpmath.iv` replay of Theorem 3.3, one-sided zero tolerance):* SHA-256 verification of `code/theorem2b_witnesses.json`, 35-digit working-precision `mpmath.iv` piecewise exact free-response tables (cross-checked for exact interval inclusion against the independent 80-digit Taylor series with geometric tail majorant at 6 interior nodes per branch), pure 30-digit `mpmath.iv` ZOH primal replay against exact rational clearances, consistent exact `Fraction`-aggregated atom-weight measures in both numerator/TV and 30-digit `mpmath.iv` Peano duals (with 80-digit Taylor evaluations at causal dual atoms), byte-exact shared prefixes, row uniqueness, oracle-field consistency across all 36 rows, relative width check ($<= 0.0810\%$ vs. lower endpoint), and one-sided zero-tolerance checks across all 12 oracles, 36 causal points, and all 13 displayed Table 3.3 rows.
  + *Suite 4 (50/80-digit working-precision `mpmath.iv` delay blowup, zero tolerance—explicit equality / enclosure / one-sided split):* Exact rational equality on Curve A/B constants, $tau_d <= d_r + d_(h, "min")$, exact 6-multiplier + infeasible validation, and Curve B uniform-floor $limsup$ $7/88$; two-sided 60-digit interval enclosures on Curve A/B/C decimal intervals (Curve C via independent 80-digit Taylor impulse response with geometric tail majorant) and oracle-conditional pair-limit ratio enclosures; one-sided soundness inequalities ($U_"proved" <= U_"arch"$, $U_2^("LB", "arch") <= L_"avg"^"S4"$) on 1-atom positivity, uniform-floor $limsup$ UBs, all 18/18 pair and 18/18 continuum Phase I--IV constructive effort UBs, 17/18 oracle-independent effort LBs (via adaptive $10^(-5)" s"$ rational grids on Curves A/B and (A.5) on Curve C $D / D_* <= 1.3$), and oracle-conditional Curve C $D / D_* = 2.0$ effort LB ($J_-^"LB"$), ratio bounds, and adaptive-LP bounds.
  + *Suite 5 (Benchmark archive-consistency audit):* Metadata/generator hygiene, manifest SHA-256, exact rational key-set equality for all 18/18 MPC failure witnesses (no duplicate failure IDs), 12 distinct Turkish record IDs matched across controllers and against `failed_record_ids`, element-by-element name linkage between `per_event_all_11`, `ordered_cluster_medians_8`, `ordered_cluster_medians_7`, and the recomputed pooled Turkish median, plus Table 5.2 and Table 5.3 bootstrap and paired-contrast replays.

#bibliography("refs.bib", style: "ieee")

