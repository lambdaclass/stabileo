#import "../../_template/article.typ": *

#show: article.with(
  title: [Singular Stiffness Limits, Dynamic Collapse-Mode Inversion, and Critical-Excitation Energy Bounds in Elastoplastic Frames],
  short-title: "Singular Stiffness Limits and Collapse-Mode Inversion in Frames",
  abstract: [
Classical limit analysis (Drucker, Prager & Greenberg, 1952) guarantees that quasistatic collapse loads are invariant to elastic stiffness. Here we prove that under free-horizon $L^2$-energy (Arias-intensity) base excitation of $N$-DOF and finite-element elastoplastic structures, the elastic-to-rigid stiffness limit is fundamentally singular and reverses predicted collapse mechanisms. On a canonical two-mass elastic-base/rigid-plastic-top frame, #strong[Theorem 4] proves an exact fixed-target stiffness discontinuity: for every fixed displacement target $Delta > 0$ and damping rate $gamma_M > 0$, $lim_(kappa arrow.r oo) cal(E)_(upright("EP"))^(*)\(Delta\;kappa k_1\,gamma_M\)= frac(8 gamma_M F_y^(+), m_1 + m_2) thin Delta < frac(8 gamma_M F_y^(+), m_2) thin Delta lt.eq cal(E)_(upright("RP"))^(*)\(Delta\;oo\,gamma_M\)$---a discontinuity by at least the unbounded mass ratio $\(m_1 + m_2\)\/m_2$ (exact for the large-displacement slopes), driven by finite base compliance turning $m_1$ into an inertial flywheel that attains our general static--kinematic passivity lower bound (#strong[Theorem 1], extending also to classical damping and linear kinematic hardening). Conversely, in arbitrary $N$-story rigid-plastic shear frames ($upright(bold(K))_e = oo$, $upright(bold(C)) = 2 gamma_M upright(bold(M))$) weakest at Story 1 under uniform mass loading ($lambda_(c\,1)^plus.minus lt.eq lambda_(c\,j)^plus.minus$), our #strong[Base-Fuse Locking Theorem (Theorem 2b)] proves that every solution of Moreau's variational inequality from rest keeps all upper stories rigidly locked ($p_2 equiv dots.h equiv p_N equiv 0$) for every $u in L^2$, enforcing $cal(E)_(upright("RP"))^(*)\(Delta\)gt.eq 8 gamma_M lambda_(c\,1)^(+) thin Delta$.

We complement these results with an unconditional periodic modal Gram--coherence bound (#strong[Theorem 3]) and projected rigid-plastic lower bounds for multidimensional walls (#strong[Corollary 2c]). Across code-tapered shear frames ($N lt.eq 15$) and 2D Timoshenko and $bb(Q)\(sqrt(3)\)$-certified 36-DOF Q4 plane-stress $J_2$ walls, from-rest elastoplastic trajectories undercut proved rigid-plastic floors by up to $11.23 times$ ($3.87 times$ symmetric; $1.80 times$ and $1.28 times$ in 2D) and exhibit exclusive upper-story collapse-mode inversion at up to $6.53 times$ below Theorem 2b's proved locked floor---certified to continuous-time machine precision on the 2-story specimen via exact piecewise-analytic event-driven integration. Finally, across 149 scaled historical accelerograms (21 earthquakes), pairwise top-story plastic drift still exceeds base drift across $69.8 %$ of records ($73.2 %$ at common first-yield ductility $mu_y^(\(1\)) = 2.50$) in a base-weak 10-story triangular-pushover frame, and across $37.6 %$ ($61.1 %$ at $mu_y^(\(1\)) = 2.50$) even in a frame weaker at the base than both ASCE 7-22 $k = 1.75$ and $k = 2.0$ lateral force distributions.
  ],
  keywords: [Singular stiffness limit; Dynamic limit analysis; Drucker--Prager--Greenberg theorems; Moreau sweeping process; Rigid-plastic base-fuse locking; Inertial modal rectification; Collapse-mode inversion; $J_2$ plasticity.],
)

= 1. Introduction
Two principles underpin classical quasistatic limit analysis of perfectly plastic bodies with convex yield domain $cal(K) in.rev upright(bold(0))$ (Hill, 1951; Drucker, Prager & Greenberg, 1952; Koiter, 1960): (i) static--kinematic duality, equating the supremum of statically admissible proportional load factors to the infimum of kinematically admissible internal dissipation rates; and (ii) elastic invariance, whereby the static collapse load $lambda_c$ is completely unaffected by the elastic stiffness tensor $upright(bold(K))_e$ or by self-equilibrated residual stresses (Melan, 1936; Koiter, 1956). Passing from finite elastic stiffness to the rigid-plastic idealization ($upright(bold(K))_e = oo$) leaves $lambda_c$ unchanged.

Under dynamic loading, the relationship between elastoplasticity and rigid-plastic limit analysis is far subtler. Dynamic shakedown theory (Ceradini, 1969, 1980; Corradi & Maier, 1974; Polizzotto, 1982) characterizes bounded cumulative plastic work under prescribed load envelopes, while cyclic thermal and mechanical ratcheting (Bree, 1967; Ponter, 1972; Ahn, Chen & Dargush, 2006) shows how asymmetric or commensurate cyclic loading accumulates progressive drift. In structural impact, Symonds & Yu (1985) and Symonds & Frye (1988) demonstrated that finite elastic compliance can produce counterintuitive or unconservative permanent deflections relative to rigid-plastic mode approximations (Martin & Symonds, 1966; Jones, 2012), which remain widely used as analytical screening benchmarks in blast and impact mechanics (Alotaibi et al., 2023). Independently, optimal-control and critical-excitation studies have investigated minimum quadratic ($L^2$) excitation for fixed-horizon elastoplastic variational inequalities (Bensoussan, Chandrasekaran & Turi, 2010), SDOF first-passage reliability (Au, Lam & Ng, 2007), and linear or hysteretic buildings (Drenick, 1970; Takewaki, 2007, 2025; Akehashi, Maeda & Kinoshita, 2026; Carrone, Chesta & Kingston, 2026a). In seismic engineering, nonlinear static pushover procedures (Krawinkler & Seneviratna, 1998; Chopra & Goel, 2002; ASCE/SEI 7-22) remain standard tools for predicting collapse mechanisms, despite field observations of upper-story seismic collapses (Villaverde, 1991).

This paper investigates the free-horizon minimum $L^2$ seismic input energy (Arias, 1970, up to $pi\/\(2 g\)$) required to drive an arbitrary $N$-DOF or discretized continuum elastoplastic structure from rest to a target displacement $upright(bold(c))^top upright(bold(q))\(T\)gt.eq Delta$, while keeping #strong[static first-yield ordering] (determined by an elastic lateral force pattern) cleanly separated from #strong[dynamic plastic demand] (accumulated inelastic drift and plastic work under time-varying excitation). Figure 1 summarizes our central physical mechanism and highlights a crucial mathematical distinction between two stiffening protocols:

- #strong[Exact fixed-target stiffness limit (Figure 1(a) and inset of 1(b); Theorem 4):] On a two-mass hybrid frame, rigid-plastic idealization ($k_1 = oo$) clamps $q_1 equiv 0$ so only $m_2$ slides, whereas any finite base stiffness $kappa k_1 < oo$ turns $m_1$ into an inertial flywheel whose $kappa arrow.r oo$ limit at #strong[fixed target $Delta > 0$] attains Theorem 1's total-mass lower bound,

  #num-eq("1")[
$ lim_(kappa arrow.r oo) cal(E)_(upright("EP"))^(*)\(Delta\;kappa k_1\,gamma_M\)thick = thick frac(8 gamma_M F_y^(+), m_1 + m_2) thin Delta thick < thick frac(8 gamma_M F_y^(+), m_2) thin Delta thick lt.eq thick cal(E)_(upright("RP"))^(*)\(Delta\;oo\,gamma_M\)\, $
]

  producing a strict jump factor $\(m_1 + m_2\)\/m_2$ at $k_1 = oo$ (via controls whose carrier frequency scales as $O\(sqrt(kappa)\)$ and physical duration as $O\(kappa\)$\; Remark 3).

- #strong[Fixed-horizon shrinking-target stiffening sweep (Figure 1(b), main axes; Section 5.4):] On a 5-story shear frame stiffened over $kappa in\[0.25\,64\]$ at a #emph[fixed] physical horizon $T_(upright("end")) approx 5030$ ($kappa gt.eq 1$), the achieved roof displacement shrinks as $Delta\(kappa\)prop kappa^(- 1)$ (from $947.2$ down to $1.88$) while the normalized energy-to-displacement ratio remains $3.97$--$4.03 times$ below Theorem 2a's rigid-plastic floor---providing finite-horizon numerical corroboration at $kappa lt.eq 64$ that is distinct from Theorem 4's fixed-$Delta$ proof.

#figure(
  image("figures/fig0a_flywheel_locking_and_discontinuity.png", width: 100%),
  caption: [Central mechanism and comparison of stiffening protocols (Theorems 1, 2, and 4). (a) Two-mass hybrid frame of Theorem 4 contrasting rigid-plastic clamping ($k_1 = oo$, $q_1 equiv 0$\; analogously locking $p_2 equiv dots.h equiv p_N equiv 0$ in Theorem 2b) against finite base compliance ($kappa k_1 < oo$), whose fixed-$Delta$ limit $kappa arrow.r oo$ attains Theorem 1's total-mass bound with jump factor $\(m_1 + m_2\)\/m_2$ at $k_1 = oo$ (exact for the large-displacement slopes (35b); lower bound for the fixed-target ratio (35a)). (b) Main axes: fixed-physical-horizon ($T_(upright("end")) approx 5030$ for $kappa gt.eq 1$), shrinking-target ($Delta\(kappa\)prop kappa^(- 1)$) stiffening sweep on the $N = 5$ shear frame ($gamma_M = 0.01$, Section 5.4), staying $3.97$--$4.03 times$ (from-rest) and $4.00$--$4.08 times$ (steady) below Theorem 2a's floor $8 gamma_M$. Inset: Theorem 4's exact two-mass periodic cycle ($m_1 = 9\,m_2 = 1$), whose relative gap above $Lambda_(upright("DP"))$ follows the proved $O\(gamma_M^(3\/4)\)$ scaling (reaching $+ 0.537 %$, $9.95 times$ below $Lambda_(upright("RP"))$).],
)

#captioned-table(breakable: false)[
  #strong[Summary of main analytical theorems and computational verifications.]
][
#table(
    columns: 3,
    align: (left,left,left,),
    table.header(repeat: true, [Regime / Question], [Main Conclusion], [Result & Section],),

    [General $N$-DOF & FE elastoplastic lower bound], [$upright(bold(C))$-metric passivity + Fenchel--Young static feasibility yields $cal(E)^(*)\(Delta\)gt.eq\(4\/gamma_C\)thin S_(upright("DP"))\(Delta\)$ for arbitrary $upright(bold(C)) succ 0$, convex $cal(K) in.rev upright(bold(0))$, and kinematic hardening (17)], [Theorem 1, Corollaries 1a--1b (§3)],
    [Rigid-plastic exactness & Base-Fuse Locking ($upright(bold(K))_e = oo$)], [Single-mechanism exactness; for base-weak shear frames under uniform mass loading ($lambda_(c\,1)^plus.minus lt.eq lambda_(c\,j)^plus.minus$), Moreau's VI locks $p_2 equiv dots.h equiv p_N equiv 0$ for all $u in L^2$ with lower bound and exact slope $8 gamma_M lambda_(c\,1)^(+)$], [Theorem 2a--2b, Corollary 2c (§4)],
    [Unconditional periodic modal Gram--coherence bound], [Trajectory-level periodic bound $integral u^2 thin d t gt.eq\(4\/overline(gamma)_(upright("coh"))\)D_(cal(K))\(Delta upright(bold(p))\)$ without modal orthogonality], [Theorem 3, Corollary 3a (§5.1)],
    [Limiting sharpness & fixed-target stiffness jump at $k_1 = oo$], [Explicit two-phase control + IVT closure + dimensional rescaling proves $lim_(kappa arrow.r oo) cal(E)_(upright("EP"))^(*)\(Delta\;kappa k_1\,gamma_M\)= frac(8 gamma_M F_y^(+), m_1 + m_2) Delta < frac(8 gamma_M F_y^(+), m_2) Delta lt.eq cal(E)_(upright("RP"))^(*)$ for every fixed $Delta\,gamma_M > 0$], [Theorem 4, Remark 3, Table 1 (§5.2, Appendix A)],
    [Multi-story frames & 2D continuum walls], [Three-effective-mass hierarchy ($M_(upright("tot"))$, $M_(upright("eff")\,1)$, $m_N$); from-rest ratios up to $11.23 times$ ($N = 15$\; $3.87 times$ sym.), $1.80 times$ (Timoshenko), and $1.28 times$ ($bb(Q)\(sqrt(3)\)$-certified 36-DOF Q4 $J_2$ wall) below proved RP floors], [Formal Comp. 5.1, Table 2 (§§5.3--6)],
    [Exclusive inversion & 149-record demand study], [Exclusive upper-story plastic flow up to $6.53 times$ below Theorem 2b's locked floor (piecewise-analytic event-driven certified on $N = 2$); pairwise top-vs.-base plastic drift and work across 149 scaled records (21 events)], [Tables 3--5 (§7)],
  )
]

The remainder of the paper is organized as follows. Section 2 states the elastoplastic and static limit-analysis formulation; Section 3 proves the static--kinematic dynamic energy lower bound (Theorem 1, Corollaries 1a--1b); Section 4 proves rigid-plastic single-mechanism exactness, Base-Fuse Locking, and projected multi-DOF lower bounds (Theorem 2a--2b, Corollary 2c); Section 5 establishes the periodic Gram--coherence bound (Theorem 3), the fixed-target singular stiffness-limit theorem and its horizon/bandwidth scaling (Theorem 4, Remark 3), and multi-story numerical verifications; Section 6 presents the 12-DOF Timoshenko and $bb(Q)\(sqrt(3)\)$-certified 36-DOF Q4 plane-stress $J_2$ wall benchmarks; Section 7 separates exclusive upper-story collapse-mode inversion (Section 7.1, including piecewise-analytic event-driven certification of the 2-story specimen) from pairwise top-vs.-base inelastic demand across 149 scaled historical accelerograms (Section 7.2); and Sections 8--9 discuss scope, limitations, and conclusions. The complete six-step proof of Theorem 4 is collected self-contained in Appendix A.

= 2. Mathematical Formulation
== 2.1 Discrete $N$-DOF Elastoplastic Systems
Consider an $N$-DOF elastoplastic system with displacements $upright(bold(q))\(t\)in bb(R)^N$, $m$ generalized strains $bold(epsilon)\(t\)= upright(bold(B)) upright(bold(q))\(t\)in bb(R)^m$, plastic strains $upright(bold(p))\(t\)in bb(R)^m$, and generalized stresses $bold(sigma)\(t\)in bb(R)^m$. Under scalar base acceleration $u in L^2\(0\,T\)$ along load vector $upright(bold(b)) in bb(R)^N$, rate-independent associative perfect plasticity is governed by

#num-eq("2")[
$ upright(bold(M)) dot.double(upright(bold(q))) + upright(bold(C)) dot(upright(bold(q))) + upright(bold(B))^top bold(sigma) = upright(bold(b)) thin u\(t\)\,#h(2em) bold(sigma) = upright(bold(K))_e\(upright(bold(B)) upright(bold(q)) - upright(bold(p))\)\,#h(2em) dot(upright(bold(p))) in N_(cal(K))\(bold(sigma)\)\, $
]

starting from homogeneous rest with zero stored elastic or residual stress energy:

#num-eq("3")[
$ upright(bold(q))\(0\)= upright(bold(0))\,#h(2em) dot(upright(bold(q)))\(0\)= upright(bold(0))\,#h(2em) upright(bold(p))\(0\)= upright(bold(0)) . $
]

We impose the standing assumptions:

- #strong[\(A1) Operators and loading:] $upright(bold(M))\,upright(bold(C)) in bb(R)_(succ 0)^(N times N)$ and $upright(bold(K))_e in bb(R)_(succ 0)^(m times m)$ are symmetric positive definite, $upright(bold(B)) in bb(R)^(m times N)$ is linear, and $upright(bold(b)) in bb(R)^N\\{ upright(bold(0)) }$. When specializing to mass-proportional damping, we write $upright(bold(C)) = 2 gamma_M upright(bold(M))$, where $gamma_M > 0$ is a dimensional decay rate (units $\[T^(- 1)\]$) and the dimensionless damping ratio of an elastic mode with frequency $omega_k > 0$ is $zeta_k := gamma_M\/omega_k$ (so $gamma_M = zeta_1$ whenever $omega_1 = 1$).
- #strong[\(A2) Convex yield domain:] $cal(K) subset bb(R)^m$ is a nonempty closed convex set with $upright(bold(0)) in cal(K)$. Neither symmetry ($cal(K) = - cal(K)$) nor boundedness in every component is assumed, permitting fixed directional yield asymmetry ($F_y^(-) eq.not F_y^(+)$) and genuinely elastic subregions ($cal(K)_j = bb(R)$ or $bb(R)^3$).
- #strong[\(A3) Normality and dissipation potential:] $N_(cal(K))\(bold(sigma)\):= { upright(bold(z)) in bb(R)^m :\(bold(tau) - bold(sigma)\)^top upright(bold(z)) lt.eq 0 thick forall thin bold(tau) in cal(K) }$ for $bold(sigma) in cal(K)$ and $N_(cal(K))\(bold(sigma)\):= nothing$ for $bold(sigma) in.not cal(K)$ is the normal cone to $cal(K)$, and the support function

#num-eq("4")[
$ D_(cal(K))\(upright(bold(z))\):= sup_(bold(tau) in cal(K)) bold(tau)^top upright(bold(z)) in\[0\,+ oo\] $
]

is nonnegative, convex, positively homogeneous of degree one, and subadditive. Equivalently, $dot(upright(bold(p))) in N_(cal(K))\(bold(sigma)\)arrow.l.r.double bold(sigma) in cal(K)$ and $bold(sigma)^top dot(upright(bold(p))) = D_(cal(K))\(dot(upright(bold(p)))\)$.

Under (A1)--(A3), writing (2) in velocity--stress variables $\(upright(bold(v))\,bold(sigma)\)$ yields a Lipschitz-perturbed Moreau sweeping process with unique strong solution $upright(bold(q)) in H^2\(0\,T\;bb(R)^N\)$ and $bold(sigma)\,upright(bold(p)) in H^1\(0\,T\;bb(R)^m\)$ for every $u in L^2\(0\,T\)$ (Moreau, 1976; Han & Reddy, 2013, Ch. 6).

== 2.2 Minimum $L^2$ Energy Functional and Static Limit Load
Given a target functional $upright(bold(c)) in bb(R)^N\\{ upright(bold(0)) }$ and threshold $Delta > 0$, define the free-horizon minimum $L^2$ excitation energy (Arias intensity up to the constant factor $pi\/\(2 g\)$\; Arias, 1970):

#num-eq("5")[
$ cal(E)^(*)\(Delta\):= inf {integral_0^T u \( t \)^2 thin d t thick : thick T > 0 \, thick u in L^2 \( 0 \, T \) \, thick upright(bold(c))^top upright(bold(q)) \( T \) gt.eq Delta} in\[0\,+ oo\]\, $
]

with the convention $inf nothing = + oo$ if the target is dynamically unreachable. Because (5) is a free-horizon infimum, attainment is not assumed #emph[a priori]\; when the large-displacement limit exists, we write $Lambda := lim_(Delta arrow.r oo) cal(E)^(*)\(Delta\)\/Delta$.

For any specified load pattern $upright(bold(f)) in bb(R)^N$, the quasistatic Drucker--Prager--Greenberg (1952) static and kinematic collapse factors satisfy weak duality unconditionally:

#num-eq("6")[
$ lambda_c^(upright("stat"))\(upright(bold(f))\):= sup {lambda gt.eq 0 thick : thick exists thin macron(bold(sigma)) in cal(K) \, thick upright(bold(B))^top macron(bold(sigma)) = lambda upright(bold(f))} thick lt.eq thick inf_(upright(bold(f))^top upright(bold(v)) = 1) D_(cal(K))\(upright(bold(B)) upright(bold(v))\)= : lambda_c^(upright("kin"))\(upright(bold(f))\)\, $
]

with equality ($lambda_c^(upright("stat")) = lambda_c^(upright("kin")) = : lambda_c$) under standard constraint qualification such as $upright(bold(0)) in upright("int")\(cal(K)\)$ (Christiansen & Andersen, 1999; Makrodimopoulos & Martin, 2006). Crucially, $lambda_c\(upright(bold(f))\)$ depends on the load pattern $upright(bold(f))$: for a shear building, roof loading ($upright(bold(f)) = upright(bold(e))_N$) gives $lambda_c\(upright(bold(e))_N\)= min_j F_(y\,j)^(+)$, whereas uniform mass loading ($upright(bold(f)) = upright(bold(M)) upright(bold(1))$) gives $lambda_c\(upright(bold(M)) upright(bold(1))\)= min_j F_(y\,j)^(+)\/M_j^(+)$. Keeping $upright(bold(c))$ and $upright(bold(f))$ distinct is essential in Section 7.

== 2.3 Scope: Finite-Dimensional and Conforming FEM Discretizations
All theorems in this paper are proved in finite dimensions under their individual hypotheses, including arbitrary-size conforming finite-element semidiscretizations of 2D/3D elastoplastic continua with quadrature-point return mapping (Section 6); the passivity--duality lower bound of Theorem 1 also extends formally to Kelvin--Voigt regularized continua (Duvaut & Lions, 1976). For unregularized 3D dynamic #emph[perfect] plasticity under pure mass-proportional damping, shear-band localization forces natural weak solutions into $B D\(Omega\)$ with measure-valued plastic strains (Suquet, 1981; Temam, 1985; Dal Maso, DeSimone & Mora, 2006; Babadjian & Llerena, 2023); extending dynamic energy duality to $B D\(Omega\)$ remains open (Section 8, item 1).

= 3. Static--Kinematic Dynamic Energy Lower Bound
#statement-block[Theorem 1 (Static--Kinematic Dynamic Lower Bound).][
#emph[Under (A1)--(A3), let $gamma_C := upright(bold(b))^top upright(bold(C))^(- 1) upright(bold(b)) > 0$, and define the static--elastic storage potential]

#num-eq("7")[
$ S_(upright("DP"))\(Delta\):= sup {lambda Delta - 1 / 2 macron(bold(sigma))^top upright(bold(K))_e^(- 1) macron(bold(sigma)) thick : thick lambda gt.eq 0 \, thick macron(bold(sigma)) in cal(K) \, thick upright(bold(B))^top macron(bold(sigma)) = lambda upright(bold(c))} . $
]

#emph[Then for every $T > 0$, every $u in L^2\(0\,T\)$, and every $Delta > 0$ such that the solution of (2)--(3) satisfies $upright(bold(c))^top upright(bold(q))\(T\)gt.eq Delta$,]

#num-eq("8")[
$ integral_0^T u\(t\)^2 thin d t thick gt.eq thick 4 / gamma_C thin S_(upright("DP"))\(Delta\). $
]

#emph[Consequently, without assuming attainment of $lambda_c^(upright("stat"))\(upright(bold(c))\)$,]

#num-eq("9")[
$ liminf_(Delta arrow.r oo) frac(cal(E)^(*)\(Delta\), Delta) thick gt.eq thick frac(4 thin lambda_c^(upright("stat"))\(upright(bold(c))\), gamma_C) . $
]

#emph[Moreover, if a statically admissible collapse stress $macron(bold(sigma))_c in cal(K)$ satisfies $upright(bold(B))^top macron(bold(sigma))_c = lambda_c^(upright("stat"))\(upright(bold(c))\)thin upright(bold(c))$, then for all $Delta > 0$,]

#num-eq("10")[
$ cal(E)^(*)\(Delta\)thick gt.eq thick 4 / gamma_C (lambda_c^(upright("stat")) \( upright(bold(c)) \) thin Delta - 1 / 2 macron(bold(sigma))_c^top upright(bold(K))_e^(- 1) macron(bold(sigma))_c) . $
]
]

#proof-block(label-text: [Proof.], ends-with-block: false)[
Let $upright(bold(e))\(t\):= upright(bold(B)) upright(bold(q))\(t\)- upright(bold(p))\(t\)$ and $upright(bold(v))\(t\):= dot(upright(bold(q)))\(t\)$. Because $upright(bold(q)) in H^2\(0\,T\;bb(R)^N\)$ and $bold(sigma)\,upright(bold(p)) in H^1\(0\,T\;bb(R)^m\)$, testing (2) with $upright(bold(v))\(t\)$ and integrating from rest (3) over $\[0\,T\]$ gives the exact energy balance

#num-eq("11")[
$ integral_0^T\(upright(bold(b))^top upright(bold(v))\)thin u thin d t thick = thick 1 / 2 upright(bold(v))\(T\)^top upright(bold(M)) upright(bold(v))\(T\)+ 1 / 2 upright(bold(e))\(T\)^top upright(bold(K))_e upright(bold(e))\(T\)+ integral_0^T upright(bold(v))^top upright(bold(C)) upright(bold(v)) thin d t + integral_0^T D_(cal(K))\(dot(upright(bold(p)))\)thin d t\, $
]

using $bold(sigma)^top upright(bold(B)) upright(bold(v)) = bold(sigma)^top dot(upright(bold(e))) + bold(sigma)^top dot(upright(bold(p))) = frac(d, d t)\(1 / 2 upright(bold(e))^top upright(bold(K))_e upright(bold(e))\)+ D_(cal(K))\(dot(upright(bold(p)))\)$ a.e. By completing the square in the $upright(bold(C))$-metric,

#num-eq("12")[
$ gamma_C / 4 thin u\(t\)^2 -\(upright(bold(b))^top upright(bold(v))\(t\)\)u\(t\)+ upright(bold(v))\(t\)^top upright(bold(C)) upright(bold(v))\(t\)thick = thick lr(bar.v.double upright(bold(C))^(1\/2) upright(bold(v)) \( t \) - 1 / 2 u \( t \) upright(bold(C))^(- 1\/2) upright(bold(b)) bar.v.double)_2^2 thick gt.eq thick 0 #h(2em) upright("a.e. ") t . $
]

Integrating (12) on $\[0\,T\]$, multiplying by $4\/gamma_C$, and substituting (11) yields directly (with no division by $D_(upright("visc"))$):

#num-eq("13")[
$ integral_0^T u\(t\)^2 thin d t thick gt.eq thick 4 / gamma_C [integral_0^T \( upright(bold(b))^top upright(bold(v)) \) u thin d t - integral_0^T upright(bold(v))^top upright(bold(C)) upright(bold(v)) thin d t] thick = thick 4 / gamma_C (1 / 2 upright(bold(v)) \( T \)^top upright(bold(M)) upright(bold(v)) \( T \) + 1 / 2 upright(bold(e)) \( T \)^top upright(bold(K))_e upright(bold(e)) \( T \) + integral_0^T D_(cal(K)) \( dot(upright(bold(p))) \) thin d t) . $
]

By positive 1-homogeneity and convexity of $D_(cal(K))$, Jensen's inequality under the probability measure $d t\/T$ gives $D_(cal(K))\(upright(bold(p))\(T\)\)= T thin D_(cal(K))\(1 / T integral_0^T dot(upright(bold(p))) thin d t\)lt.eq T dot.op 1 / T integral_0^T D_(cal(K))\(dot(upright(bold(p)))\)thin d t = integral_0^T D_(cal(K))\(dot(upright(bold(p)))\)thin d t$. Now let $\(lambda\,macron(bold(sigma))\)$ be any statically admissible pair in (7) ($lambda gt.eq 0$, $macron(bold(sigma)) in cal(K)$, $upright(bold(B))^top macron(bold(sigma)) = lambda upright(bold(c))$). Applying Fenchel--Young to the elastic energy and (4) to $D_(cal(K))\(upright(bold(p))\(T\)\)$,

#num-eq("14")[
$ 1 / 2 upright(bold(e))\(T\)^top upright(bold(K))_e upright(bold(e))\(T\)+ D_(cal(K))\(upright(bold(p))\(T\)\)thick gt.eq thick macron(bold(sigma))^top\(upright(bold(e))\(T\)+ upright(bold(p))\(T\)\)- 1 / 2 macron(bold(sigma))^top upright(bold(K))_e^(- 1) macron(bold(sigma)) thick = thick lambda\(upright(bold(c))^top upright(bold(q))\(T\)\)- 1 / 2 macron(bold(sigma))^top upright(bold(K))_e^(- 1) macron(bold(sigma)) thick gt.eq thick lambda Delta - 1 / 2 macron(bold(sigma))^top upright(bold(K))_e^(- 1) macron(bold(sigma)) . $
]

Dropping $1 / 2 upright(bold(v))\(T\)^top upright(bold(M)) upright(bold(v))\(T\)gt.eq 0$ in (13) and taking the supremum over feasible $\(lambda\,macron(bold(sigma))\)$ proves (8). Dividing (8) by $Delta$ for any fixed feasible $\(lambda\,macron(bold(sigma))\)$, letting $Delta arrow.r oo$, and then taking the supremum over feasible $lambda$ yields (9), while evaluating (8) at $\(lambda_c^(upright("stat"))\(upright(bold(c))\)\,macron(bold(sigma))_c\)$ gives (10).
]

#remark-block[Remark 1 (Static feasibility vs.~dynamic attainment).][
Theorem 1 relies solely on #emph[static feasibility] and requires no static constraint qualification. Unlike static limit analysis, the zero-energy initial condition (3) is essential: arbitrary self-equilibrated initial stresses store initial elastic energy $E_0 > 0$, which enters (13) as a subtracted term $- E_0$ and can reduce the required external excitation. Moreover, (9) bounds the infimum from below without asserting attainment (an unreachable target has $cal(E)^(*)\(Delta\)= + oo$). Theorem 4 proves that (9) #emph[is] asymptotically sharp in the small-damping ($gamma_M arrow.b 0$) or stiffening ($kappa arrow.r oo$) limit on a two-mass elastoplastic system.
]

#statement-block[Corollary 1a (Mass-Proportional and Classical Damping).][
#emph[Let $\(omega_k^2\,bold(phi.alt)_k\)_(k = 1)^N$ be an $upright(bold(M))$-orthonormal eigenbasis solving $upright(bold(B))^top upright(bold(K))_e upright(bold(B)) bold(phi.alt)_k = omega_k^2 upright(bold(M)) bold(phi.alt)_k$ (chosen to simultaneously diagonalize $upright(bold(C))$ within any repeated eigenspaces), with $M_(upright("eff")\,k) :=\(upright(bold(b))^top bold(phi.alt)_k\)^2$.]

+ #emph[For mass-proportional damping $upright(bold(C)) = 2 gamma_M upright(bold(M))$ and rigid-base excitation $upright(bold(b)) = upright(bold(M)) bold(iota)$ with participating mass $M_(upright("tot")) := bold(iota)^top upright(bold(M)) bold(iota) = sum_(k = 1)^N M_(upright("eff")\,k)$, we have $gamma_C = M_(upright("tot"))\/\(2 gamma_M\)$ and]

#num-eq("15")[
$ liminf_(Delta arrow.r oo) frac(cal(E)^(*)\(Delta\), Delta) thick gt.eq thick frac(8 gamma_M thin lambda_c^(upright("stat"))\(upright(bold(c))\), M_(upright("tot"))) thick = : thick Lambda_(upright("DP"))\(upright(bold(c))\). $
]

#block[
#set enum(numbering: "1.", start: 2)
+ #emph[For any classically damped $upright(bold(C)) succ 0$ with modal damping rates $c_k := bold(phi.alt)_k^top upright(bold(C)) bold(phi.alt)_k > 0$ (including Rayleigh damping $c_k = alpha_M + beta_K omega_k^2$),]
]

#num-eq("16")[
$ gamma_C thick = thick sum_(k = 1)^N M_(upright("eff")\,k) / c_k . $
]
]

#proof-block(label-text: [Proof.], ends-with-block: false)[
In the $upright(bold(M))$-orthonormal basis $bold(Phi)$, $upright(bold(C))^(- 1) = bold(Phi) "diag"\(c_k^(- 1)\)bold(Phi)^top$, giving $gamma_C = upright(bold(b))^top upright(bold(C))^(- 1) upright(bold(b)) = sum_k\(upright(bold(b))^top bold(phi.alt)_k\)^2\/c_k$. For $c_k equiv 2 gamma_M$, $sum_k M_(upright("eff")\,k) = M_(upright("tot"))$.
]

When the higher-mode sum $sum_(k gt.eq 2) M_(upright("eff")\,k)\/c_k$ is small relative to $M_(upright("eff")\,1)\/c_1$ (as in Mode-1-dominated frames under constant modal damping ratio or Rayleigh damping where $c_k$ grows with $omega_k$), (16) gives $gamma_C approx M_(upright("eff")\,1)\/c_1$, bringing Theorem 1 even closer to the Mode-1 rectifier reference of Section 5.

#statement-block[Corollary 1b (Linear Kinematic Hardening).][
#emph[If the free energy is $psi\(upright(bold(e))\,upright(bold(p))\)= 1 / 2 upright(bold(e))^top upright(bold(K))_e upright(bold(e)) + 1 / 2 upright(bold(p))^top upright(bold(H)) upright(bold(p))$ with $upright(bold(H)) succ 0$ and yield law $bold(sigma) - upright(bold(H)) upright(bold(p)) in cal(K)$, $dot(upright(bold(p))) in N_(cal(K))\(bold(sigma) - upright(bold(H)) upright(bold(p))\)$, then for every $Delta > 0$,]

#num-eq("17")[
$ cal(E)^(*)\(Delta\)thick gt.eq thick 4 / gamma_C sup_(lambda gt.eq 0\,thick macron(bold(tau)) in cal(K)\,thick macron(bold(eta)) in bb(R)^m\
upright(bold(B))^top\(macron(bold(tau)) + macron(bold(eta))\)= lambda upright(bold(c))) (lambda Delta - 1 / 2 \( macron(bold(tau)) + macron(bold(eta)) \)^top upright(bold(K))_e^(- 1) \( macron(bold(tau)) + macron(bold(eta)) \) - 1 / 2 macron(bold(eta))^top upright(bold(H))^(- 1) macron(bold(eta))) . $
]

#emph[In particular, if $upright(bold(B))$ has full column rank, setting $macron(bold(tau)) = upright(bold(0))$ yields quadratic growth $cal(E)^(*)\(Delta\)gt.eq\(2\/gamma_C\)thin K_(upright("tan")\,upright(bold(c))) thin Delta^2$ with $K_(upright("tan")\,upright(bold(c))) :=\[upright(bold(c))^top\(upright(bold(B))^top\(upright(bold(K))_e^(- 1) + upright(bold(H))^(- 1)\)^(- 1) upright(bold(B))\)^(- 1) upright(bold(c))\]^(- 1)$.]
]

#proof-block(label-text: [Proof.], ends-with-block: false)[
Replace $1 / 2 upright(bold(e))^top upright(bold(K))_e upright(bold(e))$ in (11) by $psi\(upright(bold(e))\,upright(bold(p))\)$, apply Fenchel--Young separately to both quadratic terms using dual variables $macron(bold(tau)) + macron(bold(eta))$ and $macron(bold(eta))$, and combine with $D_(cal(K))\(upright(bold(p))\(T\)\)gt.eq macron(bold(tau))^top upright(bold(p))\(T\)$ to obtain (17). For full-column-rank $upright(bold(B))$ and $macron(bold(tau)) = upright(bold(0))$, minimizing $1 / 2 macron(bold(eta))^top\(upright(bold(K))_e^(- 1) + upright(bold(H))^(- 1)\)macron(bold(eta))$ subject to $upright(bold(B))^top macron(bold(eta)) = lambda upright(bold(c))$ yields $1 / 2 lambda^2\/K_(upright("tan")\,upright(bold(c)))$, and maximizing $lambda Delta - 1 / 2 lambda^2\/K_(upright("tan")\,upright(bold(c)))$ over $lambda gt.eq 0$ gives $1 / 2 K_(upright("tan")\,upright(bold(c))) Delta^2$ and hence $\(2\/gamma_C\)K_(upright("tan")\,upright(bold(c))) Delta^2$.
]

= 4. Rigid-Plastic Dynamic Limit Analysis and Base-Fuse Locking
In the rigid-plastic idealization ($upright(bold(K))_e = oo$, $upright(bold(B)) upright(bold(q)) equiv upright(bold(p))$), the functional $Phi\(upright(bold(w))\):= D_(cal(K))\(upright(bold(B)) upright(bold(w))\)$ is proper, convex, and lower semicontinuous on $bb(R)^N$. The strong formulation of Moreau's rigid-plastic sweeping process is the evolution variational inequality for $upright(bold(v)) = dot(upright(bold(q))) in H^1\(0\,T\;bb(R)^N\)$ with $upright(bold(v))\(0\)= upright(bold(0))$:

#num-eq("18")[
$ \(upright(bold(M)) dot(upright(bold(v))) + upright(bold(C)) upright(bold(v)) - upright(bold(b)) u\(t\)\)^top\(upright(bold(w)) - upright(bold(v))\(t\)\)+ D_(cal(K))\(upright(bold(B)) upright(bold(w))\)- D_(cal(K))\(upright(bold(B)) upright(bold(v))\(t\)\)thick gt.eq thick 0 #h(2em) forall thin upright(bold(w)) in bb(R)^N\,thick upright("a.e. ") t in\[0\,T\]. $
]

Because $upright(bold(M))^(- 1) partial Phi$ is maximal monotone in the $upright(bold(M))$-inner product and $upright(bold(M))^(- 1) upright(bold(C))$ is Lipschitz, classical maximal-monotone evolution theory (Brezis, 1973, Theorem 3.6; Moreau, 1976) ensures existence and uniqueness of the strong solution $upright(bold(v)) in H^1\(0\,T\;bb(R)^N\)$ of the variational inequality (18) for every $u in L^2\(0\,T\)$. Denote by $cal(E)_(upright("RP"))^(*)\(Delta\)$ the infimum (5) over solutions of (18) (working directly in the EVI formulation, with explicit yield-admissible stress lifting verified below for finite yield boxes in Theorem 2b).

#statement-block[Theorem 2 (Rigid-Plastic Dynamic Limit Analysis and Base-Fuse Locking).][
#emph[\(a) Single-Mechanism Rigid-Plastic Exactness.] Suppose $"dom"\(D_(cal(K)) compose upright(bold(B))\)= bb(R) upright(bold(v))_0$ is one-dimensional with $upright(bold(b))^top upright(bold(v))_0 > 0$, $upright(bold(c))^top upright(bold(v))_0 > 0$, and $0 < D_(cal(K))\(upright(bold(B)) upright(bold(v))_0\)< oo$. Then for arbitrary $upright(bold(C)) succ 0$ and closed convex $cal(K) in.rev upright(bold(0))$,

#num-eq("19")[
$ cal(E)_(upright("RP"))^(*)\(Delta\)thick gt.eq thick Lambda_(upright("RP"))\(upright(bold(v))_0\;upright(bold(c))\)thin Delta quad forall thin Delta > 0\,#h(2em) lim_(Delta arrow.r oo) frac(cal(E)_(upright("RP"))^(*)\(Delta\), Delta) thick = thick Lambda_(upright("RP"))\(upright(bold(v))_0\;upright(bold(c))\):= frac(4 thin\(upright(bold(v))_0^top upright(bold(C)) upright(bold(v))_0\)thin D_(cal(K))\(upright(bold(B)) upright(bold(v))_0\), \(upright(bold(b))^top upright(bold(v))_0\)^2 thin\(upright(bold(c))^top upright(bold(v))_0\)) . $
]

#emph[\(b) Global Rigid-Plastic Base-Fuse Locking.] Consider an $N$-story rigid-plastic shear frame ($upright(bold(B)) upright(bold(v)) =\(v_1\,v_2 - v_1\,dots.h\,v_N - v_(N - 1)\)^top$) with diagonal mass matrix $upright(bold(M)) = "diag"\(m_1\,dots.h\,m_N\)$ ($m_j > 0$), mass-proportional damping $upright(bold(C)) = 2 gamma_M upright(bold(M))$, rigid-base loading $upright(bold(b)) = upright(bold(M)) upright(bold(1))$, initial condition $upright(bold(q))\(0\)= upright(bold(v))\(0\)= upright(bold(0))$, and product yield box $cal(K) = product_(j = 1)^N\[- F_(y\,j)^(-)\,+ F_(y\,j)^(+)\]$ ($F_(y\,j)^plus.minus > 0$). Let $M_j^(+) := sum_(r = j)^N m_r$ ($M_1^(+) = M_(upright("tot"))$) and $lambda_(c\,j)^plus.minus := F_(y\,j)^plus.minus\/M_j^(+)$. If Story 1 is weakest under uniform mass-proportional loading in both directions,

#num-eq("20")[
$ lambda_(c\,1)^(+) lt.eq lambda_(c\,j)^(+) quad upright("and") quad lambda_(c\,1)^(-) lt.eq lambda_(c\,j)^(-) #h(2em) forall thin j = 2\,dots.h\,N\, $
]

then for every $T > 0$ and every $u in L^2\(0\,T\)$, every strong solution $upright(bold(v)) in H^1\(0\,T\;bb(R)^N\)$ of (18) from rest satisfies:

+ The relative kinetic energy $cal(V)\(t\):= 1 / 2 sum_(r = 1)^N m_r\(v_r\(t\)- macron(v)\(t\)\)^2$, with $macron(v)\(t\):= M_(upright("tot"))^(- 1) sum_(r = 1)^N m_r v_r\(t\)$, obeys

#num-eq("21")[
$ frac(d cal(V), d t) + 4 gamma_M cal(V) + sum_(j = 2)^N M_j^(+) min #h(-0.167em) #scale(x: 120%, y: 120%)[\(] lambda_(c\,j)^(+) - lambda_(c\,1)^(+)\,thick lambda_(c\,j)^(-) - lambda_(c\,1)^(-) #scale(x: 120%, y: 120%)[\)] thin\|dot(p)_j\|thick lt.eq thick 0 #h(2em) upright("a.e. ") t in\[0\,T\]. $
]

#block[
#set enum(numbering: "1.", start: 2)
+ Hence $cal(V)\(t\)equiv 0$, $v_1\(t\)equiv dots.h equiv v_N\(t\)$, and #strong[all upper stories remain rigidly locked ($p_2\(t\)equiv dots.h equiv p_N\(t\)equiv 0$)] for all $t in\[0\,T\]$ and every $u in L^2\(0\,T\)$ (recovering uniqueness directly within the 1D rigid-body subspace).
+ For target roof displacement $q_N\(T\)gt.eq Delta$ ($upright(bold(c)) = upright(bold(e))_N$),
]

#num-eq("22")[
$ cal(E)_(upright("RP"))^(*)\(Delta\)thick gt.eq thick 8 gamma_M lambda_(c\,1)^(+) thin Delta thick = thick frac(8 gamma_M F_(y\,1)^(+), M_(upright("tot"))) thin Delta quad forall thin Delta > 0\,#h(2em) lim_(Delta arrow.r oo) frac(cal(E)_(upright("RP"))^(*)\(Delta\), Delta) thick = thick 8 gamma_M lambda_(c\,1)^(+) . $
]
]

#proof-block(label-text: [Proof.], ends-with-block: false)[
#emph[\(a)] Since $upright(bold(v))\(t\)= dot(alpha)\(t\)upright(bold(v))_0$ with $alpha\(0\)= 0$ and $alpha\(T\)\(upright(bold(c))^top upright(bold(v))_0\)gt.eq Delta > 0$, testing (18) with $upright(bold(w)) = upright(bold(0))$ and $upright(bold(w)) = 2 upright(bold(v))\(t\)$ yields the exact scalar power balance $L_v u dot(alpha) = M_v dot(alpha) dot.double(alpha) + C_v dot(alpha)^2 + D_(cal(K))\(dot(alpha) upright(bold(B)) upright(bold(v))_0\)$ a.e., where $M_v = upright(bold(v))_0^top upright(bold(M)) upright(bold(v))_0$, $C_v = upright(bold(v))_0^top upright(bold(C)) upright(bold(v))_0$, $L_v = upright(bold(b))^top upright(bold(v))_0$. Completing the square $u^2 =\(u - frac(2 C_v, L_v) dot(alpha)\)^2 + frac(4 C_v, L_v^2)\(L_v u dot(alpha) - C_v dot(alpha)^2\)$, integrating on $\[0\,T\]$, applying 1-homogeneity--convexity Jensen $integral_0^T D_(cal(K))\(dot(alpha) upright(bold(B)) upright(bold(v))_0\)thin d t gt.eq T thin D_(cal(K))\(frac(alpha\(T\), T) upright(bold(B)) upright(bold(v))_0\)= alpha\(T\)D_(cal(K))\(upright(bold(B)) upright(bold(v))_0\)$ (since $alpha\(T\)> 0$), and dropping $1 / 2 M_v dot(alpha)\(T\)^2 gt.eq 0$ proves the lower bound in (19). For attainment, fix $t_0 > 0$, set $macron(alpha) := D_(cal(K))\(upright(bold(B)) upright(bold(v))_0\)\/C_v > 0$, and for all $Delta > 1 / 2 macron(alpha) t_0\(upright(bold(c))^top upright(bold(v))_0\)$ prescribe the piecewise-linear $W^(1\,oo)$ velocity $dot(alpha)\(t\)= macron(alpha) min\(t\/t_0\,1\)$ on $\[0\,T\]$ with $T = t_0 +\(Delta\/\(upright(bold(c))^top upright(bold(v))_0\)- 1 / 2 macron(alpha) t_0\)\/macron(alpha) > t_0$. Because $"dom"\(D_(cal(K)) compose upright(bold(B))\)= bb(R) upright(bold(v))_0$, setting $u\(t\)= L_v^(- 1)\[M_v dot.double(alpha) + C_v dot(alpha) + D_(cal(K))\(upright(bold(B)) upright(bold(v))_0\)\]in L^2\(0\,T\)$ satisfies (18) for all $upright(bold(w)) in bb(R)^N$, with $u\(t\)equiv 2 C_v macron(alpha)\/L_v$ on $\[t_0\,T\]$ so $integral_0^T u^2 thin d t = Lambda_(upright("RP"))\(upright(bold(v))_0\;upright(bold(c))\)thin Delta + O\(1\)$.

#emph[\(b)] Testing (18) at a.e. $t$ with the admissible rigid-body velocity $upright(bold(w)) = macron(v)\(t\)upright(bold(1)) in bb(R)^N$ gives

#num-eq("23")[
$ \(upright(bold(M)) dot(upright(bold(v))) + 2 gamma_M upright(bold(M)) upright(bold(v)) - upright(bold(M)) upright(bold(1)) u\)^top\(upright(bold(v)) - macron(v) upright(bold(1))\)+ D_(cal(K))\(upright(bold(B)) upright(bold(v))\)- D_(cal(K))\(upright(bold(B))\(macron(v) upright(bold(1))\)\)thick lt.eq thick 0 . $
]

Because $sum_(r = 1)^N m_r\(v_r - macron(v)\)= 0$, the external input vanishes ($\(upright(bold(M)) upright(bold(1)) u\)^top\(upright(bold(v)) - macron(v) upright(bold(1))\)= 0$), inertia equals $frac(d cal(V), d t)$, and damping equals $4 gamma_M cal(V)$. Writing $D_j\(z\):= max\(F_(y\,j)^(+) z\,- F_(y\,j)^(-) z\)$, note that $upright(bold(B))\(macron(v) upright(bold(1))\)=\(macron(v)\,0\,dots.h\,0\)^top$ activates only Story 1, so $D_(cal(K))\(upright(bold(B))\(macron(v) upright(bold(1))\)\)= D_1\(macron(v)\)$ identically. Exchanging summation order in $v_r - v_1 = sum_(j = 2)^r dot(p)_j$ gives $macron(v) = v_1 + sum_(j = 2)^N\(M_j^(+)\/M_(upright("tot"))\)dot(p)_j$. By subadditivity and positive homogeneity of $D_1$,

#num-eq("24")[
$ D_(cal(K))\(upright(bold(B)) upright(bold(v))\)- D_(cal(K))\(upright(bold(B))\(macron(v) upright(bold(1))\)\)thick = thick D_1\(v_1\)+ sum_(j = 2)^N D_j\(dot(p)_j\)- D_1\(macron(v)\)thick gt.eq thick sum_(j = 2)^N (D_j \( dot(p)_j \) - M_j^(+) / M_(upright("tot")) D_1 \( dot(p)_j \))\, $
]

whose $j$-th summand equals $M_j^(+)\(lambda_(c\,j)^(+) - lambda_(c\,1)^(+)\)dot(p)_j$ for $dot(p)_j gt.eq 0$ and $M_j^(+)\(lambda_(c\,j)^(-) - lambda_(c\,1)^(-)\)\|dot(p)_j\|$ for $dot(p)_j < 0$. Substituting (24) into (23) proves (21). Integrating $frac(d, d t)\(e^(4 gamma_M t) cal(V)\)lt.eq 0$ from $cal(V)\(0\)= 0$ yields $cal(V) equiv 0$, hence $v_1 equiv dots.h equiv v_N$ and $p_2 equiv dots.h equiv p_N equiv 0$. The lower bound in (22) then follows from the scalar square-completion of Part (a) along $upright(bold(v))\(t\)= v_1\(t\)upright(bold(1))$. To lift the scalar ramp-and-slide attainment construction to the full finite-strength $N$-story system (where $"dom"\(D_(cal(K)) compose upright(bold(B))\)= bb(R)^N$), let $v_1\(t\)$ and $s_1\(t\)in\[- F_(y\,1)^(-)\,+ F_(y\,1)^(+)\]$ solve the 1-DOF base-slider problem under $u\(t\)$ and set $v_r\(t\):= v_1\(t\)$, $s_j\(t\):=\(M_j^(+)\/M_(upright("tot"))\)s_1\(t\)$ ($j = 1\,dots.h\,N$), with the roof-free convention $s_(N + 1)\(t\)equiv 0$. Then $s_j - s_(j + 1) =\(m_j\/M_(upright("tot"))\)s_1$, so every floor equation $m_j\(dot(v)_1 + 2 gamma_M v_1\)+ s_j - s_(j + 1) = m_j u$ holds identically, while (20) guarantees $- F_(y\,j)^(-) lt.eq s_j\(t\)lt.eq + F_(y\,j)^(+)$ for all $j gt.eq 2$, proving (22).
]

#remark-block[Remark 2 (Decoupling roof displacement from center-of-mass motion).][
Under the center-of-mass target $upright(bold(c))_(upright("com")) := M_(upright("tot"))^(- 1) upright(bold(M)) upright(bold(1))$, Theorem 1 bounds the #emph[asymptotic] large-$Delta$ slope by $Lambda_(upright("DP"))\(upright(bold(c))_(upright("com"))\)= 8 gamma_M lambda_(c\,1)^(+)$ even with finite elasticity (small reachable elastic displacements can scale as $O\(Delta^2\)$). Under $upright(bold(K))_e = oo$, Theorem 2b locks $q_N equiv macron(q)$, forcing roof displacement to pay $8 gamma_M lambda_(c\,1)^(+) thin Delta$. Whenever the roof story is also weaker in raw shear ($F_(y\,N)^(+) < F_(y\,1)^(+)$, as in tapered frames with $1 < F_(y\,1)^(+)\/F_(y\,N)^(+) < M_(upright("tot"))\/m_N$\; note (20) alone does not force $F_(y\,N)^(+) < F_(y\,1)^(+)$), finite elasticity can decouple roof displacement $q_N$ from $macron(q)$ and undercut Theorem 2b's locked floor.
]

#statement-block[Corollary 2c (Exact Rigid-Plastic Lower Bounds for Multi-DOF Subspaces and Finite Lower Strength).][
+ #emph[Projected Top-Subspace Lower Bound (Clamped Elastic Lower Region).] Suppose a clamped lower subregion is linearly elastic ($cal(K)_(upright("lower"))$ unrestricted), so rigidifying $upright(bold(K))_e arrow.r oo$ restricts admissible rigid-plastic velocities to $V_(upright("top")) := ker upright(bold(B))_(upright("lower")) = "range"\(upright(bold(P))\)$ for a full-column-rank basis matrix $upright(bold(P)) in bb(R)^(N times d_(upright("top")))$ ($d_(upright("top")) gt.eq 1$) with $upright(bold(P))^top upright(bold(b)) eq.not upright(bold(0))$ (e.g., the 2-DOF top segment of a Timoshenko wall or the 6-DOF roof row of a Q4 FEM wall). Applying the passivity step (12)--(14) on $V_(upright("top"))$ with $upright(bold(C)) = 2 gamma_M upright(bold(M))$, projected mass matrix $upright(bold(M))_(upright("top")) := upright(bold(P))^top upright(bold(M)) upright(bold(P))$, and projected load $upright(bold(b))_(upright("top")) := upright(bold(P))^top upright(bold(b))$ proves the non-asymptotic lower bound (without asserting attainment for $d_(upright("top")) > 1$)

#num-eq("25")[
$ cal(E)_(upright("RP"))^(*)\(Delta\)thick gt.eq thick frac(8 gamma_M thin lambda_c^(upright("stat"))\(upright(bold(P))^top upright(bold(c))\;V_(upright("top"))\), m_(upright("top"))) thin Delta quad forall thin Delta > 0\,#h(2em) m_(upright("top")) := upright(bold(b))_(upright("top"))^top upright(bold(M))_(upright("top"))^(- 1) upright(bold(b))_(upright("top")) . $
]

#block[
#set enum(numbering: "1.", start: 2)
+ #emph[Finite Lower-Story Strength Bound for Shear Frames.] For an $N$-story ($N gt.eq 2$) rigid-plastic shear frame under rigid-base excitation $upright(bold(b)) = upright(bold(M)) upright(bold(1))$ with $upright(bold(C)) = 2 gamma_M upright(bold(M))$, finite lower capacities $min_(j < N) F_(y\,j)^plus.minus gt.eq F_L > 0$, and top capacities $\[- F_(-)\,+ F_(+)\]$, every trajectory reaching $q_N\(T\)gt.eq Delta$ obeys
]

#num-eq("26")[
$ cal(E)_(upright("RP"))^(*)\(Delta\)thick gt.eq thick frac(8 gamma_M F_(+), m_N +\(F_(+) + F_(-)\)M_(upright("tot"))\/F_L) thin Delta . $
]
]

#proof-block(label-text: [Proof.], ends-with-block: false)[
Part 1 restricts (12)--(14) verbatim to $upright(bold(v)) in V_(upright("top"))$ (with $upright(bold(e)) equiv upright(bold(0))$). For Part 2, full-frame passivity (13) bounds $E := integral_0^T u^2 thin d t gt.eq frac(8 gamma_M F_L, M_(upright("tot"))) integral_0^T sum_(j = 1)^(N - 1)\|dot(p)_j\|thin d t gt.eq frac(8 gamma_M F_L, M_(upright("tot"))) integral_0^T\|v_(N - 1)\|thin d t$. Meanwhile, completing the square in the top-mass equation $m_N\(dot(v)_N + 2 gamma_M v_N\)+ s_N = m_N u$ gives $frac(m_N, 8 gamma_M) E gt.eq integral_0^T s_N v_N thin d t = integral_0^T\[D_N\(v_N - v_(N - 1)\)+ s_N v_(N - 1)\]thin d t$. Because $+ F_(+) in\[- F_(-)\,+ F_(+)\]$, $D_N\(v_N - v_(N - 1)\)gt.eq F_(+)\(v_N - v_(N - 1)\)$, so $s_N v_N gt.eq F_(+) v_N +\(s_N - F_(+)\)v_(N - 1) gt.eq F_(+) v_N -\(F_(+) + F_(-)\)\|v_(N - 1)\|$. Integrating over $\[0\,T\]$ yields $frac(m_N, 8 gamma_M) E gt.eq F_(+) Delta -\(F_(+) + F_(-)\)frac(M_(upright("tot")), 8 gamma_M F_L) E$\; rearranging gives (26).
]

= 5. Elastoplastic Inertial Modal Rectification, Gram--Coherence Bounds, and Exact Singular Stiffness Weakening
== 5.1 Unconditional Periodic Gram--Coherence Lower Bound
On a periodic elastoplastic orbit, distinct elastic modes need not be strictly orthogonal in $L^2\(0\,T_p\)$ because net plastic drift introduces nonzero cycle-averaged velocities and yielding leaks harmonics across modes. The following theorem avoids any orthogonality hypothesis by retaining the exact modal velocity Gram matrix.

#statement-block[Theorem 3 (Unconditional Periodic Gram--Coherence Lower Bound).][
#emph[Under (A1)--(A3), assume $upright(bold(C))$ is classically damped with $upright(bold(M))$-orthonormal eigenpairs $\(omega_k^2\,bold(phi.alt)_k\)_(k = 1)^N$, modal damping rates $c_k = bold(phi.alt)_k^top upright(bold(C)) bold(phi.alt)_k > 0$, participation scalars $L_k := upright(bold(b))^top bold(phi.alt)_k$, and effective masses $M_(upright("eff")\,k) = L_k^2$. Let $\(upright(bold(q))\,upright(bold(p))\)$ solve (2) on $\[0\,T_p\]$ with periodic velocity and elastic strain ($upright(bold(v))\(T_p\)= upright(bold(v))\(0\)$, $upright(bold(e))\(T_p\)= upright(bold(e))\(0\)$) and nonzero plastic advance $Delta upright(bold(p)) := upright(bold(p))\(T_p\)- upright(bold(p))\(0\)eq.not upright(bold(0))$. Let $dot(eta)_k\(t\):= bold(phi.alt)_k^top upright(bold(M)) upright(bold(v))\(t\)$, define the modal Gram matrix $G_(j k) := integral_0^(T_p) dot(eta)_j dot(eta)_k thin d t$, viscous shares $alpha_k := c_k G_(k k)\/D_(upright("visc"))$ ($sum_k alpha_k = 1$, $D_(upright("visc")) = sum_k c_k G_(k k) > 0$), and pairwise correlations $rho_(j k) := G_(j k)\/sqrt(G_(j j) G_(k k)) in\[- 1\,1\]$ (set $rho_(j k) = 0$ if $G_(j j) G_(k k) = 0$). Define the trajectory-specific coherent damping-mass metric]

#num-eq("27")[
$ overline(gamma)_(upright("coh")) thick := thick lr(bar.v.double upright(bold(b))^top upright(bold(v)) bar.v.double)_(L^2\(0\,T_p\))^2 / D_(upright("visc")) thick = thick sum_(k = 1)^N alpha_k M_(upright("eff")\,k) / c_k + sum_(j eq.not k) rho_(j k) "sgn"\(L_j L_k\)sqrt(alpha_j alpha_k frac(M_(upright("eff")\,j) M_(upright("eff")\,k), c_j c_k)) thick lt.eq thick gamma_C . $
]

#emph[Then]

#num-eq("28")[
$ integral_0^(T_p) u\(t\)^2 thin d t thick gt.eq thick 4 / overline(gamma)_(upright("coh")) integral_0^(T_p) D_(cal(K))\(dot(upright(bold(p)))\(t\)\)thin d t thick gt.eq thick 4 / overline(gamma)_(upright("coh")) thin D_(cal(K))\(Delta upright(bold(p))\)thick gt.eq thick 0 . $
]

#emph[In particular (Corollary 3a), whenever the active modal velocities are mutually $L^2\(0\,T_p\)$-orthogonal ($rho_(j k) = 0$ for all $j eq.not k$),]

#num-eq("29")[
$ integral_0^(T_p) u\(t\)^2 thin d t thick gt.eq thick frac(4, sum_(k = 1)^N alpha_k\(M_(upright("eff")\,k)\/c_k\)) thin D_(cal(K))\(Delta upright(bold(p))\)thick gt.eq thick frac(4, max_(1 lt.eq k lt.eq N)\(M_(upright("eff")\,k)\/c_k\)) thin D_(cal(K))\(Delta upright(bold(p))\). $
]
]

#proof-block(label-text: [Proof.], ends-with-block: false)[
Testing (2) with $upright(bold(v))\(t\)$ on $\[0\,T_p\]$ from an arbitrary initial state yields the energy balance $W_(upright("in")) =\(E_(upright("mech"))\(T_p\)- E_(upright("mech"))\(0\)\)+ D_(upright("visc")) + D_(upright("plast"))$ (the arbitrary-initial-state counterpart of (11)). Because $upright(bold(v))\(T_p\)= upright(bold(v))\(0\)$ and $upright(bold(e))\(T_p\)= upright(bold(e))\(0\)$, $Delta E_(upright("mech")) = 0$, leaving $W_(upright("in")) = D_(upright("visc")) + D_(upright("plast"))$ with $D_(upright("plast")) = integral_0^(T_p) D_(cal(K))\(dot(upright(bold(p)))\)thin d t gt.eq D_(cal(K))\(Delta upright(bold(p))\)gt.eq 0$. Also $Delta upright(bold(p)) eq.not upright(bold(0))$ and $upright(bold(e))\(T_p\)= upright(bold(e))\(0\)$ imply $upright(bold(B))\(upright(bold(q))\(T_p\)- upright(bold(q))\(0\)\)= Delta upright(bold(p)) eq.not upright(bold(0))$, so $upright(bold(v)) equiv.not upright(bold(0))$ and $D_(upright("visc")) > 0$. Consequently $W_(upright("in")) = D_(upright("visc")) + D_(upright("plast")) gt.eq D_(upright("visc")) > 0$, which forces $lr(bar.v.double upright(bold(b))^top upright(bold(v)) bar.v.double)_(L^2) > 0$ and $overline(gamma)_(upright("coh")) > 0$. Expanding $upright(bold(b))^top upright(bold(v)) = sum_k L_k dot(eta)_k$ gives $lr(bar.v.double upright(bold(b))^top upright(bold(v)) bar.v.double)_(L^2)^2 = sum_(j\,k) L_j L_k G_(j k) = overline(gamma)_(upright("coh")) thin D_(upright("visc"))$. By $L^2\(0\,T_p\)$ Cauchy--Schwarz and AM--GM,

$ 2 sqrt(D_(upright("visc")) D_(upright("plast"))) thick lt.eq thick D_(upright("visc")) + D_(upright("plast")) thick = thick integral_0^(T_p)\(upright(bold(b))^top upright(bold(v))\)u thin d t thick lt.eq thick lr(bar.v.double upright(bold(b))^top upright(bold(v)) bar.v.double)_(L^2) lr(bar.v.double u bar.v.double)_(L^2) thick = thick sqrt(overline(gamma)_(upright("coh")) thin D_(upright("visc")) thin E_u) . $

Dividing by $sqrt(overline(gamma)_(upright("coh")) thin D_(upright("visc"))) > 0$ and squaring proves (28). The upper bound $overline(gamma)_(upright("coh")) lt.eq gamma_C$ follows from applying Cauchy--Schwarz to $sum_k\(L_k\/sqrt(c_k)\)\(sqrt(c_k) dot(eta)_k\)$ pointwise in time, while setting $rho_(j k) = 0$ yields (29).
]

== 5.2 Limiting Sharpness of the Passivity Bound and Discontinuous Singular Stiffness Limit
We now prove our central analytical theorem: on a canonical two-mass elastic-base/rigid-plastic-top structure, finite elastic compliance attains limiting sharpness of Theorem 1's passivity bound as $gamma_M arrow.b 0$ and creates a strict #emph[discontinuity at $k_1 = oo$] for every fixed $Delta > 0$ and $gamma_M > 0$ between the optimized finite-stiffness limit $kappa arrow.r oo$ and imposing the rigid constraint $k_1 = oo$ at the outset, with unbounded elasticity weakening as $m_1\/m_2 arrow.r oo$.

Consider two masses $m_1\,m_2 > 0$ ($M := m_1 + m_2$) with mass-proportional damping $upright(bold(C)) = 2 gamma_M upright(bold(M))$, a linear elastic base spring of stiffness $k_1 in\(0\,oo\)$, and a rigid-plastic top slider ($k_2 = oo$, $p_2 = q_2 - q_1$) with strictly asymmetric yield capacities $0 < F_y^(+) < F_y^(-)$. In the stuck phase ($dot(p)_2 = 0$), both masses move rigidly with natural frequency $omega_0 := sqrt(k_1\/M)$:

#num-eq("30")[
$ dot.double(q)_1 + 2 gamma_M dot(q)_1 + omega_0^2 q_1 = u\(t\)\,#h(2em) s_2 = m_2 omega_0^2 q_1 in\[- F_y^(-)\,+ F_y^(+)\]\, $
]

so forward lift-off occurs when $q_1$ crosses $Q_c := F_y^(+)\/\(m_2 omega_0^2\)$. During forward slip ($dot(p)_2 > 0$, $s_2 = + F_y^(+)$), the masses obey the decoupled linear ODEs

#num-eq("31")[
$ m_1\(dot.double(q)_1 + 2 gamma_M dot(q)_1\)+ k_1 q_1 = m_1 u\(t\)+ F_y^(+)\,#h(2em) m_2\(dot.double(q)_2 + 2 gamma_M dot(q)_2\)= m_2 u\(t\)- F_y^(+) . $
]

Denote by $cal(E)_(upright("EP"))^(*)\(Delta\;k_1\,gamma_M\)$ the minimum $L^2$ energy from rest to reach $q_2\(T\)gt.eq Delta$, and set $underline(Lambda)_(upright("EP"))\(k_1\;gamma_M\):= liminf_(Delta arrow.r oo) cal(E)_(upright("EP"))^(*)\(Delta\;k_1\,gamma_M\)\/Delta$ and $overline(Lambda)_(upright("EP"))\(k_1\;gamma_M\):= limsup_(Delta arrow.r oo) cal(E)_(upright("EP"))^(*)\(Delta\;k_1\,gamma_M\)\/Delta$.

#statement-block[Theorem 4 (Limiting Sharpness of Passivity, Fixed-$Delta$ Singular Stiffness Limit, and Unbounded Weakening).][
#emph[Fix arbitrary $m_1\,m_2 > 0$, $k_1 > 0$, and $0 < F_y^(+) < F_y^(-)$.]

+ #emph[\(Hybrid Lower Bound and Rigid-Plastic Lower Bound/Slope.)] For every $gamma_M > 0$ and $Delta > 0$,

#num-eq("32")[
$ cal(E)_(upright("EP"))^(*)\(Delta\;k_1\,gamma_M\)thick gt.eq thick frac(8 gamma_M, M) (F_y^(+) Delta - frac(\(F_y^(+)\)^2, 2 k_1))\,#h(2em) cal(E)_(upright("RP"))^(*)\(Delta\;oo\,gamma_M\)thick gt.eq thick frac(8 gamma_M F_y^(+), m_2) thin Delta\, $
]

with exact rigid-plastic asymptotic slope $Lambda_(upright("RP"))\(oo\;gamma_M\)= 8 gamma_M F_y^(+)\/m_2$.

#block[
#set enum(numbering: "1.", start: 2)
+ #emph[\(Constructive Limiting-Sharpness Upper Bound as $gamma_M arrow.b 0$\.)] There exist constants $gamma_0 > 0$ and $C_0 > 0$ (depending only on $m_1\,m_2\,k_1\,F_y^(+)\,F_y^(-)$) such that for every $gamma_M in\(0\,gamma_0\)$, an explicit family of piecewise-smooth from-rest controls $u_Delta in L^2\(0\,T_Delta\)$ achieves
]

#num-eq("33")[
$ frac(8 gamma_M F_y^(+), m_1 + m_2) thick lt.eq thick underline(Lambda)_(upright("EP"))\(k_1\;gamma_M\)thick lt.eq thick overline(Lambda)_(upright("EP"))\(k_1\;gamma_M\)thick lt.eq thick frac(8 gamma_M F_y^(+), m_1 + m_2) #scale(x: 120%, y: 120%)[\(] 1 + C_0 gamma_M^(3\/4) #scale(x: 120%, y: 120%)[\)] . $
]

In particular,

#num-eq("34")[
$ lim_(gamma_M arrow.b 0) frac(underline(Lambda)_(upright("EP"))\(k_1\;gamma_M\), gamma_M) thick = thick lim_(gamma_M arrow.b 0) frac(overline(Lambda)_(upright("EP"))\(k_1\;gamma_M\), gamma_M) thick = thick frac(8 F_y^(+), m_1 + m_2) . $
]

#block[
#set enum(numbering: "1.", start: 3)
+ #emph[\(Exact Fixed-$Delta$ and Asymptotic Discontinuity at $k_1 = oo$\.)] Under stiffness scaling $k_1 mapsto kappa k_1$ ($kappa > 0$), the exact dimensional invariance $cal(E)_(upright("EP"))^(*)\(Delta\;kappa k_1\,gamma_M\)= kappa^(- 1\/2) cal(E)_(upright("EP"))^(*)\(kappa Delta\;k_1\,gamma_M\/sqrt(kappa)\)$ holds for all $Delta\,gamma_M\,kappa > 0$. Consequently, for every #strong[fixed] $Delta > 0$ and #strong[fixed] $gamma_M > 0$,
]

#num-eq("35a")[
$ lim_(kappa arrow.r oo) cal(E)_(upright("EP"))^(*)\(Delta\;kappa k_1\,gamma_M\)thick = thick frac(8 gamma_M F_y^(+), m_1 + m_2) thin Delta thick < thick frac(8 gamma_M F_y^(+), m_2) thin Delta thick lt.eq thick cal(E)_(upright("RP"))^(*)\(Delta\;oo\,gamma_M\)\, $
]

and identically for the large-displacement lower and upper slopes,

#num-eq("35b")[
$ lim_(kappa arrow.r oo) underline(Lambda)_(upright("EP"))\(kappa k_1\;gamma_M\)thick = thick lim_(kappa arrow.r oo) overline(Lambda)_(upright("EP"))\(kappa k_1\;gamma_M\)thick = thick frac(8 gamma_M F_y^(+), m_1 + m_2) thick = thick frac(m_2, m_1 + m_2) thin Lambda_(upright("RP"))\(oo\;gamma_M\)thick < thick Lambda_(upright("RP"))\(oo\;gamma_M\). $
]

#block[
#set enum(numbering: "1.", start: 4)
+ #emph[\(Unbounded Weakening Quantifier.)] For any prescribed factor $R > 1$, any $gamma_M > 0$, and any $m_1\/m_2 > R - 1$, there exists $kappa_(*)\(m_1\,m_2\,k_1\,F_y^plus.minus\,gamma_M\,R\)< oo$ such that $Lambda_(upright("RP"))\(oo\;gamma_M\)\/overline(Lambda)_(upright("EP"))\(kappa k_1\;gamma_M\)> R$ for all $kappa gt.eq kappa_(*)$.
]
]

#emph[Proof architecture (complete six-step proof in Appendix A, equations (A.1)--(A.6)).] The constructive upper bound decomposes each periodic cycle into two exact phases (Figure 2): (i) an #strong[unforced coasting-slip arc] ($u equiv 0$ on $\[0\,tau_s\]$) launched from $\(q_1\,v_1\)=\(Q_c\,+ delta v^(*)\)$, whose grazing degeneracy is desingularized by an Implicit Function Theorem root giving slip $Delta p_2 = Theta\(\(delta v^(*)\)^4\)$ and viscous slip loss $D_(upright("visc"))^(upright("slip")) = O\(gamma_M\(delta v^(*)\)^3\)$ at zero control cost; followed by (ii) an #strong[exact time-reversal stuck pumping spiral] ($u = 4 gamma_M dot(q)_1$ on $\[tau_s\,T_p\]$) whose control energy equals $frac(8 gamma_M, M)\(E\(T_p\)- E\(tau_s\)\)$ identically with zero remainder. An Intermediate Value Theorem shoot fixes $delta v^(*) = Theta\(gamma_M^(1\/4)\)$ so $E\(T_p\)= E_0\(delta v^(*)\)$ while the strict asymmetry $F_y^(-) > F_y^(+)$ certifies zero reverse yield, leaving a cycle gap $D_(upright("visc"))^(upright("slip"))\/\(F_y^(+) Delta p_2\)= O\(gamma_M^(3\/4)\)$\; a monotonic cubic launch from rest and exact $kappa^(- 1\/2)$ stiffness rescaling then prove (33)--(35b) and Part 4.

#remark-block[Remark 3 (Control scaling in (35a), explicit duration caps, and $H^1$ input-rate regularization).][
Inspecting Appendix A (Step 6) exposes the exact physical control scaling that achieves the fixed-target stiffness discontinuity (35a) at fixed $Delta\,gamma_M > 0$: under stiffness scaling $k_1 mapsto kappa k_1$, the attaining sequence uses carrier frequency $omega_0\(kappa\)= sqrt(kappa) thin omega_0 = O\(sqrt(kappa)\)$, amplitude $\|u\(t\)\|= O\(gamma_M\/sqrt(kappa)\)$, cycle count $K\(kappa\)= Theta\(kappa^(3\/2) Delta\/gamma_M\)$, and #strong[physical duration $T_(upright("phys"))\(kappa\)= Theta\(kappa Delta\/gamma_M\)= O\(kappa\)$] (while the cubic launch takes only $O\(kappa^(- 3\/8)\)$ physical time). This scaling clarifies exactly what survives under physical horizon or bandwidth limits:

+ #emph[Explicit duration cap $T lt.eq T_max$:] By Cauchy--Schwarz on $dot(E) lt.eq sqrt(M) sqrt(2 E) thin\|u\|$ from rest, every trajectory on $\[0\,T_max\]$ obeys $integral_0^(T_max) u^2 thin d t gt.eq frac(2, M T_max)\(F_y^(+) Delta - frac(\(F_y^(+)\)^2, 2 kappa k_1)\)arrow.r frac(2 F_y^(+), M T_max) Delta$, which already exceeds Theorem 4's free-horizon limit $frac(8 gamma_M F_y^(+), M) Delta$ whenever $T_max <\(4 gamma_M\)^(- 1)$. More sharply, avoiding reverse yield caps the single-cycle unforced grazing slip at $O\(kappa^(- 1)\)$, so over $O\(sqrt(kappa) thin T_max\)$ cycles at fixed $T_max$ Appendix A's resonant flywheel accumulates at most $O\(kappa^(- 1\/2) T_max\)arrow.r 0$ physical drift; achieving fixed $Delta$ on a fixed horizon $T_max$ therefore breaks the $O\(kappa^(- 1\/2)\)$ resonant pumping scaling.
+ #emph[Input-rate ($H^1$) penalty $cal(E)_(tau_c)\[u\]= integral_0^T\(u^2 + tau_c^2 dot(u)^2\)thin d t$:] Writing $r := m_1\/m_2$ and dimensionless bandwidth parameter $beta := tau_c omega_0\(kappa\)$, frequency-domain passivity for the two-mass system (developed jointly with the 1D elastoplastic wave continuum in Carrone, Chesta & Kingston, 2026b) yields the asymptotic lower bound $cal(E)_(tau_c)\[u\]\/Delta gt.eq frac(8 gamma_M F_y^(+), M) inf_(x gt.eq 0)\(1 + beta^2 x\)\[1 + r\(x - 1\)^2\]$. Minimizing over $x gt.eq 0$ shows that this floor locks identically to $Lambda_(upright("RP"))\(oo\;gamma_M\)= 8 gamma_M F_y^(+)\/m_2$ for all $beta gt.eq beta_c\(r\)$, where $beta_c^2 = frac(2 r, 1 + r)$ for $r lt.eq 1 / 3$ and $beta_c^2 = 1 / 2\(r + sqrt(r^2 + r)\)$ for $r > 1 / 3$ (e.g., $beta_c = 3.0403$ at $r = 9$). Hence #strong[any fixed rate-penalty timescale $tau_c > 0$ drives $beta = tau_c sqrt(kappa) thin omega_0 arrow.r oo$ and eliminates the singular stiffness discontinuity completely] (as does a fixed spectral cutoff $omega lt.eq Omega_max$\; Section 8, item 3). Conversely, in the joint limit $kappa arrow.r oo$, $tau_c arrow.r 0$ at fixed $beta < sqrt(r)$, smooth resonant pumping retains a strict stiffness discontinuity at slope $\(1 + beta^2\)frac(8 gamma_M F_y^(+), M) < frac(8 gamma_M F_y^(+), m_2)$.
]

#figure(
  image("figures/fig0b_theorem4_two_phase_cycle.png", width: 100%),
  caption: [Exact two-phase periodic orbit proving limiting sharpness in Theorem 4 ($m_1 = 9\,m_2 = 1\,k_1 = 10\,F_y^(+) = 1.0\,F_y^(-) = 1.25\,gamma_M = 2 times 10^(- 3)$\; Table 1, row 1). (a) Base-mass phase portrait $\(q_1\,v_1\)$: unforced coasting slip (Phase 1, $u equiv 0$, red) departs $\(Q_c\,+ delta v^(*)\)$ and re-sticks cleanly inside $\|q_1\|< Q_c$\; exact time-reversal pumping (Phase 2, $u = 4 gamma_M dot(q)_1$, blue) recovers the exact mechanical energy loss while clearing the reverse yield wall $- F_y^(-)$ ($s_(2\,min) = - 1.166 > - 1.25$). (b) One-cycle time traces of interface shear $s_2\(t\)$, scaled control $u\(t\)\/\(4 gamma_M\)$ (identically zero during Phase 1), and monotonic plastic advance $Delta p_2\(t\)$ (right axis, reaching $0.1273$).],
)

#emph[Numerical verification of Theorem 4.] Evaluating the two-phase periodic orbit (Phase-1 RK4 with $10^(- 14)$ re-sticking event bisection; closed-form Phase-2 exponential spiral; IVT root $delta v^(*)$ with $\|E\(T_p\)- E_0\|lt.eq 10^(- 15)$ and slip-balance residual $lt.eq 1.03 times 10^(- 11)$) alongside a separate tiny-kick from-rest closed-loop protocol to $q_2 gt.eq 10^3$ (cubic kick to $epsilon.alt = 10^(- 4)$ costing $1.0 times 10^(- 7)$, then $u = 4 gamma_M dot(q)_1$ while stuck and $u = 0$ while slipping through all transient cycles until $\|v_1 - v_(1\,upright("prev"))\|< 10^(- 10)$, followed by full limit-cycle continuation stopping at re-sticking) on $m_1 = 9$, $m_2 = 1$ ($M = 10$, $k_1 = 10$, $omega_0 = 1$, $F_y^(+) = 1.0$, $F_y^(-) = 1.25$, $Lambda_(upright("DP")) = 0.800 gamma_M$, $Lambda_(upright("RP")) = 8.000 gamma_M$\; proof-cubic launch costs $E_(upright("launch")) in\[0.84\,1.51\]$ are archived in the accompanying dataset) confirms every prediction (Table 1):

#captioned-table(breakable: false)[
  #strong[Table 1. Direct numerical verification of Theorem 4's exact two-phase periodic orbit and tiny-kick from-rest protocol ($m_1 = 9\,m_2 = 1\,k_1 = 10\,F_y^(+) = 1.0\,F_y^(-) = 1.25$\; final column evaluated at target $q_2\(T\)gt.eq 10^3$). The relative gap above $Lambda_(upright("DP")) = 0.800 gamma_M$ equals $D_(upright("visc"))^(upright("slip"))\/\(F_y^(+) Delta p_2\)$ identically (Eq. A.6 in Appendix A) and decays at the $O\(gamma_M^(3\/4)\)$ rate: unrounded ratio $3.334$ versus $5^(3\/4) = 3.344$.]
][
#table(
    columns: 9,
    align: (center,center,center,center,center,center,center,center,center,),
    table.header(repeat: true, [$gamma_M$], [$delta v^(*)$], [$tau_s$], [$s_(2\,min)$ ($> - 1.25$)], [$D_(upright("visc"))^(upright("slip"))\/\(F_y^(+) Delta p_2\)$], [Exact Cycle Slope $\/gamma_M$], [Gap Above $Lambda_(upright("DP")) = 0.800$], [Factor Below $Lambda_(upright("RP")) = 8.000$], [Tiny-Kick FR $E\/\(gamma_M q_2\)$],),

    [#box[$2.0 times 10^(- 3)$]], [0.61316], [1.6506], [$- 1.1659$], [0.17160], [0.937279], [$+ 17.160 %$], [$8.54 times$], [0.9422],
    [#box[$5.0 times 10^(- 4)$]], [0.41965], [1.1922], [$- 1.0828$], [0.05982], [0.847855], [$+ 5.982 %$], [$9.44 times$], [0.8519],
    [#box[$1.0 times 10^(- 4)$]], [0.27362], [0.8013], [$- 1.0364$], [0.01789], [0.814312], [$+ 1.789 %$], [$9.82 times$], [0.8179],
    [#box[$2.0 times 10^(- 5)$]], [0.18045], [0.5356], [$- 1.0161$], [0.00537], [#strong[0.804293]], [#strong[$+ 0.537 %$]], [#strong[$9.95 times$]], [#strong[0.8077]],
  )
]

== 5.3 Formal Multi-Story Narrow-Pulse Grazing Balance and Three-Effective-Mass Hierarchy
For general $N$-DOF systems with finite stiffness across all elements ($upright(bold(K))_e succ 0$), the mechanism of Theorem 4 generalizes heuristically to single-mode resonant grazing. We label this calculation explicitly as a #emph[Formal Computation] (distinct from the proved Theorems 1--4) and state the exact kinematic mechanism requirement needed to prevent locking by parallel elastic elements.

#statement-block[Formal Computation 5.1 (Single-Mode Narrow-Pulse Rectification).][
#emph[Consider a classically damped system ($upright(bold(C)) = 2 gamma_M upright(bold(M))$) with full-column-rank strain operator $upright(bold(B))$ (or $upright(bold(c))^top upright(bold(z)) = 0 thick forall thin upright(bold(z)) in ker upright(bold(B))$), a single yielding element $N$ of capacities $\[- F_y^(-)\,+ F_y^(+)\]$ ($F_y^(-) > F_y^(+) > 0$, elastic yield drift $d_(y\,N) := F_y^(+)\/k_N$ in the diagonal-stiffness story model), and genuinely elastic remaining elements. Assume there exists an isolated plastic mechanism $upright(bold(r)) in bb(R)^N$ satisfying $upright(bold(B)) upright(bold(r)) = upright(bold(e))_N$ and $upright(bold(c))^top upright(bold(r)) = 1$ (ruling out parallel elastic springs that would enforce $Delta p_N = 0$ on periodic elastic-strain orbits), and consider a non-internally-resonant elastic mode $k$ ($omega_k > 0$, $omega_j in.not bb(N) omega_k$ for $j eq.not k$) with $M_(upright("eff")\,k) = L_k^2 > 0$ and modal shear $s_(N\,k) :=\(upright(bold(K))_e upright(bold(B)) bold(phi.alt)_k\)_N > 0$. Set $A_(upright("crit")) := F_y^(+)\/s_(N\,k)$ and $a_(upright("crit")) := 2 gamma_M omega_k A_(upright("crit"))\/\|L_k\|$. Under $u\(t\)= x thin "sgn"\(L_k\)thin a_(upright("crit")) cos\(omega_k t\)$ ($x > 1$), assuming a repeatable narrow-pulse grazing orbit with $eta_k\(t\)approx A_(upright("crit")) sin\(omega_k t\)$, zero reverse yield, and negligible higher-mode recoil ($Delta p_N lt.double d_(y\,N)$), the leading-order cycle balances are:]

- Input work per cycle: $W_(upright("in")) approx x gamma_M omega_k^2 A_(upright("crit"))^2 T_p$\; viscous dissipation: $W_(upright("visc")) approx gamma_M omega_k^2 A_(upright("crit"))^2 T_p$\; steady plastic work: $W_(upright("plast")) = F_y^(+) Delta p_N approx\(x - 1\)gamma_M omega_k^2 A_(upright("crit"))^2 T_p$\; Arias energy: $E_u^(upright("cyc")) = frac(2 gamma_M^2 omega_k^2 A_(upright("crit"))^2, M_(upright("eff")\,k)) x^2 T_p$.
- Dividing $E_u^(upright("cyc"))$ by $Delta p_N$ gives the leading-order balance expression $Lambda_(upright("rect")\,k)^(\(0\))\(x\)$ and its exact minimum over $x > 1$:

#num-eq("36")[
$ Lambda_(upright("rect")\,k)^(\(0\))\(x\)thick := thick frac(2 gamma_M F_y^(+), M_(upright("eff")\,k)) dot.op frac(x^2, x - 1) quad\(x > 1\)\,#h(2em) min_(x > 1) Lambda_(upright("rect")\,k)^(\(0\))\(x\)thick = thick frac(8 gamma_M F_y^(+), M_(upright("eff")\,k)) quad upright("at ") x^(*) = 2\, $
]

with asymptotic 50/50 viscous--plastic equipartition ($W_(upright("visc")) approx W_(upright("plast"))$) and $Delta p_N^(*) approx 2 pi gamma_M omega_k F_y^(+)\/s_(N\,k)^2$.
]

For a structure with elastic lower stories and a single top-story mechanism $upright(bold(r)) = upright(bold(e))_N$ ($M_(upright("eff")\,1) gt.eq m_N$), Theorem 1, Formal Computation 5.1, and Theorem 2a order three reference coefficients into a #strong[Three-Effective-Mass Hierarchy]:

#num-eq("37")[
$ underbrace(frac(8 gamma_M F_(y\,N)^(+), M_(upright("tot"))), upright("Thm. 1 LB")) thick lt.eq thick underbrace(frac(8 gamma_M F_(y\,N)^(+), M_(upright("eff")\,1)), upright("Formal Comp. 5.1")) thick lt.eq thick underbrace(frac(8 gamma_M F_(y\,N)^(+), m_N), upright("Thm. 2a RP LB"))\, $
]

where the right inequality separates the reference coefficients by $O\(N\)$ ($M_(upright("eff")\,1)\/m_N tilde.op 3 / 4 N$) for tall code-tapered shear frames (and note that at $N = 1$, $M_(upright("tot")) = M_(upright("eff")\,1) = m_1$, so strict weakening requires $N gt.eq 2$). Moreover, the exact dimensional scaling identity of Theorem 4 Part 3 holds for #emph[any] $N$-DOF elastoplastic frame under uniform stiffening $upright(bold(K))_e arrow.r kappa upright(bold(K))_e$: $underline(Lambda)_kappa\(gamma_M\)= sqrt(kappa) thin underline(Lambda)_1\(gamma_M\/sqrt(kappa)\)$ and identically for $overline(Lambda)_kappa$.

== 5.4 Multi-Story Numerical Verification, Stiffness Scaling, and 1:2 Internal Resonance
All multi-DOF simulations are integrated from rest (3) using an explicit RK2 midpoint update with exact closest-point return mapping, piecewise-constant excitation $u_i = u\(\(i + 1 / 2\)Delta t\)$ held over each macrostep $Delta t$, and Gershgorin substepping $h thin omega_max lt.eq 0.08$. For an underdamped elastic mode with undamped natural frequency $omega$, $a = gamma_M h$, and $b = omega h$ (eigenvalues $lambda h = - a plus.minus i sqrt(b^2 - a^2)$), explicit midpoint RK2 has squared amplification $\|R\|^2 = 1 - 2 a + 2 a^2 - a b^2 + b^4\/4$\; hence $b lt.eq 0.08$ is not an unconditional long-time stability proof (at the weakly participating highest elastic mode of $N = 15\,gamma_M = 10^(- 3)$, $omega_max^2 = 435$ and actual substep $h = 3.4916 times 10^(- 3)$ give $\|R\|- 1 = 1.46 times 10^(- 8)$), and accuracy is instead verified directly by global energy balance $e_(upright("bal")) :=\|W_(upright("in")) -\(E_(upright("mech"))\(T_(upright("end"))\)+ D_(upright("visc")) + D_(upright("plast"))\)\|\/\|W_(upright("in"))\|$ and genuine substep halving ($h arrow.r h\/2$ at fixed excitation sampling) across seven representative benchmarks: the $N = 10$ and $N = 15$ asymmetric frames, the Timoshenko and Q4 $J_2$ walls, the 1:2 internal-resonance benchmark, the $N = 2$ single-harmonic inversion check, and the minimum-energy $N = 10$ historical-record run. Note carefully that any finite-horizon from-rest simulation delivers a #strong[finite-target performance ratio] $E\/\(gamma_M q_N\(T\)\)$---numerical evidence for an upper bound on $cal(E)^(*)\(q_N\(T\)\)\/Delta$ rather than a mathematical proof of an asymptotic large-$Delta$ upper bound (which is proved rigorously in Theorem 4). The accompanying dataset (Data and Code Availability) archives control parameters, horizons $T_(upright("end"))$, terminal roof displacements $q_N\(T_(upright("end"))\)$, $e_(upright("bal"))$, final-window $\|Delta E\|\/E_u$, and endpoint state residuals for every shear-frame scaling, stiffness-sweep, and inversion benchmark, along with controls, cycle counts, horizons, strains, and residuals for the continuum walls and the exact $bb(Q)\(sqrt(3)\)$ static certificate for the Q4 wall.

#strong[Code-tapered shear frames ($N in { 2\,5\,10\,15 }$).] Take $m_j = 1$ and $k_j = 1 / 2\(N - j + 1\)\(N + j\)$ ($j = 1\,dots.h\,N$), whose exact fundamental mode is linear ($phi.alt_(1\,j) prop j$, $omega_1 = 1$) with $M_(upright("eff")\,1) = frac(3 N\(N + 1\), 2\(2 N + 1\)) tilde.op 3 / 4 N$. Lower stories are modeled as genuinely linear elastic ($F_(y\,1 . . N - 1) = oo$, verified $max\|p_(1 . . N - 1)\|= 0.0$), so Theorem 2a proves $cal(E)_(upright("RP"))^(*)\(Delta\)gt.eq 8 gamma_M Delta$ exactly for the same specimen. We also report Corollary 2c's exact finite-strength rigid-plastic lower bound for $F_L = 500$ ($7.494 gamma_M$ at $N = 15$, asymmetric). Note that for this frame, $Delta p_N^(*)\/d_(y\,N) = pi / 3 gamma_M\(N + 1\)\(2 N + 1\)tilde.op frac(2 pi, 3) gamma_M N^2$, so we use $gamma_M = 0.01$ for $N lt.eq 10$ and $gamma_M = 0.001$ for $N = 15$ to stay in the narrow-pulse regime (notably, even at $N = 10\,gamma_M = 0.01$ where $Delta p_10^(*)\/d_(y\,10) approx 2.42$ violates the small-slip assumption, steady-window agreement remains within $0.9 %$).

#captioned-table(breakable: false)[
  #strong[Table 2. Numerical verification of the Three-Effective-Mass Hierarchy on $N in { 2\,5\,10\,15 }$ shear frames with genuinely elastic lower stories (all energy slopes normalized by $gamma_M$\; exact Theorem 2a RP lower bound $8 gamma_M$\; Corollary 2c finite-strength $F_L = 500$ lower bound in parentheses). Every asymmetric run ($F_(y\,N)^(+) = 1.0\,F_(y\,N)^(-) = 1.25$) achieves $P_(-)\/P_(+) = 0.0000$, $\|Delta E\|\/E_u lt.eq 2.1 times 10^(- 8)$, and $D_(upright("visc"))\/D_(upright("plast")) in\[1.004\,1.019\]$. Substep halving ($h arrow.r h\/2$ at fixed excitation sampling) shifts the from-rest ratio by $5.0 times 10^(- 6)$ on $N = 10$ ($e_(upright("bal")) : 1.66 times 10^(- 6) arrow.r 6.79 times 10^(- 7)$) and by $1.22 times 10^(- 5)$ on the $N = 15$ headline run (120 excitation samples/cycle, $e_(upright("bal")) : 9.94 times 10^(- 7) arrow.r 8.87 times 10^(- 8)$).]
][
#table(
    columns: 13,
    align: (center,center,center,center,center,center,center,center,center,center,center,center,center,),
    table.header(repeat: true, [$N$], [$gamma_M$], [$M_(upright("eff")\,1)$], [Thm. 1 LB], [Comp. 5.1], [SS (Asym.)], [FR (Asym.)], [SS / FR Err. vs 5.1], [vs RP LB $8$ (vs $F_L = 500$)], [$D_(upright(v))\/D_(upright(p))$ (SS)], [FR Sym. ($gamma_M = 0.02$)], [vs RP (Sym.)], [$e_(upright("bal"))$],),

    [2], [0.01], [1.800], [4.000], [4.444], [4.463], [4.519], [$+ 0.41 %$ / $+ 1.68 %$], [$1.77 times$ ($1.75 times$)], [1.013], [4.771], [$1.68 times$], [2.7e-5],
    [5], [0.01], [4.091], [1.600], [1.956], [1.973], [1.998], [$+ 0.89 %$ / $+ 2.19 %$], [$4.00 times$ ($3.91 times$)], [1.019], [2.795], [$2.86 times$], [3.7e-6],
    [10], [0.01], [7.857], [0.800], [1.018], [1.027], [1.041], [$+ 0.87 %$ / $+ 2.23 %$], [$7.69 times$ ($7.35 times$)], [1.015], [2.479], [$3.23 times$], [1.7e-6],
    [15], [0.001], [11.613], [0.533], [0.689], [0.690], [0.712], [$+ 0.17 %$ / $+ 3.37 %$], [#strong[$11.23 times$ ($10.52 times$)]], [1.004], [2.066], [#strong[$3.87 times$]], [9.9e-7],
  )
]

Strictly symmetric yield ($F_y^(-) = F_y^(+) = 1.0$) still undercuts Theorem 2a by $1.68$--$3.87 times$\; while the tested $N = 2$ symmetric control avoids reverse yield ($P_(-)\/P_(+) = 0$), our tested harmonic+DC controls for $N = 5$--$15$ incur partial reverse plastic flow ($P_(-)\/P_(+) = 0.059$--$0.194$) together with DC bias energy $u_0^2$, keeping these finite-horizon ratios above the asymmetric $8 gamma_M\/M_(upright("eff")\,1)$ reference. Figure 3 plots the four finite-$N$ runs alongside the three reference curves, and Figure 4 shows the narrow-pulse mechanical-diode kinematics at $N = 10$, $gamma_M = 10^(- 3)$ ($gamma_M N^2 = 0.1$, steady ratio $1.027 gamma_M$, from-rest $1.078 gamma_M$, $7.42 times$ below RP, minimum shear $s_(10\,min) = - 1.144 > - 1.25$, visibly clear of reverse yield).

#figure(
  image("figures/fig1_three_effective_mass_sandwich.png", width: 100%),
  caption: [Multi-story Three-Effective-Mass Hierarchy and elasticity-weakening scaling. (a) Normalized reference coefficients (lines: Theorem 2a's proved rigid-plastic lower bound $8 gamma_M$, Formal Computation 5.1's $8 gamma_M\/M_(upright("eff")\,1)$, and Theorem 1's asymptotic lower-bound coefficient $8 gamma_M\/N$, omitting the finite-target elastic storage term in (10)) versus achieved finite-target from-rest ratios $E_u\/\(gamma_M q_N\(T\)\)$ (asymmetric circles: steady error $0.17$--$0.89 %$, from-rest $1.68$--$3.37 %$\; strictly symmetric squares). (b) Achieved elasticity-weakening ratio $Lambda_(upright("RP"))\/Lambda_(upright("FR"))$ across $N in { 2\,5\,10\,15 }$, reaching $11.23 times$ (asymmetric) and $3.87 times$ (symmetric).],
)

#figure(
  image("figures/fig2_mechanical_diode_anatomy.png", width: 100%),
  caption: [Narrow-pulse mechanical-diode rectification on the $N = 10$ frame at $gamma_M = 10^(- 3)$ ($7.42 times$ below rigid-plastic sliding). (a) Symmetric AC elastic motion of Floor 9 ($q_9$, blue) pumping a nondecreasing DC plastic staircase in Story 10 ($Delta p_10$, red). (b) Story-10 shear--drift hysteresis showing strictly one-sided plastic flow ($P_(-)\/P_(+) = 0$) with elastic rebound stopping at $s_(10\,min) = - 1.144$, strictly clear of $- F_(y\,10)^(-) = - 1.25$.],
)

#strong[Stiffness-scaling check ($kappa in\[0.25\,64\]$ on $N = 5$\; plotted in Figure 1(b)).] Unlike Table 2's $N = 5$ entry (which optimizes a two-harmonic+DC drive over 900 cycles, $T_(upright("end")) = 5663.4$, $q_5 = 143.9$), here we fix a single-harmonic cosine drive ($a_1 = 0.0308$, $omega = 0.9985 sqrt(kappa)$, $u_0 = 0$) and scale $upright(bold(K))_e arrow.r kappa upright(bold(K))_e$ at fixed $gamma_M = 0.01$ over $800$ cycles at $kappa in { 0.25\,1 }$ ($T_(upright("end")) = 10063$ at $kappa = 0.25$ and fixed physical horizon $T_(upright("end")) approx 5028$--$5034$ for $kappa in { 1\,4\,16\,64 }$, scaling cycle count with $sqrt(kappa)$ for $kappa gt.eq 1$). Across this $256 times$ stiffening range, achieved finite-target steady and from-rest ratios decrease monotonically---staying $3.97$--$4.03 times$ (FR) and $4.00$--$4.08 times$ (SS) below the proved rigid-plastic floor $8.000 gamma_M$ (note that under fixed physical time $T_(upright("end")) approx 5030$, terminal roof displacement scales as $kappa^(- 1)$, down to $q_5 = 1.88$ at $kappa = 64$, so this sweep provides finite-horizon evidence at $kappa lt.eq 64$ rather than a common-target $kappa arrow.r oo$ proof):

- $kappa = 0.25$ ($omega_1 = 0.5$, 800 cyc, $q_5 = 947.2$): SS $1.9994 gamma_M$, FR $2.0158 gamma_M$ ($e_(upright("bal")) = 1.1 times 10^(- 5)$);
- $kappa = 1.00$ ($omega_1 = 1.0$, 800 cyc, $q_5 = 119.0$): SS $1.9765 gamma_M$, FR $2.0066 gamma_M$ ($e_(upright("bal")) = 6.7 times 10^(- 6)$);
- $kappa = 4.00$ ($omega_1 = 2.0$, 1600 cyc, $q_5 = 29.89$): SS $1.9672 gamma_M$, FR $1.9964 gamma_M$ ($e_(upright("bal")) = 7.4 times 10^(- 8)$);
- $kappa = 16.0$ ($omega_1 = 4.0$, 3200 cyc, $q_5 = 7.49$): SS $1.9621 gamma_M$, FR $1.9910 gamma_M$ ($e_(upright("bal")) = 8.7 times 10^(- 6)$);
- $kappa = 64.0$ ($omega_1 = 8.0$, 6400 cyc, $q_5 = 1.88$): SS $1.9587 gamma_M$, FR $1.9867 gamma_M$ ($e_(upright("bal")) = 3.9 times 10^(- 5)$).

#strong[Gram--coherence verification and 1:2 internal resonance.] Consider the 2-DOF elastic-base/yielding-top frame $m =\(1.0\,0.25\)$, $k =\(1.0\,\(3 - sqrt(5)\)\/10 approx 0.07639\)$, $F_(y\,1) = oo$, $F_(y\,2)^(+) = F_(y\,2)^(-) = 1.0$ (strictly symmetric), $gamma_M = 0.005$, whose eigenfrequencies satisfy $omega_2 = 2 omega_1$ ($omega_1 = 0.52573$, $omega_2 = 1.05146$) with $M_(upright("eff")\,1) = 0.4607 < M_(upright("eff")\,2) = 0.7893$ ($M_(upright("tot")) = 1.25$, $Lambda_(upright("DP")) = 6.400 gamma_M$, $Lambda_(upright("RP")) = 32.000 gamma_M$). Under #emph[asymmetric] yield ($F_(y\,2)^(-) = 1.25$), pure Mode-2 driving alone already achieves SS $10.344 gamma_M approx 8 gamma_M\/M_(upright("eff")\,2) = 10.135 gamma_M$. On the #emph[strictly symmetric] specimen, our achieved single-frequency harmonic+DC benchmarks yield SS #strong[$35.597 gamma_M$] (Mode 1) and #strong[$19.270 gamma_M$] (Mode 2). By contrast, commensurate two-harmonic driving $\(omega\,2 omega\)$ slightly detuned from $omega_1$ ($omega = 0.52542$) breaks half-wave symmetry, achieving SS #strong[$16.075 gamma_M$] and from-rest #strong[$16.266 gamma_M$] ($2.21 times$ below the Mode-1 benchmark and $1.20 times$ below the Mode-2 benchmark; substep-halving diff $1.70 times 10^(- 3)$, $e_(upright("bal")) = 7.45 times 10^(- 4)$). Although the optimized parameter vector retains a tiny residual DC component $u_0 = 1.55 times 10^(- 5)$, setting $u_0 equiv 0$ identically preserves the advantage to four digits (SS #strong[$16.075 gamma_M$], from-rest #strong[$16.266 gamma_M$]). On the converged final cycle (which closes in $\(upright(bold(v))\,upright(bold(e))\)$ to relative endpoint state residual $1.91 times 10^(- 14)$), direct evaluation of the modal velocity Gram matrix yields $alpha_1 = 0.531$, $alpha_2 = 0.469$, $rho_12 = + 7.4 times 10^(- 5)$, and coherent effective mass $M_(upright("coh")) := 2 gamma_M overline(gamma)_(upright("coh")) = 0.6149$, placing Theorem 3's periodic Gram--coherence reference bound (28) (applied to net advance $D_(cal(K))\(Delta upright(bold(p))\)= F_(y\,2)^(+) Delta p_2$ with $Delta p_2 approx Delta q_2$ on the converged cycle) at $8 gamma_M\/M_(upright("coh")) = 13.010 gamma_M < 16.075 gamma_M$.

= 6. Two-Dimensional Continuum Wall Benchmarks with Proved Rigid-Plastic Lower Bounds
We next verify elasticity weakening in two multidimensional, strictly symmetric-yield small-strain ideal-plasticity wall benchmarks ($gamma_M = 0.02$): a 12-DOF Timoshenko bending--shear wall with a postulated elliptical section interaction law, and a 36-DOF / 48-Gauss-point bilinear Q4 finite-element wall obeying constitutive plane-stress $J_2$ plasticity. To avoid applying 1D single-mechanism formulas to multidimensional walls, we model the clamped lower segments/rows as #strong[genuinely linear elastic] ($sigma_(y\,upright("lower")) = oo$, verified $max\|epsilon_(upright("lower"))^p\|= 0.0$ in every run) and compare each from-rest elastoplastic finite-target ratio directly against #strong[Corollary 2c's proved non-asymptotic projected-Theorem-1 rigid-plastic lower bound (25)] on the entire top-region admissible velocity subspace $V_(upright("top"))$.

== 6.1 12-DOF Timoshenko Bending--Shear Wall
A 6-segment unit-length-per-segment cantilever wall (12 free DOFs $\[u_j\,theta_j\]_(j = 1)^6$, dimensionless nodal mass $m_u = 1.0$, rotatory inertia $m_theta = 0.08$, tapered $E I_j = 40\(7 - j\)\/6$, $G A_j = 60\(7 - j\)\/6$) has elastic segments $1$--$5$ and a postulated elliptical bending--shear section yield surface on segment 6:

#num-eq("38")[
$ f\(M_6\,V_6\)thick = thick sqrt(M_6^2 + 3 V_6^2) - sigma_(y\,6) thick lt.eq thick 0\,#h(2em) sigma_(y\,6) = 1.0\, $
]

integrated by exact closest-point return mapping (scalar Newton solve to $10^(- 12)$). Static equilibrium for unit roof horizontal load ($upright(bold(c)) = upright(bold(e))_(u_6)$) gives $V_6 = lambda$ and midpoint moment $M_6 = lambda Delta z\/2 = lambda\/2$ (for unit segment length $Delta z = 1$), hence exact static collapse load $lambda_c = 1\/sqrt(3.25) approx 0.554700$ (with $M_(upright("tot")) = 6.0$, $omega_1 = 0.4572$, $M_(upright("eff")\,1) = 3.8257$, $Lambda_(upright("DP")) = 0.740 gamma_M$). Because $V_(upright("top")) = "span" { upright(bold(e))_(u_6)\,upright(bold(e))_(theta_6) }$ has scalar horizontal participating mass $m_(upright("top")) = 1.0$, Corollary 2c (Eq. 25) proves the exact non-asymptotic rigid-plastic lower bound

#num-eq("39")[
$ cal(E)_(upright("RP"))^(*)\(Delta\)thick gt.eq thick frac(8 gamma_M lambda_c, m_(upright("top"))) thin Delta thick = thick frac(8 gamma_M, sqrt(3.25)) thin Delta thick approx thick upright(bold(4.4376 thin gamma_M thin Delta)) #h(2em) forall thin Delta > 0 . $
]

From-rest numerical integration (220 cycles, $T_(upright("end")) = 3073$, $h omega_max lt.eq 0.08$) achieves steady ratio $2.445 gamma_M$ and from-rest finite-target ratio #strong[$2.466 gamma_M$]---#strong[$1.80 times$ below the proved lower bound (39)]---with $e_(upright("bal")) = 3.55 times 10^(- 8)$, $\|Delta E\|\/E_u = 1.4 times 10^(- 13)$, zero discrete lower-segment plastic updates, coupled plastic curvature/shear ($kappa_(p\,6) = 51.67\,gamma_(p\,6) = 297.60$), and substep-halving ($h arrow.r h\/2$) relative difference $3.87 times 10^(- 6)$ (Figure 5(a)--(b)).

== 6.2 36-DOF, 48-Gauss-Point 2D Q4 Plane-Stress $J_2$ Wall
We discretize a continuous rectangular plane-stress wall ($W = 1.0$, $H = 3.0$, $E = 100$, $nu = 0.25$, $rho = 1.0$) with a $2 times 6$ mesh of 12 bilinear Q4 elements ($2 times 2$ Gauss integration, 48 Gauss points, 18 free nodes = 36 DOFs, row-sum lumped mass, clamped base $y = 0$, roof edge-integral average displacement $upright(bold(c))$ with horizontal weights $\(1 / 4\,1 / 2\,1 / 4\)$ on the three top nodes). Rows $1$--$5$ are linear elastic ($sigma_(y\,upright("lower")) = oo$) and row 6 obeys the plane-stress $J_2$ von Mises criterion

#num-eq("40")[
$ f_(J_2)\(sigma_(x x)\,sigma_(y y)\,tau_(x y)\)thick = thick sqrt(sigma_(x x)^2 - sigma_(x x) sigma_(y y) + sigma_(y y)^2 + 3 tau_(x y)^2) - sigma_(y\,upright("top")) thick lt.eq thick 0\,#h(2em) sigma_(y\,upright("top")) = 1.0\, $
]

with compliance-metric closest-point return mapping in the diagonalized coordinates $\(s_m\,s_d\,tau_(x y)\)=\(frac(sigma_(x x) + sigma_(y y), 2)\,frac(sigma_(x x) - sigma_(y y), 2)\,tau_(x y)\)$ (Simo & Hughes, 1998) and engineering-shear ($gamma_(x y) = 2 epsilon_(x y)$) dissipation density

#num-eq("41")[
$ D_(J_2)\(dot(bold(epsilon))\)thick = thick sigma_(y\,upright("top")) sqrt(\(dot(epsilon)_(x x) + dot(epsilon)_(y y)\)^2 + 1 / 3\(dot(epsilon)_(x x) - dot(epsilon)_(y y)\)^2 + 1 / 3 dot(gamma)_(x y)^2) . $
]

#strong[Numerical static optimum and exact rational static stress certificate.] Solving the discrete $2 times 6$ kinematic minimization via iteratively reweighted least squares (IRLS) on the 6 roof-row DOFs yields numerical optimum $V_p^(upright("num")) = 0.5203006$ (full 36-DOF equilibrium residual $1.33 times 10^(- 15)$, $max_(upright("top GP")) sigma_(upright("vM"))\(macron(bold(sigma))\)\/sigma_(y\,upright("top")) = 1.000000$\; a horizontal mesh-refinement check on $4 times 6$ Q4 elements gives $V_p^(upright("num")\,4 times 6) = 0.498007$). To establish a #strong[mathematically rigorous lower bound with zero reliance on floating-point optimizer digits], we verify an explicit downward-rounded equilibrated stress field at $lambda_(upright("cert")) := 0.5203005$ in exact rational arithmetic over $bb(Q)\(sqrt(3)\)$ (archived in the accompanying dataset): starting from the four left-top-element Gauss-point base stresses in local $\(xi\,eta\)in { plus.minus 1\/sqrt(3) }^2$ order---$\(-\,-\)$: $\(0.252960842\,0.598326679\,0.493074986\)$, $\(-\,+\)$: $\(0.104481704\,0.634579707\,0.466438187\)$, $\(+\,-\)$: $\(0.028657091\,0.174051608\,0.569757910\)$, $\(+\,+\)$: $\(- 0.239301411\,0.088117249\,0.551930917\)$ (mean shear identically $lambda_(upright("cert"))$)---we add $4 L - lambda_(upright("cert"))$ to every left $sigma_(x x)$ and $- 4 V$ to every left $sigma_(y y)$ (where $\(L\,V\)$ are the left-roof nodal forces of the base stresses) and reflect to the right top element with $\(sigma_(x x)\,sigma_(y y)\)$ odd and $tau_(x y)$ even. Exact $bb(Q)\(sqrt(3)\)$ algebra confirms zero roof-equilibrium residual identically ($F_(upright("roof")\,x) =\(1 / 4\,1 / 2\,1 / 4\)lambda_(upright("cert"))$, $F_(upright("roof")\,y) = upright(bold(0))$), and rational bounding of $1\/sqrt(3) in\[0.577350269189625\,0.577350269189626\]$ certifies $max_(upright("top GP")) sigma_(upright("vM"))\(macron(bold(sigma))\)< 0.99999981 < 1$. Moreover, for the full-wall static extension, on each rectangular Q4 element the strain components are affine in parent coordinates, so vanishing at the $2 times 2$ Gauss points implies vanishing throughout the element, reducing each lower element to a rigid-body motion; nodal continuity forces rigid motions to agree across shared edges and the clamped base eliminates the remaining motion. Thus the 30-column lower-DOF restriction $upright(bold(B))_(upright(l o w e r\,f r e e)) in bb(R)^(120 times 30)$ of the lower-region strain operator (whose full 36-column matrix has the 6-dimensional roof kernel $V_(upright("top"))$) has #strong[exact algebraic full column rank ($30\/30$)] (numerical conditioning check $sigma_min = 0.230$), so $upright(bold(B))_(upright(l o w e r\,f r e e))^top$ is surjective onto all 30 lower free-DOF forces and guarantees exact static equilibration of all interface forces in the unrestricted elastic lower rows.

With $M_(upright(t o t\,f r e e)) = 2.75$, $omega_1 = 1.0946$, $omega_max = 41.43$, $M_(upright("eff")\,1) = 1.7809$ ($Lambda_(upright("DP"))^(upright("FEM")) = 1.514 gamma_M$), and roof-row scalar horizontal participating mass $m_(upright("top")) = 0.25$, Corollary 2c (Eq. 25) applied to the rationally certified $lambda_(upright("cert")) = 0.5203005$ proves the exact non-asymptotic rigid-plastic lower bound on the discrete $2 times 6$ mesh over the entire 6-DOF top subspace $V_(upright("top"))$:

#num-eq("42")[
$ cal(E)_(upright("RP"))^(*)\(Delta\)thick gt.eq thick frac(8 gamma_M lambda_(upright("cert")), m_(upright("top"))) thin Delta thick = thick upright(bold(16.649616 thin gamma_M thin Delta)) #h(2em) forall thin Delta > 0 . $
]

From-rest 36-DOF time integration on the #emph[exact same] $2 times 6$ Q4 mesh (180 cycles, $T_(upright("end")) = 1009$, $h omega_max lt.eq 0.08$, $gamma_M = 0.02$) produces steady ratio $12.495 gamma_M$ and from-rest finite-target ratio #strong[$12.990 gamma_M$]---#strong[$1.28 times$ below the rationally certified lower bound (42)]---with global energy-balance residual $e_(upright("bal")) = 8.33 times 10^(- 7)$, $\|Delta E\|\/E_u = 9.3 times 10^(- 14)$, zero discrete lower-row plastic strain ($max\|epsilon_(upright("lower"))^p\|= 0.0$), and genuine substep-halving (refinement factor $1$ versus $2$, ratio $h_2\/h_1 = 0.5000$) relative change $5.81 times 10^(- 4)$ (Figure 5(b)). Note that the $1.28 times$ factor compares the $2 times 6$ dynamic model against the same $2 times 6$ discrete mesh's certified lower bound (horizontal static refinement to $4 times 6$ lowers $V_p$ by $4.3 %$, which would correspondingly shift both the refined RP floor and refined dynamic response). Because these small-strain runs accumulate large ideal-plastic strains ($gamma_(x y)^p tilde.op 10^2$) to amortize from-rest startup, they serve as mathematical benchmarks of continuum $J_2$ modal rectification rather than finite-strain collapse simulations.

#figure(
  image("figures/fig4_2d_von_mises_continuum.png", width: 100%),
  caption: [Two-dimensional continuum wall benchmarks with genuinely elastic lower regions. (a) Steady-state top-segment stress orbit moving within and grazing the postulated section yield ellipse $M^2 + 3 V^2 = sigma_y^2$ in the 12-DOF Timoshenko wall. (b) Normalized collapse energy ratios $Lambda\/Lambda_(upright("RP"))^(upright("LB"))$ comparing Theorem 1's full-wall lower bound (blue), achieved finite-target from-rest elastoplastic ratios (green), and Corollary 2c's proved non-asymptotic projected-Theorem-1 rigid-plastic lower bounds on $V_(upright("top"))$ (red): $1.80 times$ below $4.438 gamma_M$ (Timoshenko) and $1.28 times$ below the rationally certified $16.649616 gamma_M$ (36-DOF Q4 plane-stress $J_2$).],
)

= 7. Exclusive Upper-Story Collapse-Mode Inversion and Historical Ground-Motion Demand
To prevent conflating two distinct inelastic phenomena, this section strictly separates #strong[exclusive upper-story collapse-mode inversion] (Section 7.1, Table 3: zero plastic flow in all lower stories $1\,dots.h\,N - 1$ on finite-strength specimens whose rigid-plastic model is locked 100% into Story 1 by Theorem 2b) from #strong[pairwise top-vs.-base inelastic demand] under broadband historical accelerograms (Section 7.2, Tables 4--5: where intermediate stories may also yield and peak roof drift is scaled to moderate inelastic targets rather than collapse).

== 7.1 Static First-Yield Boundaries and Exclusive Upper-Story Collapse-Mode Inversion
Consider the $N$-story code-tapered shear frame ($m_j = 1$, $k_j = 1 / 2\(N - j + 1\)\(N + j\)$) with finite strengths at every story and base-to-top strength ratio $R := F_(y\,1)\/F_(y\,N)$ (intermediate stories $lambda_(c\,j) > max\(lambda_(c\,1)\,lambda_(c\,N)\)$). Different static lateral load patterns predict base versus top #strong[first-yield] ordering along distinct boundaries in the $\(N\,R\)$ plane (Figure 6(a)):

+ #strong[Uniform Mass Static DP & Theorem 2b Rigid-Plastic Locking ($R = N$):] For all $R < N$ (in both directions), Story 1 is statically weakest under uniform mass loading ($lambda_(c\,1) < lambda_(c\,N)$), and Theorem 2b locks rigid-plastic collapse 100% into Story 1 with proved floor $cal(E)_(upright("RP"))^(*)\(Delta\)gt.eq 8 gamma_M\(R\/N\)F_(y\,N) thin Delta$.
+ #strong[Linear Mode-1 Triangular Pushover ($R = frac(N + 1, 2)$):] Under a triangular force pattern $f_j prop j$ ($k = 1$), the elastic base-to-top shear ratio is $V_1\/V_N = 1 / N sum_(j = 1)^N j = frac(N + 1, 2)$. For $R < frac(N + 1, 2)$, linear Mode-1 pushover also predicts Story-1 first yield.
+ #strong[ASCE 7-22 Equivalent Lateral Force Distribution ($F_j prop w_j h_j^k$):] ASCE/SEI 7-22 specifies $k = 1$ for $T_1 lt.eq 0.5 thin upright(s)$, linear interpolation $k = 1 +\(T_1 - 0.5\)\/2$ for $0.5 < T_1 < 2.5 thin upright(s)$, and $k = 2$ for $T_1 gt.eq 2.5 thin upright(s)$ (with $k = 2$ also permitted for $T_1 > 0.5 thin upright(s)$). For $N = 10$ equally spaced floors at $T_1 = 2.0 thin upright(s)$ ($k = 1.75$),

#num-eq("43")[
$ V_1 / V_10 thick = thick sum_(j = 1)^10 (j / 10)^k thick = thick cases(delim: "{", 5.500\, & k = 1.00 thick thick\(upright("linear Mode-1 triangular")\)\,, 4.151\, & k = 1.75 thick thick\(upright("ASCE 7-22 interpolated at ") T_1 = 2 thin upright(s)\)\,, 3.850\, & k = 2.00 thick thick\(upright("ASCE 7-22 upper bound")\).) $
]

#block[
#set enum(numbering: "1.", start: 4)
+ #strong[Energy Parity Reference ($R = N\/M_(upright("eff")\,1) arrow.r 4 / 3$):] Crossing of Story-1's rigid-plastic floor $8 gamma_M\(R\/N\)F_(y\,N)$ and Formal Computation 5.1's intact-base Mode-1 reference $8 gamma_M F_(y\,N)\/M_(upright("eff")\,1)$.
]

#strong[Exclusive upper-story collapse-mode inversion against Theorem 2b's proved floor (finite strengths everywhere).] Setting $F_(y\,1) = 0.85 N$, $F_(y\,j) = 1.35\(N - j + 1\)$ ($2 lt.eq j lt.eq N - 1$), $F_(y\,N)^(+) = 1.0$, and $F_(y\,N)^(-) = 1.25$ satisfies (20) strictly ($lambda_(c\,1)^plus.minus = 0.85 < lambda_(c\,j)^plus.minus$ for all $j gt.eq 2$), so Theorem 2b proves the exact rigid-plastic lower bound $cal(E)_(upright("RP"))^(*)\(Delta\)gt.eq 6.800 gamma_M Delta$ with $p_2 equiv dots.h equiv p_N equiv 0$ on the #emph[exact same] finite-strength specimens. In contrast, from-rest elastoplastic simulations ($gamma_M = 0.01$, Table 3, Figure 6(b)) achieve exclusive Story-$N$ plastic flow with zero discrete plastic updates in all lower stories ($max\|p_(1 . . N - 1)\|= 0.0$, $e_(upright("bal")) lt.eq 2.6 times 10^(- 5)$) at up to $6.53 times$ lower Arias energy than Theorem 2b's proved floor.

#strong[Exact piecewise-analytic event-driven verification on the 2-story specimen.] Because the 2-story specimen ($m =\(1\,1\)$, $k =\(3\,2\)$, exact stuck eigenfrequencies $omega_1 = 1$, $omega_2 = sqrt(6)$\; decoupled Story-1 slip frequency $sqrt(3)$\; $F_y^(+) =\(1.7\,1.0\)$, $F_y^(-) =\(1.7\,1.25\)$, $gamma_M = 0.01$) obeys exact constant-coefficient linear ODEs on every stuck and forward-slip interval, we verify exclusive upper-story collapse-mode inversion directly via #strong[exact piecewise-analytic event-driven integration] (closed-form modal and decoupled elementary solutions with $10^(- 15)$ Brent switching-time root-finding and exact interior-extremum root-finding of $v_1\(t\)= 0$ and $v_2\(t\)- v_1\(t\)= 0$ on every subinterval, independently cross-checked to 14 digits against `DOP853`):

- #emph[Single-harmonic benchmark without optimization:] Under $u\(t\)= 1 / 30 cos\(t\)$ on $\[0\,1000 pi\]$ (500 cycles, exact input energy $E_u = frac(5 pi, 9) = 1.745329252$), piecewise-analytic integration resolves #strong[489 forward top-story slip episodes] (first slip $\[70.561542\,70.707661\]$, $Delta p_2 = 0.005101$\; final steady slip $\[3136.540916\,3137.123033\]$, $Delta p_2 = 0.076567$\; every re-sticking instant strictly compatible with $- dot.double(p)_2\(t_r^(-)\)= 2 F_(y\,2)^(+) - k_1 q_1\(t_r\)gt.eq 0.4279 > 0$). Exact interior-extremum tracking certifies Story-1 force strictly below yield at every instant $t in\[0\,1000 pi\]$, with $sup_t\|s_1\(t\)\|= 1.624430 < 1.70$ (attained at $t = 86.4702$\; strict continuous-time margin #strong[$F_(y\,1) - sup_t\|s_1\|= 0.075570$], $4.45 %$ below $F_(y\,1)$, hence $p_1\(t\)equiv 0$ identically), and certifies zero reverse top slip with $inf_t s_2\(t\)= - 1.046164 > - 1.25$ (attained at $t = 80.0297$\; strict margin #strong[$0.203836$]). Terminal roof displacement reaches $q_2\(1000 pi\)= 37.235339$ ($p_2 = 37.368877$), yielding exact same-specimen energy ratio $E_u\/\(gamma_M q_2\(T\)\)= upright(bold(4.687292))$ (#strong[$1.4507 times$ below] Theorem 2b's proved floor $6.800 gamma_M$) and continuous-time energy residual $e_(upright("bal")) = 2.03 times 10^(- 14)$ (matching RK2 midpoint $q_2 = 37.2354$, $4.68728$, substep-halving diff $8.4 times 10^(- 6)$, to five digits).
- #emph[Table 3 optimized 2-story drive ($T_(upright("end")) = 5670.832157$):] Applying the identical piecewise-analytic event-driven verifier resolves #strong[890 forward top-story slip episodes] (re-sticking margin $gt.eq 0.4145 > 0$), certifies $sup_t\|s_1\(t\)\|= 1.643096 < 1.70$ (strict margin #strong[$0.056904$], $3.35 %$ below $F_(y\,1)$) and $inf_t s_2\(t\)= - 1.055956 > - 1.25$ (margin #strong[$0.194044$]), and yields $q_2\(T\)= 77.477564$ ($p_2 = 77.474226$), exact same-specimen ratio #strong[$4.519296 gamma_M$] (#strong[$1.5047 times$ below] $6.800 gamma_M$), and $e_(upright("bal")) = 6.86 times 10^(- 13)$ (matching Table 3's RK2 midpoint $4.51935 gamma_M$ to five digits).

For $N = 5$ and $N = 10$ in Table 3, lower-story yield margins are even wider ($\|s_1\|_max\/F_(y\,1) = 0.846$ and $0.781$), though verified via discrete RK2 midpoint integration and step-halving rather than formal interval-arithmetic enclosure.

#captioned-table(breakable: false)[
  #strong[Table 3. Exclusive upper-story collapse-mode inversion (zero lower-story plasticity, $p_1 = dots.h = p_(N - 1) = 0$) against Theorem 2b's proved rigid-plastic base-locked floor on finite-strength code-tapered shear frames. Each entry is independently re-optimized on the finite-strength specimen; because the lower stories remain strictly elastic, the achieved from-rest ratios agree with Table 2 to four digits. Every run satisfies $\|Delta E\|\/E_u lt.eq 1.6 times 10^(- 12)$, $P_(-)\/P_(+) = 0.0000$, and zero lower-story plastic updates (independently certified in continuous time on $N = 2$ via piecewise-analytic event-driven integration: $4.519296 gamma_M$, strict Story-1 margin $0.056904$, $e_(upright("bal")) = 6.86 times 10^(- 13)$).]
][
#table(
    columns: 9,
    align: (center,center,center,center,center,center,center,center,center,),
    table.header(repeat: true, [$N$], [$F_(y\,1)$ ($lambda_(c\,1)$)], [$F_(y\,N)^(+)$ ($lambda_(c\,N)^(+)$)], [Peak Base Shear $\|s_1\|_max\/F_(y\,1)$], [Proved Thm. 2b Rigid-Plastic LB (100% St.~1)], [From-Rest Exclusive St.~$N$ Ratio], [Measured $max\|p_(1 . . N - 1)\|$], [Reduction Below Proved RP LB], [$e_(upright("bal"))$],),

    [2], [1.70 (0.85)], [1.00 (1.00)], [$1.643\/1.70 = 0.966$], [$6.800 gamma_M$], [$4.519 gamma_M$], [$0.0$], [#strong[$1.50 times$]], [#box[$2.6 times 10^(- 5)$]],
    [5], [4.25 (0.85)], [1.00 (1.00)], [$3.594\/4.25 = 0.846$], [$6.800 gamma_M$], [$1.998 gamma_M$], [$0.0$], [#strong[$3.40 times$]], [#box[$2.6 times 10^(- 6)$]],
    [10], [8.50 (0.85)], [1.00 (1.00)], [$6.637\/8.50 = 0.781$], [$6.800 gamma_M$], [$1.041 gamma_M$], [$0.0$], [#strong[$6.53 times$]], [#box[$2.2 times 10^(- 6)$]],
  )
]

#figure(
  image("figures/fig3_collapse_mode_inversion_phase.png", width: 100%),
  caption: [Static first-yield load-pattern regimes and exclusive upper-story collapse-mode inversion. (a) Static first-yield ordering regimes in the $\(N\,R = F_(y\,1)\/F_(y\,N)\)$ plane under uniform static DP / Theorem 2b locking ($R = N$), linear Mode-1 triangular pushover ($R =\(N + 1\)\/2$), ASCE 7-22 ELF at $T_1 = 2 thin upright(s)$ ($k = 1.75$), and the energy-parity reference ($R = N\/M_(upright("eff")\,1)$). (b) Theorem 2b's proved rigid-plastic lower bound ($6.80 gamma_M$, 100% Story 1) versus from-rest elastoplastic exclusive upper-story flow ($0 %$ plastic drift in Stories $1$--$\(N - 1\)$, $100 %$ Story $N$, up to $6.53 times$ lower energy; certified in continuous time on $N = 2$).],
)

== 7.2 Pairwise Top-vs.-Base Inelastic Demand Across 149 Scaled Historical Accelerograms
To test whether elevated upper-story plastic demand persists under real broadband ground motions---distinct from Section 7.1's exclusive single-story inversion, because real records can yield intermediate stories simultaneously---we integrate 149 horizontal strong-motion components from 21 historical earthquakes (1999--2023: Chi-Chi, İzmit, Düzce, Parkfield, L'Aquila, Darfield, El Mayor--Cucapah, Christchurch, Iquique, South Napa, Illapel, Amatrice, Norcia, Kaikōura, Anchorage, Ridgecrest, Samos, Chignik, Ferndale, Pazarcık, and Elbistan) at each record's native sampling interval $Delta t_s in { 0.01\,0.0125\,0.02 } thin upright(s)$ (145 at $0.01 thin upright(s)$, 2 Parkfield at $0.0125 thin upright(s)$, 2 Chignik at $0.02 thin upright(s)$) plus a $2 T_1$ zero-padded ring-down tail (894 per-record rows archived in `code/real_eq_149_per_record.csv`).

All frames use #strong[strictly symmetric yield] ($F_(y\,j)^(+) = F_(y\,j)^(-)$, with $F_(y\,j) = 1.20\(N - j + 1\)$ for $2 lt.eq j lt.eq N - 1$ and $F_(y\,N) = 1.0$) and $zeta_1 = 2 %$ mass-proportional damping ($gamma_M = 0.02 omega_1$, plus a Rayleigh-damping check at $zeta_1 = zeta_2 = 2 %$ with $alpha_M = 0.02840 omega_1$, $beta_K = 0.01160\/omega_1$ for $omega_2\/omega_1 = sqrt(6)$). Along the uniform-drift first mode $phi.alt_(1\,j) prop j$, top-story elastic first yield occurs at $q_(N\,y)^(upright("top")) = 1.0$ while Story-1 first yield occurs at $q_(N\,y)^(upright("base")) = 2 R\/\(N + 1\)$, giving frame first-yield roof displacement $q_(upright("roof")\,y)^(\(1\)) = min\(1\,2 R\/\(N + 1\)\)$. Each record is scaled via 22-step bisection ($max #scale(x: 120%, y: 120%)[\|]\|q_N\|_max - upright("target") #scale(x: 120%, y: 120%)[\|] lt.eq 2.0 times 10^(- 6)$ across Table 4) under two complementary protocols:

+ #strong[Common top-hinge-normalized roof displacement] $\|q_N\|_max = 2.5 thin q_(N\,y)^(upright("top")) = 2.5$ (Table 4; first-yield ductility $mu_y^(\(1\)) = 2.50$ for single-weakness frames, $2.75$ for $R = 5.0$, and $3.72$ for $R = 3.70$);
+ #strong[Common Mode-1 first-yield ductility] $mu_y^(\(1\)) = 2.50$ across the 10-story frames (Table 5; $\|q_10\|_max = 2.273$ for $R = 5.0$ and $1.682$ for $R = 3.70$).

Five configurations span six cases: three single-weakness frames ($T_1 = 1.0 thin upright(s)$, $F_(y\,1) = 0.85 N$), a 10-story $T_1 = 2.0 thin upright(s)$ frame base-weak under both uniform DP and linear triangular pushover ($R = 5.0 < 5.5$, tested under mass-proportional and Rayleigh damping), and a 10-story $T_1 = 2.0 thin upright(s)$ frame base-weak under both ASCE 7-22 ELF lateral force distributions ($k = 1.75$: $4.151$\; $k = 2.0$: $3.850$\; $R = 3.70$, noting ELF prescribes a first-yield force distribution rather than cumulative plastic work). Tables 4--5 report two #strong[pairwise top-vs.-base] indicators---peak plastic drift ordering ($p_N^max > p_1^max$, $p_j^max := max_t\|p_j\(t\)\|$) and true plastic work ordering ($W_(p\,N) > W_(p\,1)$, $W_(p\,j) := F_(y\,j) integral\|dot(p)_j\|thin d t$)---alongside median total-drift amplification $d_N\/d_1$ ($d_j := max_t\|q_j - q_(j - 1)\|$), pairing both pooled 149-record and 21-event equal-weight means with 21-event-clustered bootstrap 95% CIs (10,000 resamples, seed 2026). Substep halving ($h arrow.r h\/2$) on the minimum-energy Darfield record ($R = 5.0$) shifts $\|q_10\|_max$ by $2.22 times 10^(- 3)$ ($8.87 times 10^(- 4)$ relative) and true Story-10 work share from $50.83 %$ to $50.85 %$.

#captioned-table(breakable: false)[
  #strong[Table 4. Pairwise top-vs.-base inelastic demand statistics across 149 scaled historical components (21 events, native $Delta t_s$, symmetric yield) at common top-hinge-normalized peak roof displacement $\|q_N\|_max = 2.5 thin q_(N\,y)^(upright("top")) = 2.5$ (corresponding first-yield ductility $mu_y^(\(1\))$ in column 3; intermediate-story yielding permitted). Pooled 149-record and 21-event equal-weight means carry 21-event-clustered bootstrap 95% CIs.]
][
#table(
    columns: 9,
    align: (left,center,center,center,center,center,center,center,left,),
    table.header(repeat: true, [Frame Case ($T_1$, Damping)], [$N$], [$R$ ($mu_y^(\(1\))$)], [Pooled Drift $p_N^max > p_1^max$ \[Cluster 95% CI\]], [Equal-Event Drift #box[\[95% CI\]]], [Pooled Work $W_(p\,N) > W_(p\,1)$ \[Cluster 95% CI\]], [Equal-Event Work #box[\[95% CI\]]], [Med. $d_N\/d_1$], [Min-$E$ Record ($d_N\/d_1$, Drift / Work Share)],),

    [Single ($1 thin upright(s)$, Mass)], [2], [1.70 (2.50)], [#strong[85.2%] #box[\[75.2, 92.9\]]], [84.8% #box[\[75.0, 93.2\]]], [#strong[87.2%] #box[\[78.4, 94.5\]]], [85.1% #box[\[76.2, 93.4\]]], [$1.60 times$], [Düzce 1999 TK 1401 HNE ($2.50 times$, 86.5% / 82.5%)],
    [Single ($1 thin upright(s)$, Mass)], [5], [4.25 (2.50)], [#strong[98.7%] #box[\[96.6, 100\]]], [98.7% #box[\[96.7, 100\]]], [#strong[96.6%] #box[\[92.7, 100\]]], [97.1% #box[\[93.7, 100\]]], [$4.30 times$], [Düzce 1999 TK 1401 HNE ($5.13 times$, 83.5% / 77.4%)],
    [Single ($1 thin upright(s)$, Mass)], [10], [8.50 (2.50)], [#strong[99.3%] #box[\[97.7, 100\]]], [99.2% #box[\[97.6, 100\]]], [#strong[95.3%] #box[\[90.0, 99.3\]]], [95.2% #box[\[90.3, 99.4\]]], [$7.31 times$], [Christchurch 2011 NZ REHS HN2 ($4.75 times$, 62.0% / 52.2%)],
    [Double vs Tri ($2 thin upright(s)$, Mass)], [10], [5.00 (2.75)], [#strong[69.8%] #box[\[60.4, 78.6\]]], [70.0% #box[\[61.0, 79.0\]]], [#strong[39.6%] #box[\[27.3, 52.1\]]], [36.7% #box[\[26.1, 48.1\]]], [$1.52 times$], [Darfield 2010 NZ GDLC HN1 ($5.72 times$, 74.2% / 50.8%)],
    [Double vs Tri ($2 thin upright(s)$, Rayl.)], [10], [5.00 (2.75)], [#strong[67.1%] #box[\[57.7, 76.7\]]], [70.8% #box[\[60.6, 81.0\]]], [#strong[28.9%] #box[\[17.6, 41.0\]]], [26.6% #box[\[16.2, 37.9\]]], [$1.37 times$], [Darfield 2010 NZ GDLC HN1 ($5.64 times$, 74.0% / 40.5%)],
    [#strong[Double vs ASCE 7-22] ($2 thin upright(s)$, Mass)], [10], [#strong[3.70 (3.72)]], [#strong[37.6%] #box[\[28.8, 47.3\]]], [38.9% #box[\[28.4, 50.1\]]], [#strong[8.1%] #box[\[3.1, 13.4\]]], [7.8% #box[\[3.4, 12.8\]]], [$0.82 times$], [Darfield 2010 NZ GDLC HN1 ($2.51 times$, 67.7% / 27.9%)],
  )
]

#captioned-table(breakable: false)[
  #strong[Table 5. Companion pairwise top-vs.-base demand across the 10-story frames at common Mode-1 first-yield ductility $mu_y^(\(1\)) = 2.50$ ($\|q_10\|_max = 2.5 thin q_(upright("roof")\,y)^(\(1\))$, 22-step bisection). Equalizing first-yield ductility strengthens top-story dominance in every base-weak case, raising $p_10^max > p_1^max$ to $61.1 %$ (median $d_10\/d_1 = 1.29 times$) even for $R = 3.70$ below both ASCE 7-22 $k = 1.75$ and $k = 2.0$.]
][
#table(
    columns: 9,
    align: (left,center,center,center,center,center,center,center,center,),
    table.header(repeat: true, [10-Story Frame ($T_1$, Damping)], [$R$], [$q_(upright("roof")\,y)^(\(1\))$], [Target $\|q_10\|_max$], [Pooled Drift #box[\[95% CI\]]], [Equal-Event Drift #box[\[95% CI\]]], [Pooled Work #box[\[95% CI\]]], [Equal-Event Work #box[\[95% CI\]]], [Med. $d_10\/d_1$],),

    [Single ($1 thin upright(s)$, Mass)], [8.50], [1.000], [2.500], [#strong[99.3%] #box[\[97.7, 100\]]], [99.2% #box[\[97.6, 100\]]], [#strong[95.3%] #box[\[90.0, 99.3\]]], [95.2% #box[\[90.3, 99.4\]]], [$7.31 times$],
    [Double vs Tri ($2 thin upright(s)$, Mass)], [5.00], [0.909], [2.273], [#strong[73.2%] #box[\[63.9, 82.1\]]], [73.7% #box[\[64.1, 82.9\]]], [#strong[47.7%] #box[\[34.5, 60.5\]]], [42.8% #box[\[31.0, 54.6\]]], [$1.80 times$],
    [Double vs Tri ($2 thin upright(s)$, Rayl.)], [5.00], [0.909], [2.273], [#strong[73.2%] #box[\[63.3, 83.0\]]], [75.3% #box[\[65.4, 84.9\]]], [#strong[37.6%] #box[\[24.5, 50.7\]]], [32.9% #box[\[21.5, 45.0\]]], [$1.59 times$],
    [#strong[Double vs ASCE 7-22] ($2 thin upright(s)$, Mass)], [#strong[3.70]], [0.673], [1.682], [#strong[61.1%] #box[\[49.3, 73.0\]]], [58.5% #box[\[46.5, 70.6\]]], [#strong[28.2%] #box[\[19.7, 36.3\]]], [26.3% #box[\[17.1, 35.5\]]], [#strong[$1.29 times$]],
  )
]

Three structural patterns stand out across Tables 4--5 and Figure 7: (i) in all single-weakness frames, top-story demand dominates across nearly the entire catalog in both plastic drift ($85.2$--$99.3 %$) and true plastic work ($87.2$--$96.6 %$); (ii) in base-weak 10-story frames whose static pushover ($R = 5.0$) or full ASCE 7-22 ELF distributions ($R = 3.70$) predict base-first yielding, pairwise top-story plastic drift still exceeds Story 1 in a large majority of records at common first-yield ductility $mu_y^(\(1\)) = 2.50$ ($73.2 %$ for $R = 5.0$ under both mass and Rayleigh damping; $61.1 %$ for $R = 3.70$), and remains substantial even at the higher common roof target $\|q_10\|_max = 2.5$ ($69.8 %$ and $37.6 %$, with Darfield 2010 NZ GDLC HN1 concentrating $74.2 %$ of summed peak plastic drift and $50.8 %$ of total plastic work in Story 10 at $R = 5.0$); and (iii) sweeping fixed roof targets $\|q_10\|_max in { 1.5\,2.5\,4.0 }$ confirms that top-story concentration is sharpest under moderate inelasticity while lower stories remain mostly elastic ($\|q_10\|_max = 1.5$: $94.0 %$ drift / $72.5 %$ work for $R = 5.0$, $66.4 %$ / $35.6 %$ for $R = 3.7$) and attenuates under deep global yielding as Story-1 plasticity spreads ($\|q_10\|_max = 4.0$: $41.6 %$ / $10.7 %$ for $R = 5.0$, $17.4 %$ / $1.3 %$ for $R = 3.7$).

#figure(
  image("figures/fig5_real_eq_149_collapse_inversion.png", width: 100%),
  caption: [Pairwise top-vs.-base inelastic demand across the five mass-proportional configurations of Table 4 (149 historical components, 21 events, native $Delta t_s$, common roof target $\|q_N\|_max = 2.5$\; intermediate-story yielding permitted). (a) Pairwise roof-vs.-base peak plastic drift ($p_N^max > p_1^max$, blue) and true plastic work ($W_(p\,N) > W_(p\,1)$, amber) fractions across single-weakness ($R = 1.7\,4.25\,8.5$), triangular-pushover base-weak ($R = 5.0$), and ASCE 7-22 $k = 1.75\/2.0$ base-weak ($R = 3.7$) frames. (b) Empirical CDFs of top-to-base peak total interstory drift amplification $d_N\/d_1$.],
)

= 8. Discussion and Limitations
+ #strong[Scope of rigorous proofs versus open problems.] Theorems 1, 2a, 2b, 3, and 4 and Corollaries 1a, 1b, 2c, and 3a are complete proofs. In particular, Theorem 4 resolves limiting sharpness of the passivity bound and the fixed-$Delta$ and asymptotic stiffness discontinuities at $k_1 = oo$ rigorously on the two-mass elastic-base/rigid-plastic-top system with explicit quantifiers. Extending Theorem 4's constructive two-phase proof to general $N$-DOF systems with finite top stiffness $k_N < oo$ (where Formal Computation 5.1 predicts $Lambda = 8 gamma_M F_y^(+)\/M_(upright("eff")\,1)$ for the assumed single-mode grazing orbit without establishing global optimality), analyzing the strictly symmetric ($F_y^(-) = F_y^(+)$) limit analytically, and establishing weak $B D\(Omega\)$ dynamic duality in 3D continua remain open mathematical problems.
+ #strong[Role of fixed yield asymmetry and geometric $P$--$Delta$ effects.] Theorem 4 and the sharp asymmetric runs in Table 2 treat $F_y^(-) > F_y^(+)$ as a fixed asymmetric yield box (as in asymmetric concrete/composite sections or pre-existing static lateral load bias). True geometric $P$--$Delta$ gravity instability introduces a displacement-dependent negative tangent stiffness rather than a constant yield shift; while a small initial lean creates directional bias favorable to one-sided rectification, large-drift $P$--$Delta$ destabilization departs from small-strain perfect plasticity and requires a separate finite-displacement model.
+ #strong[Damping models, duration caps, and bandwidth limits.] Theorem 1 and Theorem 2a apply to arbitrary $upright(bold(C)) succ 0$\; in Theorem 3, the scalar trajectory quotient $overline(gamma)_(upright("coh")) = lr(bar.v.double upright(bold(b))^top upright(bold(v)) bar.v.double)_(L^2)^2\/D_(upright("visc"))$ extends to arbitrary $upright(bold(C)) succ 0$, whereas the diagonal elastic-modal decomposition (27) specifically requires classical damping. Theorem 2b's Base-Fuse Locking proof uses $upright(bold(C)) = 2 gamma_M upright(bold(M))$\; under initial-stiffness Rayleigh damping $beta_K upright(bold(K))_e$, viscous forces across a yielded base hinge (Charney, 2008) transmit additional shear into upper stories and can weaken locking, although our 149-record Rayleigh check ($67.1 %$ vs.~$69.8 %$, rising to $73.2 %$ at $mu_y^(\(1\)) = 2.50$) confirms that elastoplastic top-story demand concentration remains robust. Finally, as quantified in Remark 3, Theorem 4's singular limit $kappa arrow.r oo$ relies on growing horizons $T\(kappa\)= O\(kappa\)$ and unrestricted $L^2$ frequencies: an explicit fixed duration cap breaks the grazing flywheel scaling, a fixed $H^1$ input-rate timescale $tau_c > 0$ drives $beta = tau_c omega_0\(kappa\)arrow.r oo$ above $beta_c\(r\)$ and restores $Lambda_(upright("RP"))$ (Carrone, Chesta & Kingston, 2026b), and a fixed spectral cutoff $omega lt.eq Omega_max$ pushes elastic resonance out of the passband once $kappa gt.tilde\(Omega_max\/omega_1\(1\)\)^2$.
+ #strong[Engineering interpretation.] Capacity design (Paulay & Priestley, 1992) prevents soft-story collapse by establishing a controlled plastic hinge hierarchy. Our results demonstrate a complementary hazard: aggressive upper-story strength tapering leaves the elastic lower stories acting as an inertial flywheel that concentrates dynamic drift into upper stories---providing a clean mechanistic counterpoint to static limit and single-mode pushover assessments without claiming to diagnose specific historical building failures (such as the complex degrading/torsional collapses of Mexico City 1985; Villaverde, 1991).

= 9. Conclusions
+ #strong[Theorem 1] establishes a non-asymptotic static--kinematic lower bound $cal(E)^(*)\(Delta\)gt.eq\(4\/gamma_C\)S_(upright("DP"))\(Delta\)$ for arbitrary $N$-DOF and finite-element perfectly plastic systems with closed convex yield domains $cal(K) in.rev upright(bold(0))$ and positive-definite damping $upright(bold(C)) succ 0$, specializing explicitly to classical damping (Corollary 1a) and extending to linear kinematic hardening via the distinct storage potential (17) (Corollary 1b).
+ #strong[Theorem 2] proves exact single-mechanism rigid-plastic limit analysis, a five-line Moreau-VI #emph[Base-Fuse Locking Theorem] showing that under mass-proportional damping $upright(bold(C)) = 2 gamma_M upright(bold(M))$, base weakness under uniform mass-proportional loading ($lambda_(c\,1)^plus.minus lt.eq lambda_(c\,j)^plus.minus$) rigidly locks all upper stories ($p_2 equiv dots.h equiv p_N equiv 0$) for every $u in L^2\(0\,T\)$ with non-asymptotic lower bound $8 gamma_M lambda_(c\,1)^(+) thin Delta$ and exact asymptotic slope $8 gamma_M lambda_(c\,1)^(+)$, and projected multi-DOF and finite-strength rigid-plastic lower bounds (Corollary 2c).
+ #strong[Theorem 3] proves an unconditional Gram--coherence periodic lower bound interpolating between orthogonal modes and coherent rigid-body flow, while #strong[Theorem 4] proves end-to-end limiting sharpness of the passivity bound, the exact fixed-$Delta$ and asymptotic stiffness discontinuities $lim_(kappa arrow.r oo) cal(E)_(upright("EP"))^(*)\(Delta\;kappa k_1\,gamma_M\)= frac(8 gamma_M F_y^(+), m_1 + m_2) thin Delta < frac(8 gamma_M F_y^(+), m_2) thin Delta lt.eq cal(E)_(upright("RP"))^(*)\(Delta\;oo\,gamma_M\)$ and $lim_(kappa arrow.r oo) underline(Lambda)_(upright("EP"))\(kappa k_1\;gamma_M\)= lim_(kappa arrow.r oo) overline(Lambda)_(upright("EP"))\(kappa k_1\;gamma_M\)= frac(m_2, m_1 + m_2) Lambda_(upright("RP"))\(oo\;gamma_M\)$ at every fixed $gamma_M > 0$, and unbounded elasticity weakening as $m_1\/m_2 arrow.r oo$.
+ #strong[Numerical and empirical verification] demonstrates achieved from-rest reductions of up to $11.23 times$ below the proved rigid-plastic floor on $N = 15$ shear frames ($3.87 times$ symmetric), $1.80 times$ and $1.28 times$ below proved projected-Theorem-1 rigid-plastic lower bounds on 12-DOF Timoshenko and rationally $bb(Q)\(sqrt(3)\)$-certified 36-DOF Q4 plane-stress $J_2$ walls, exclusive upper-story collapse-mode inversion at up to $6.53 times$ below Theorem 2b's proved locked floor (certified in continuous time on the 2-story specimen via piecewise-analytic event-driven integration: $1.4507 times$ single-harmonic and $1.5047 times$ optimized, with strict Story-1 yield margins $0.0756$ and $0.0569$), and elevated pairwise top-vs.-base inelastic demand across 149 scaled historical accelerograms (21 events) under both mass-proportional and Rayleigh damping.

= Data and Code Availability
All verification, primal--dual certification, exact two-phase Theorem 4, and figure-generation scripts are archived in `code/generate_level_s_v2.py`, `code/generate_early_figures.py`, `code/test_2d_q4_continuum_and_sharpness.py`, and `code/verify_dynamic_dp_moonshot.py`, with complete numerical outputs in `code/level_s_verified_data_v2.json` and per-record historical accelerogram tables in `code/real_eq_149_per_record.csv`. In `code/level_s_verified_data_v2.json`, Section 1B stores the Theorem 4 two-phase verification, `rational_static_certificate` stores the $bb(Q)\(sqrt(3)\)$ Q4 wall stress certificate, `common_first_yield_ductility_mu2.5` and `ductility_target_sensitivity` store the Table 5 and target-level sensitivity sweeps, and the seven Section 5.4 substep-halving benchmarks map to keys `N10_asym` ($N = 10$ asymmetric frame), `N15_asym` ($N = 15$ asymmetric frame), `timoshenko_vm` (12-DOF Timoshenko wall), `q4_j2_fem` (36-DOF Q4 $J_2$ wall), `internal_resonance_1_2` (1:2 internal-resonance benchmark), `simple_reproducible_N2_inversion` ($N = 2$ single-harmonic inversion check), and `eq_N10_double_worst` (minimum-energy $N = 10$ historical-record run). In `code/real_eq_149_per_record.csv`, the Table 4 minimum-energy records correspond to lookup IDs `duzce1999_TK_1401_HNE`, `christchurch2011_NZ_REHS_HN2`, and `darfield2010_NZ_GDLC_HN1`.

= Appendix A. Proof of Theorem 4
#proof-block(label-text: [Proof of Theorem 4.], ends-with-block: false)[
#strong[Step 1 (Global $H^1$ well-posedness and lower bounds).] With $upright(bold(a)) :=\(- 1\,1\)^top$ and $D_2\(z\):= max\(F_y^(+) z\,- F_y^(-) z\)$, the hybrid velocity--displacement system reads $dot(q)_1 = v_1$ together with the differential inclusion $upright(bold(M)) dot(upright(bold(v))) + partial\(D_2 compose upright(bold(a))^top\)\(upright(bold(v))\)in.rev upright(bold(b)) u\(t\)- 2 gamma_M upright(bold(M)) upright(bold(v)) - k_1 q_1 upright(bold(e))_1$. Because $upright(bold(M))^(- 1) partial\(D_2 compose upright(bold(a))^top\)$ is maximal monotone in the $upright(bold(M))$-inner product and the remaining terms are Lipschitz in $\(upright(bold(v))\,q_1\)$, Brezis (1973, Theorem 3.6) gives a unique global strong solution $upright(bold(v)) in H^1\(0\,T\;bb(R)^2\)$ for #emph[every] $u in L^2\(0\,T\)$ (regardless of switching complexity). Testing the inclusion with $upright(bold(v))$ yields the exact energy identity $integral_0^T\(m_1 v_1 + m_2 v_2\)u thin d t = E_(upright("kin"))\(T\)+ 1 / 2 k_1 q_1\(T\)^2 + 2 gamma_M integral_0^T\(m_1 v_1^2 + m_2 v_2^2\)thin d t + integral_0^T D_2\(dot(p)_2\)thin d t$ for all $u in L^2\(0\,T\)$. Repeating (12)--(14) with static stress $macron(sigma) =\(F_y^(+)\,F_y^(+)\)$ and $1 / 2 k_1 q_1^2 + F_y^(+) p_2 gt.eq F_y^(+)\(q_1 + p_2\)- frac(\(F_y^(+)\)^2, 2 k_1) = F_y^(+) q_2 - frac(\(F_y^(+)\)^2, 2 k_1)$ proves the first inequality in (32). At $k_1 = oo$, $q_1 equiv 0$ leaves the 1D mechanism $upright(bold(v))_0 =\(0\,1\)^top$, so Theorem 2a gives the second inequality and exact slope $Lambda_(upright("RP")) = 8 gamma_M F_y^(+)\/m_2$.

#strong[Step 2 (Exact Phase-1 coasting slip, $u equiv 0$ on $\[0\,tau_s\]$).] Start a cycle at $t = 0$ from the stuck state $q_1\(0\)= Q_c$, $v_1\(0\)= v_2\(0\)= delta v > 0$, with total mechanical energy $E_0\(delta v\):= 1 / 2 k_1 Q_c^2 + 1 / 2 M\(delta v\)^2$. Set $u\(t\)equiv 0$ during forward slip. Writing $r\(t\):= q_1\(t\)- Q_c$, $p\(t\):= q_2\(t\)- q_1\(t\)- p_2\(0\)$, $A := omega_0^2 Q_c = F_y^(+)\/m_2$, and $omega_s := sqrt(k_1\/m_1) = omega_0 sqrt(M\/m_1)$, substituting $k_1 Q_c =\(M\/m_2\)F_y^(+)$ into (31) yields the exact linear ODEs

#num-eq("A.1")[
$ dot.double(r) + 2 gamma_M dot(r) + omega_s^2 r = - A\,#h(2em) dot.double(p) + 2 gamma_M dot(p) = omega_s^2 r\(t\)\, $
]

with $r\(0\)= 0$, $dot(r)\(0\)= delta v$, $p\(0\)= dot(p)\(0\)= 0$. To resolve the grazing degeneracy at $t = 0$, rescale $s := A t\/delta v$, $r\(t\)=\(\(delta v\)^2\/A\)thin R\(s\)$, and $dot(p)\(t\)=\(omega_s^2\(delta v\)^3\/A^2\)thin J\(s\)$, obtaining the smooth regular-perturbation system

$ R'' + 2 epsilon.alt_1 R' + epsilon.alt_2 R = - 1\,#h(2em) J' + 2 epsilon.alt_1 J = R\,#h(2em) epsilon.alt_1 := frac(gamma_M delta v, A)\,quad epsilon.alt_2 := frac(omega_s^2\(delta v\)^2, A^2)\, $

with $R\(0\)= 0$, $R'\(0\)= 1$, $J\(0\)= 0$. At $epsilon.alt_1 = epsilon.alt_2 = 0$, the exact solution is $R_0\(s\)= s - 1 / 2 s^2$ and $J_0\(s\)= 1 / 2 s^2 - 1 / 6 s^3$, which is strictly positive on $\(0\,3\)$ and has a simple zero at $s_0 = 3$ with $J'_0\(3\)= R_0\(3\)= - 3 / 2 < 0$. By smooth dependence on $\(epsilon.alt_1\,epsilon.alt_2\)$ and the ordinary Implicit Function Theorem at $s_0 = 3$ (while $J\(s\)= 1 / 2 s^2\(1 + O\(s + epsilon.alt_1 + epsilon.alt_2\)\)> 0$ near $s = 0$), for all sufficiently small $\(delta v\,gamma_M\)$ there exists a unique smooth first positive root $s_(*)\(epsilon.alt_1\,epsilon.alt_2\)= 3 + O\(epsilon.alt_1 + epsilon.alt_2\)$ with $J > 0$ on $\(0\,s_(*)\)$. Returning to physical variables gives the unique smooth re-sticking instant $tau_s\(delta v\,gamma_M\)= frac(3 delta v, A)\(1 + O\(epsilon.alt_1 + epsilon.alt_2\)\)$, where $R\(s_(*)\)= - 3 / 2 + O\(epsilon.alt_1 + epsilon.alt_2\)$ and hence $r\(tau_s\)= - frac(3\(delta v\)^2, 2 A) + O\(\(delta v\)^4 + gamma_M\(delta v\)^3\)< 0$. Consequently $0 < q_1\(tau_s\)< Q_c$, so both yield inequalities $- F_y^(-) < 0 < s_2\(tau_s^(+)\)= m_2 omega_0^2 q_1\(tau_s\)< F_y^(+)$ hold strictly and immediate re-sticking is guaranteed. Integrating $dot(p)$ over $\[0\,tau_s\]$ (using $integral_0^3 J_0\(s\)thin d s = 9 / 8$) yields

#num-eq("A.2")[
$ Delta p_2\(delta v\,gamma_M\)thick = thick integral_0^(tau_s) dot(p)\(t\)thin d t thick = thick frac(9 M, 8 m_1) thin frac(\(delta v\)^4, omega_0^4 Q_c^3) #scale(x: 120%, y: 120%)[\(] 1 + O\(epsilon.alt_1 + epsilon.alt_2\)#scale(x: 120%, y: 120%)[\)] . $
]

Because $u equiv 0$ on $\[0\,tau_s\]$, the control cost on $\[0\,tau_s\]$ is zero and the exact mechanical energy loss is

#num-eq("A.3")[
$ Delta E_(upright("loss"))\(delta v\,gamma_M\):= E_0 - E\(tau_s\)= F_y^(+) Delta p_2\(delta v\,gamma_M\)+ D_(upright("visc"))^(upright("slip"))\(delta v\,gamma_M\)\,#h(2em) D_(upright("visc"))^(upright("slip")) = 2 gamma_M integral_0^(tau_s)\(m_1 v_1^2 + m_2 v_2^2\)thin d t = O\(gamma_M\(delta v\)^3\)\, $
]

since $\|v_1\|\,\|v_2\|= O\(delta v\)$ on $\[0\,tau_s\]$ and $tau_s = O\(delta v\)$.

#strong[Step 3 (Exact Phase-2 time-reversal linear pumping, $u = 4 gamma_M dot(q)_1$ on $\[tau_s\,T_p\]$).] Starting from the re-stuck state $\(q_1\(tau_s\)\,v_1\(tau_s\)\)$ (where $q_1\(tau_s\)< Q_c$ and $v_1\(tau_s\)= delta v thin R'\(s_(*)\)= - 2 delta v\(1 + O\(epsilon.alt_1 + epsilon.alt_2\)\)< 0$), apply the exact linear velocity feedback $u\(t\):= 4 gamma_M dot(q)_1\(t\)$ to the candidate linear stuck oscillator (30), yielding

#num-eq("A.4")[
$ dot.double(q)_1 - 2 gamma_M dot(q)_1 + omega_0^2 q_1 = 0\,#h(2em) frac(d E, d t) = 2 gamma_M M dot(q)_1^2 gt.eq 0 . $
]

Two exact, zero-remainder identities hold along any interval $\[tau_s\,T_p\]$ of (A.4): (i) $E\(t\)$ is monotonically non-decreasing; and (ii) the $L^2$ control cost equals

#num-eq("A.5")[
$ E_u^(upright("cyc")) thick = thick integral_(tau_s)^(T_p)\(4 gamma_M dot(q)_1\)^2 thin d t thick = thick frac(8 gamma_M, M) (2 gamma_M M integral_(tau_s)^(T_p) dot(q)_1^2 thin d t) thick = thick frac(8 gamma_M, M) #scale(x: 120%, y: 120%)[\(] E\(T_p\)- E\(tau_s\)#scale(x: 120%, y: 120%)[\)] . $
]

#strong[Step 4 (Exact IVT cycle closure and #emph[a posteriori] verification of zero reverse slip).] Set $c_(*) := #scale(x: 120%, y: 120%)[\(] frac(16 pi m_1 omega_0^5 Q_c^5, 9 F_y^(+)) #scale(x: 120%, y: 120%)[\)]^(1\/4)$ and restrict $delta v in\[1 / 2 c_(*) gamma_M^(1\/4)\,thin 2 c_(*) gamma_M^(1\/4)\]$. On this window, $epsilon.alt_1 = Theta\(gamma_M^(5\/4)\)$ and $epsilon.alt_2 = Theta\(gamma_M^(1\/2)\)$, while $1 / 2 M\(delta v\)^2 = Theta\(gamma_M^(1\/2)\)gt.double Delta E_(upright("loss")) = Theta\(gamma_M\)$, so $E\(tau_s\)> 1 / 2 k_1 Q_c^2$ for all $gamma_M in\(0\,gamma_0\)$. Define the return map first on the #emph[candidate] unconstrained linear oscillator (A.4): because $E\(t\)$ is non-decreasing, $q_1\(tau_s\)< Q_c$, and $v_1\(tau_s\)< 0$ lies $O\(gamma_M^(1\/4)\)$ from $\(Q_c\,0\)$, the explicit spiral solution $e^(gamma_M\(t - tau_s\))\[A_2 cos omega_d\(t - tau_s\)+ B_2 sin omega_d\(t - tau_s\)\]$ ($omega_d = sqrt(omega_0^2 - gamma_M^2)$) initially moves strictly below $+ Q_c$, returns to the first upward crossing after a near-full revolution, and transversely hits $q_1\(T_p\)= Q_c$ for the first time with $dot(q)_1\(T_p\)= sqrt(2 / M\(E\(T_p\)- 1 / 2 k_1 Q_c^2\)) > 0$ at a smooth crossing time $T_p\(delta v\,gamma_M\)= tau_s + frac(2 pi, omega_0) + O\(gamma_M^(1\/4)\)$. Over this candidate revolution, the energy gain is

$ Delta E_(upright("gain"))\(delta v\,gamma_M\):= E\(T_p\)- E\(tau_s\)= 2 gamma_M M integral_(tau_s)^(T_p) dot(q)_1^2 thin d t = 2 pi gamma_M omega_0 M Q_c^2 #scale(x: 120%, y: 120%)[\(] 1 + O\(gamma_M^(1\/4)\)#scale(x: 120%, y: 120%)[\)] . $

Define the continuous mismatch $Psi\(delta v\):= Delta E_(upright("loss"))\(delta v\,gamma_M\)- Delta E_(upright("gain"))\(delta v\,gamma_M\)$. Because $F_y^(+) dot.op frac(9 M, 8 m_1) frac(c_(*)^4 gamma_M, omega_0^4 Q_c^3) = 2 pi gamma_M omega_0 M Q_c^2$, we have $Psi\(1 / 2 c_(*) gamma_M^(1\/4)\)=\(1 / 16 - 1\)2 pi gamma_M omega_0 M Q_c^2 + O\(gamma_M^(5\/4)\)< 0$ and $Psi\(2 c_(*) gamma_M^(1\/4)\)=\(16 - 1\)2 pi gamma_M omega_0 M Q_c^2 + O\(gamma_M^(5\/4)\)> 0$ for all $gamma_M in\(0\,gamma_0\)$. By the IVT, there exists $delta v^(*)\(gamma_M\)in\(1 / 2 c_(*) gamma_M^(1\/4)\,2 c_(*) gamma_M^(1\/4)\)$ satisfying $E\(T_p\)= E_0\(delta v^(*)\)$ #emph[identically]. Since $q_1\(T_p\)= Q_c$ and $dot(q)_1\(T_p\)> 0$, this forces $dot(q)_1\(T_p\)= + delta v^(*)$ #emph[identically], closing an exact cycle that is periodic in $\(q_1\,v_1\,v_2\)$ with plastic translation $Delta p_2 > 0$. We now verify #emph[a posteriori] that this candidate pumping arc is an exact stuck solution of the hybrid system: by definition of first crossing, $q_1\(t\)< Q_c$ on $\[tau_s\,T_p\)$ (so $s_2\(t\)< F_y^(+)$), while monotonicity $E\(t\)lt.eq E\(T_p\)= E_0\(delta v^(*)\)$ yields

$ - s_2\(t\)= - m_2 omega_0^2 q_1\(t\)thick lt.eq thick m_2 omega_0^2 sqrt(frac(2 E_0\(delta v^(*)\), k_1)) thick = thick F_y^(+) sqrt(1 + frac(\(delta v^(*)\)^2, omega_0^2 Q_c^2)) thick = thick F_y^(+) #scale(x: 120%, y: 120%)[\(] 1 + O\(gamma_M^(1\/2)\)#scale(x: 120%, y: 120%)[\)] thick < thick F_y^(-) $

for all $gamma_M in\(0\,gamma_0\)$ (using the strict asymmetry $F_y^(-) > F_y^(+)$, which is load-bearing here; the symmetric case $F_y^(-) = F_y^(+)$ requires separate analysis). Hence (30) holds throughout $\[tau_s\,T_p\]$ with zero reverse slip. Substituting $E\(T_p\)- E\(tau_s\)= Delta E_(upright("loss")) = F_y^(+) Delta p_2 + D_(upright("visc"))^(upright("slip"))$ into (A.5) bounds the relative gap of this constructed cycle by

#num-eq("A.6")[
$ frac(E_u^(upright("cyc")), Delta p_2) thick = thick frac(8 gamma_M, M) (F_y^(+) + frac(D_(upright("visc"))^(upright("slip")), Delta p_2)) thick = thick frac(8 gamma_M F_y^(+), M) #scale(x: 120%, y: 120%)[\(] 1 + O\(gamma_M^(3\/4)\)#scale(x: 120%, y: 120%)[\)]\, $
]

since $D_(upright("visc"))^(upright("slip"))\/Delta p_2 = O\(gamma_M\(delta v^(*)\)^3\/\(delta v^(*)\)^4\)= O\(gamma_M\/delta v^(*)\)= O\(gamma_M^(3\/4)\)$ (note (A.6) bounds the constructed orbit and does not claim optimality of the $3\/4$ exponent).

#strong[Step 5 (Monotonic cubic from-rest launch and proof of (33)--(34)).] To reach the stuck cycle start $\(q_1\,v_1\,q_2\,v_2\,p_2\)=\(Q_c\,delta v^(*)\,Q_c\,delta v^(*)\,0\)$ from rest $\(0\,0\,0\,0\,0\)$ with strictly zero premature slip, set $T_0 := Q_c\/delta v^(*) > 0$, $xi := t\/T_0 in\[0\,1\]$, and prescribe the smooth monotonic cubic

$ q_1\(t\):= Q_c thin xi^2\(2 - xi\)\,#h(2em) dot(q)_1\(t\)= delta v^(*) thin xi\(4 - 3 xi\)> 0 thick thick upright("on ")\(0\,T_0\]\, $

with smooth launch control $u_(upright("launch"))\(t\):= dot.double(q)_1\(t\)+ 2 gamma_M dot(q)_1\(t\)+ omega_0^2 q_1\(t\)in C^oo\(\[0\,T_0\]\)$. Since $q_1\(0\)= dot(q)_1\(0\)= 0$, $q_1\(T_0\)= Q_c$, $dot(q)_1\(T_0\)= delta v^(*)$, and $0 lt.eq q_1\(t\)< Q_c$ on $\[0\,T_0\)$, the stuck interface shear $s_2\(t\)= m_2 omega_0^2 q_1\(t\)in\[0\,F_y^(+)\)$ remains strictly admissible throughout $\[0\,T_0\)$, proving exact zero premature slip at finite launch energy $E_(upright("launch"))\(gamma_M\):= integral_0^(T_0) u_(upright("launch"))\(t\)^2 thin d t = O\(\(delta v^(*)\)^(- 1)\)= O\(gamma_M^(- 1\/4)\)< oo$ independent of $Delta$. Appending $K = ceil.l Delta\/Delta p_2 ceil.r$ identical periodic cycles reaches $q_2\(T\)= Q_c + K Delta p_2 > Delta$ at total energy $E_(upright("launch"))\(gamma_M\)+ K E_u^(upright("cyc"))$. Dividing by $Delta$ and letting $Delta arrow.r oo$ eliminates $\(E_(upright("launch")) + E_u^(upright("cyc"))\)\/Delta arrow.r 0$ and proves (33)--(34).

#strong[Step 6 (Dimensional stiffness rescaling and proof of (35a)--(35b) and Part 4).] Rescaling time and displacements in the hybrid inclusion by $tau := sqrt(kappa) thin t$, $Q_j\(tau\):= kappa q_j\(t\)$, $P_2\(tau\):= kappa p_2\(t\)$, and $tilde(u)\(tau\):= u\(t\)$ gives $Q'_j\(tau\)= sqrt(kappa) thin v_j\(t\)$ and $Q''_j\(tau\)= dot(v)_j\(t\)$. Because $D_2 compose upright(bold(a))^top$ is positively 1-homogeneous, its subdifferential $partial\(D_2 compose upright(bold(a))^top\)$ is positively 0-homogeneous ($partial\(D_2 compose upright(bold(a))^top\)\(sqrt(kappa) upright(bold(v))\)= partial\(D_2 compose upright(bold(a))^top\)\(upright(bold(v))\)$), so the rescaling leaves accelerations and the slider inclusion invariant while mapping $\(kappa k_1\,gamma_M\)arrow.l.r\(k_1\,gamma_M\/sqrt(kappa)\)$, target $Delta mapsto kappa Delta$, and Arias integral $integral_0^T u\(t\)^2 thin d t = kappa^(- 1\/2) integral_0^(sqrt(kappa) T) tilde(u)\(tau\)^2 thin d tau$. This bijection yields $cal(E)_(upright("EP"))^(*)\(Delta\;kappa k_1\,gamma_M\)= kappa^(- 1\/2) cal(E)_(upright("EP"))^(*)\(kappa Delta\;k_1\,tilde(gamma)\)$ with $tilde(gamma) := gamma_M\/sqrt(kappa)$. Now fix any $Delta > 0$ and $gamma_M > 0$ and send $kappa arrow.r oo$ (so $tilde(gamma) arrow.b 0$): in the reference system at $\(k_1\,tilde(gamma)\)$, our Step 5 cubic launch costs $E_(upright("launch"))\(tilde(gamma)\)= O\(tilde(gamma)^(- 1\/4)\)$ and one cycle costs $E_u^(upright("cyc"))\(tilde(gamma)\)= O\(tilde(gamma)^2\)$ with $Delta p_2\(tilde(gamma)\)= Theta\(tilde(gamma)\)$. Applying the $kappa^(- 1\/2)$ rescaling to $K = ceil.l kappa Delta\/Delta p_2\(tilde(gamma)\)ceil.r$ cycles gives the physical upper bound

$ cal(E)_(upright("EP"))^(*)\(Delta\;kappa k_1\,gamma_M\)thick lt.eq thick kappa^(- 1\/2) #scale(x: 180%, y: 180%)[\[] O\(tilde(gamma)^(- 1\/4)\)+ O\(tilde(gamma)^2\)+ kappa Delta dot.op frac(8 tilde(gamma) F_y^(+), M) #scale(x: 120%, y: 120%)[\(] 1 + O\(tilde(gamma)^(3\/4)\)#scale(x: 120%, y: 120%)[\)] #scale(x: 180%, y: 180%)[\]] thick = thick frac(8 gamma_M F_y^(+), M) thin Delta #scale(x: 120%, y: 120%)[\(] 1 + O\(kappa^(- 3\/8)\)#scale(x: 120%, y: 120%)[\)] + O\(kappa^(- 3\/8)\)\, $

whose limit as $kappa arrow.r oo$ matches the lower bound (32) (since $frac(\(F_y^(+)\)^2, 2 kappa k_1) arrow.r 0$), proving (35a) (note that $\(m_1 + m_2\)\/m_2$ is exact for the asymptotic slopes (35b) and a lower bound on the fixed-$Delta$ ratio in (35a)). Dividing the rescaling identity by $Delta$ likewise gives $underline(Lambda)_(upright("EP"))\(kappa k_1\;gamma_M\)= gamma_M thin\[tilde(gamma)^(- 1) underline(Lambda)_(upright("EP"))\(k_1\;tilde(gamma)\)\]$ and identically for $overline(Lambda)_(upright("EP"))$\; because both quotients converge to the same unique limit $8 F_y^(+)\/M$ as $tilde(gamma) arrow.b 0$ by (34), sending $kappa arrow.r oo$ yields (35b) and immediately gives Part 4 for any $m_1\/m_2 > R - 1$.
]

= References
- Ahn, I. S., Chen, S. S., & Dargush, G. F. (2006). Dynamic ratcheting in elastoplastic single-degree-of-freedom systems. #emph[Journal of Engineering Mechanics], 132(4), 411--421.
- Akehashi, H., Maeda, T., & Kinoshita, M. (2026). Impulse-based representation of earthquake ground motions for simultaneous optimal design of viscous and hysteretic dampers in elastic--plastic building structures. #emph[Japan Architectural Review], 9(1), e70112.
- Alotaibi, S. A. E., Rigby, S. E., Guadagnini, M., & Tyas, A. (2023). Rigid-plastic membrane response of thin plates under impulsive blast loads using the extended Hamilton principle. #emph[International Journal of Impact Engineering], 178, 104624.
- American Society of Civil Engineers (2022). #emph[Minimum Design Loads and Associated Criteria for Buildings and Other Structures (ASCE/SEI 7-22)]. ASCE, Reston, VA.
- Arias, A. (1970). A measure of earthquake intensity. In #emph[Seismic Design for Nuclear Power Plants] (ed.~R. J. Hansen), pp.~438--483. MIT Press, Cambridge, MA.
- Au, S. K., Lam, H. F., & Ng, C. T. (2007). Reliability analysis of single-degree-of-freedom elastoplastic systems. I: Critical excitation. #emph[Journal of Engineering Mechanics], 133(10), 1072--1080.
- Babadjian, J.-F., & Llerena, R. (2023). Mixed boundary conditions as limits of dissipative boundary conditions in dynamic perfect plasticity. #emph[Journal of Convex Analysis], 30(1), 81--110.
- Bensoussan, A., Chandrasekaran, K., & Turi, J. (2010). Optimal control of variational inequalities. #emph[Communications in Information and Systems], 10(4), 203--220.
- Bree, J. (1967). Elastic-plastic behaviour of thin tubes subjected to internal pressure and intermittent high-heat fluxes. #emph[Journal of Strain Analysis], 2(3), 226--238.
- Brezis, H. (1973). #emph[Opérateurs Maximaux Monotones et Semi-Groupes de Contractions dans les Espaces de Hilbert]. North-Holland, Amsterdam.
- Carrone, F., Chesta, B., & Kingston, D. (2026a). A universal variational theory of worst-case seismic energy: exact Freidlin--Wentzell quasipotentials, rocking overturning, biaxial isolators, and ductile hysteresis. #emph[Preprint].
- Carrone, F., Chesta, B., & Kingston, D. (2026b). Commutation regimes, tricriticality, and radiation-gap noncommutation in the dynamic rigid-plastic limit of a damped shear bar. #emph[Preprint].
- Ceradini, G. (1969). Sull'adattamento dei corpi elasto-plastici soggetti ad azioni dinamiche. #emph[Giornale del Genio Civile], 107, 239--258.
- Ceradini, G. (1980). Dynamic shakedown in elastic-plastic bodies. #emph[Journal of the Engineering Mechanics Division, ASCE], 106(3), 481--499.
- Charney, F. A. (2008). Unintended consequences of modeling damping in structures. #emph[Journal of Structural Engineering], 134(4), 581--592.
- Chopra, A. K., & Goel, R. K. (2002). A modal pushover analysis procedure for estimating seismic demands for buildings. #emph[Earthquake Engineering & Structural Dynamics], 31(3), 561--582.
- Christiansen, E., & Andersen, K. D. (1999). Computation of collapse states with von Mises type yield condition. #emph[International Journal for Numerical Methods in Engineering], 46(8), 1185--1202.
- Corradi, L., & Maier, G. (1974). Dynamic non-shakedown theorem for elastic perfectly-plastic continua. #emph[Journal of the Mechanics and Physics of Solids], 22(5), 401--413.
- Dal Maso, G., DeSimone, A., & Mora, M. G. (2006). Quasistatic evolution problems for linearly elastic--perfectly plastic materials. #emph[Archive for Rational Mechanics and Analysis], 180(2), 237--291.
- Drenick, R. F. (1970). Model-free design of aseismic structures. #emph[Journal of the Engineering Mechanics Division, ASCE], 96(4), 483--493.
- Drucker, D. C., Prager, W., & Greenberg, H. J. (1952). Extended limit design theorems for continuous media. #emph[Quarterly of Applied Mathematics], 9(4), 381--389.
- Duvaut, G., & Lions, J. L. (1976). #emph[Inequalities in Mechanics and Physics]. Springer, Berlin.
- Han, W., & Reddy, B. D. (2013). #emph[Plasticity: Mathematical Theory and Numerical Analysis] (2nd ed.). Springer, New York.
- Hill, R. (1951). On the state of stress in a plastic-rigid body at the yield point. #emph[Philosophical Magazine], 42(331), 868--875.
- Jones, N. (2012). #emph[Structural Impact] (2nd ed.). Cambridge University Press, Cambridge.
- Koiter, W. T. (1956). A new general theorem on shake-down of elastic-plastic structures. #emph[Proc. Kon. Ned. Akad. Wetensch. B], 59, 24--34.
- Koiter, W. T. (1960). General theorems for elastic-plastic solids. In #emph[Progress in Solid Mechanics], Vol. 1 (eds.~I. N. Sneddon & R. Hill), pp.~165--221. North-Holland, Amsterdam.
- Krawinkler, H., & Seneviratna, G. D. P. K. (1998). Pros and cons of a pushover analysis of seismic performance evaluation. #emph[Engineering Structures], 20(4--6), 452--464.
- Makrodimopoulos, A., & Martin, C. M. (2006). Lower bound limit analysis of cohesive-frictional materials using second-order cone programming. #emph[International Journal for Numerical Methods in Engineering], 66(4), 604--634.
- Martin, J. B., & Symonds, P. S. (1966). Mode approximations for impulsively-loaded rigid-plastic structures. #emph[Journal of the Engineering Mechanics Division, ASCE], 92(5), 43--66.
- Melan, E. (1936). Theorie statisch unbestimmter Systeme aus ideal-plastischem Baustoff. #emph[Sitzungsber. Akad. Wiss. Wien, Abt. IIa], 145, 195--218.
- Moreau, J. J. (1976). Application of convex analysis to the treatment of elastoplastic systems. #emph[Lecture Notes in Mathematics], 503, 56--89.
- Paulay, T., & Priestley, M. J. N. (1992). #emph[Seismic Design of Reinforced Concrete and Masonry Buildings]. John Wiley & Sons, New York.
- Polizzotto, C. (1982). A unified treatment of shakedown theory and related bounding techniques. #emph[SM Archives], 7, 19--75.
- Ponter, A. R. S. (1972). An upper bound on the small displacements of elastic, perfectly plastic structures. #emph[Journal of Applied Mechanics], 39(4), 959--963.
- Simo, J. C., & Hughes, T. J. R. (1998). #emph[Computational Inelasticity]. Springer, New York.
- Suquet, P.-M. (1981). Sur les équations de la plasticité: existence et régularité des solutions. #emph[Journal de Mécanique], 20(1), 3--39.
- Symonds, P. S., & Frye, C. W. G. (1988). On the relation between rigid-plastic and elastic-plastic predictions of response to pulse loading. #emph[International Journal of Impact Engineering], 7(2), 139--149.
- Symonds, P. S., & Yu, T. X. (1985). Counterintuitive behavior in a problem of elastic-plastic beam dynamics. #emph[Journal of Applied Mechanics], 52(3), 517--522.
- Takewaki, I. (2007). #emph[Critical Excitation Methods in Earthquake Engineering]. Elsevier, Amsterdam.
- Takewaki, I. (2025). Review: Critical excitation problems for elastic--plastic structures under simple impulse sequences. #emph[Japan Architectural Review], 8(1), e70037.
- Temam, R. (1985). #emph[Mathematical Problems in Plasticity]. Gauthier-Villars, Paris.
- Villaverde, R. (1991). Explanation for the numerous upper floor collapses during the 1985 Mexico City earthquake. #emph[Earthquake Engineering & Structural Dynamics], 20(3), 223--241.
- Willems, J. C. (1972). Dissipative dynamical systems Part I: General theory. #emph[Archive for Rational Mechanics and Analysis], 45(5), 321--351.
