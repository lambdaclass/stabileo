#import "../../_template/article.typ": *

#show: article.with(
  title: [First Yield Sets the Small-Noise Collapse Exponent in Elastoplastic $P$--$Delta$ Oscillators],
  short-title: "First Yield and Small-Noise Collapse",
  abstract: [
We study small-noise collapse ($epsilon arrow.b 0$) of a gravity-destabilized ($P$--$Delta$) elastoplastic oscillator with rate-independent plastic memory under additive white noise. At fixed positive mass, viscous damping $c$, yield force $F_y$, yield displacement $q_y$, and hardening below the gravity index ($alpha < theta$), the mean times from virgin rest to first yield, runaway-basin entry, and static collapse share the exact Freidlin--Wentzell exponent $S_(upright("yield")) = c\(1 - theta\)F_y q_y$ (Theorem 2). Every deterministic controlled path from virgin rest reaching either collapse event requires action $I_T\[u\]gt.eq S_(upright("cons")) = frac(1 - alpha, theta - alpha) S_(upright("yield")) > S_(upright("yield"))$ (Proposition 1)---at least fivefold at $theta = 0.2\,alpha = 0$. Residual slip lowers the forward barrier while pre-yield basin entry is exponentially suppressed (Theorem 1).

In the overdamped diffusion, exact backward Kolmogorov quadrature yields a friction-independent collapse-to-yield ratio $C_(upright("od"))\(lambda\)$ ($lambda =\(1 - theta\)\/\(theta - alpha\)$) for $alpha < theta$ (Theorem 3) and a discontinuous fixed-ductility rate-function jump for $alpha > theta$, with an $epsilon^(- 2)$ ductility-to-first-yield mean-time ratio at criticality and two crossovers at $alpha = theta$ (Theorem 4). Under Ornstein--Uhlenbeck forcing ($t_c > 0$), drawdown monotonicity proves that the overdamped oscillator retains its exact first-yield exponent $S_(upright("yield"))^(upright("od"))\(t_c\)< S_(upright("path"))^(upright("od"))\(t_c\)$, with single-path separation persisting kinetically (Theorem 5). For controllable multi-story shear frames, Gaussian autocorrelation proves universal single-path separation (Proposition 3) and virgin localization with a collapse lower bound for a unique weakest story (Proposition 4); the stochastic upper bound remains open.
  ],
  keywords: [elastoplastic oscillator, $P$--$Delta$ instability, hardening phase transition, Freidlin--Wentzell large deviations, Moreau sweeping process, Eyring--Kramers prefactor.],
  msc: [60F10, 60H10, 74C05, 74H50, 35K65, 34F05.],
)

= 1. Introduction
== 1.1 Plastic Memory and the Collapse Exponent
How long does a ductile structure under sustained gravity loads ($P$--$Delta$ destabilization) survive weak random excitation? Consider a bilinear single-degree-of-freedom (SDOF) elastoplastic oscillator of mass $m > 0$, elastic stiffness $k > 0$, viscous damping $c > 0$, yield displacement $q_y > 0$ (yield force $F_y = k q_y$), kinematic hardening ratio $alpha in\[0\,1\)$, and gravity stability index $theta in\(0\,1\)$, driven from virgin rest by additive white noise $sqrt(epsilon) thin dot(W)_t$:

#num-eq("1.1")[
$ m thin dot.double(q)_t^epsilon + c thin dot(q)_t^epsilon + alpha k q_t^epsilon +\(1 - alpha\)k\(q_t^epsilon - p_t^epsilon\)- theta k q_t^epsilon = sqrt(epsilon) thin dot(W)_t\, $
]

where the plastic displacement $p_t^epsilon$ evolves via the rate-independent Moreau--Krejčí play operator $cal(P)_(q_y)\[q^epsilon\;0\]\(t\)$ enforcing $\|q_t^epsilon - p_t^epsilon\|lt.eq q_y$ @Moreau1977 @Brezis1973 @Krejci1996 @BrokateSprekels1996.

When hardening falls below the gravity index ($alpha < theta$), the post-yield tangent stiffness $\(alpha - theta\)k$ is negative, and the restoring force vanishes at the static collapse displacement $q_(upright("coll")) = frac(1 - alpha, theta - alpha) q_y > q_y$. Compare (1.1) with its #strong[conservative nonlinear-elastic twin] sharing the same monotonic force--displacement backbone (defined explicitly in (2.11)) but zero hysteresis. For the conservative twin, classical Freidlin--Wentzell and Kramers theory @FreidlinWentzell2012 @DemboZeitouni2010 @Kramers1940 @HanggiTalknerBorkovec1990 fixes the small-noise exponential collapse rate at the saddle energy barrier

$ S_(upright("cons")) := 2 c thin V_(upright("cons"))\(q_(upright("coll"))\)= frac(1 - alpha, theta - alpha) thin S_(upright("yield"))\,#h(2em) S_(upright("yield")) := c\(1 - theta\)F_y q_y . $

Even in the elastoplastic oscillator, #strong[every] deterministic controlled trajectory from virgin rest reaching collapse or the deterministic runaway basin requires action at least $S_(upright("cons")) > S_(upright("yield"))$ (Proposition 1), because one excursion must supply both stored elastic energy and cumulative plastic dissipation. Yet under small white noise, any yielding excursion leaving positive residual plastic slip shifts the post-damping equilibrium outward along the locked equilibrium segment $cal(M)_(upright("eq"))$ (Section 2.2), lowering the unrestricted elastic forward yield barrier strictly below $S_(upright("yield"))$ while raising the reverse barrier above $S_(upright("yield"))$. Collapse therefore proceeds through successive excursions on the exact first-yield exponential timescale:

$ lim_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_(upright("coll"))\(epsilon\)\]= lim_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_(upright("basin"))\(epsilon\)\]= lim_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_(upright("yield"))\(epsilon\)\]= S_(upright("yield")) < S_(upright("cons")) lt.eq S_(upright("path")) . $

At $theta = 0.2\,alpha = 0$, $S_(upright("cons")) = 5 thin S_(upright("yield"))$: ignoring plastic memory produces a fivefold overestimate of the small-noise mean-time exponent. Beyond the scalar white-noise kinetic clock (Theorem 2), exact overdamped quadrature resolves the universal prefactor $C_(upright("od"))\(lambda\)$ and the discontinuous hardening transition at $alpha = theta$ (Theorems 3--4), a drawdown-monotonicity argument shows that the overdamped first-yield collapse exponent survives identically for every fixed positive Ornstein--Uhlenbeck correlation time $t_c > 0$ (Theorem 5), and Gaussian autocorrelation extends strict single-path separation and virgin localization to multi-story shear frames (Propositions 3--4). Figure 1 summarizes the scalar hysteretic tilting mechanism and shows a sample stochastic ratcheting trajectory passing sequentially through grid-detected $hat(tau)_(upright("yield")) < hat(tau)_(upright("basin")) < hat(tau)_(upright("coll"))$.

#figure(
  image("figures/fig0a_mechanism_hysteresis_and_ratchet.png", width: 100%),
  caption: [Hysteretic $P$--$Delta$ tilting mechanism and stochastic ratcheting collapse ($theta = 0.5\,alpha = 0\,q_(upright("coll")) = 2 q_y$). (a) Restoring force $g\(q\,p\)\/\(k q_y\)$: monotonic post-yield work beyond $q_y$ (shaded red) adds zero exponential collapse protection for $alpha < theta$, because unloading from plastic slip $p = 0.45 thin q_y$ locks into a tilted equilibrium $q_(upright("eq"))\(p\)= frac(1 - alpha, 1 - theta) p$ with narrowed forward margin $Delta q_(+)\(p\)< q_y < Delta q_(-)\(p\)$. (b) Representative BAOAB trajectory of (1.1) ($c = 1\,epsilon = 0.16$, seed 202; horizontal axis shows elapsed time $t - hat(tau)_(upright("yield"))$ while callout boxes display absolute grid-detected event times) showing virgin oscillation, grid-detected first yield ($hat(tau)_(upright("yield")) = 214.6$), four-step equilibrium ratcheting of $q_(upright("eq"))\(p_t^epsilon\)$, numerical rollout-detected runaway-basin entry ($hat(tau)_(upright("basin")) = 267.3$), and grid crossing of the static collapse threshold ($hat(tau)_(upright("coll")) = 273.8$, zero overshoot offset).],
)

== 1.2 Relation to Prior Work
#strong[Seismic $P$--$Delta$ collapse and random vibration.] Jennings and Husid @JenningsHusid1968 and Bernal @Bernal1987 established numerically that gravity $P$--$Delta$ forces drive asymmetric plastic drift and that bilinear hardening stabilizes collapse. Under white-noise excitation, Karnopp and Scharton @KarnoppScharton1966 analyzed plastic drift increments, Adu @Adu1971 contrasted hysteretic versus non-hysteretic gravity collapse in single- and two-story oscillators via equivalent-oscillator approximations, Ditlevsen @Ditlevsen1986 proposed an exponential slip approximation for isolated rare yields, Ditlevsen and Bognár @DitlevsenBognar1993 modeled clumped yield excursions, and Fujimura and Der Kiureghian @FujimuraDerKiureghian2007 developed the tail-equivalent linearization method (TELM) using FORM design-point excitations for nonlinear hysteretic random vibration. For the bilinear $P$--$Delta$ oscillator under additive white and Ornstein--Uhlenbeck noise, the present work complements those approaches with exact small-noise collapse-time asymptotics proving why multi-excursion plastic ratcheting beats the single-path action $S_(upright("path")) gt.eq S_(upright("cons"))$ for $alpha < theta$ (Proposition 1, Theorems 2 and 5), alongside the closed-form overdamped ratio $C_(upright("od"))\(lambda\)$ and $alpha = theta$ crossovers (Theorems 3--4) and multi-story single-path separation (Proposition 3).

#strong[Stochastic variational inequalities and sweeping processes.] Bensoussan and Turi @BensoussanTuri2006 @BensoussanTuri2008 formulated the white-noise elastoplastic oscillator as a degenerate stochastic variational inequality and studied its invariant measure. Bensoussan, Mertz, and Yam @BensoussanMertzYam2012 used long cycles to characterize the asymptotic growth of plastic-deformation variance in the white-noise perfectly plastic oscillator; the kinetic restoring law at $alpha = theta$ coincides with that model after a stiffness rescaling by $\(1 - theta\)$, and Theorem 4 embeds it as the critical boundary between subcritical $O\(1\)$ ratios and supercritical barrier climbing. Our results address small-noise mean passage to a fixed threshold and the change in that passage law when gravity makes the post-yield tangent negative or positive. Their filtered-noise work @BensoussanMertzYam2016 developed nonlocal Dirichlet problems for elastoplastic stochastic variational inequalities; our finite-correlation result (Theorem 5) concerns the mean-collapse exponent and its separation from the deterministic single-path action. Related developments include Feynman--Kac threshold-crossing formulations @MertzStadlerWylie2019, diffusion-approximation control variates @GarnierMertz2022, parametrized rate-independent stochastic evolutions @ScarpaStefanelli2023, and state-dependent softening sweeping processes @Gudoshnikov2026.

#strong[Freidlin--Wentzell theory and manifolds of equilibria.] Freidlin and Wentzell @FreidlinWentzell2012 @FreidlinWentzell1993 and Freidlin and Koralov @FreidlinKoralov2010 @FreidlinKoralov2017 developed exit-time and metastability theory on networks of attractors, while Katzenberger @Katzenberger1991 obtained $O\(1\/epsilon\)$ diffusion limits along smooth attracting manifolds under nondegenerate projected noise. By contrast, our equilibrium manifold $cal(M)_(upright("eq"))$ is locked inside the elastic strip $\|q - p\|< q_y$ and moves only on the yield boundaries, forcing exit on the $e^(S_(upright("yield"))\/epsilon)$ timescale and introducing a near-origin single-scale obstruction (Section 3.1) not resolved by finite-time large deviations alone.

#strong[Eyring--Kramers prefactors and reflected diffusions.] Sharp sub-exponential prefactors for smooth diffusions were proved via potential theory by Bovier, Eckhoff, Gayrard, and Klein @BovierEckhoffGayrardKlein2004 @Berglund2013, with recent extensions to non-reversible @LeeSeo2022 and hypoelliptic @BonyLePeutrecMichel2024 dynamics, while Mel'nikov and Meshkov @MelnikovMeshkov1986 solved the underdamped Kramers turnover @Kramers1940 @HanggiTalknerBorkovec1990. Our physical overdamped model is a reflected Skorokhod diffusion @LionsSznitman1984 @Cepa1998 whose backward Kolmogorov PDE integrates directly in closed $C^oo$ quadrature form (Proposition 2), bypassing smooth-potential capacity theory; kinetic damping sweeps motivate a low-damping turnover conjecture (Conjecture 1 in Section 7).

== 1.3 Summary of Main Results and Organization
#captioned-table(breakable: false)[
  #strong[Summary of main analytical results across model regimes.]
][
#table(
    columns: 3,
    align: (left,left,left,),
    table.header(repeat: true, [Regime / Question], [Main Conclusion], [Formal Result],),

    [Deterministic single-path action & pre-yield basin entry ($alpha < theta$)], [Every control from virgin rest reaching collapse or the runaway basin obeys $I_T\[u\]gt.eq S_(upright("cons")) > S_(upright("yield"))$\; $tau_(upright("coll"))\,tau_(upright("basin")) gt.eq tau_E$ and $limsup_(epsilon arrow.b 0) epsilon log bb(P)_0\(tau_(upright("basin")) < tau_(upright("yield"))\)lt.eq -\(S_(upright("cons")) - S_(upright("yield"))\)= - frac(1 - theta, theta - alpha) S_(upright("yield"))$], [Prop. 1, Thm. 1 (§2.4--§2.5; A.1--A.3)],
    [Kinetic small-noise collapse exponent ($alpha < theta$, fixed $m\,c > 0$)], [From virgin rest, $tau_(upright("yield"))$, $tau_(upright("basin"))$, and $tau_(upright("coll"))$ share the exact logarithmic mean-time exponent $S_(upright("yield")) = c\(1 - theta\)F_y q_y$], [Thm. 2, Lemmas 3.1--3.3 (§3; A.4--A.5)],
    [Physical overdamped mean first-passage ratio ($alpha < theta$, fixed $p_(upright("stop")) > 0$)], [Exact Kolmogorov quadrature gives $bb(E)_0\[tau_(upright("stop"))\]\/bb(E)_0\[tau_(upright("yield"))\]= C_(upright("od"))\(lambda\)+ O\(epsilon\/c\)$ with elliptic integral representation], [Prop. 2, Thm. 3 (§4.1--§4.2; A.6--A.7)],
    [Overdamped hardening transition ($alpha in\[0\,1\)$, fixed $p_(upright("ult")) > 0$)], [Rate function jumps by $+ 2 c\(1 - theta\)F_y p_(upright("ult"))$ at $alpha = theta^(+)$\; critical $epsilon^(- 2)$ scaling with fixed-variable crossovers $cal(F)_(upright("LD"))\(xi\)$ and $cal(M)\(sigma\)$], [Thm. 4 (§4.3; A.8)],
    [Finite-correlation Ornstein--Uhlenbeck noise ($alpha < theta$, fixed $t_c > 0$)], [Overdamped mean collapse time retains the exact first-yield exponent $S_(upright("yield"))^(upright("od"))\(t_c\)= A\(c + A t_c\)q_y^2 < S_(upright("path"))^(upright("od"))\(t_c\)$ (where $A :=\(1 - theta\)k$) for every $t_c > 0$\; strict single-path separation holds in both overdamped and kinetic OU models (kinetic stochastic upper bound open)], [Thm. 5 (§4.4; A.11)],
    [Multi-story shear frames ($0 lt.eq alpha_j < theta_j < 1$, Hurwitz $upright(bold(A))$, controllable $\(upright(bold(A))\,upright(bold(b))\)$)], [Strict gap $S_(upright("path"))^(\(N upright("-DOF")\)) > S_min$ universally (despite a 2-DOF counterexample to $S_(upright("CS")) > S_min$); unique weakest story gives virgin localization, collapse lower bound, and axis decoupling (general upper bound open)], [Rem. 5.1, Props. 3--4, Rem. 5.2 (§5; A.9--A.10)],
  )
]

Sections 2--5 develop the models, theorems, and proof mechanisms (Figures 2--5); Section 6 reports quantitative numerical verification (Figures 6--7); Section 7 states open problems (including Conjecture 1) and structural implications. All proofs are self-contained in #strong[Appendix A] (A.1--A.11), and numerical methodology, convergence audits, parameter certificates, and full tables appear in #strong[Online Resource 1] (Sections S1--S8).

= 2. Model, Equilibria, and Collapse Events
== 2.1 Models, Normalization, and Notation
Fix structural parameters $m\,k\,c\,q_y > 0$ (yield force $F_y := k q_y$), kinematic hardening ratio $alpha in\[0\,1\)$, and gravity destabilization ratio $theta in\(0\,1\)$. Let $\(Omega\,cal(F)\,\(cal(F)_t\)_(t gt.eq 0)\,bb(P)\)$ be a filtered probability space satisfying the usual conditions and supporting a standard one-dimensional $\(cal(F)_t\)$-Brownian motion $\(W_t\)_(t gt.eq 0)$, and let $epsilon > 0$ denote the noise intensity. Throughout, we abbreviate

$ a := 1 - theta > 0\,#h(2em) b := theta - alpha in\(- 1\,1\)\, $

so $a + b = 1 - alpha > 0$: gravity-dominated softening corresponds to $b > 0$ ($alpha < theta$), critical balance to $b = 0$ ($alpha = theta$), and net post-yield hardening to $b < 0$ ($alpha > theta$).

+ #strong[Kinetic model.] Define the closed admissible strip

  $ cal(A) := #scale(x: 120%, y: 120%)[{]\(q\,v\,p\)in bb(R)^3 :\|q - p\|lt.eq q_y #scale(x: 120%, y: 120%)[}] . $

  The state process $X_t^epsilon =\(q_t^epsilon\,v_t^epsilon\,p_t^epsilon\)in cal(A)$ started from virgin rest $\(0\,0\,0\)$ (or from arbitrary $x =\(q_0\,v_0\,p_0\)in cal(A)$, with law $bb(P)_x$, expectation $bb(E)_x$, and abbreviation $bb(P)_0 := bb(P)_(\(0\,0\,0\))$) solves the stochastic Moreau sweeping system @Moreau1977 @BensoussanTuri2006

  #num-eq("2.1")[
$ {d q_t^epsilon = v_t^epsilon thin d t\,\
  m thin d v_t^epsilon = #scale(x: 120%, y: 120%)[\(] - c thin v_t^epsilon - g\(q_t^epsilon\,p_t^epsilon\)#scale(x: 120%, y: 120%)[\)] thin d t + sqrt(epsilon) thin d W_t\,\
  p_t^epsilon = cal(P)_(q_y)\[q^epsilon\;p_0\]\(t\)\, $
]

  with net restoring force (bilinear elastoplastic force minus gravity softening)

  #num-eq("2.2")[
$ g\(q\,p\):= alpha k q +\(1 - alpha\)k\(q - p\)- theta k q =\(1 - theta\)k q -\(1 - alpha\)k p = a k q -\(a + b\)k p . $
]

  Here $cal(P)_(q_y)\[dot.op thin\;p_0\]: C\(\[0\,T\]\)arrow.r C\(\[0\,T\]\)$ is the scalar Moreau--Krejčí play operator with threshold $q_y$ and initial plastic state $\|q\(0\)- p_0\|lt.eq q_y$. On absolutely continuous inputs $q in W^(1\,1)\(0\,T\)$, it is uniquely characterized by $\|q\(t\)- p\(t\)\|lt.eq q_y$ and

  #num-eq("2.3")[
$ dot(p)\(t\)#scale(x: 120%, y: 120%)[\(] q\(t\)- p\(t\)- w #scale(x: 120%, y: 120%)[\)] gt.eq 0 #h(2em) forall w in\[- q_y\,q_y\]\,quad upright("for a.e. ") t in\[0\,T\]\, $
]

  equivalently $dot(p)\(t\)in N_(\[- q_y\,q_y\])\(q\(t\)- p\(t\)\)$ @Brezis1973 @Krejci1996 @BrokateSprekels1996. Since $q^epsilon in C^1\(\[0\,oo\)\)$ almost surely with $dot(q)_t^epsilon = v_t^epsilon$, the plastic coordinate $p^epsilon$ is locally absolutely continuous a.s. with derivative

  #num-eq("2.4")[
$ dot(p)_t^epsilon = v_t^epsilon upright(bold(1))_({ q_t^epsilon - p_t^epsilon = + q_y\,thin v_t^epsilon > 0 }) + v_t^epsilon upright(bold(1))_({ q_t^epsilon - p_t^epsilon = - q_y\,thin v_t^epsilon < 0 }) quad upright("a.e. ") t gt.eq 0 . $
]

  For any horizon $T > 0$ and deterministic force control $u in L^2\(0\,T\)$, the associated skeleton ODE is

  #num-eq("2.5")[
$ m thin dot.double(q)^u + c thin dot(q)^u + g\(q^u\,p^u\)= u\(t\)\,#h(2em) p^u = cal(P)_(q_y)\[q^u\;p_0\]\, $
]

  with Freidlin--Wentzell action

  #num-eq("2.6")[
$ I_T\[u\]:= 1 / 2 integral_0^T u\(t\)^2 thin d t . $
]

  For the unrestricted virgin linear-elastic Langevin oscillator ($p equiv 0$ on $bb(R)^2$ without killing at $\|q\|= q_y$), the invariant Gibbs--Boltzmann density is proportional to $exp #scale(x: 120%, y: 120%)[\(] - frac(2 c, epsilon) H_0\(q\,v\)#scale(x: 120%, y: 120%)[\)]$ with $H_0\(q\,v\):= 1 / 2 m v^2 + 1 / 2\(1 - theta\)k q^2$. The effective inverse temperature $2 c\/epsilon$ is independent of $m$, giving the first-yield quasipotential

  #num-eq("2.7")[
$ S_(upright("yield"))\(theta\):= 2 c thin V_(upright("el"))\(q_y\)= c\(1 - theta\)k q_y^2 = c\(1 - theta\)F_y q_y\,#h(2em) V_(upright("el"))\(q\):= 1 / 2\(1 - theta\)k q^2 . $
]

+ #strong[Physical overdamped model.] Setting $m = 0$ in (2.1) while keeping physical viscous friction $c > 0$ and noise amplitude $sqrt(epsilon)$ explicitly visible defines the reflected diffusion

  #num-eq("2.8")[
$ c thin d q_t^epsilon = - g\(q_t^epsilon\,p_t^epsilon\)thin d t + sqrt(epsilon) thin d W_t\,#h(2em) p_t^epsilon = cal(P)_(q_y)\[q^epsilon\;p_0\]\(t\). $
]

  All overdamped theorems in Section 4 are proved directly within (2.8) as $epsilon arrow.b 0$ at fixed $c > 0$\; we do not assert an unproved $m arrow.b 0$ limit interchange for mean exit times of (2.1). Passing to elastic-strain and plastic-drift coordinates $s_t^epsilon := q_t^epsilon - p_t^epsilon in\[- q_y\,q_y\]$ and $p_t^epsilon in bb(R)$, we write $g\(p + s\,p\)=\(1 - theta\)k s -\(theta - alpha\)k p = V'\(s\;p\)$, where

  $ V\(s\;p\):= 1 / 2\(1 - theta\)k #scale(x: 120%, y: 120%)[\(] s - s_(upright("eq"))\(p\)#scale(x: 120%, y: 120%)[\)]^2\,#h(2em) s_(upright("eq"))\(p\):= frac(theta - alpha, 1 - theta) thin p = b / a thin p . $

  Decomposing the total variation of $p_t^epsilon = p_0 + L_t^(+) - L_t^(-)$ into continuous non-decreasing boundary regulators $L_t^plus.minus$ ($L_0^plus.minus = 0$, $integral_0^t upright(bold(1))_({ s_r^epsilon eq.not plus.minus q_y }) thin d L_r^plus.minus = 0$), equation (2.8) is constructed via the scalar Skorokhod reflection problem on $\[- q_y\,q_y\]$ @LionsSznitman1984 @Cepa1998 as

  #num-eq("2.9")[
$ d s_t^epsilon = - 1 / c thin V'\(s_t^epsilon\;p_t^epsilon\)thin d t + sqrt(epsilon) / c thin d W_t - d L_t^(+) + d L_t^(-)\,#h(2em) d p_t^epsilon = d L_t^(+) - d L_t^(-) . $
]

  Because the drift $- 1 / c V'\(s\;p\)= - frac(a k, c) s + frac(b k, c) p$ and the reflection map on $\[- q_y\,q_y\]$ are both globally Lipschitz, Picard iteration yields a unique global strong solution $\(s^epsilon\,p^epsilon\,L^(+)\,L^(-)\)$ of (2.9), and $q_t^epsilon := s_t^epsilon + p_t^epsilon$ solves (2.8). Rescaling $tilde(t) := t\/c$, $tilde(epsilon) := epsilon\/c$, and $tilde(W)_(tilde(t)) := c^(- 1\/2) W_(c tilde(t))$ converts (2.8) into the unit-friction diffusion $d q = - g\(q\,p\)thin d tilde(t) + sqrt(tilde(epsilon)) thin d tilde(W)_(tilde(t))$. Every mean exit time $T_(upright("phys"))\(s\,p\;epsilon\,c\)$ of (2.8) therefore satisfies the exact friction scaling identity

  #num-eq("2.10")[
$ T_(upright("phys"))\(s\,p\;epsilon\,c\)= c thin T_(upright("unit")) #h(-0.167em) (s \, p \; thin epsilon / c) . $
]

  In particular, (2.8) shares the Boltzmann factor $exp\(- 2 c V_(upright("el"))\(q\)\/epsilon\)$ of the unrestricted frozen linear-elastic dynamics and the first-yield exponent $S_(upright("yield")) = c\(1 - theta\)F_y q_y$ with the kinetic system (2.1), distinguishing $c thin d q = - g thin d t + sqrt(epsilon) thin d W$ unambiguously from unit-friction conventions.

+ #strong[Conservative comparison.] The memoryless conservative twin with identical monotonic restoring force $f_(upright("cons"))\(q\):= alpha k q +\(1 - alpha\)k "clip"\(q\,- q_y\,q_y\)$ has potential $V_(upright("cons"))\(q\):= integral_0^q\(f_(upright("cons"))\(r\)- theta k r\)thin d r$:

  #num-eq("2.11")[
$ V_(upright("cons"))\(q\)= cases(delim: "{", 1 / 2\(1 - theta\)k q^2\, & \|q\|lt.eq q_y\,, 1 / 2\(1 - theta\)k q_y^2 +\(1 - theta\)k q_y\(\|q\|- q_y\)+ 1 / 2\(alpha - theta\)k\(\|q\|- q_y\)^2\, & \|q\|> q_y .) $
]

  We abbreviate $S_y := S_(upright("yield"))$ in compact tables and labels.

== 2.2 Locked Equilibria and Yield Barriers
Static equilibrium $g\(q\,p\)= 0$ subject to $\|q - p\|lt.eq q_y$ gives the closed one-dimensional manifold of neutral locked equilibria

#num-eq("2.12")[
$ cal(M)_(upright("eq")) := {#scale(x: 120%, y: 120%)[\(] q_(upright("eq")) \( p \) \, thin 0 \, thin p #scale(x: 120%, y: 120%)[\)] : q_(upright("eq")) \( p \) = frac(1 - alpha, 1 - theta) thin p = frac(a + b, a) thin p \, quad \| p \| lt.eq p_max}\, $
]

where $\|q_(upright("eq"))\(p\)- p\|= frac(\|b\|, a)\|p\|lt.eq q_y$ yields $p_max = p_(upright("coll")) := a / b q_y$ for $alpha < theta$, $p_max = oo$ for $alpha = theta$, and $p_max = frac(a, \|b\|) q_y$ for $alpha > theta$. In the softening regime $alpha < theta$ ($b > 0$), $cal(M)_(upright("eq"))$ terminates at the symmetric collapse saddles $plus.minus\(q_(upright("coll"))\,0\,p_(upright("coll"))\)$, with

#num-eq("2.13")[
$ p_(upright("coll")) := frac(1 - theta, theta - alpha) thin q_y = a / b thin q_y\,#h(2em) q_(upright("coll")) := p_(upright("coll")) + q_y = frac(1 - alpha, theta - alpha) thin q_y > q_y\,#h(2em) lambda := p_(upright("coll")) / q_y = frac(1 - theta, theta - alpha) > 0 . $
]

For $\|p\|< p_(upright("coll"))$, the distances from $q_(upright("eq"))\(p\)$ to the upper and lower yield walls $q_plus.minus\(p\)= p plus.minus q_y$ are

#num-eq("2.14")[
$ Delta q_plus.minus\(p\):= plus.minus #scale(x: 120%, y: 120%)[\(] q_plus.minus\(p\)- q_(upright("eq"))\(p\)#scale(x: 120%, y: 120%)[\)] = q_y minus.plus b / a thin p = q_y (1 minus.plus p / p_(upright("coll"))) > 0\, $
]

giving the local elastic potential heights and unrestricted elastic hyperplane costs

#num-eq("2.15")[
$ V_plus.minus\(p\):= 1 / 2 a k #scale(x: 120%, y: 120%)[\(] Delta q_plus.minus\(p\)#scale(x: 120%, y: 120%)[\)]^2\,#h(2em) B_plus.minus\(p\):= 2 c thin V_plus.minus\(p\)= S_(upright("yield")) (1 minus.plus p / p_(upright("coll")))^2 . $
]

Each $B_plus.minus\(p\)$ is the unrestricted linear-elastic hyperplane quasipotential from $q_(upright("eq"))\(p\)$ to ${ q = p plus.minus q_y }$, so $B_(-)\(p\)$ lower-bounds constrained reverse-wall exit (see the damping-regime note in Appendix A.4); whenever $p in\(0\,p_(upright("coll"))\)$, $B_(+)\(p\)< S_(upright("yield")) < B_(-)\(p\)$ strictly, with $B_(+)\(p\)arrow.r 0$ as $p arrow.t p_(upright("coll"))$. Along the active positive plastic branch $q = p + q_y$, the net restoring force is

#num-eq("2.16")[
$ F_(+)\(p\):= g\(p + q_y\,p\)= k\(a q_y - b p\)= a k thin Delta q_(+)\(p\)\, $
]

which is positive on $\[0\,p_(upright("coll"))\)$, vanishes at $p = p_(upright("coll"))$, and turns negative (gravity runaway) for $p > p_(upright("coll"))$.

== 2.3 Well-Posedness
Because the scalar play operator $cal(P)_(q_y)$ is globally Lipschitz in the uniform norm @Krejci1996[Prop. II.1.1(ii)]@BrokateSprekels1996[Sect. 2.3], both the controlled ODE (2.5) and the stochastic kinetic system (2.1) admit unique global strong solutions with a control-independent stability bound.

#statement-block[Lemma 2.1 (Global $C^0$ and $L^2$-to-$C^0$ Lipschitz Stability of the Moreau Flow).][
#emph[Work in dimensionless units $m = k = q_y = 1$ (scaling $q\,p$ by $q_y$, time by $sqrt(m\/k)$, damping $c mapsto c\/sqrt(m k)$, and noise $epsilon mapsto epsilon\/\(k^(3\/2) m^(1\/2) q_y^2\)$, preserving $S_(upright("yield"))\/epsilon$ identically). Let $T > 0$, initial states $x^(\(1\)) =\(q_0^(\(1\))\,v_0^(\(1\))\,p_0^(\(1\))\)$ and $x^(\(2\)) =\(q_0^(\(2\))\,v_0^(\(2\))\,p_0^(\(2\))\)$ lie in $cal(A)$, and let $X^(\(i\)) =\(q^(\(i\))\,v^(\(i\))\,p^(\(i\))\)$ ($i = 1\,2$) solve the integral system]

$ q_t^(\(i\)) = q_0^(\(i\)) + integral_0^t v_s^(\(i\)) thin d s\,#h(2em) v_t^(\(i\)) = v_0^(\(i\)) + integral_0^t #scale(x: 120%, y: 120%)[\(] - c v_s^(\(i\)) - g\(q_s^(\(i\))\,p_s^(\(i\))\)+ u^(\(i\))\(s\)#scale(x: 120%, y: 120%)[\)] thin d s + xi^(\(i\))\(t\)\,#h(2em) p_t^(\(i\)) = cal(P)_1\[q^(\(i\))\;p_0^(\(i\))\]\(t\)\, $

#emph[for $u^(\(i\)) in L^2\(0\,T\)$ and continuous forcing primitives $xi^(\(i\)) in C\(\[0\,T\]\)$ with $xi^(\(i\))\(0\)= 0$. Then for every $t in\[0\,T\]$,]

#num-eq("2.17")[
$ sup_(0 lt.eq s lt.eq t) #scale(x: 120%, y: 120%)[\(]\|q_s^(\(1\)) - q_s^(\(2\))\|+\|v_s^(\(1\)) - v_s^(\(2\))\|+\|p_s^(\(1\)) - p_s^(\(2\))\|#scale(x: 120%, y: 120%)[\)] & lt.eq 2 thin e^(K_0 t) #scale(x: 180%, y: 180%)[\(]\|q_0^(\(1\)) - q_0^(\(2\))\|+\|v_0^(\(1\)) - v_0^(\(2\))\|+\(1 +\(a + b\)t\)\|p_0^(\(1\)) - p_0^(\(2\))\|\
 & #h(2em) #h(2em) + sqrt(t) thin lr(bar.v.double u^(\(1\)) - u^(\(2\)) bar.v.double)_(L^2\(0\,t\)) + sup_(0 lt.eq s lt.eq t)\|xi^(\(1\))\(s\)- xi^(\(2\))\(s\)\|#scale(x: 180%, y: 180%)[\)]\, $
]

#emph[where $K_0 := 1 + c + 2 a + b = 3 + c - theta - alpha > 0$ is independent of $u^(\(i\))\,x^(\(i\))\,xi^(\(i\))$, and $T$.]
]

The proof via Grönwall's inequality and Picard iteration is given in Appendix A.1.

== 2.4 Stopping Times and the Deterministic Action Gap
Because reaching the static collapse displacement and entering the deterministic runaway basin are distinct events in inertial systems, we define four stopping times and two deterministic action functionals explicitly. Throughout, reaching $\|q_t^epsilon\|= q_(upright("coll"))$ or entering the deterministic runaway basin defines our collapse stopping event (entry into the gravity-runaway regime), without claiming almost-sure divergence $\|q_t^epsilon\|arrow.r oo$ of the noisy sample path under continued random forcing.

- #strong[First yield:] For general initialization $x =\(q_0\,v_0\,p_0\)in cal(A)$, $tau_(upright("yield"))\(epsilon\):= inf { t gt.eq 0 :\|q_t^epsilon - p_t^epsilon\|= q_y }$. From virgin rest $\(0\,0\,0\)$, $p_t^epsilon equiv 0$ until first yield, so $tau_(upright("yield"))\(epsilon\)= inf { t gt.eq 0 :\|q_t^epsilon\|= q_y }$.

- #strong[Primary collapse threshold ($alpha < theta$):] $tau_(upright("coll"))\(epsilon\):= inf { t gt.eq 0 :\|q_t^epsilon\|= q_(upright("coll")) }$. From virgin rest, $q_(upright("coll")) > q_y$ gives $tau_(upright("coll"))\(epsilon\)gt.eq tau_(upright("yield"))\(epsilon\)$ pointwise.

- #strong[Runaway-basin entry ($alpha < theta$):] Let $Phi_t : cal(A) arrow.r cal(A)$ ($t gt.eq 0$) denote the continuous unforced ($u equiv 0$) deterministic Moreau flow of (2.5), and let $cal(B)_(upright("runaway")) subset cal(A)$ be the set of initial states whose unforced solution satisfies $limsup_(t arrow.r oo)\|q\(t\)\|= oo$. Define the open strict outward-runaway region

  $ cal(U) := #scale(x: 120%, y: 120%)[{]\(q\,v\,p\)in cal(A) :\|q\|> q_(upright("coll"))\,thick "sgn"\(q\)thin v > 0 #scale(x: 120%, y: 120%)[}] . $

  As proved in Appendix A.1, $cal(U)$ is forward invariant under $Phi_t$, and the runaway basin admits the countable open union representation

  $ cal(B)_(upright("runaway")) = union.big_(n = 1)^oo Phi_n^(- 1)\(cal(U)\). $

  Consequently $cal(B)_(upright("runaway"))$ is open in $cal(A)$ (hence Borel measurable), and $tau_(upright("basin"))\(epsilon\):= inf { t gt.eq 0 : X_t^epsilon in cal(B)_(upright("runaway")) }$ is an $\(cal(F)_t\)$-stopping time. Moreover, $bb(P)_0\(tau_(upright("basin"))\(epsilon\)< tau_(upright("yield"))\(epsilon\)\)> 0$ for every $epsilon > 0$ (Appendix A.1): a sufficiently rapid purely elastic impulse inside $\|q\|< q_y$ can impart enough kinetic energy that the unforced flow coasts directly to runaway.

- #strong[Finite ductility threshold (any $alpha in\[0\,1\)$):] For any fixed $q_(upright("ult")) = q_y + p_(upright("ult"))$ with $p_(upright("ult")) > 0$, set $tau_(upright("ult"))\(epsilon\):= inf { t gt.eq 0 :\|q_t^epsilon\|= q_(upright("ult")) }$.

- #strong[Deterministic single-path actions ($alpha < theta$):]

  #num-eq("2.18")[
$ S_T\(theta\,alpha\,c\) & := inf #scale(x: 180%, y: 180%)[{] I_T\[u\]: u in L^2\(0\,T\)\,thick X_0^u =\(0\,0\,0\)\,thick X_T^u in cal(B)_(upright("runaway")) upright(" or ") sup_(0 lt.eq t lt.eq T)\|q^u\(t\)\|gt.eq q_(upright("coll")) #scale(x: 180%, y: 180%)[}]\,\
  S_(upright("path"))\(theta\,alpha\,c\) & := inf_(T > 0) S_T\(theta\,alpha\,c\). $
]

#statement-block[Proposition 1 (Strict Action Gap for Every Deterministic Single Path).][
#emph[Fix $m\,k\,c\,q_y > 0$ and $0 lt.eq alpha < theta < 1$. For every finite horizon $T > 0$ and every control $u in L^2\(0\,T\)$ steering $\(0\,0\,0\)$ either to $sup_(0 lt.eq t lt.eq T)\|q^u\(t\)\|gt.eq q_(upright("coll"))$ or into $cal(B)_(upright("runaway"))$ at time $T$,]

#num-eq("2.19")[
$ I_T\[u\]gt.eq S_(upright("cons"))\(theta\,alpha\,c\):= 2 c thin V_(upright("cons"))\(q_(upright("coll"))\)= frac(1 - alpha, theta - alpha) thin S_(upright("yield")) > S_(upright("yield")) . $
]

#emph[Consequently $S_(upright("path"))\(theta\,alpha\,c\)gt.eq S_(upright("cons"))\(theta\,alpha\,c\)> S_(upright("yield"))$. Likewise, for any $alpha in\[0\,1\)$ and any finite ductility target $q_(upright("ult")) = q_y + p_(upright("ult"))$ ($p_(upright("ult")) > 0$), every control $u in L^2\(0\,T\)$ reaching $\|q^u\(T\)\|gt.eq q_(upright("ult"))$ from $\(0\,0\,0\)$ satisfies $I_T\[u\]gt.eq 2 c thin V_(upright("cons"))\(q_(upright("ult"))\)$.]
]

The proof (Appendix A.2) completes the square in the exact work--energy identity for stored energy plus plastic dissipation and minimizes the terminal sum over all admissible plastic offsets $p in\[q_(upright("target")) - q_y\,q_(upright("target")) + q_y\]$. Remark 2.1 in Appendix A.2 shows that equality in (2.19) is never attained on a finite horizon from $\(0\,0\,0\)$ yet $S_(upright("path")) = S_(upright("cons"))$ holds whenever the conservative heteroclinic avoids reverse yield.

== 2.5 Pre-Yield Basin Entry
Because a high-velocity elastic fluctuation can enter $cal(B)_(upright("runaway"))$ before $\|q\|$ reaches $q_y$, the events $tau_(upright("basin"))$ and $tau_(upright("yield"))$ do not satisfy a fixed pointwise ordering on every sample path. However, any path entering $cal(B)_(upright("runaway"))$ while still virgin ($p = 0$) must carry mechanical energy at least $V_(upright("cons"))\(q_(upright("coll"))\)> V_(upright("el"))\(q_y\)$ by Proposition 1. Comparing this energy against the linear-elastic first-yield barrier $V_(upright("el"))\(q_y\)$ yields both the matching kinetic lower bounds for all three stopping times and exponential suppression of pre-yield basin entry.

#statement-block[Theorem 1 (Stopping-Event Reduction, Kinetic Lower Bounds, and Pre-Yield Basin Suppression).][
#emph[Fix $m\,k\,c\,q_y > 0$ and $0 lt.eq alpha < theta < 1$. For the kinetic Moreau SDE (2.1) started at virgin rest $\(0\,0\,0\)$, define the linear-elastic energy hitting times $tau_E\(epsilon\):= inf { t gt.eq 0 : H_0\(q_t^epsilon\,v_t^epsilon\)gt.eq V_(upright("el"))\(q_y\)}$ and $tau_(upright("cons"))\(epsilon\):= inf { t gt.eq 0 : H_0\(q_t^epsilon\,v_t^epsilon\)gt.eq V_(upright("cons"))\(q_(upright("coll"))\)}$. Then:]

+ #emph[\(Pointwise reduction)] #emph[Almost surely for every $epsilon > 0$,]

  #num-eq("2.27")[
$ tau_(upright("coll"))\(epsilon\)gt.eq tau_(upright("yield"))\(epsilon\)gt.eq tau_E\(epsilon\)\,#h(2em) tau_(upright("basin"))\(epsilon\)gt.eq tau_(upright("yield"))\(epsilon\)and tau_(upright("basin"))\(epsilon\)gt.eq tau_E\(epsilon\)\, $
]

  #emph[and]

  #num-eq("2.28")[
$ #scale(x: 120%, y: 120%)[{] tau_(upright("basin"))\(epsilon\)< tau_(upright("yield"))\(epsilon\)#scale(x: 120%, y: 120%)[}] subset #scale(x: 120%, y: 120%)[{] tau_(upright("cons"))\(epsilon\)< tau_(upright("yield"))\(epsilon\)#scale(x: 120%, y: 120%)[}] . $
]

+ #emph[\(Exact kinetic lower bounds)]

  #num-eq("2.29")[
$ liminf_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_(upright("coll"))\(epsilon\)\]gt.eq liminf_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_(upright("yield"))\(epsilon\)\]gt.eq S_(upright("yield"))\,#h(2em) liminf_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_(upright("basin"))\(epsilon\)\]gt.eq S_(upright("yield")) . $
]

+ #emph[\(Exponential suppression of pre-yield basin entry)]

  #num-eq("2.30")[
$ limsup_(epsilon arrow.b 0) epsilon log bb(P)_0 #scale(x: 120%, y: 120%)[\(] tau_(upright("basin"))\(epsilon\)< tau_(upright("yield"))\(epsilon\)#scale(x: 120%, y: 120%)[\)] lt.eq -\(S_(upright("cons")) - S_(upright("yield"))\)= - frac(1 - theta, theta - alpha) thin S_(upright("yield")) < 0 . $
]
]

Theorem 1 is proved in Appendix A.3 using the linear-elastic modified-energy exponential supermartingale and upper tail of $tau_(upright("yield"))$ established in Lemma 2.2. Figure 2 illustrates both geometric mechanisms established across Sections 2 and 4: panel (a) displays a sampled numerical phase-plane slice of $cal(B)_(upright("runaway"))$ alongside the analytical sufficient exterior cones $cal(U)_plus.minus$ and exact energy contour $H_0 = V_(upright("cons"))\(q_(upright("coll"))\)$ (Theorem 1), while panel (b) previews the 2D overdamped reflected strip $Omega_(upright("stop"))$ whose tilting equilibrium line $s_(upright("eq"))\(p\)$ drives the softening-versus-hardening transition of Section 4.

#figure(
  image("figures/fig0b_basin_and_reflected_strip.png", width: 100%),
  caption: [Phase-space geometry of runaway collapse and overdamped oblique reflection. (a) Sampled numerical slice of the damped runaway basin $cal(B)_(upright("runaway"))$ ($theta = 0.5\,alpha = 0\,c = 1$, shaded red; obtained by numerical unforced midpoint rollout classification on the admissible monotonic slice $p = "sgn"\(q\)\(\|q\|- q_y\)_(+)$, coinciding with virgin $p = 0$ on $\|q\|lt.eq q_y$) alongside the analytical forward-invariant sufficient exterior cones $cal(U)_plus.minus$ (hatched) and the exact conservative saddle-energy contour $1 / 2 v^2 + V_(upright("cons"))\(q\)= V_(upright("cons"))\(q_(upright("coll"))\)$ (dashed, coinciding with $H_0\(q\,v\)= V_(upright("cons"))\(q_(upright("coll"))\)$ inside $\|q\|lt.eq q_y$ and meeting $v = 0$ at $q = plus.minus q_(upright("coll"))$). Two numerical unforced rollout orbits started in the virgin strip are shown in $\(q\,v\)$ projection as $p\(t\)$ evolves: $\(0.65\,2.38\,0\)$ is classified as escaping into $cal(U)_(+)$, whereas $\(0.45\,1.15\,0\)$ is classified as recaptured despite $H_0 > V_(upright("cons"))\(q_(upright("coll"))\)$, illustrating the analytical inclusions (2.28) and (2.30). (b) Overdamped reflected strip $Omega_(upright("stop")) =\[- q_y\,q_y\]times\[- p_(upright("stop"))\,p_(upright("stop"))\]$ of Section 4 with oblique boundary condition $T_s = T_p$, absorbing exit corners $\(plus.minus q_y\,plus.minus p_(upright("stop"))\)$, and equilibrium lines $s_(upright("eq"))\(p\)= frac(theta - alpha, 1 - theta) p$ tilting toward exit ($alpha < theta$), vertical ($alpha = theta$), or confining ($alpha > theta$).],
)

= 3. The Kinetic Collapse Exponent
We now state our central theorem for the second-order kinetic Moreau SDE (2.1): first yield sets the exact Freidlin--Wentzell logarithmic exponent of the mean first-passage times to collapse and to runaway-basin entry simultaneously.

#statement-block[Theorem 2 (Exact Kinetic Small-Noise Collapse Exponent and Logarithmic Equivalence).][
#emph[Fix $m\,k\,c\,q_y > 0$ and $0 lt.eq alpha < theta < 1$. For the second-order kinetic Moreau SDE (2.1) started from virgin rest $\(0\,0\,0\)$,]

#num-eq("3.1")[
$ lim_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_(upright("coll"))\(epsilon\)\] & = lim_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_(upright("basin"))\(epsilon\)\]= lim_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_(upright("yield"))\(epsilon\)\]\
 & = S_(upright("yield")) = c\(1 - theta\)F_y q_y < S_(upright("cons")) lt.eq S_(upright("path")) . $
]
]

== 3.1 The Near-Origin Obstruction and Proof Strategy
Work without loss of generality in the dimensionless units $m = k = q_y = 1$ of Lemma 2.1, so $a = 1 - theta > 0$, $b = theta - alpha > 0$, $S_(upright("yield")) = c a$, $p_(upright("coll")) = a\/b$, $q_(upright("coll")) =\(a + b\)\/b$, and $g\(q\,p\)= a\(q - q_(upright("eq"))\(p\)\)$.

Why does a standard uniform partition of $\[0\,p_(upright("coll"))\]$ fail to close the upper bound? Suppose one divides $\[0\,p_(upright("coll"))\]$ into equal cells of width $delta > 0$. Starting from the first positive cell $p = delta$, the deterministic action required to climb to the forward yield wall ($B_(+)\(delta\)$) and advance plastically by one cell width $delta$ ($2 c integral_delta^(2 delta) F_(+)\(s\)thin d s$) expands as

#num-eq("3.2")[
$ B_(+)\(delta\)+ 2 c integral_delta^(2 delta) F_(+)\(s\)thin d s = c a (1 - b / a delta)^2 + 2 c #scale(x: 120%, y: 120%)[\(] a delta - 3 / 2 b delta^2 #scale(x: 120%, y: 120%)[\)] = c a + 2 c\(a - b\)delta + O\(delta^2\). $
]

Whenever $a > b$---equivalently $theta < frac(1 + alpha, 2)$, which covers the entire practical regime $theta in\(0\,1\/2\)$ at $alpha = 0$---the linear term $+ 2 c\(a - b\)delta$ is strictly positive. Every uniform single-scale step near the origin therefore costs strictly more than $S_(upright("yield"))$, preventing a uniform staircase from proving that post-yield steps occur at exponentially higher probability than first yield.

Our proof overcomes (3.2) through four coordinated ingredients:

+ #strong[Supercritical stopping threshold $tau_(upright("coll")\,gamma)$.] Fix a small overshoot $gamma > 0$ and set $tau_(upright("coll")\,gamma)\(epsilon\):= inf { t gt.eq 0 :\|q_t^epsilon\|gt.eq q_(upright("coll")) + gamma }$. Starting from virgin rest $\(0\,0\,0\)$ (so $p_0 = 0 < p_(upright("coll")) + gamma$), continuity $q^epsilon in C^1\(\[0\,oo\)\)$ a.s. implies that hitting $+\(q_(upright("coll")) + gamma\)$ forces $v gt.eq 0$ and $p = p_(upright("coll")) + gamma$, which lies strictly inside $cal(B)_(upright("runaway"))$. Hence $tau_(upright("coll"))\(epsilon\)or tau_(upright("basin"))\(epsilon\)lt.eq tau_(upright("coll")\,gamma)\(epsilon\)$ a.s., so bounding $bb(E)_0\[tau_(upright("coll")\,gamma)\]$ bounds both expectations at once.
+ #strong[Two-scale $\(p_0\,delta'\)$ decoupling.] We separate the #strong[core radius] $p_0$---chosen small enough that the signed core launch $p mapsto "sgn"\(p\)thin 3 / 2 p_0$ (for $p eq.not 0$, with either sign available from $p = 0$) costs at most $S_(upright("yield")) + eta\/6$---from a strictly smaller #strong[outer step] $delta' lt.eq frac(b, 4 a) p_0 lt.double p_0$. Across the entire outer interval $p in\[p_0\,p_(upright("coll")) - delta_(*)\]$, the barrier reduction $S_(upright("yield")) - B_(+)\(p\)gt.eq 3 / 2 c b p_0$ strictly exceeds the incremental plastic work $2 c integral_p^(p + delta') F_(+)\(s\)thin d s lt.eq 2 c a delta' lt.eq 1 / 2 c b p_0$, leaving a uniform negative margin $- c b p_0 = - 2 kappa < 0$ (while the final saddle buffer $\[p_(upright("coll")) - delta_(*)\,p_(upright("coll")) + gamma\)$ is cleared directly by a low-cost cubic push).
+ #strong[Control of reverse yield under arbitrary forward plastic slip (Lemma 3.1).] While the oscillator runs exponentially many outer trials inside a block of duration $T_(upright("blk"))\(epsilon\)= e^(\(S_(upright("yield")) - kappa\)\/epsilon)$, reverse yield must remain exponentially unlikely uniformly over arbitrary forward plastic slip. Lemma 3.1 constructs a modified-energy exponential supermartingale whose plastic drift is pointwise non-positive up to $p_(upright("coll"))$, and subtracts an $O\(gamma^2\)$ correction $Psi_gamma\(p\)$ to extend the bound all the way to $tau_(upright("coll")\,gamma)$.
+ #strong[Regeneration cycles and monotone convergence.] Rather than assuming $bb(E)_x\[tau_(upright("coll")\,gamma)\]< oo$ a priori, we iterate uniform regeneration cycles returning to a small neighborhood $cal(N)_r$ of $cal(M)_(upright("eq"))$ (Lemma 3.3), induct on truncated expectations $bb(E)_x\[tau_(upright("coll")\,gamma) and tau_n\]$, and pass to $n arrow.r oo$ by Monotone Convergence.

== 3.2 Three-Timescale Proof Roadmap and Regeneration Closure
The upper bound of Theorem 2 closes by separating three timescales governed by Lemmas 3.1--3.3 (whose explicit constants, parameter hierarchy (3.6)--(3.8), and probability bounds are stated and proved completely in #strong[Appendices A.4--A.5]):

#captioned-table(breakable: false)[
  #strong[Three-timescale proof roadmap for the kinetic upper bound (Theorem 2).]
][
#table(
    columns: 4,
    align: (left,left,left,left,),
    table.header(repeat: true, [Timescale], [Order as $epsilon arrow.b 0$], [Mechanism], [Role in closing Theorem 2],),

    [#strong[\1. Trial & return]], [$O\(1\)$], [Uniform Foster--Lyapunov return to $cal(N)_r$ (Lemma 3.3)], [Returns every surviving post-trial state (including failed launches and outer trials) to $cal(N)_r$ in $O\(1\)$ mean time.],
    [#strong[\2. Outer trial block]], [$T_(upright("blk"))\(epsilon\)lt.double e^(S_(upright("yield"))\/epsilon)$], [Exponentially many $O\(1\)$-mean forward trials of action $< S_(upright("yield"))$ (Lemmas 3.2--3.3)], [Completes a plastic advance $gt.eq delta'\/2$ (or collapse) with probability $arrow.r 1$ before block overrun.],
    [#strong[\3. Reverse-yield suppression]], [$gt.double T_(upright("blk"))\(epsilon\)$], [Forward-slip modified-energy supermartingale (Lemma 3.1)], [Suppresses reverse yield uniformly across arbitrary forward plastic slip throughout any outer block.],
  )
]

Two structural couplings drive the closure. First, in the #strong[outer shell] $cal(N)_r^(upright("out")) := { x in cal(N)_r :\|p\|gt.eq p_0 }$, the uniform $O\(1\)$ mean return time lets exponentially many forward trials run inside a sub-yield block $T_(upright("blk"))\(epsilon\)lt.double e^(S_(upright("yield"))\/epsilon)$ with exponentially small overrun probability, while Lemma 3.1 suppresses reverse yield across the entire block; chaining a fixed finite number $M$ of advances via the strong Markov property reaches $tau_(upright("coll")\,gamma)$ within $M T_(upright("blk"))\(epsilon\)$ with probability at least $1\/2$ uniformly over $cal(N)_r^(upright("out"))$ (equation (3.21) in Appendix A.5). Second, in the #strong[regeneration cycle ratio], a cycle $tau_1$ started in the core $cal(N)_r^(upright("core")) := { x in cal(N)_r :\|p\|< p_0 }$ attempts a core launch of action $lt.eq S_(upright("yield")) + O\(eta\)$ and enters the outer block $M T_(upright("blk"))\(epsilon\)$ #emph[only] conditionally on launch success (probability $p_(upright("enter"))\(x\)$); on failed launch, it returns to $cal(N)_r$ in $O\(1\)$ mean time. Dividing $bb(E)_x\[tau_1\]$ by $bb(P)_x\(tau_(upright("coll")\,gamma) lt.eq tau_1\)gt.eq 1 / 2 p_(upright("enter"))\(x\)$ therefore cancels $p_(upright("enter"))\(x\)$ out of the outer-block duration, leaving only the $O\(1\)$ launch-plus-return time divided by the launch probability plus the strictly sub-yield outer block. Inducting on truncated expectations $bb(E)_x\[tau_(upright("coll")\,gamma) and tau_n\]$ and applying Monotone Convergence yields $limsup_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_(upright("coll")) or tau_(upright("basin"))\]lt.eq S_(upright("yield"))$ without assuming $bb(E)_0\[tau_(upright("coll")\,gamma)\]< oo$ a priori.

The proof of Lemma 3.2 (including parameter existence and the uniform last-cell ceiling) is purely analytic. Figure 3 illustrates the phase-space geometry of its three-phase construction and the two-scale defeat of (3.2) using macro-step parameters; five strictly admissible parameter tuples spanning underdamped, intermediate, and overdamped regimes are documented in Online Resource 1 (Section S3, Table S6) solely as a numerical consistency check.

#figure(
  image("figures/fig2_two_scale_proof_and_supermartingale.png", width: 100%),
  caption: [Illustrative macro-step geometry of the two-scale kinetic construction (strictly theorem-admissible tuples satisfying all caps in (3.8), including $delta' = 0.001125$ at $delta_(*) = 0.20$, are verified in Online Resource 1, Table S6). (a) Shifted phase-space trajectory $\(z\,v\)$ ($theta = 0.2\,alpha = 0\,c = 1.0\,p = 1.0\,delta' = 0.0625$): Phase 1--2 junction stays strictly inside the reverse-wall contour $V_(-)\(p + delta'\)= 0.641$, and Phase-3 rebound decays inside $E_(upright("el")) lt.eq V_(+)\(p + delta'\)= 0.216$. (b) Normalized action $I_(+)\(p_0 arrow.r p_0 + delta'\)\/S_(upright("yield"))$ at illustrative $p_0 = 0.05$, contrasting the single-scale obstruction at $delta' = p_0$ ($1.073 > 1$) against the illustrative decoupled step $delta' = frac(b, 4 a) p_0 = 0.003125$ ($0.981 < 0.9875 < 1$).],
)

= 4. Overdamped First-Passage Asymptotics
We now study the physical overdamped reflected diffusion (2.8)--(2.9) directly at fixed $c\,k\,q_y > 0$ as $epsilon arrow.b 0$, where the backward Kolmogorov boundary-value problem integrates in closed quadrature form for every $epsilon > 0$.

== 4.1 Exact Kolmogorov Quadrature
For any $alpha in\[0\,1\)$, $theta in\(0\,1\)$, and stopping offset $p_(upright("stop")) > 0$ (a separately chosen parameter from the manifold endpoint $p_max$ in (2.12); $p_(upright("stop")) = p_(upright("coll"))$ gives primary collapse when $alpha < theta$, while any fixed $p_(upright("stop")) = p_(upright("ult")) > 0$ gives finite ductility $q_(upright("ult")) = q_y + p_(upright("ult"))$), consider the Skorokhod system (2.8)--(2.9),

#num-eq("4.1")[
$ c thin d q_t^epsilon = - g\(q_t^epsilon\,p_t^epsilon\)thin d t + sqrt(epsilon) thin d W_t\,#h(2em) d s_t^epsilon = - 1 / c V'\(s_t^epsilon\;p_t^epsilon\)thin d t + sqrt(epsilon) / c thin d W_t - d L_t^(+) + d L_t^(-)\,#h(2em) d p_t^epsilon = d L_t^(+) - d L_t^(-)\, $
]

stopped at

#num-eq("4.2")[
$ tau_(upright("stop"))\(epsilon\,c\):= inf #scale(x: 120%, y: 120%)[{] t gt.eq 0 :\|q_t^epsilon\|= q_y + p_(upright("stop")) #scale(x: 120%, y: 120%)[}] . $
]

Write $h := epsilon\/c$, $V_plus.minus\(p\):= V\(plus.minus q_y\;p\)= 1 / 2\(1 - theta\)k\(q_y minus.plus s_(upright("eq"))\(p\)\)^2$, and $V_0 := V_plus.minus\(0\)= 1 / 2\(1 - theta\)k q_y^2$. On the rectangle $Omega_(upright("stop")) :=\[- q_y\,q_y\]times\[- p_(upright("stop"))\,p_(upright("stop"))\]$, $\|q\|=\|p + s\|lt.eq p_(upright("stop")) + q_y$ restricts exit to the equal-sign corners $\(plus.minus q_y\,plus.minus p_(upright("stop"))\)$, while $s = plus.minus q_y$ carry oblique reflection along $\(minus.plus 1\,plus.minus 1\)$ pointing strictly inward at the opposite-sign corners. Integrating the interior ODE in $s$ and enforcing $T_s = T_p$ along $s = plus.minus q_y$ yields explicit one-dimensional quadratures.

#statement-block[Proposition 2 (Exact Backward Kolmogorov Quadrature and Itô Verification).][
#emph[For every $epsilon\,c\,k\,q_y\,p_(upright("stop")) > 0$, $theta in\(0\,1\)$, and $alpha in\[0\,1\)$, define the $C^oo$ functions on $\[- p_(upright("stop"))\,p_(upright("stop"))\]$:]

#num-eq("4.3")[
$ R\(p\):= integral_(- q_y)^(q_y) e^(2 c V\(s\;p\)\/epsilon) thin d s\,#h(2em) J_(+)\(p\):= frac(2 c^2, epsilon) integral_(- q_y)^(q_y) e^(2 c V\(s\;p\)\/epsilon) #h(-0.167em) (integral_s^(q_y) e^(- 2 c V\(w\;p\)\/epsilon) thin d w) #h(-0.167em) d s\, $
]

#num-eq("4.4")[
$ J_(-)\(p\):= frac(2 c^2, epsilon) integral_(- q_y)^(q_y) e^(2 c V\(s\;p\)\/epsilon) #h(-0.167em) (integral_(- q_y)^s e^(- 2 c V\(w\;p\)\/epsilon) thin d w) #h(-0.167em) d s\, $
]

#num-eq("4.5")[
$ phi.alt\(p\):= frac(e^(2 c V_(+)\(p\)\/epsilon) - e^(2 c V_(-)\(p\)\/epsilon), R\(p\))\,#h(2em) Q\(p\):= frac(e^(2 c V_(+)\(p\)\/epsilon) J_(+)\(p\)+ e^(2 c V_(-)\(p\)\/epsilon) J_(-)\(p\), R\(p\))\,#h(2em) Phi\(p\):= integral_0^p phi.alt\(u\)thin d u . $
]

#emph[Set]

#num-eq("4.6")[
$ U\(p\):= e^(Phi\(p\)) integral_0^p e^(- Phi\(u\)) Q\(u\)thin d u\,#h(2em) A\(p\):= integral_p^(p_(upright("stop"))) frac(e^(2 c V_(+)\(u\)\/epsilon), R\(u\)) #scale(x: 120%, y: 120%)[\(] U\(u\)+ J_(+)\(u\)#scale(x: 120%, y: 120%)[\)] thin d u\,#h(2em) B\(p\):= A\(p\)+ U\(p\). $
]

#emph[Then the explicit $C^oo\(\[- q_y\,q_y\]times\[- p_(upright("stop"))\,p_(upright("stop"))\]\)$ function]

#num-eq("4.7")[
$ T\(s\,p\):= A\(p\)- integral_s^(q_y) e^(2 c V\(u\;p\)\/epsilon) #h(-0.167em) [e^(- 2 c V_(+)\(p\)\/epsilon) A' \( p \) + frac(2 c^2, epsilon) integral_u^(q_y) e^(- 2 c V\(w\;p\)\/epsilon) thin d w] #h(-0.167em) d u $
]

#emph[equals $bb(E)_(\(s\,p\))\[tau_(upright("stop"))\(epsilon\,c\)\]$ identically on $\[- q_y\,q_y\]times\[- p_(upright("stop"))\,p_(upright("stop"))\]$ (proving in particular $bb(E)_(\(s\,p\))\[tau_(upright("stop"))\]< oo$). At virgin rest $\(s\,p\)=\(0\,0\)$, it obeys the exact strong-Markov decomposition]

#num-eq("4.8")[
$ bb(E)_(\(0\,0\))\[tau_(upright("stop"))\(epsilon\,c\)\]= T_(upright("yield"))\(epsilon\,c\)+ A\(0\)= T_(upright("yield"))\(epsilon\,c\)+ integral_0^(p_(upright("stop"))) frac(e^(2 c V_(+)\(p\)\/epsilon), R\(p\)) #scale(x: 120%, y: 120%)[\(] U\(p\)+ J_(+)\(p\)#scale(x: 120%, y: 120%)[\)] thin d p\, $
]

#emph[where $T_(upright("yield"))\(epsilon\,c\)= frac(2 c^2, epsilon) integral_0^(q_y) e^(2 c V\(s\;0\)\/epsilon) #h(-0.167em) (integral_0^s e^(- 2 c V\(w\;0\)\/epsilon) thin d w) #h(-0.167em) d s$ is the exact overdamped mean first-yield time. Moreover, whenever $b = theta - alpha eq.not 0$, the translation identity $partial_p V\(s\;p\)= - b / a partial_s V\(s\;p\)$ yields the exact closed form]

#num-eq("4.9")[
$ R'\(p\)= - b / a #scale(x: 120%, y: 120%)[\(] e^(2 c V_(+)\(p\)\/epsilon) - e^(2 c V_(-)\(p\)\/epsilon) #scale(x: 120%, y: 120%)[\)]\,#h(2em) Phi\(p\)= - a / b log frac(R\(p\), R\(0\)) . $
]
]

Direct pointwise verification of the interior PDE, both oblique boundary conditions, and Itô's formula with finite-variation boundary regulators is given in Appendix A.6.

== 4.2 Universal Overdamped Ratio
Dividing $bb(E)_0\[tau_(upright("stop"))\(epsilon\,c\)\]$ by $bb(E)_0\[tau_(upright("yield"))\(epsilon\,c\)\]$ strips away the common Arrhenius factor $e^(S_(upright("yield"))\/epsilon)$ and isolates how many mean first-yield waiting times are spent after first yield before reaching $q_y + p_(upright("stop"))$. In the softening regime $alpha < theta$, the post-yield integral $A\(0\)$ in (4.8) concentrates inside an inner boundary layer of dimensional thickness $q_y thin epsilon\/S_(upright("yield"))$ (equivalently $p\/q_y = O\(epsilon\/S_(upright("yield"))\)$ at fixed $lambda$) adjacent to $p = 0$. To separate this layer rigorously from the rest of the domain, Appendix A.7 splits the quadrature at the intermediate scale $p_L = q_y\(epsilon\/S_(upright("yield"))\)^(3\/4) gt.double q_y thin epsilon\/S_(upright("yield"))$ and proves that the outer-tail integral over $\[p_L\,p_(upright("stop"))\]$ is stretched-exponentially negligible relative to $T_(upright("yield"))$. Consequently, the limiting ratio is completely independent of the target distance $p_(upright("stop")) > 0$ and of friction $c$, stiffness $k$, and yield scale $q_y$.

#statement-block[Theorem 3 (Universal Overdamped Mean First-Passage Ratio for $alpha < theta$).][
#emph[Fix $c\,k\,q_y > 0$, $0 lt.eq alpha < theta < 1$, and any fixed stopping offset $p_(upright("stop")) > 0$ (in particular $p_(upright("stop")) = p_(upright("coll"))$ for $tau_(upright("coll"))$, or any $p_(upright("stop")) = p_(upright("ult")) > 0$). Set $lambda := p_(upright("coll")) / q_y = frac(1 - theta, theta - alpha) > 0$. For the physical overdamped SDE (4.1) stopped at $tau_(upright("stop"))\(epsilon\,c\)= inf { t gt.eq 0 :\|q_t^epsilon\|= q_y + p_(upright("stop")) }$,]

#num-eq("4.12")[
$ frac(bb(E)_0\[tau_(upright("stop"))\(epsilon\,c\)\], bb(E)_0\[tau_(upright("yield"))\(epsilon\,c\)\]) = C_(upright("od"))\(lambda\)+ O #h(-0.167em) (epsilon / S_(upright("yield"))) #h(2em)\(epsilon arrow.b 0\)\, $
]

#emph[where $O\(epsilon\/S_(upright("yield"))\)= O\(epsilon\/c\)$ at fixed $\(a\,k\,q_y\)$, and the limiting mean first-passage ratio depends only on the dimensionless geometry ratio $lambda$ (independent of $c\,k\,q_y\,p_(upright("stop"))$):]

#num-eq("4.13")[
$ C_(upright("od"))\(lambda\):= 1 + lambda^2 integral_0^oo\(cosh y\)^(- lambda) #h(-0.167em) (integral_0^y \( cosh t \)^(lambda - 1) thin d t) #h(-0.167em) d y = 1 + lambda^2 integral_0^oo e^(- lambda u) K\(e^(- u)\)thin d u < oo\, $
]

#emph[with $K\(k\):= integral_0^1 #scale(x: 120%, y: 120%)[\[]\(1 - x^2\)\(1 - k^2 x^2\)#scale(x: 120%, y: 120%)[\]]^(- 1\/2) thin d x$ the complete elliptic integral of the first kind in the modulus convention @OlverLozierBoisvertClark2010[§19.2]. In particular:]

+ #emph[$C_(upright("od"))\(lambda\)> 1 + pi / 2 lambda$ for all $lambda > 0$, and $C_(upright("od"))\(lambda\)$ admits exact closed forms at integer $lambda$,]

  #num-eq("4.14")[
$ C_(upright("od"))\(1\)= 1 + 2 G approx 2.831931188\,#h(2em) C_(upright("od"))\(2\)= 5\,#h(2em) C_(upright("od"))\(4\)= 89 / 9 approx 9.888888889\, $
]

  #emph[where $G = sum_(n = 0)^oo frac(\(- 1\)^n, \(2 n + 1\)^2) approx 0.915965594$ is Catalan's constant (while at $lambda = 1\/9$, $C_(upright("od"))\(1\/9\)> 1 + pi\/18 approx 1.17453$ evaluates to $1.17864204 dots.h$);]

+ #emph[As $lambda arrow.r oo$ ($theta arrow.b alpha$), $C_(upright("od"))\(lambda\)= 1 / 2 lambda log lambda + O\(lambda\)$ uniformly.]
]

Combining (4.12) with the leading first-yield asymptotic (4.15) in Appendix A.7 gives the dimensional prefactor of $bb(E)_0\[tau_(upright("stop"))\(epsilon\,c\)\]$ directly as $C_(upright("od"))\(lambda\)thin frac(c Z_0, 2 a k q_y) e^(S_(upright("yield"))\/epsilon)$, where $Z_0 = sqrt(pi epsilon\/\(c a k\))$. The proof in Appendix A.7 splits $A\(0\)$ at $p_L = q_y\(epsilon\/S_(upright("yield"))\)^(3\/4)$, bounds the outer tail uniformly across both pre- and post-saddle intervals, expands $R\(p\)$ and $J_plus.minus\(p\)$ via Dawson's integral inside the layer, and observes an exact integration-by-parts cancellation of the direct $J_(+)$ contribution $lambda integral_0^oo\(cosh y\)^(- 1) thin d y$.

== 4.3 Hardening Transition and Critical Crossovers
Because $p_(upright("coll"))$ diverges as $alpha arrow.t theta$, comparing the softening ($alpha < theta$), critical ($alpha = theta$), and hardening ($alpha > theta$) regimes requires holding a fixed finite ductility target $q_(upright("ult")) = q_y + p_(upright("ult"))$ ($p_(upright("ult")) > 0$) across $alpha in\[0\,1\)$.

Physically, $alpha = theta$ marks a qualitative change in the equilibrium landscape. For $alpha < theta$, residual plastic slip lowers the forward barrier, so post-yield evolution adds only an $O\(1\)$ factor $C_(upright("od"))\(lambda\)$ to the mean first-yield time. At $alpha = theta$, the restoring force $g\(q\,p\)=\(1 - theta\)k\(q - p\)$ coincides with the zero-gravity perfectly plastic oscillator of @BensoussanMertzYam2012: forward and reverse barriers stay identically equal to $S_(upright("yield"))$. Intuitively, plastic slip then behaves like an unbiased random walk of $O\(\(S_(upright("yield")) p_(upright("ult"))\/\(epsilon q_y\)\)^2\)$ steps, inflating the prefactor by $epsilon^(- 2)$ without raising the exponential rate. As soon as $alpha > theta$, however, every forward slip tilts the elastic potential #emph[against] further outward motion; the diffusion must climb an effective conservative barrier up to $q_(upright("ult"))$, causing the large-deviation rate function to jump discontinuously by $+ 2 c\(1 - theta\)F_y p_(upright("ult"))$.

Two nested fixed-variable scaling windows resolve this discontinuity as $epsilon arrow.b 0$: holding $xi prop\(alpha - theta\)\/epsilon$ fixed resolves the crossover of the normalized logarithmic rate from $0$ (softening, $xi lt.eq 0$) toward $1$ (hardening, approached as $xi arrow.r + oo$), while holding $sigma prop\(alpha - theta\)\/epsilon^2$ fixed resolves the prefactor crossover around the critical $epsilon^(- 2)$ scaling.

#statement-block[Theorem 4 (Discontinuous Hardening Phase Transition and Fixed-Variable Critical Crossovers).][
#emph[Fix $c\,k\,q_y > 0$, $theta in\(0\,1\)$, and any finite ductility threshold $q_(upright("ult")) = q_y + p_(upright("ult"))$ with $p_(upright("ult")) > 0$. For the physical overdamped SDE (4.1) stopped at $tau_(upright("ult"))\(epsilon\,c\):= inf { t gt.eq 0 :\|q_t^epsilon\|= q_(upright("ult")) }$:]

+ #emph[\(First-order discontinuity at $alpha = theta$)] #emph[For every fixed $alpha in\[0\,1\)$,]

  #num-eq("4.22")[
$ Lambda_(upright("od"))\(alpha\):= lim_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_(upright("ult"))\(epsilon\,c\)\]= cases(delim: "{", c\(1 - theta\)k q_y^2 = S_(upright("yield"))\, & 0 lt.eq alpha lt.eq theta\,, 2 c thin V_(upright("cons"))\(q_(upright("ult"))\)= S_(upright("yield")) + 2 c\(1 - theta\)k q_y p_(upright("ult")) + c\(alpha - theta\)k p_(upright("ult"))^2\, & theta < alpha < 1\,) $
]

  #emph[exhibiting a strict discontinuous jump of magnitude $Delta Lambda := + 2 c\(1 - theta\)F_y p_(upright("ult")) > 0$ at $alpha = theta^(+)$.]

+ #emph[\(Exact critical diffusive law at $alpha = theta$)] #emph[At $alpha = theta$, Proposition 2 reduces to the exact all-$epsilon$ algebraic identity $A\(0\)= #scale(x: 120%, y: 120%)[\(] e^(2 c V_0\/epsilon) / R_0 #scale(x: 120%, y: 120%)[\)]^2 J_0 p_(upright("ult"))^2 + e^(2 c V_0\/epsilon) / R_0 J_0 p_(upright("ult"))$, yielding the small-noise scaling]

  #num-eq("4.23")[
$ frac(bb(E)_0\[tau_(upright("ult"))\(epsilon\,c\)\], bb(E)_0\[tau_(upright("yield"))\(epsilon\,c\)\]) = 2 (frac(c\(1 - theta\)F_y p_(upright("ult")), epsilon))^2 #scale(x: 180%, y: 180%)[\(] 1 + O #h(-0.167em) #scale(x: 120%, y: 120%)[\(] epsilon / S_(upright("yield")) #scale(x: 120%, y: 120%)[\)] #scale(x: 180%, y: 180%)[\)] #h(2em)\(epsilon arrow.b 0\). $
]

+ #emph[\(Fixed-variable crossover Scale I: $alpha - theta = O\(epsilon\)$)] #emph[Holding the dimensionless large-deviation crossover variable]

  $ xi := frac(2 c k q_y p_(upright("ult"))\(alpha - theta\), epsilon) in bb(R) $

  #emph[fixed as $epsilon arrow.b 0$,]

  #num-eq("4.24")[
$ lim_(epsilon arrow.b 0) frac(epsilon, 2 c\(1 - theta\)F_y p_(upright("ult"))) log frac(bb(E)_0\[tau_(upright("ult"))\(epsilon\,c\)\], bb(E)_0\[tau_(upright("yield"))\(epsilon\,c\)\]) = cal(F)_(upright("LD"))\(xi\):= cases(delim: "{", 0\, & xi lt.eq 0\,, frac(log cosh\(xi\), xi)\, & xi > 0\,) $
]

  #emph[with $cal(F)_(upright("LD"))\(0\):= 0$. The crossover function $cal(F)_(upright("LD"))$ is continuous on $bb(R)$, has a derivative kink $cal(F)'_(upright("LD"))\(0^(+)\)= 1 / 2$, satisfies $cal(F)_(upright("LD"))\(xi\)= 1 / 2 xi + O\(xi^3\)$ as $xi arrow.b 0$, and approaches $1$ as $xi arrow.r + oo$ (matching the jump $Delta Lambda = 2 c\(1 - theta\)F_y p_(upright("ult"))$).]

+ #emph[\(Fixed-variable crossover Scale II: $alpha - theta = O\(epsilon^2\)$)] #emph[Holding the dimensionless prefactor crossover variable]

  $ sigma := frac(2 c^2\(1 - theta\)k^2 q_y^2 p_(upright("ult"))^2\(alpha - theta\), epsilon^2) in bb(R) $

  #emph[fixed as $epsilon arrow.b 0$,]

  #num-eq("4.25")[
$ lim_(epsilon arrow.b 0) frac(epsilon^2, 2 #scale(x: 120%, y: 120%)[\(] c\(1 - theta\)F_y p_(upright("ult")) #scale(x: 120%, y: 120%)[\)]^2) thin frac(bb(E)_0\[tau_(upright("ult"))\(epsilon\,c\)\], bb(E)_0\[tau_(upright("yield"))\(epsilon\,c\)\]) = cal(M)\(sigma\):= 2 integral_0^1 e^(sigma x^2) #h(-0.167em) (integral_0^x e^(- sigma s^2) thin d s) #h(-0.167em) d x . $
]

  #emph[The limiting function $cal(M)$ satisfies $cal(M)\(0\)= 1$,]

  #num-eq("4.26")[
$ cal(M)\(sigma\) & = sqrt(pi) / 2 thin sigma^(- 3\/2) e^sigma #scale(x: 120%, y: 120%)[\(] 1 + O\(sigma^(- 1)\)#scale(x: 120%, y: 120%)[\)] &  & \(sigma arrow.r + oo\)\,\
  cal(M)\(- mu\) & = 2 / mu integral_0^(sqrt(mu)) F_D\(u\)thin d u = frac(1, 2 mu) #scale(x: 120%, y: 120%)[\(] log\(4 mu\)+ gamma_E + O\(mu^(- 1)\)#scale(x: 120%, y: 120%)[\)] &  & \(mu arrow.r + oo\)\, $
]

  #emph[where $F_D$ is Dawson's integral and $gamma_E$ is the Euler--Mascheroni constant.]
]

Notice the exact asymptotic scope: (4.24) and (4.25) are proved as fixed-$xi$ and fixed-$sigma$ limits respectively. While (4.26) describes the tails of the limiting function $cal(M)$ itself, uniform matching along joint sequences $\(alpha\(epsilon\)\,epsilon\)$ with diverging $sigma\(epsilon\)$ or $xi\(epsilon\)$ would require separate uniform-remainder estimates not asserted here. The complete proof of Theorem 4 appears in Appendix A.8, and Figure 4 displays the discontinuous rate-function jump and both nested crossover master curves against exact Proposition 2 quadrature (detailed quantitatively in Section 6.3).

#figure(
  image("figures/fig4_ductility_cliff_and_nested_crossovers.png", width: 100%),
  caption: [First-order hardening transition and fixed-variable critical crossovers (Theorem 4). (a) Discontinuous jump in $Lambda_(upright("od"))\(alpha\)$ at $alpha = theta = 0.2$ ($p_(upright("ult")) = 2.0\,c = 1.0\,Delta Lambda = + 3.20$). (b) Scale I $O\(epsilon\)$ crossover $cal(F)_(upright("LD"))\(xi\)$ with slope kink $+ 1\/2$ at $xi = 0^(+)$ ($c = 1.5$). (c) Scale II $O\(epsilon^2\)$ prefactor crossover $cal(M)\(sigma\)$ resolving $cal(M)\(0\)= 1$ ($prop epsilon^(- 2)$, $c = 1.5$).],
)

== 4.4 Persistence Under Finite-Correlation-Time Ornstein--Uhlenbeck Noise
A central physical question is whether the first-yield collapse clock is an artifact of temporally uncorrelated white noise or persists under colored excitation with a finite correlation time. Put $A :=\(1 - theta\)k > 0$, $B :=\(theta - alpha\)k > 0$ (so $ell := frac(A + B, A) = frac(1 - alpha, 1 - theta) > 1$, $p_(upright("coll")) = q_y\/\(ell - 1\)$, and $q_(upright("coll")) = p_(upright("coll")) + q_y$), and denote the Ornstein--Uhlenbeck correlation time by $t_c > 0$ (avoiding collision with the collapse stopping time $tau_(upright("coll"))$). Augmenting the physical overdamped equation (2.8) with the continuous Ornstein--Uhlenbeck filter $t_c thin d eta_t^epsilon = - eta_t^epsilon thin d t + sqrt(epsilon) thin d W_t$ gives

#num-eq("4.29")[
$ c thin dot(q)_t^epsilon = - A q_t^epsilon +\(A + B\)p_t^epsilon + eta_t^epsilon\,#h(2em) t_c thin d eta_t^epsilon = - eta_t^epsilon thin d t + sqrt(epsilon) thin d W_t\,#h(2em) p_t^epsilon = cal(P)_(q_y)\[q^epsilon\;p_0\]\(t\)\, $
]

started from fixed virgin rest $\(q_0^epsilon\,eta_0^epsilon\,p_0^epsilon\)=\(0\,0\,0\)$ (and analogously $m thin dot.double(q)_t^epsilon + c thin dot(q)_t^epsilon + A q_t^epsilon -\(A + B\)p_t^epsilon = eta_t^epsilon$ in the second-order kinetic Ornstein--Uhlenbeck model). Because $eta^epsilon in C\(\[0\,oo\)\)$ a.s., $q^epsilon in C^1\(\[0\,oo\)\)$ a.s. and $p^epsilon$ is locally absolutely continuous a.s., with well-posedness and global Lipschitz stability following identically to Lemma 2.1. Applying the continuous Ornstein--Uhlenbeck and Moreau solution maps to the Brownian control $u in L^2\(0\,T\)$ ($t_c dot(eta) = - eta + u$, $eta\(0\)= 0$) yields the finite-horizon action functional

#num-eq("4.30")[
$ I_T\[eta\]= 1 / 2 integral_0^T\(eta + t_c dot(eta)\)^2 thin d t = 1 / 2 integral_0^T eta^2 thin d t + t_c^2 / 2 integral_0^T dot(eta)^2 thin d t + t_c / 2 eta\(T\)^2 $
]

on paths with $eta in H^1\(0\,T\)$, $eta\(0\)= 0$ satisfying the mechanical equation and play constraint, and $+ oo$ otherwise (a random stationary initial filter would contribute an additional initial rate term $t_c eta\(0\)^2$ to the unexpanded action $1 / 2 integral_0^T\(eta + t_c dot(eta)\)^2 thin d t$, corresponding to the stationary variance $\(2 t_c\)^(- 1)$).

Solving the virgin ($p equiv 0$) linear Lyapunov equations $upright(bold(A))_(upright("lin")) bold(Sigma) + bold(Sigma) upright(bold(A))_(upright("lin"))^T + upright(bold(b)) upright(bold(b))^T = upright(bold(0))$ yields the exact unit-noise stationary displacement variances

#num-eq("4.31")[
$ D_(upright("od"))\(t_c\)= frac(1, 2 A\(c + A t_c\))\,#h(2em) D_(upright("kin"))\(t_c\)= frac(m + c t_c, 2 c A\(m + c t_c + A t_c^2\))\, $
]

both recovering the white-noise variance $\(2 c A\)^(- 1)$ as $t_c arrow.b 0$ and giving first-yield exponents $S_(upright("yield"))^(upright("od"))\(t_c\):= q_y^2\/\(2 D_(upright("od"))\(t_c\)\)= A\(c + A t_c\)q_y^2$ and $S_(upright("yield"))^(upright("kin"))\(t_c\):= q_y^2\/\(2 D_(upright("kin"))\(t_c\)\)$.

#statement-block[Theorem 5 (Exact First-Yield Collapse Clock Under Finite-Correlation-Time Ornstein--Uhlenbeck Noise).][
#emph[Fix $c\,k\,q_y > 0$, $0 lt.eq alpha < theta < 1$, and any correlation time $t_c > 0$.]

+ #emph[\(Overdamped stochastic collapse exponent and single-path separation)] #emph[For the physical overdamped Ornstein--Uhlenbeck system (4.29) started from fixed virgin rest $\(q_0^epsilon\,eta_0^epsilon\,p_0^epsilon\)=\(0\,0\,0\)$, letting $tau_(upright("yield"))\(epsilon\):= inf { t gt.eq 0 :\|q_t^epsilon\|= q_y }$, $tau_(upright("coll"))\(epsilon\):= inf { t gt.eq 0 :\|q_t^epsilon\|= q_(upright("coll")) }$, and $S_(upright("path"))^(upright("od"))\(t_c\):= inf { I_T\[u\]: T > 0\,thick u in L^2\(0\,T\)\,thick X_0^u =\(0\,0\,0\)\,thick sup_(0 lt.eq t lt.eq T)\|q^u\(t\)\|gt.eq q_(upright("coll")) }$,]

  #num-eq("4.32")[
$ lim_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_(upright("coll"))\(epsilon\)\]= lim_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_(upright("yield"))\(epsilon\)\]= S_(upright("yield"))^(upright("od"))\(t_c\)= A\(c + A t_c\)q_y^2 < S_(upright("path"))^(upright("od"))\(t_c\). $
]

+ #emph[\(Kinetic Ornstein--Uhlenbeck first-yield lower bound and single-path separation)] #emph[For the second-order kinetic Ornstein--Uhlenbeck system $m thin dot.double(q)_t^epsilon + c thin dot(q)_t^epsilon + A q_t^epsilon -\(A + B\)p_t^epsilon = eta_t^epsilon$ ($m > 0$) started from virgin rest $\(0\,0\,0\,0\)$, the virgin first-yield exponent equals $S_(upright("yield"))^(upright("kin"))\(t_c\)= q_y^2\/\(2 D_(upright("kin"))\(t_c\)\)$ and satisfies]

  #num-eq("4.33")[
$ liminf_(epsilon arrow.b 0) epsilon log bb(E)_0 #scale(x: 120%, y: 120%)[\[] tau_(upright("coll"))^(upright("kin"))\(epsilon\)#scale(x: 120%, y: 120%)[\]] gt.eq lim_(epsilon arrow.b 0) epsilon log bb(E)_0 #scale(x: 120%, y: 120%)[\[] tau_(upright("yield"))^(upright("kin"))\(epsilon\)#scale(x: 120%, y: 120%)[\]] = S_(upright("yield"))^(upright("kin"))\(t_c\)< S_(upright("path"))^(upright("kin"))\(t_c\). $
]
]

Finite correlation time therefore raises the first-yield exponent monotonically (from $c A q_y^2$ to $A\(c + A t_c\)q_y^2$ in the overdamped model), yet does not restore any exponential protection beyond first yield for $alpha < theta$: the exact first-yield collapse clock survives for every fixed $t_c > 0$. The proof of (4.32) in #strong[Appendix A.11] replaces the white-noise plastic-drift supermartingale (Lemma 3.1) with a #strong[displacement-drawdown monotonicity] argument: from an initial plastic offset $p_i$, variation of constants writes

#num-eq("4.34")[
$ q\(t\)= ell p_i + r\(t\)+ G^epsilon\(t\)+ integral_0^t J\(t - s\)thin d p\(s\)\,#h(2em) J\(tau\):= frac(A + B, A) #scale(x: 120%, y: 120%)[\(] 1 - e^(- A tau\/c) #scale(x: 120%, y: 120%)[\)]\, $
]

where $r\(t\)$ is the frozen deterministic transient and $G^epsilon\(t\)$ is the zero-start frozen Gaussian output. Because $J$ is nonnegative and nondecreasing with $J\(0\)= 0$, the cumulative plastic term $integral_0^t J\(t - s\)thin d p\(s\)$ is nonnegative and nondecreasing before reverse yield, so any reverse hit after forward slip requires a frozen-fluctuation drawdown of at least $2 q_y$. Together with positivity of the frozen impulse response (a convolution of positive exponentials), four self-contained lemmas in Appendix A.11 close the mean-time upper bound and strict single-path separation. By contrast, in the general underdamped kinetic Ornstein--Uhlenbeck model, the step response $J\(t\)$ need not be nondecreasing; hence (4.33) proves the exact covariance, first-yield exponent, and strict single-path separation, while the matching underdamped kinetic Ornstein--Uhlenbeck stochastic collapse upper bound remains open (Section 7, Open Problem 4).

= 5. Shear Frames Under Rank-One Base Excitation
We now extend the deterministic-versus-stochastic action analysis to multi-degree-of-freedom ($N$-DOF) elastoplastic $P$--$Delta$ shear frames driven by scalar (rank-one) base white noise:

#num-eq("5.1")[
$ upright(bold(M)) dot.double(upright(bold(u)))_t^epsilon + upright(bold(C)) dot(upright(bold(u)))_t^epsilon + upright(bold(B))^T upright(bold(g))\(upright(bold(d))_t^epsilon\,upright(bold(p))_t^epsilon\)= upright(bold(M)) upright(bold(1)) sqrt(epsilon) thin dot(W)_t\,#h(2em) upright(bold(d))_t^epsilon = upright(bold(B)) upright(bold(u))_t^epsilon . $
]

Here $upright(bold(u)) =\(u_1\,dots.h\,u_N\)^T in bb(R)^N$ are floor displacements relative to the ground ($u_0 equiv 0$), $upright(bold(M)) = "diag"\(m_1\,dots.h\,m_N\)> 0$, $upright(bold(C)) > 0$, and $upright(bold(B)) in bb(R)^(N times N)$ is the lower-bidiagonal interstory drift matrix with $\(upright(bold(B)) upright(bold(u))\)_i = d_i := u_i - u_(i - 1)$. Each story $i in { 1\,dots.h\,N }$ has elastic stiffness $k_i > 0$, yield drift $d_(y i) > 0$, hardening $alpha_i in\[0\,1\)$, gravity index $theta_i in\(alpha_i\,1\)$, plastic drift $p_i = cal(P)_(d_(y i))\[d_i\;0\]$, restoring force $g_i\(d_i\,p_i\)=\(1 - theta_i\)k_i d_i -\(1 - alpha_i\)k_i p_i$, and static collapse drift $d_(i\,upright("coll")) := frac(1 - alpha_i, theta_i - alpha_i) d_(y i) > d_(y i)$.

Inside the virgin elastic polyhedron $cal(Y) := { upright(bold(x)) =\(upright(bold(u))^T\,dot(upright(bold(u)))^T\)^T in bb(R)^(2 N) :\|d_j\|lt.eq d_(y j) thick forall j = 1\,dots.h\,N }$, $upright(bold(p)) equiv upright(bold(0))$ and (5.1) reduces to the linear-elastic state-space system

#num-eq("5.2")[
$ d upright(bold(X))_t^epsilon = upright(bold(A)) upright(bold(X))_t^epsilon thin d t + upright(bold(b)) sqrt(epsilon) thin d W_t\,#h(2em) upright(bold(A)) := mat(delim: "(", upright(bold(0)), upright(bold(I)); - upright(bold(M))^(- 1) upright(bold(K))_(upright("eff")), - upright(bold(M))^(- 1) upright(bold(C)))\,#h(2em) upright(bold(b)) := vec(upright(bold(0)), upright(bold(1)))\, $
]

where $upright(bold(K))_(upright("eff")) := upright(bold(B))^T "diag" #scale(x: 120%, y: 120%)[\(]\(1 - theta_1\)k_1\,dots.h\,\(1 - theta_N\)k_N #scale(x: 120%, y: 120%)[\)] upright(bold(B)) > 0$. Assume $upright(bold(A))$ is Hurwitz and $\(upright(bold(A))\,upright(bold(b))\)$ is controllable. Let $bold(Sigma) = integral_0^oo e^(upright(bold(A)) s) upright(bold(b)) upright(bold(b))^T e^(upright(bold(A))^T s) thin d s > 0$ be the unique symmetric positive-definite solution of $upright(bold(A)) bold(Sigma) + bold(Sigma) upright(bold(A))^T + upright(bold(b)) upright(bold(b))^T = upright(bold(0))$, and let $upright(bold(h))_i in bb(R)^(2 N)$ extract the $i$-th story drift ($upright(bold(h))_i^T upright(bold(x)) = d_i$).

By linear-quadratic Freidlin--Wentzell theory @FreidlinWentzell2012, the unrestricted elastic hyperplane cost of story $i$ is

#num-eq("5.3")[
$ S_(y\,i) := inf #scale(x: 180%, y: 180%)[{] 1 / 2 upright(bold(x))^T bold(Sigma)^(- 1) upright(bold(x)) :\|upright(bold(h))_i^T upright(bold(x))\|= d_(y i) #scale(x: 180%, y: 180%)[}] = frac(d_(y i)^2, 2 thin upright(bold(h))_i^T bold(Sigma) upright(bold(h))_i)\,#h(2em) S_min := min_(1 lt.eq i lt.eq N) S_(y\,i)\, $
]

attained uniquely on ${ d_i = + d_(y i) }$ at $upright(bold(x))_i^(*) := frac(d_(y i), upright(bold(h))_i^T bold(Sigma) upright(bold(h))_i) bold(Sigma) upright(bold(h))_i$. Any trajectory reaching $partial cal(Y) = { max_j\|d_j\|\/d_(y j) = 1 }$ must hit some hyperplane ${\|d_i\|= d_(y i) }$ (cost $gt.eq S_(y\,i) gt.eq S_min$), while a near-minimal control steering $upright(bold(0))$ to $upright(bold(x))_i^(*)$ for $i in arg min_k S_(y\,k)$ necessarily hits $partial cal(Y)$ at or before its terminal time; hence $S_min$ is the exact global first-yield quasipotential to $partial cal(Y)$. For a non-minimal story $j in.not arg min_k S_(y\,k)$, the unconstrained minimizer $upright(bold(x))_j^(*)$ may violate another story's yield wall, so $S_(y\,j)$ is strictly an unrestricted hyperplane cost bounding the constrained story-$j$-first action from below (Remark 5.1).

== 5.1 A Counterexample to Separation by the Work--Energy Bound
For an $N$-story frame with proportional damping $upright(bold(C)) = c upright(bold(M))$ ($c > 0$) and total mass $M_(upright("tot")) = sum_(i = 1)^N m_i$, applying Cauchy--Schwarz to the base-excitation power $\(upright(bold(1))^T upright(bold(M)) dot(upright(bold(u)))\)^2 lt.eq M_(upright("tot")) thin dot(upright(bold(u)))^T upright(bold(M)) dot(upright(bold(u)))$ (Appendix A.9) produces the elementary work--energy lower bound

#num-eq("5.4")[
$ S_(upright("path"))^(\(N upright("-DOF")\)) gt.eq S_(upright("CS")) := frac(2 c, M_(upright("tot"))) min_(1 lt.eq i lt.eq N) Delta V_i\,#h(2em) Delta V_i := V_(upright("cons")\,i)\(d_(i\,upright("coll"))\)= frac(\(1 - theta_i\)\(1 - alpha_i\), 2\(theta_i - alpha_i\)) k_i d_(y i)^2 . $
]

Unlike the scalar case (Proposition 1), however, the inequality $S_(upright("CS")) > S_min$ does not hold in general.

#remark-block[Remark 5.1 (Exact 2-DOF counterexample to $S_(upright("CS")) > S_min$).][
Take $N = 2$, $m_1 = m_2 = 1$ ($M_(upright("tot")) = 2$), $upright(bold(C)) = upright(bold(I))$ ($c = 1$), $k_1 = k_2 = 10$, $theta_1 = theta_2 = 0.9$, $alpha_1 = alpha_2 = 0$, and $d_(y 1) = d_(y 2) = 1$. Solving the Lyapunov equation $upright(bold(A)) bold(Sigma) + bold(Sigma) upright(bold(A))^T + upright(bold(b)) upright(bold(b))^T = upright(bold(0))$ (Appendix A.9) yields $S_(y\,1) = 11 / 17 approx 0.647059 = S_min$, Story 2's unrestricted hyperplane cost $S_(y\,2) = 11 / 5 = 2.200$ (with constrained Story-2-first lower bound $22 / 7 approx 3.142857$), and static collapse barriers $Delta V_1 = Delta V_2 = 5 / 9$, giving

$ S_(upright("CS")) = 5 / 9 approx 0.555556 < 11 / 17 approx 0.647059 = S_min\,#h(2em) H\(upright(bold(x))_1^(*)\)= 21 / 34 approx 0.617647 > 5 / 9 = Delta V_1 . $

Physically, the Cauchy--Schwarz step $\(upright(bold(1))^T upright(bold(M)) dot(upright(bold(u)))\)^2 lt.eq M_(upright("tot")) thin dot(upright(bold(u)))^T upright(bold(M)) dot(upright(bold(u)))$ discards the #strong[modal misalignment penalty]: a rank-one base excitation cannot keep $v_1\(t\)equiv v_2\(t\)$, so purely elastic excitation to $d_1 = 1$ pays a $+ 29.4 %$ misalignment premium (from $0.500$ to $11\/17$) exceeding the $+ 11.1 %$ gravity margin $Delta V_1\/V_(upright("el")\,1) = 10\/9$ at $theta = 0.9$. Thus $S_(upright("CS")) > S_min$ fails in general.
]

== 5.2 Strict Action Separation
Even when $S_(upright("CS")) < S_min$ and $H\(upright(bold(x))_1^(*)\)> Delta V_1$ as in Remark 5.1, the true deterministic single-path collapse action $S_(upright("path"))^(\(N upright("-DOF")\))$ still exceeds $S_min$ strictly for every controllable $N$-story shear frame. The mechanism is probabilistic rather than energetic: under the stationary Gaussian Ornstein--Uhlenbeck law of (5.2), the unforced linear rollout $e^(upright(bold(A)) t) upright(bold(x))_i^(*)$ from any minimal first-yield instanton $upright(bold(x))_i^(*)$ coincides with the conditional expectation $bb(E)\[upright(bold(X))_t divides d_i\(0\)= d_(y i)\]$. By strict positivity of the finite-time controllability Gramian $bold(Sigma)_t$, every story's drift satisfies $\|d_j^(upright("lin"))\(t\)\|\/d_(y j) < sqrt(S_(y\,i)\/S_(y\,j)) lt.eq 1$ strictly for all $t > 0$ (equation (5.6) in Appendix A.9). The unforced rollout therefore never yields again and decays exponentially to rest, forcing any control that reaches collapse to supply strictly positive additional $L^2$ energy after first yield.

#statement-block[Proposition 3 (Universal Multi-DOF Strict Action Separation).][
#emph[Consider any $N$-story elastoplastic (or conservative nonlinear-elastic twin) $P$--$Delta$ shear frame (5.1) with $0 lt.eq alpha_j < theta_j < 1$ ($j = 1\,dots.h\,N$), Hurwitz linear-elastic matrix $upright(bold(A))$, and controllable pair $\(upright(bold(A))\,upright(bold(b))\)$. Let $S_(upright("path"))^(\(N upright("-DOF")\)) := inf { I_T\[u\]: T > 0\,thick u in L^2\(0\,T\)\,thick upright(bold(X))_0^u = upright(bold(0))\,thick upright(bold(p))_0^u = upright(bold(0))\,thick max_(1 lt.eq j lt.eq N)\|d_j^u\(T\)\|\/d_(j\,upright("coll")) gt.eq 1 }$. Then]

#num-eq("5.5")[
$ S_(upright("path"))^(\(N upright("-DOF")\)) > min_(1 lt.eq i lt.eq N) S_(y\,i) = S_min . $
]
]

The complete proof---combining the conditional-expectation rebound identity (5.6), global Lipschitz stability of the $N$-DOF play operator, and a shifted-well lower bound---is given in Appendix A.9.

== 5.3 First-Yield Localization and Equilibrium Barriers
When a single story $i^(*)$ strictly minimizes the virgin elastic hyperplane cost ($S_(y\,i^(*)) < min_(j eq.not i^(*)) S_(y\,j)$), Gaussian supremum concentration forces first yield to localize at story $i^(*)$ with probability approaching $1$ and sets the stochastic collapse lower bound at $S_(y\,i^(*))$. Moreover, because the interstory drift operator $upright(bold(B))$ is invertible, static equilibrium with plastic slip confined to story $i^(*)$ decouples story by story: every other story returns to zero drift, so its elastic hyperplane barrier remains unchanged while story $i^(*)$'s forward barrier falls to zero. What remains open in multi-story frames is the matching stochastic upper bound, because dynamically coupled vibrations after first yield can leave this single-story axis and break the scalar supermartingale structure (Remark 5.2).

#statement-block[Proposition 4 (Virgin Soft-Story Localization, Collapse Lower Bound, and Exact Single-Axis Equilibrium Decoupling).][
#emph[Under the hypotheses of Proposition 3, assume that there is a unique story $i^(*) in { 1\,dots.h\,N }$ attaining the minimum unrestricted elastic hyperplane cost: $S_(y\,i^(*)) = S_min < min_(j eq.not i^(*)) S_(y\,j)$. Let $tau_(upright("yield"))^(\(N upright("-DOF")\))\(epsilon\):= inf { t gt.eq 0 : max_j\|d_j^epsilon\(t\)\|\/d_(y j) = 1 }$ and $tau_(upright("coll"))^(\(N upright("-DOF")\))\(epsilon\):= inf { t gt.eq 0 : max_j\|d_j^epsilon\(t\)\|\/d_(j\,upright("coll")) = 1 }$. Then Part 1 holds for both the elastoplastic frame and its conservative nonlinear-elastic twin, whereas Part 2 applies to the elastoplastic frame:]

+ #emph[\(Virgin first-yield localization and collapse lower bound; elastoplastic frame and conservative twin)]

  #num-eq("5.7")[
$  & lim_(epsilon arrow.b 0) bb(P)_0\(upright("first yield occurs at story ") i^(*)\)= 1\,\
   & liminf_(epsilon arrow.b 0) epsilon log bb(E)_0 #scale(x: 120%, y: 120%)[\[] tau_(upright("coll"))^(\(N upright("-DOF")\))\(epsilon\)#scale(x: 120%, y: 120%)[\]] gt.eq lim_(epsilon arrow.b 0) epsilon log bb(E)_0 #scale(x: 120%, y: 120%)[\[] tau_(upright("yield"))^(\(N upright("-DOF")\))\(epsilon\)#scale(x: 120%, y: 120%)[\]] = S_(y\,i^(*)) . $
]

+ #emph[\(Exact story-by-story equilibrium decoupling along $cal(M)_(i^(*))$; elastoplastic frame only)] #emph[For the elastoplastic frame (5.1), along the one-dimensional pure-$i^(*)$ plastic equilibrium axis $cal(M)_(i^(*)) := #scale(x: 120%, y: 120%)[{] upright(bold(p)) = p_(i^(*)) upright(bold(e))_(i^(*)) :\|p_(i^(*))\|lt.eq p_(i^(*)\,upright("coll")) := frac(1 - theta_(i^(*)), theta_(i^(*)) - alpha_(i^(*))) d_(y i^(*)) #scale(x: 120%, y: 120%)[}]$, static equilibrium $upright(bold(B))^T upright(bold(g))\(upright(bold(d))_(upright("eq"))\,p_(i^(*)) upright(bold(e))_(i^(*))\)= upright(bold(0))$ decouples story-by-story into $d_(upright("eq")\,i^(*)) = frac(1 - alpha_(i^(*)), 1 - theta_(i^(*))) p_(i^(*))$ and $d_(upright("eq")\,j) = 0$ for all $j eq.not i^(*)$. Consequently, in the shifted linear-elastic well centered at $upright(bold(x))_(upright("eq"))\(p_(i^(*))\):=\(\(upright(bold(B))^(- 1) upright(bold(d))_(upright("eq"))\)^T\,upright(bold(0))^T\)^T$, the unrestricted elastic hyperplane costs to forward/reverse yield of story $i^(*)$ and to yield of every other story $j eq.not i^(*)$ satisfy]

  #num-eq("5.8")[
$ S_(y\,i^(*))^(\(plus.minus\))\(p_(i^(*))\)= S_(y\,i^(*)) #h(-0.167em) (1 minus.plus p_(i^(*)) / p_(i^(*)\,upright("coll")))^2\,#h(2em) S_(y\,j)^(\(plus.minus\))\(p_(i^(*))\)= S_(y\,j) > S_(y\,i^(*)) quad\(j eq.not i^(*)\). $
]

  #emph[In particular, for every $p_(i^(*)) in\(0\,p_(i^(*)\,upright("coll"))\)$, $S_(y\,i^(*))^(\(+\))\(p_(i^(*))\)$ decreases monotonically to $0$ while all reverse and off-story elastic hyperplane barriers remain strictly above $S_(y\,i^(*))$.]
]

The proof of Proposition 4 is given in Appendix A.10.

#remark-block[Remark 5.2 (Obstructions to lifting Lemma 3.1 and Theorem 2 to $N gt.eq 2$).][
Although Proposition 4 establishes equilibrium barrier decoupling along $cal(M)_(i^(*))$ (and the simulations in Section 6.5 / Figure 5(a) exhibit Story-1 collapse), proving $limsup_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_(upright("coll"))^(\(N upright("-DOF")\))\]lt.eq S_(y\,i^(*))$ remains open for general multi-story frames (Section 7, Open Problem 3). Lifting Lemma 3.1 to $N gt.eq 2$ encounters three obstacles: (1) #emph[rank-one degeneracy of the Lyapunov drift] of $L\(tilde(upright(bold(x)))\):= 1 / 2 tilde(upright(bold(x)))^T bold(Sigma)^(- 1) tilde(upright(bold(x)))$, whose deterministic drift $- 1 / 2\(upright(bold(b))^T bold(Sigma)^(- 1) tilde(upright(bold(x)))\)^2$ vanishes on the $\(2 N - 1\)$-dimensional hyperplane ${ upright(bold(b))^T bold(Sigma)^(- 1) tilde(upright(bold(x))) = 0 }$\; (2) #emph[loss of the non-positive plastic-drift sign], verified explicitly in Appendix A.10 on the Remark 5.1 frame where active positive Story-1 slip at $upright(bold(x)) =\(1\,1\,1\,3\)^T$ produces $+ 140 thin d p_1 > 0$\; and (3) #emph[off-axis recovery], requiring uniform core-launch, terminal saddle-push, and return-time estimates after rare multi-story plastic excursions ($p_j eq.not 0$). Notably, the displacement-drawdown monotonicity framework of Appendix A.11 (proved there for a single mechanical DOF driven by a scalar Ornstein--Uhlenbeck filter) is a natural candidate for dynamically coupled overdamped two-story frames with a permanently elastic upper story---where only a single plastic coordinate is active, though verifying order-preservation and input--output monotonicity for the coupled mechanical equations remains open (Section 7, Open Problem 3)---while frames with two plastic stories remain open because rare upper-story slip introduces a second plastic coordinate.
]

#figure(
  image("figures/fig5_2dof_counterexample_and_autocorrelation.png", width: 100%),
  caption: [Two-story counterexample frame of Remark 5.1 ($k_1 = k_2 = 10\,theta_1 = theta_2 = 0.9\,c = 1$, static threshold $d_(i\,upright("coll")) = 10\/9$). (a) Finite-noise Arrhenius separation between elastoplastic ($hat(Lambda)_(upright("EP")) = 0.6481$, 100% Story 1) and conservative-twin ($hat(Lambda)_(upright("CONS")) = 0.6825$) static-threshold grid-crossing times ($1.74 times$ at $epsilon = 0.065$\; detailed in Section 6.5); inset compares barriers against the contrast frame. (b) Unforced conditional-expectation rollout $e^(upright(bold(A)) t) upright(bold(x))_1^(*)$ underlying Proposition 3: both stories stay strictly elastic for all $t > 0$ (peak $\|d_2\|\/d_(y 2) = 0.530 < 0.542$), confirming $upright(bold(p)) equiv upright(bold(0))$ despite $H\(upright(bold(x))_1^(*)\)> Delta V_1$.],
)

= 6. Numerical Results
Throughout this section we use unit-mass scaling ($m = 1$ scalar; $m_1 = m_2 = 1$ two-story) with $k = 1$, $q_y = 1$ unless noted otherwise, and zero censored trajectories across every Monte Carlo ensemble. Kinetic SDEs are integrated with symmetric BAOAB Langevin splitting @LeimkuhlerMatthews2013 paired with exact Moreau return mapping; overdamped Ornstein--Uhlenbeck trajectories use exact 2D linear transitions paired with exact Moreau play projection; overdamped white-noise quadratures of Proposition 2 are evaluated in log-space; and two-story deterministic collapse candidates are computed via discrete-adjoint L-BFGS-B optimization audited by RK4 rollout. Unless noted otherwise, numerical passage events are recorded at grid crossings of the static thresholds (with zero overshoot offset). All empirical estimates carry paired trajectory-level bootstrap 95% confidence intervals ($B = "5,000"$) and are finite-noise diagnostics rather than asymptotic proofs. Complete numerical methods, classifier and time-step convergence audits, seed ranges, illustrative Lemma 3.2 certificates, and full data tables appear in #strong[Online Resource 1 (Sections S1--S8, Tables S1--S15)].

== 6.1 Scalar Stopping Times and Arrhenius Verification
To test Theorems 1 and 2, we measure grid-detected first yield $hat(tau)_y$, numerical rollout-detected runaway-basin entry $hat(tau)_b$, and static-threshold collapse crossing $hat(tau)_c$ (grid crossings of $\|q_t^epsilon\|gt.eq q_(upright("coll"))$, with zero overshoot offset) simultaneously on identical sample paths ($N = "1,500"$ per $epsilon$, $Delta t = 0.02$). Each stochastic trajectory is integrated with no upper simulation time cap until both $\|q_t^epsilon\|gt.eq q_(upright("coll"))$ and positive basin detection have occurred, yielding zero censored trajectories across every ensemble even when $overline(tau)_c approx "49,277"$. Online basin detection is triggered whenever a monitored state passes an exact energy screening gate, invoking an unforced deterministic midpoint rollout (`classify_runaway_basin_1d`, $Delta t_(upright("roll")) = 0.01$, horizon $T_(upright("roll")) = 160$) that returns numerical classifications `0` (entering a certified trapped elastic well), `+1` (entering the forward-invariant sufficient outward cone ${\|q\|> q_(upright("coll")) + 3.0\,thick q v > 0 } subset cal(U)$), or `-1` (unresolved at $T_(upright("roll"))$). By definition, $hat(tau)_b$ is the first monitored SDE grid time at which the numerical rollout returns `+1`\; an unresolved `-1` call supplies no positive detection and monitoring continues (complete ensemble tables and classifier/step audits across all 16,500 trajectories appear in Online Resource 1, Sections S1--S2, Tables S2--S5). Across both tested regimes at $c = 1.0$, weighted least-squares (WLS) Arrhenius slopes sit near $S_(upright("yield"))$ and far below $S_(upright("cons"))$, while exhibiting sensitivity to the fitted noise window (Figure 6(a)):

- At $theta = 0.5$ ($S_(upright("yield")) = 0.5000$, $S_(upright("cons")) = 1.0000$, $epsilon in\[0.072\,0.300\]$): full-window WLS slopes are $0.4964$ $\[0.4910\,0.5020\]$ ($hat(tau)_y$), $0.5084$ $\[0.5043\,0.5125\]$ ($hat(tau)_b$), and $0.5023$ $\[0.4983\,0.5063\]$ ($hat(tau)_c$). Thus the $theta = 0.5$ full-window $hat(tau)_b$ CI excludes $0.5000$ (concurrent with the finite-noise rise of $overline(tau)_b\/overline(tau)_c$ from $0.9255$ to $0.99964$), whereas the upper-half tail CIs all enclose $0.5000$ ($0.4954$, $0.5001$, $0.4991$). Exactly $5\/"1,500"$ paths ($0.33 %$, one-sided 95% Clopper--Pearson upper bound $0.70 %$) record $hat(tau)_b < hat(tau)_y$ at $epsilon = 0.300$, and $0\/"1,500"$ (95% upper bound $0.20 %$) at all smaller $epsilon$\; these counts and zero-count upper limits provide finite-noise frequency evidence compatible with Theorem 1(3) without measuring the asymptotic suppression exponent.
- At $theta = 0.2$ ($S_(upright("yield")) = 0.8000$, $S_(upright("cons")) = 4.0000$, $epsilon in\[0.110\,0.320\]$): full-window WLS slopes all enclose $0.8000$ ($0.7999$ $\[0.7895\,0.8102\]$, $0.8037$ $\[0.7984\,0.8090\]$, $0.8024$ $\[0.7972\,0.8077\]$), whereas the upper-half tail CIs for $hat(tau)_b$ ($\[0.7782\,0.7997\]$) and $hat(tau)_c$ ($\[0.7779\,0.7993\]$) exclude $0.8000$---demonstrating that the fitted slopes are sensitive to the noise window. Meanwhile $overline(tau)_b\/overline(tau)_c$ reaches $0.99992$ (paired lag $3.65$--$4.10$ versus $overline(tau)_c = "49,276.5"$) with $0\/"1,500"$ pre-yield detections at every tested $epsilon$ (finite-noise frequency evidence only).

Classifier-horizon, rollout-step, and SDE time-step audits document discretization sensitivity (Online Resource 1, Section S2, Tables S3 and S5). Doubling the auxiliary horizon from $T_(upright("roll")) = 80$ to $160$ leaves $max\|Delta hat(tau)_b\|= 0.0$ across all four audited regimes ($N = "1,000"$ each). Across all 16,500 main-ensemble trajectories (0 censored trajectories), $4 times$ rollout-step refinement ($Delta t_(upright("roll")) = 0.01 arrow.r 0.0025$) changes $0\/"16,500"$ recorded $hat(tau)_b$ times while the count of unresolved (`-1`) auxiliary evaluations shifts from $8$ (nominal) to $9$ (refined), all at $theta = 0.2$\; all 5 pre-yield detections at $theta = 0.5\,epsilon = 0.300$ are classified as entering ${\|q\|> q_(upright("coll")) + 3.0\,thick q v > 0 } subset cal(U)$ upon $50 times$ rollout refinement ($Delta t_(upright("roll")) = 0.0002$) from virgin states with $H_0 in\[1.283\,1.774\]> V_(upright("cons"))\(q_(upright("coll"))\)= 0.500$. Under SDE step refinement $Delta t = 0.020 arrow.r 0.010 arrow.r 0.005$ at $theta = 0.5\,c = 1.0\,epsilon = 0.12$ ($N = "4,000"$, Table S5), pairwise 95% CIs for $overline(tau)_y$, $overline(tau)_b$, and $overline(tau)_c$ overlap, while the estimated paired lag $overline(tau_c - tau_b)$ increases from $4.789$ $\[4.577\,5.007\]$ through $5.088$ $\[4.867\,5.323\]$ to $5.278$ $\[5.048\,5.517\]$ ($overline(tau)_b\/overline(tau)_c$ shifts from $0.99432$ to $0.99367$), documenting finite-noise step-size sensitivity over the tested steps rather than establishing an asymptotic lag scale or exponential clock.

#figure(
  image("figures/fig1_first_yield_clock_and_action_gap.png", width: 100%),
  caption: [Finite-noise kinetic Arrhenius diagnostics and analytical equilibrium-barrier geometry (Proposition 1, Theorems 1--2). (a) Sampled mean grid-detected first-yield time $hat(tau)_(upright("yield"))$, numerical rollout-detected basin entry time $hat(tau)_(upright("basin"))$, and static-threshold grid-crossing time $hat(tau)_(upright("coll"))$ (zero overshoot offset) at $c = 1.0$ ($N = "1,500"$), plotted against the analytical reference slopes $S_(upright("yield"))$ and $S_(upright("cons"))$ (fivefold gap at $theta = 0.2$); the empirical ratio $overline(tau)_(upright("basin"))\/overline(tau)_(upright("coll"))$ reaches $0.99992$ ($theta = 0.2$) and $0.99964$ ($theta = 0.5$) at the smallest tested noise. (b) Analytical unrestricted elastic barrier profiles $B_plus.minus\(p\)\/S_(upright("yield"))$ over the plastic-coordinate interval $\[- p_(upright("coll"))\,p_(upright("coll"))\]$ of $cal(M)_(upright("eq"))$.],
)

== 6.2 Overdamped Ratio and Kinetic Damping Dependence
Log-space quadrature of Proposition 2 resolves the finite-noise overdamped ratios across $lambda in { 1\,2\,4\,9 }$ and $c in { 1.0\,2.0 }$ down to $epsilon = 5 times 10^(- 5)$ to eight digits---with grid-refinement and cutoff-sensitivity variations below $8 times 10^(- 12)$ at fixed $h = epsilon\/c = 5 times 10^(- 5)$ ($epsilon = 5 times 10^(- 5)$ at $c = 1.0$, matched to $epsilon = 10^(- 4)$ at $c = 2.0$)---confirming the $O\(epsilon\/c\)$ approach to $C_(upright("od"))\(lambda\)$ in Theorem 3 and exact friction scaling (2.10) (Figure 7(a); Online Resource 1, Section S4).

In the second-order kinetic SDE (2.1), sweeping damping across $c in\[0.04\,5.0\]$ at fixed $S_(upright("yield"))\/epsilon = 6.2$ (recording grid crossings of the static collapse threshold $\|q\|gt.eq q_(upright("coll"))$, with zero overshoot offset) organizes the ratio $overline(tau)_c\/overline(tau)_y$ by the harmonic weak-loss Melnikov--Meshkov parameter @MelnikovMeshkov1986 @HanggiTalknerBorkovec1990

#num-eq("6.1")[
$ delta_M := frac(Delta E_(upright("diss")), k_B T) = frac(2 pi c, m thin omega_0) thin S_(upright("yield")) / epsilon = frac(2 pi omega_0 q_y^2 c^2, epsilon)\,#h(2em) k_B T := frac(epsilon, 2 c)\, $
]

where $omega_0 = sqrt(\(1 - theta\)k\/m)$ (Figure 7(b)). For moderate-to-high damping ($delta_M gt.tilde 20$, $c in\[0.5\,5.0\]$), every 95% CI encloses $C_(upright("od"))\(lambda\)$ ($2.832$ at $theta = 0.5$, $9.889$ at $theta = 0.2$). For low damping ($delta_M lt.tilde 10$, $c lt.eq 0.20$), the ratio drops $27.7 %$ below $C_(upright("od"))\(4\)$ at $c = 0.04\,theta = 0.2$ ($7.153$ $\[6.875\,7.467\]$, with a $35.2 %$ multi-slip burst fraction; $- 11.2 %$ at $theta = 0.5$), while fixed-$c$ sweeps across $S_(upright("yield"))\/epsilon in { 4.5\,6.0\,7.5\,9.0 }$ show upward progression toward $C_(upright("od"))\(4\)$ as $delta_M prop c^2\/epsilon$ increases. Complete damping-sweep tables, impact-energy and plastic-slip diagnostics, fixed-$c$ sweeps, and the matched-$delta_M = 6.32$ comparison are provided in Online Resource 1 (Section S5, Tables S7--S8), motivating Conjecture 1 in Section 7.

#figure(
  image("figures/fig3_prefactor_and_melnikov_turnover.png", width: 100%),
  caption: [Universal overdamped ratio (Theorem 3) and low-damping kinetic reduction (Conjecture 1 in Section 7). (a) Exact curve $C_(upright("od"))\(lambda\)$ versus overdamped quadrature ($epsilon = 5 times 10^(- 5)$, $c in { 1\,2 }$) and moderate-damping kinetic SDEs ($c = 1.0\,S_y\/epsilon = 6.2$, 95% CIs). (b) Damping dependence at $theta = 0.2\,lambda = 4$: $- 27.7 %$ drop at $c = 0.04$ ($delta_M = 1.74$, burst 35.2%), fixed-$c$ small-noise sweeps, matched-$delta_M = 6.32$ pair, and burst-fraction inset.],
)

== 6.3 Critical Scaling and Hardening Crossovers
Log-space quadrature of Proposition 2 quantitatively verifies all four assertions of Theorem 4 (displayed in Figure 4, Section 4.3; full tables in Online Resource 1, Section S6, Tables S9--S10). At $alpha = theta = 0.2$ ($p_(upright("ult")) = 2.0$), the normalized critical ratio converges to $1$ across $c in { 0.5\,1.0\,2.0 }$, reaching relative error $- 1.56 times 10^(- 5)$ at $c = 2.0\,epsilon = 5 times 10^(- 5)$ ($T_(upright("ult"))\/T_(upright("yield")) = 8.19187 times 10^9$ vs.~$8.19200 times 10^9$). At $c = 1.5$ ($Delta Lambda = 4.80$), $epsilon = 10^(- 4)$ quadrature matches $cal(F)_(upright("LD"))\(xi\)$ to absolute error $1.24 times 10^(- 4)$--$4.35 times 10^(- 4)$ (relative error $0.019 %$--$0.058 %$ for $xi > 0$) and $cal(M)\(sigma\)$ to relative error $- 4.16 times 10^(- 5)$ to $- 4.17 times 10^(- 5)$ across $sigma in\[- 6\,+ 6\]$. Across the jump at $alpha = theta = 0.2$ ($c = 1.0$), even $alpha = 0.21$ climbs from $epsilon log T_(upright("ult")) = 3.47598$ ($epsilon = 10^(- 2)$) to $4.03705$ at $epsilon = 5 times 10^(- 5)$ ($- 0.073 %$ from $Lambda_(upright("od"))\(0.21\)= 4.0400$).

== 6.4 Finite-Correlation-Time Ornstein--Uhlenbeck Audit
To test Theorem 5 and the drawdown mechanism of Appendix A.11 directly, `code/verify_ou_extension.py` audits the overdamped Ornstein--Uhlenbeck system (4.29) at $c = k = q_y = 1\,theta = 0.5\,alpha = 0$ ($A = B = 0.5\,q_(upright("coll")) = 2$) across correlation times $t_c in { 0.25\,1.0\,4.0 }$, where exact benchmarks are $S_(upright("yield"))^(upright("od"))\(t_c\)= A\(c + A t_c\)q_y^2 in { 0.5625\,0.7500\,1.5000 }$ (archived in `code/ou_extension_data.json`\; complete tables and diagnostics appear in Online Resource 1, Section S8, Tables S13--S15). First, the exact Lyapunov equations and finite-time Gramians $bold(Sigma)_T = bold(Sigma) - e^(upright(bold(A))_(upright("lin")) T) bold(Sigma) e^(upright(bold(A))_(upright("lin"))^T T)$ match (4.31) and direct quadrature to $lt.eq 8.05 times 10^(- 16)$ (overdamped) and $lt.eq 6.99 times 10^(- 15)$ (kinetic across $m in { 0.5\,1.0\,2.0 }$), the smooth-control action decomposition (4.30) from $eta\(0\)= 0$ holds to $lt.eq 2.84 times 10^(- 14)$, and every unforced conditional-expectation rebound from $upright(bold(x))^(*)$ stays strictly inside $\|q\|< q_y$ for $t > 0$.

Second, virgin-start paired Monte Carlo simulations using exact 2D linear Ornstein--Uhlenbeck transitions with exact Moreau play projection ($N = "4,000"$ paths per level, $Delta t = 0.02$, zero censored trajectories, recording grid crossings of $\|q\|gt.eq 1$ and $\|q\|gt.eq 2$ with zero overshoot offset across $S_y\/epsilon in { 4\,5\,6\,7\,8 }$) confirm that the first-yield collapse clock persists across all three correlation times:

- Paired collapse-to-yield ratios $overline(tau)_c\/overline(tau)_y$ remain $O\(1\)$ throughout ($2.581$--$2.653$ at $t_c = 0.25$, $2.269$--$2.433$ at $t_c = 1.0$, $1.822$--$1.971$ at $t_c = 4.0$), and the paired logarithmic gap $epsilon log\(overline(tau)_c\/overline(tau)_y\)$ decreases monotonically across the five noise levels ($0.1357 arrow.r 0.0673$, $0.1536 arrow.r 0.0834$, and $0.2250 arrow.r 0.1272$).
- Upper-half tail WLS slopes ($S_y\/epsilon in { 6\,7\,8 }$) for collapse are $0.5549$ $\[0.5461\,0.5637\]$ ($t_c = 0.25$, exact $0.5625$), $0.7600$ $\[0.7476\,0.7729\]$ ($t_c = 1.0$, exact $0.7500$), and $1.5115$ $\[1.4837\,1.5388\]$ ($t_c = 4.0$, exact $1.5000$)---all three enclosing $S_(upright("yield"))^(upright("od"))\(t_c\)$. Over the wider five-point window $S_y\/epsilon in\[4\,8\]$, small finite-noise prefactor curvature shifts full-window CIs slightly off the exact exponents (e.g., $hat(tau)_c$ full WLS $0.5515$ $\[0.5476\,0.5555\]$ at $t_c = 0.25$, $0.7560$ $\[0.7501\,0.7619\]$ at $t_c = 1.0$, and $1.5139$ $\[1.5013\,1.5263\]$ at $t_c = 4.0$\; $hat(tau)_y$ tail $1.4640$ $\[1.4310\,1.4955\]$ at $t_c = 4.0$), demonstrating finite-noise window sensitivity within $tilde.op 1 upright("–") 2 %$ of $S_(upright("yield"))^(upright("od"))\(t_c\)$ (Table S13, Panel B tabulates full- and tail-window slopes with 95% bootstrap CIs alongside adjacent two-point point estimates; adjacent collapse bootstrap CIs appear in the accompanying Section S8.2 prose and adjacent yield bootstrap CIs are archived in `code/ou_extension_data.json`).
- Under $4 times$ step refinement ($Delta t = 0.02 arrow.r 0.01 arrow.r 0.005$ at $S_y\/epsilon in { 5\,7 }$, $N = "4,000"$, zero censoring, Table S14), shifts in $epsilon log overline(tau)_c$ remain within $\[- 0.00907\,+ 0.00015\]$ (at most $0.6 %$ of $S_(upright("yield"))^(upright("od"))\(t_c\)$) and paired $epsilon log\(overline(tau)_c\/overline(tau)_y\)$ shifts remain within $plus.minus 0.00471$.
- Finally, the drawdown-monotonicity diagnostic starting from the locked equilibrium $p_i = p_(upright("coll"))\/4 = 0.25$ (Table S15; 48,000 paths across $S_y\/epsilon in { 2.5\,4\,6 }$ with $Delta t = 0.005$ at $S_y\/epsilon = 2.5$ and $Delta t = 0.01$ at $S_y\/epsilon in { 4\,6 }$) verifies Lemma A.1 pathwise: total reverse hits before collapse drop from $10.3 % upright("–") 11.4 %$ ($S_y\/epsilon = 2.5$) to $0.30 % upright("–") 0.33 %$ ($S_y\/epsilon = 6$), every single reverse hit with increased offset $p > p_i$ (529/529 total, 0 violations) is preceded by a coupled frozen drawdown $gt.eq 2.000947 > 2 q_y = 2.0$ with nonnegative plastic-response increment $M\(tau_(upright("rev"))\)- M\(s_(*)\)gt.eq 0$, and every reverse hit with $p = p_i$ (2,384/2,384, 0 violations) obeys $- G^epsilon\(tau_(upright("rev"))\)gt.eq 1.250000 = q_y +\(ell - 1\)p_i$.

== 6.5 Two-Story Shear Frames
Finally, we test Propositions 3--4 and Remark 5.1 via grid crossings of the static collapse thresholds ($max_j\|d_j\|\/d_(j\,upright("coll")) gt.eq 1$, with zero overshoot offset) on two 2-DOF frames ($m_1 = m_2 = 1\,c = 1\,alpha = 0\,d_(y 1) = d_(y 2) = 1$, $N = "2,000"$ per $epsilon$\; see Figure 5 in Section 5.3, the full two-frame summary and contrast-frame per-noise table in Online Resource 1, Section S7, Tables S11--S12, and archived Remark 5.1 per-noise arrays in `code/flagship_a_data.json`):

- #strong[Remark 5.1 counterexample frame ($k_1 = k_2 = 10\,theta_1 = theta_2 = 0.9\,d_(i\,upright("coll")) = 10\/9$).] Despite $S_(upright("CS")) = 5\/9 < S_(y\,1) = 11\/17$ and $H\(upright(bold(x))_1^(*)\)> Delta V_1$, the unforced rollout from $upright(bold(x))_1^(*)$ remains strictly elastic ($upright(bold(p)) equiv upright(bold(0))$, Figure 5(b)), and numerically feasible Story-1 collapse controls sit at action $0.686203$ ($+ 6.05 %$ above $S_(y\,1)$\; $0.685519$ EP / $0.685483$ CONS at $h\/2$). Direct BAOAB simulations record 100.0% Story-1 yield and collapse across all 12,000 paths, separating $hat(Lambda)_(upright("EP")) = 0.6481$ $\[0.6437\,0.6527\]$ (tail $0.6470$ $\[0.6356\,0.6587\]$) from $hat(Lambda)_(upright("CONS")) = 0.6825$ $\[0.6777\,0.6871\]$ (factor of 1.74 separation in mean collapse time at $epsilon = 0.065$: 197,350 vs.~113,311; Figure 5(a)).
- #strong[Well-separated contrast frame ($k_1 = k_2 = 1\,theta_1 = 0.30\,theta_2 = 0.15\,d_(1\,upright("coll")) = 10\/3$).] Here $S_(y\,1) = 0.4312 < S_(upright("CS")) = 1.1667$, with feasible Story-1 candidates at $1.193953$ (EP) and $1.193851$ (CONS). Again 100.0% of paths yield and collapse in Story 1; the paired EP ratio $overline(tau)_c\/overline(tau)_y$ stays within $4.75$--$5.27$ while the CONS ratio increases from $15.55$ to $554.54$, giving a factor of 45.3 mean collapse-time separation at matched $epsilon = 0.160$ (19,585.2 vs.~432.2). Over the full six-point windows, the EP CI $\[0.4315\,0.4365\]$ ($hat(Lambda)_(upright("EP")) = 0.4341$) sits slightly above $S_(y\,1) = 0.4312$ and the CONS CI $\[1.1691\,1.1899\]$ ($hat(Lambda)_(upright("CONS")) = 1.1795$) sits slightly below the local Story-1 candidates, whereas both upper-half tail CIs enclose their comparison values ($\[0.4218\,0.4341\]$ and $\[1.1419\,1.1993\]$). Optimal-control actions are reported strictly as numerically feasible candidates; Proposition 3 proves $S_(upright("path"))^(\(N upright("-DOF")\)) > S_min$ analytically.

= 7. Open Problems and Structural Implications
Four open mathematical problems emerge from our analysis:

+ #strong[Kinetic Eyring--Kramers prefactor and Melnikov--Meshkov turnover.] Proving the fixed-$c$, $epsilon arrow.b 0$ prefactor limit and the low-damping turnover suggested by Section 6.2 and Online Resource 1 (Section S5) requires extending potential-theoretic capacity methods @BovierEckhoffGayrardKlein2004 @Berglund2013 and kinetic boundary-layer analysis @MelnikovMeshkov1986 to degenerate hypoelliptic sweeping processes with oblique reflection:

#statement-block[Conjecture 1 (Fixed-$c$, Small-Noise Kinetic Prefactor Convergence and Low-Damping Turnover).][
#emph[For every fixed $m\,k\,c\,q_y > 0$ and $0 lt.eq alpha < theta < 1$, the second-order kinetic Moreau SDE (2.1) satisfies $lim_(epsilon arrow.b 0) bb(E)_0\[tau_(upright("coll"))\(epsilon\)\]\/bb(E)_0\[tau_(upright("yield"))\(epsilon\)\]= C_(upright("od"))\(lambda\)$, while in the joint low-damping limit $c arrow.b 0\,epsilon arrow.b 0$ with $delta_M = frac(2 pi c, m omega_0) S_(upright("yield")) / epsilon in\(0\,oo\)$ held fixed, the ratio converges to a nontrivial Melnikov--Meshkov turnover function $C_(upright("MM"))\(lambda\,delta_M\)< C_(upright("od"))\(lambda\)$ satisfying $lim_(delta_M arrow.r oo) C_(upright("MM"))\(lambda\,delta_M\)= C_(upright("od"))\(lambda\)$.]
]

#block[
#set enum(numbering: "1.", start: 2)
+ #strong[Kinetic hardening phase transition ($alpha gt.eq theta$).] Extending Theorem 4 from the physical overdamped model to the second-order kinetic SDE (2.1)---proving $lim_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_(upright("ult"))\]= 2 c thin V_(upright("cons"))\(q_(upright("ult"))\)$ for fixed $alpha > theta$ and the exact critical $epsilon^(- 2)$ scaling at $alpha = theta$---connects directly to the long-cycle analysis of @BensoussanMertzYam2012.
+ #strong[Multi-story stochastic collapse-exponent upper bound.] Proving $limsup_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_(upright("coll"))^(\(N upright("-DOF")\))\(epsilon\)\]lt.eq S_(y\,i^(*))$ for $N gt.eq 2$ remains open in general. Appendix A.11 proves the exact stochastic upper bound via displacement-drawdown monotonicity and comparison only for the one-DOF mechanical oscillator coupled to a scalar Ornstein--Uhlenbeck filter; extending that comparison argument to a dynamically coupled overdamped two-story elastoplastic frame---even with a permanently elastic upper story, where one must formulate the coupled mechanical equations and verify order-preservation and input--output monotonicity---remains open, and overcoming the three obstructions of Remark 5.2 for frames with multiple plastic stories or second-order inertia further requires controlling active plastic slip and rare excursions into off-axis multi-story plastic states ($p_j eq.not 0$).
+ #strong[Underdamped colored seismic excitation and cyclic degradation.] Theorem 5 establishes the exact first-yield collapse exponent for every fixed Ornstein--Uhlenbeck correlation time $t_c > 0$ in the physical overdamped model, together with the exact kinetic variance $D_(upright("kin"))\(t_c\)$ and strict single-path separation $S_(upright("yield"))^(upright("kin"))\(t_c\)< S_(upright("path"))^(upright("kin"))\(t_c\)$. Closing the matching stochastic collapse upper bound for the underdamped kinetic Ornstein--Uhlenbeck oscillator (where the step response $J\(t\)$ need not be nondecreasing, cf. @BensoussanMertzYam2016 at zero gravity) and extending the analysis to strength- or stiffness-degrading hysteretic laws remain open.
]

Within the stated bilinear models, the mechanical implication is direct: whenever post-yield hardening falls below the gravity index ($alpha < theta$), monotonic energy reserves beyond first yield ($V_(upright("cons"))\(q_(upright("coll"))\)- V_(upright("el"))\(q_y\)$) provide zero increase in the small-noise exponential collapse rate---both in the white-noise kinetic oscillator (Theorem 2) and, for every fixed finite correlation time $t_c > 0$, in the overdamped Ornstein--Uhlenbeck oscillator (Theorem 5)---while in the white-noise overdamped model they contribute only the $O\(1\)$ factor $C_(upright("od"))\(lambda\)$ (Theorem 3; conjectured for the fixed-$c$ kinetic limit in Conjecture 1). Exponential protection commensurate with post-yield ductility is restored discontinuously in the overdamped model only once hardening strictly exceeds gravity destabilization ($alpha > theta$, Theorem 4).

#strong[Electronic Supplementary Material and Data Availability.] Online Resource 1 (`supplement.pdf`) provides the complete numerical methodology, classifier and time-step convergence audits, illustrative Lemma 3.2 parameter certificates, and full tabulated numerical datasets (Sections S1--S8, Tables S1--S15). All verification code, figure-generation scripts, and archived simulation datasets supporting Section 6 and Online Resource 1 are hosted in the companion repository (`https://github.com/unbalancedparentheses/research-structural-engineering`, directory `papers/tier-a/01-first-yield-collapse-clock/code/`), and all four archived files listed below will be deposited in an immutable Zenodo archive with a permanent DOI upon submission. Specifically: (i) running `code/verify_flagship_a.py` regenerates Blocks 0--5 of `code/flagship_a_data.json` directly from scratch; (ii) the preserved `v3_supplemental_checks` follow-up audit block inside `code/flagship_a_data.json` (Table S1) is retained by `verify_flagship_a.py` when updating an existing archive rather than regenerated from scratch by Blocks 0--5, and is supplied directly in the deposited JSON snapshot; and (iii) running `code/verify_ou_extension.py` independently regenerates all four blocks of the finite-correlation Ornstein--Uhlenbeck audit (`code/ou_extension_data.json`, Section S8) from scratch. Verified SHA-256 digests: `code/verify_flagship_a.py` (`df4144aa935c3681ab20a4beb932a45327670cfdd1879b7f2e7129af868c52dc`), `code/verify_ou_extension.py` (`68d41a3c8ed2a064c14c8788d64bcc9f61ca62f995393cea310fd0c4109a380a`), `code/flagship_a_data.json` (`ff2c4f8534f9d1583cd21c6897b8dfbc30c7c6b2abae4b9df87d22db9157da77`), and `code/ou_extension_data.json` (`e7cdeafe2417d5127403f0e1abed1a6226a9a84e9bc79637f3b711aaf92617f0`).

= Appendix A. Technical Proofs
== A.1 Continuity of the Moreau Flow and Runaway-Basin Geometry
#proof-block(label-text: [Proof of Lemma 2.1.], ends-with-block: false)[
By the sup-norm Lipschitz estimate for the scalar play operator @Krejci1996[Prop. II.1.1(ii)]@BrokateSprekels1996[Sect. 2.3], for every $s in\[0\,T\]$,

$ \|p_s^(\(1\)) - p_s^(\(2\))\|lt.eq max #h(-0.167em) #scale(x: 180%, y: 180%)[\(]\|p_0^(\(1\)) - p_0^(\(2\))\|\,thick sup_(0 lt.eq r lt.eq s)\|q_r^(\(1\)) - q_r^(\(2\))\|#scale(x: 180%, y: 180%)[\)] lt.eq\|p_0^(\(1\)) - p_0^(\(2\))\|+ sup_(0 lt.eq r lt.eq s)\|q_r^(\(1\)) - q_r^(\(2\))\|. $

Define $D\(t\):= sup_(0 lt.eq s lt.eq t) #scale(x: 120%, y: 120%)[\(]\|q_s^(\(1\)) - q_s^(\(2\))\|+\|v_s^(\(1\)) - v_s^(\(2\))\|#scale(x: 120%, y: 120%)[\)]$. Subtracting the integral equations for $q^(\(i\))$ and $v^(\(i\))$, applying Cauchy--Schwarz to $integral_0^s\|u^(\(1\)) - u^(\(2\))\|thin d r lt.eq sqrt(s) thin lr(bar.v.double u^(\(1\)) - u^(\(2\)) bar.v.double)_(L^2\(0\,s\))$, and using $\|g\(q^(\(1\))\,p^(\(1\))\)- g\(q^(\(2\))\,p^(\(2\))\)\|lt.eq a\|q^(\(1\)) - q^(\(2\))\|+\(a + b\)\|p^(\(1\)) - p^(\(2\))\|$ gives, for all $s in\[0\,t\]$,

$ \|q_s^(\(1\)) - q_s^(\(2\))\|+\|v_s^(\(1\)) - v_s^(\(2\))\|lt.eq Delta_0\(t\)+ integral_0^s\(1 + c + 2 a + b\)D\(r\)thin d r\, $

where

$ Delta_0\(t\):=\|q_0^(\(1\)) - q_0^(\(2\))\|+\|v_0^(\(1\)) - v_0^(\(2\))\|+\(a + b\)t\|p_0^(\(1\)) - p_0^(\(2\))\|+ sqrt(t) thin lr(bar.v.double u^(\(1\)) - u^(\(2\)) bar.v.double)_(L^2\(0\,t\)) + sup_(0 lt.eq r lt.eq t)\|xi^(\(1\))\(r\)- xi^(\(2\))\(r\)\|. $

Taking the supremum over $s in\[0\,t\]$ and applying Grönwall's inequality yields $D\(t\)lt.eq e^(K_0 t) Delta_0\(t\)$ with $K_0 = 1 + c + 2 a + b = 3 + c - theta - alpha$. Adding $\|p_s^(\(1\)) - p_s^(\(2\))\|lt.eq\|p_0^(\(1\)) - p_0^(\(2\))\|+ D\(t\)$ gives (2.17). Existence and pathwise uniqueness of (2.1) and (2.5) follow by Picard iteration in $C\(\[0\,T\]\;bb(R)^2\)$ using the same contraction on small intervals.
]

#proof-block(label-text: [Proof of Openness of $cal(B)_(upright("runaway"))$ and Positivity of Pre-Yield Basin Entry (Section 2.4).], ends-with-block: false)[
Let $cal(U) := {\(q\,v\,p\)in cal(A) :\|q\|> q_(upright("coll"))\,thick "sgn"\(q\)thin v > 0 }$ and $cal(U)_(+) := { q > q_(upright("coll"))\,v > 0 }$. On $cal(U)_(+)$, admissibility $\|q - p\|lt.eq q_y$ forces $p gt.eq q - q_y > p_(upright("coll"))$. Set $gamma_0 := p - p_(upright("coll")) > 0$. As long as $v\(t\)> 0$, $p\(t\)$ is non-decreasing ($p\(t\)gt.eq p_(upright("coll")) + gamma_0$), so $g\(q\,p\)= a k\(q - p\)- b k p lt.eq - b k gamma_0 < 0$ and $m dot.double(q) + c dot(q) gt.eq b k gamma_0 > 0$. Hence $v\(t\)> 0$ persists for all $t gt.eq 0$ and $q\(t\)arrow.r + oo$, proving that $cal(U)$ is forward invariant under $Phi_t$ and $cal(U) subset cal(B)_(upright("runaway"))$.

Conversely, let $x =\(q_0\,v_0\,p_0\)in cal(B)_(upright("runaway"))$. Set $R := max\(\|q_0\|\,q_(upright("coll"))\)+ 1 / 2 q_y$, choose $T > 0$ with $\|q\(T\)\|> R + 1 / 2 q_y$, and define $t_0 := sup { t in\[0\,T\]:\|q\(t\)\|lt.eq R } in\[0\,T\)$ (nonempty since $\|q\(0\)\|=\|q_0\|< R$). By continuity and the Mean Value Theorem, there exists $t_(*) in\(t_0\,T\)$ with $\|q\(t_(*)\)\|> R > q_(upright("coll"))$ and $"sgn"\(q\(t_(*)\)\)v\(t_(*)\)> 0$, so $Phi_(t_(*))\(x\)in cal(U)$ and hence $Phi_n\(x\)in cal(U)$ for every integer $n gt.eq t_(*)$. Therefore $cal(B)_(upright("runaway")) = union.big_(n = 1)^oo Phi_n^(- 1)\(cal(U)\)$, which is open in $cal(A)$ by continuity of $Phi_n$ (Lemma 2.1).

Finally, $bb(P)_0\(tau_(upright("basin"))\(epsilon\)< tau_(upright("yield"))\(epsilon\)\)> 0$ for every $epsilon > 0$: a smooth control on $\[0\,1\]$ keeping $\|q^u\(t\)\|< 3 / 4 q_y$ can steer $\(0\,0\,0\)$ to $\(1 / 2 q_y\,v_1\,0\)$ with $v_1$ large enough that the unforced flow reaches $cal(U)_(+)$ within $t_1 = min\(1\,m\/\(2 c\)\)$ (by Duhamel's formula against the bounded restoring force on ${\|q\|lt.eq q_(upright("coll")) + q_y }$). Openness of $cal(B)_(upright("runaway"))$, Lemma 2.1, and Girsanov's theorem then assign strictly positive probability to a sufficiently small tube around $X^u$.
]

== A.2 Deterministic Action Bound (Proposition 1)
#proof-block(label-text: [Proof of Proposition 1.], ends-with-block: false)[
Define the total stored mechanical energy $H : cal(A) arrow.r bb(R)$ and cumulative plastic dissipation $D_p\(t\)$ by

#num-eq("2.20")[
$ H\(q\,v\,p\):= 1 / 2 m v^2 + 1 / 2\(alpha - theta\)k q^2 + 1 / 2\(1 - alpha\)k\(q - p\)^2\,#h(2em) D_p\(t\):=\(1 - alpha\)k q_y integral_0^t\|dot(p)\(s\)\|thin d s . $
]

Along any solution of (2.5), $q^u in H^2\(0\,T\)$ and $p^u in W^(1\,2)\(0\,T\)$, and (2.4) implies $\(q^u - p^u\)dot(p)^u = q_y\|dot(p)^u\|$ a.e. Differentiating $H\(X^u\(t\)\)+ D_p\(t\)$ yields

$ frac(d, d t) #scale(x: 120%, y: 120%)[\(] H\(X^u\(t\)\)+ D_p\(t\)#scale(x: 120%, y: 120%)[\)] = m v dot.double(q) +\(alpha - theta\)k q v +\(1 - alpha\)k\(q - p\)\(v - dot(p)\)+\(1 - alpha\)k q_y\|dot(p)\|= v #scale(x: 120%, y: 120%)[\(] m dot.double(q) + g\(q\,p\)#scale(x: 120%, y: 120%)[\)] = u\(t\)v\(t\)- c v\(t\)^2 . $

Completing the square $1 / 2 u^2 = 2 c\(u v - c v^2\)+ 1 / 2\(u - 2 c v\)^2$ and integrating over $\[0\,T^(*)\]$ (where $H\(0\,0\,0\)= D_p\(0\)= 0$) produces the exact work--energy identity for every $T^(*) in\[0\,T\]$:

#num-eq("2.21")[
$ I_T\[u\]= 2 c #scale(x: 120%, y: 120%)[\(] H\(X^u\(T^(*)\)\)+ D_p\(T^(*)\)#scale(x: 120%, y: 120%)[\)] + 1 / 2 integral_0^(T^(*)) #scale(x: 120%, y: 120%)[\(] u\(t\)- 2 c v\(t\)#scale(x: 120%, y: 120%)[\)]^2 thin d t + 1 / 2 integral_(T^(*))^T u\(t\)^2 thin d t . $
]

We now treat both target cases uniformly. Let $q_(upright("target")) = q_(upright("coll"))$ (or $q_(upright("ult"))$). If $sup_(0 lt.eq t lt.eq T)\|q^u\(t\)\|gt.eq q_(upright("target"))$, choose $T^(*) in\[0\,T\]$ with $\|q^u\(T^(*)\)\|= q_(upright("target"))$\; then (2.21) gives $I_T\[u\]gt.eq 2 c\(H\(X^u\(T^(*)\)\)+ D_p\(T^(*)\)\)$. If instead $X_T^u in cal(B)_(upright("runaway"))$ while $sup_(0 lt.eq t lt.eq T)\|q^u\(t\)\|< q_(upright("coll"))$, extend $u\(t\):= 0$ for $t > T$. By definition of $cal(B)_(upright("runaway"))$, there exists $T^(*) > T$ with $\|q^u\(T^(*)\)\|= q_(upright("coll"))$, and on $\[T\,T^(*)\]$ we have $frac(d, d t)\(H + D_p\)= - c v^2 lt.eq 0$, so $H\(X^u\(T\)\)+ D_p\(T\)gt.eq H\(X^u\(T^(*)\)\)+ D_p\(T^(*)\)$. In both cases,

$ I_T\[u\]gt.eq 2 c #scale(x: 120%, y: 120%)[\(] H\(X^u\(T^(*)\)\)+ D_p\(T^(*)\)#scale(x: 120%, y: 120%)[\)]\,#h(2em)\|q^u\(T^(*)\)\|= q_(upright("target")) . $

By odd symmetry take $q^u\(T^(*)\)= + q_(upright("target")) > q_y$. Since $D_p\(T^(*)\)gt.eq\(1 - alpha\)k q_y\|p^u\(T^(*)\)\|gt.eq\(1 - alpha\)k q_y p^u\(T^(*)\)$ and $1 / 2 m v\(T^(*)\)^2 gt.eq 0$, define $Phi\(p\):= H\(q_(upright("target"))\,0\,p\)+\(1 - alpha\)k q_y p$. Its derivative satisfies

$ Phi'\(p\)= -\(1 - alpha\)k\(q_(upright("target")) - p\)+\(1 - alpha\)k q_y =\(1 - alpha\)k #scale(x: 120%, y: 120%)[\(] q_y -\(q_(upright("target")) - p\)#scale(x: 120%, y: 120%)[\)] gt.eq 0\, $

because $q_(upright("target")) - p lt.eq q_y$ on $cal(A)$. Hence $Phi\(p\)$ attains its global minimum on $\[q_(upright("target")) - q_y\,q_(upright("target")) + q_y\]$ at the lower endpoint $p = q_(upright("target")) - q_y > 0$, where direct evaluation gives

$ Phi\(q_(upright("target")) - q_y\)= 1 / 2\(alpha - theta\)k q_(upright("target"))^2 + 1 / 2\(1 - alpha\)k q_y^2 +\(1 - alpha\)k q_y\(q_(upright("target")) - q_y\)= V_(upright("cons"))\(q_(upright("target"))\). $

Multiplying by $2 c$ proves $I_T\[u\]gt.eq 2 c thin V_(upright("cons"))\(q_(upright("target"))\)$. Finally, for $alpha < theta$ and $q_(upright("target")) = q_(upright("coll")) = frac(1 - alpha, theta - alpha) q_y$, substituting $q_(upright("coll")) - q_y = frac(1 - theta, theta - alpha) q_y$ into (2.11) yields

$ 2 c thin V_(upright("cons"))\(q_(upright("coll"))\)= c\(1 - theta\)k q_y^2 [1 + 2 frac(1 - theta, theta - alpha) - frac(1 - theta, theta - alpha)] = frac(1 - alpha, theta - alpha) thin S_(upright("yield")) > S_(upright("yield")) . $
]

#remark-block[Remark 2.1 (Equality of infima $S_(upright("path")) = S_(upright("cons"))$ without finite-time attainment).][
Because equality in (2.21) requires $u = 2 c v$ a.e. and the zero trajectory $\(q\,v\,p\)equiv\(0\,0\,0\)$ is the unique solution of the controlled play system $m dot.double(q) - c dot(q) + g\(q\,p\)= 0$, $p = cal(P)_(q_y)\[q\;0\]$ from virgin rest $\(0\,0\,0\)$ (and likewise unforced descent initialized at the resting saddle $\(q_(upright("coll"))\,0\,p_(upright("coll"))\)$ stays fixed), equality in (2.19) is never attained on a finite horizon from $\(0\,0\,0\)$.

Equality of infima $S_(upright("path")) = S_(upright("cons"))$ does hold whenever the inward unstable heteroclinic $q_(upright("het"))\(t\)$ ($t in bb(R)$) of the conservative twin connecting $\(q_(upright("coll"))\,0\)$ as $t arrow.r - oo$ to $\(0\,0\)$ as $t arrow.r + oo$ obeys $inf_(t in bb(R)) q_(upright("het"))\(t\)gt.eq - q_y$ (no reverse yield): reversing time on a large truncated window $\[- L\,L\]$ (where $u = 2 c v$ and $dot(p) gt.eq 0$) and attaching fixed-duration cubic Hermite endpoint bridges---an initial unit-time bridge from $\(0\,0\,0\)$ to the near-origin tail $\(q_(upright("in"))\,dot(q)_(upright("in"))\)$ staying strictly inside $\|q\|< q_y$ (preserving $p equiv 0$, action $O\(q_(upright("in"))^2 + dot(q)_(upright("in"))^2\)arrow.r 0$) and a terminal bridge of fixed duration $T > 0$ from the near-saddle tail $\(q_(upright("tail"))\,dot(q)_(upright("tail"))\)$ to $\(q_(upright("coll"))\,0\)$ chosen short enough via the finite saddle-tail slope ratio that $0 < T dot(q)_(upright("tail")) lt.eq 3\(q_(upright("coll")) - q_(upright("tail"))\)$ (ensuring $dot(q) > 0$ on $\[0\,T\)$, preserving $q - p equiv q_y$, with action $O\(\(q_(upright("coll")) - q_(upright("tail"))\)^2 + dot(q)_(upright("tail"))^2\)arrow.r 0$ as $L arrow.r oo$)---yields finite-horizon controls with $I_T\[u\]arrow.r S_(upright("cons"))$. We make no "if and only if" claim when weak damping causes $q_(upright("het"))$ to overshoot $- q_y$\; the strict gap $S_(upright("path")) gt.eq S_(upright("cons")) > S_(upright("yield"))$ holds unconditionally from Proposition 1.
]

== A.3 Elastic Exit Estimates and Stopping-Event Reduction (Lemma 2.2 and Theorem 1)
#statement-block[Lemma 2.2 (Linear-Elastic Modified-Energy Supermartingale and Upper Tail of $tau_(upright("yield"))$).][
#emph[In dimensionless units $m = k = q_y = 1$, consider the linear-elastic Langevin oscillator ($p equiv 0$), $d q_t^epsilon = v_t^epsilon thin d t$, $d v_t^epsilon =\(- c v_t^epsilon - a q_t^epsilon\)thin d t + sqrt(epsilon) thin d W_t$, with energy $H_0\(q\,v\):= 1 / 2 v^2 + 1 / 2 a q^2$. Fix any $rho in\(0\,1 / 4\)$ and set]

#num-eq("2.22")[
$ delta_0 := frac(a, c^2 + 2 a) in (0 \, 1 / 2)\,#h(2em) gamma_0 := delta_0 c rho\,#h(2em) beta := frac(2 c\(1 - rho\), epsilon)\,#h(2em) tilde(H)_0\(q\,v\):= H_0\(q\,v\)+ gamma_0 v q . $
]

#emph[Then:]

+ #emph[For every $E_(*) > 0$, $T > 0$, and initial state $\(q_0\,v_0\)in bb(R)^2$, setting $tau_(E_(*))^0 := inf { t gt.eq 0 : H_0\(q_t^epsilon\,v_t^epsilon\)gt.eq E_(*) }$,]

  #num-eq("2.23")[
$ bb(P)_(\(q_0\,v_0\)) #scale(x: 120%, y: 120%)[\(] tau_(E_(*))^0 lt.eq T #scale(x: 120%, y: 120%)[\)] lt.eq #scale(x: 180%, y: 180%)[\[] e^(beta\(1 + gamma_0\/sqrt(a)\)H_0\(q_0\,v_0\)) + K\(rho\)thin T #scale(x: 180%, y: 180%)[\]] exp #h(-0.167em) #scale(x: 180%, y: 180%)[\(] - beta #scale(x: 120%, y: 120%)[\(] 1 - gamma_0 / sqrt(a) #scale(x: 120%, y: 120%)[\)] E_(*) #scale(x: 180%, y: 180%)[\)]\, $
]

  #emph[where $K\(rho\)< oo$ depends only on $\(a\,c\,rho\)$ and is independent of $epsilon$.]

+ #emph[For every $delta > 0$, setting $T_1\(epsilon\):= exp #scale(x: 120%, y: 120%)[\(]\(S_(upright("yield")) + delta\)\/epsilon #scale(x: 120%, y: 120%)[\)]$, there exists $c_0 > 0$ (independent of $epsilon$) such that for all sufficiently small $epsilon > 0$,]

  #num-eq("2.24")[
$ bb(P)_0 #scale(x: 120%, y: 120%)[\(] tau_(upright("yield"))\(epsilon\)> T_1\(epsilon\)#scale(x: 120%, y: 120%)[\)] lt.eq exp #h(-0.167em) #scale(x: 120%, y: 120%)[\(] - c_0 thin e^(delta\/\(2 epsilon\)) #scale(x: 120%, y: 120%)[\)] . $
]
]

#proof-block(label-text: [Proof of Lemma 2.2.], ends-with-block: false)[
#strong[Part 1 (Modified-energy coercivity and localization).] By AM--GM, $c^2 + 2 a gt.eq 2 sqrt(2 a) thin c$, so $gamma_0 / sqrt(a) = rho frac(sqrt(a) thin c, c^2 + 2 a) lt.eq frac(rho, 2 sqrt(2)) < 1 / 10$. Since $\|v q\|lt.eq H_0\(q\,v\)\/sqrt(a)$, we have $\(1 - gamma_0 / sqrt(a)\)H_0 lt.eq tilde(H)_0 lt.eq\(1 + gamma_0 / sqrt(a)\)H_0$ everywhere. If $H_0\(q_0\,v_0\)gt.eq E_(*)$, then (2.23) holds trivially, so assume $H_0\(q_0\,v_0\)< E_(*)$. Let $Z_t := exp\(beta tilde(H)_0\(q_t^epsilon\,v_t^epsilon\)\)$. By Itô's formula,

$ d H_0 = #scale(x: 180%, y: 180%)[\(] - c v^2 + epsilon / 2 #scale(x: 180%, y: 180%)[\)] d t + sqrt(epsilon) thin v thin d W_t\,#h(2em) d\(v q\)= #scale(x: 120%, y: 120%)[\(] v^2 - c v q - a q^2 #scale(x: 120%, y: 120%)[\)] d t + sqrt(epsilon) thin q thin d W_t . $

Using $1 / 2 beta epsilon = c\(1 - rho\)$, the generator $cal(L)_0$ satisfies $frac(cal(L)_0 Z, beta Z) = Q_rho\(v\,q\)+ epsilon / 2$, where

#num-eq("2.25")[
$ Q_rho\(v\,q\):= - c rho\(1 - delta_0\)v^2 + delta_0 c^2 rho\(1 - 2 rho\)v q - delta_0 c rho #scale(x: 120%, y: 120%)[\(] a - delta_0 c^2 rho\(1 - rho\)#scale(x: 120%, y: 120%)[\)] q^2 . $
]

Set $A := c rho\(1 - delta_0\)> 0$, $B := delta_0 c^2 rho\(1 - 2 rho\)$, and $C := delta_0 c rho\(a - delta_0 c^2 rho\(1 - rho\)\)$. By Young's inequality, $\|B v q\|lt.eq 1 / 2 A v^2 + frac(B^2, 2 A) q^2$, so $- Q_rho\(v\,q\)gt.eq 1 / 2 A v^2 + frac(2 A C - B^2, 2 A) q^2$. Writing $x := c^2\/a > 0$ gives $delta_0 = frac(1, x + 2)$, $1 - delta_0 = frac(x + 1, x + 2)$, and $2\(1 - delta_0\)- delta_0 x = 1$. Since $rho in\(0\,1 / 4\)$ implies $\(1 - 2 rho\)^2 < 1$ and $rho\(1 - rho\)< 3 / 16$,

$ 2 A C - B^2 = a delta_0 c^2 rho^2 #scale(x: 180%, y: 180%)[\[] 2\(1 - delta_0\)#scale(x: 120%, y: 120%)[\(] 1 - delta_0 x rho\(1 - rho\)#scale(x: 120%, y: 120%)[\)] - delta_0 x\(1 - 2 rho\)^2 #scale(x: 180%, y: 180%)[\]] > a delta_0 c^2 rho^2 [1 - 3 / 8 frac(x\(x + 1\), \(x + 2\)^2)] > 5 / 8 a delta_0 c^2 rho^2 . $

Because $A < c rho$ and $1 - delta_0 > 1 / 2$, we obtain $frac(2 A C - B^2, 2 A) > 5 / 16 a delta_0 c rho$ and $1 / 2 A > 1 / 4 c rho$, hence

#num-eq("2.26")[
$ Q_rho\(v\,q\)lt.eq - 1 / 4 c rho v^2 - 5 / 16 a delta_0 c rho q^2 lt.eq - 2 c_1 rho H_0\(q\,v\)\,#h(2em) c_1 := 1 / 4 c delta_0 = frac(a c, 4\(c^2 + 2 a\)) > 0\, $
]

for all $a\,c > 0$ and $rho in\(0\,1 / 4\)$.

Consequently, wherever $H_0\(q\,v\)gt.eq frac(epsilon, 4 c_1 rho)$, we have $Q_rho\(v\,q\)+ epsilon / 2 lt.eq 0$ and $cal(L)_0 Z lt.eq 0$. Wherever $H_0\(q\,v\)< frac(epsilon, 4 c_1 rho)$, we have $beta tilde(H)_0 lt.eq frac(2 c\(1 - rho\), epsilon)\(1 + gamma_0 / sqrt(a)\)frac(epsilon, 4 c_1 rho) = : C\(rho\)$ (independent of $epsilon$), so $cal(L)_0 Z lt.eq 1 / 2 beta epsilon e^(C\(rho\)) = c\(1 - rho\)e^(C\(rho\)) = : K\(rho\)$. Thus $cal(L)_0 Z lt.eq K\(rho\)$ everywhere. Stopping at $tau := tau_(E_(*))^0 and T$, continuity of $H_0$ keeps $H_0 lt.eq E_(*)$ on $\[0\,tau\]$, so the stopped integrand is bounded and the stochastic integral is a true martingale on the fixed horizon $\[0\,T\]$. The compensated process $Z_(t and tau) - K\(rho\)\(t and tau\)$ is therefore a supermartingale; Dynkin's formula gives $bb(E)_(\(q_0\,v_0\))\[Z_tau\]lt.eq Z_0 + K\(rho\)T$, and Markov's inequality on ${ tau_(E_(*))^0 lt.eq T }$ (where $Z_tau gt.eq e^(beta\(1 - gamma_0\/sqrt(a)\)E_(*))$) yields (2.23).

#strong[Part 2 (Upper tail of $tau_(upright("yield"))$).] Work on the extended linear oscillator coupled pathwise with (2.1) up to first crossing of $\|q\|= 1$. Choose $eta_1 > 0$ small enough that $2 c V_(upright("el"))\(1 + 2 eta_1\)lt.eq S_(upright("yield")) + delta / 4$, and let $tilde(q)\(t\)$ be the free damped linear trajectory from $\(1 + 2 eta_1\,0\)$ decaying exponentially to $\(0\,0\)$. Pick $T_(*) > 0$ large enough that any state in the small ball $B_r := { H_0\(q\,v\)lt.eq r^2 }$ is joined to $\(tilde(q)\(T_(*)\)\,- dot(tilde(q))\(T_(*)\)\)$ by a unit-time cubic Hermite bridge of action $lt.eq delta / 8$. Concatenating that bridge with the time-reversed control $u\(t\)= 2 c v\(t\)$ steers any $x in B_r$ beyond the yield wall to $\(1 + 2 eta_1\,0\)$ in fixed time $T_0 = T_(*) + 1$ with action $I_(T_0)\[u\]lt.eq 2 c V_(upright("el"))\(1 + 2 eta_1\)+ delta / 8 lt.eq S_(upright("yield")) + frac(3 delta, 8)$. By Girsanov's theorem on the symmetric half-ball event ${ sup_(0 lt.eq t lt.eq T_0)\|W_t^u\|lt.eq rho'\/sqrt(epsilon) } inter { integral_0^(T_0) u thin d W_t^u lt.eq 0 }$ (as in Lemma 3.3), for small $epsilon > 0$,

$ inf_(x in B_r) bb(P)_x\(tau_(upright("yield")) lt.eq T_0\)gt.eq exp #h(-0.167em) (- frac(S_(upright("yield")) + delta\/2, epsilon)) . $

Next we establish a uniform deterministic return-or-yield time $T_(upright("cyc")) < oo$ with $inf_(\|q_0\|lt.eq 1\,thin v_0 in bb(R)) bb(P)_(\(q_0\,v_0\))\(tau_(B_r) and tau_(upright("yield")) lt.eq T_(upright("cyc"))\)gt.eq 1 / 2$ for small $epsilon > 0$. Set $t_0 := min\(1\,frac(1, 2 c)\)$ and $V_1 := 4 / t_0 + 2 a t_0 + 4$:

- #emph[Large initial speed ($\|q_0\|lt.eq 1\,\|v_0\|gt.eq V_1$, take $v_0 gt.eq V_1$ by symmetry):] By Duhamel's formula on $\[0\,t_0\]$, $v_t^epsilon = e^(- c t) v_0 - integral_0^t e^(- c\(t - s\)) a q_s^epsilon thin d s + sqrt(epsilon) integral_0^t e^(- c\(t - s\)) thin d W_s$. On ${ sup_(0 lt.eq t lt.eq t_0)\|sqrt(epsilon) integral_0^t e^(- c\(t - s\)) thin d W_s\|lt.eq 1 }$ (probability $gt.eq 3 / 4$ for small $epsilon$), assuming $tau_(upright("yield")) > t_0$ gives $v_t^epsilon gt.eq e^(- 1\/2) V_1 - a t_0 - 1 > 1 / 2 V_1 - a t_0 - 1$ for all $t in\[0\,t_0\]$, whence $q_(t_0)^epsilon - q_0 > t_0\(2 / t_0 + 1\)> 2$, contradicting $\|q_(t_0)^epsilon\|lt.eq 1$. Thus $bb(P)_(\(q_0\,v_0\))\(tau_(upright("yield")) lt.eq t_0\)gt.eq 3 / 4$.
- #emph[Bounded initial speed ($\|q_0\|lt.eq 1\,\|v_0\|lt.eq V_1$):] Because $upright(bold(A))_0 = mat(delim: "(", 0, 1; - a, - c)$ is Hurwitz, the deterministic flow enters $B_(r\/2)$ in a uniform time $T_(upright("rel")) < oo$, giving $bb(P)_(\(q_0\,v_0\))\(tau_(B_r) and tau_(upright("yield")) lt.eq T_(upright("rel"))\)gt.eq 3 / 4$ for small $epsilon$.

Setting $T_(upright("cyc")) := max\(t_0\,T_(upright("rel"))\)$ and iterating $floor.l T_1\(epsilon\)\/\(T_0 + T_(upright("cyc"))\)floor.r$ blocks by the strong Markov property yields

$ bb(P)_0 #scale(x: 120%, y: 120%)[\(] tau_(upright("yield")) > T_1\(epsilon\)#scale(x: 120%, y: 120%)[\)] lt.eq #scale(x: 180%, y: 180%)[\(] 1 - 1 / 2 e^(-\(S_(upright("yield")) + delta\/2\)\/epsilon) #scale(x: 180%, y: 180%)[\)]^(floor.l T_1\(epsilon\)\/\(T_0 + T_(upright("cyc"))\)floor.r) lt.eq exp #scale(x: 120%, y: 120%)[\(] - c_0 thin e^(delta\/\(2 epsilon\)) #scale(x: 120%, y: 120%)[\)] . $
]

#proof-block(label-text: [Proof of Theorem 1.], ends-with-block: false)[
#strong[Part 1 (Pointwise reduction).] Since $q_(upright("coll")) > q_y$, $tau_(upright("coll")) gt.eq tau_(upright("yield"))$ holds identically. On $\[0\,tau_(upright("yield"))\)$, $p_t^epsilon equiv 0$, so at $t = tau_(upright("yield"))$ we have $\|q_(tau_(upright("yield")))^epsilon\|= q_y$ and $H_0\(q_(tau_(upright("yield")))^epsilon\,v_(tau_(upright("yield")))^epsilon\)gt.eq V_(upright("el"))\(q_y\)$, proving $tau_(upright("yield")) gt.eq tau_E$. Now set $sigma_(*) := tau_(upright("yield")) and tau_(upright("basin")) lt.eq tau_(upright("basin"))$. If $tau_(upright("yield")) lt.eq tau_(upright("basin"))$, then $sigma_(*) = tau_(upright("yield")) gt.eq tau_E$.

Otherwise, on ${ tau_(upright("basin")) < tau_(upright("yield")) }$ we have $sigma_(*) = tau_(upright("basin")) < tau_(upright("yield"))$. Because $cal(B)_(upright("runaway"))$ is open, $X_(tau_(upright("basin")))^epsilon$ may lie on the separatrix $partial cal(B)_(upright("runaway"))$, so pick a sequence $t_n arrow.b tau_(upright("basin"))$ with $tau_(upright("basin")) < t_n < tau_(upright("yield"))$ and $X_(t_n)^epsilon in cal(B)_(upright("runaway"))$. For each $n$, $t_n < tau_(upright("yield"))$ implies $p_(t_n)^epsilon = 0$\; along the unforced ($u equiv 0$) deterministic trajectory started at $\(q_(t_n)^epsilon\,v_(t_n)^epsilon\,0\)in cal(B)_(upright("runaway"))$, there exists $T_n^(*) > 0$ with $\|q\(T_n^(*)\)\|= q_(upright("coll"))$. Since $frac(d, d t)\(H + D_p\)= - c v^2 lt.eq 0$ and $D_p\(0\)= 0$, the terminal minimization of Proposition 1 yields

#num-eq("2.31")[
$ H_0\(q_(t_n)^epsilon\,v_(t_n)^epsilon\)= H\(q_(t_n)^epsilon\,v_(t_n)^epsilon\,0\)gt.eq H\(X\(T_n^(*)\)\)+ D_p\(T_n^(*)\)gt.eq V_(upright("cons"))\(q_(upright("coll"))\)> V_(upright("el"))\(q_y\). $
]

Passing to $n arrow.r oo$ by path continuity of $t mapsto H_0\(q_t^epsilon\,v_t^epsilon\)$ gives $H_0\(q_(tau_(upright("basin")))^epsilon\,v_(tau_(upright("basin")))^epsilon\)gt.eq V_(upright("cons"))\(q_(upright("coll"))\)> V_(upright("el"))\(q_y\)$, establishing both $tau_(upright("cons")) lt.eq tau_(upright("basin")) < tau_(upright("yield"))$ (proving (2.28)) and $sigma_(*) = tau_(upright("basin")) gt.eq tau_E$ on ${ tau_(upright("basin")) < tau_(upright("yield")) }$ (completing (2.27)).

#strong[Part 2 (Kinetic lower bounds).] Pass to the dimensionless units $m = k = q_y = 1$ of Lemma 2.1, which preserve $S_(upright("yield"))\/epsilon$ and $S_(upright("cons"))\/epsilon$ identically while rescaling every stopping time by the fixed factor $sqrt(m\/k)$. On ${ t lt.eq tau_(upright("yield")) }$, $\(q_t^epsilon\,v_t^epsilon\)$ coincides pathwise with the linear-elastic oscillator of Lemma 2.2, so $tau_E\(epsilon\)= tau_(V_(upright("el"))\(1\))^0$. Fix any $delta in\(0\,S_(upright("yield"))\)$, choose $rho in\(0\,1 / 4\)$ so $\(1 - rho\)\(1 - gamma_0 / sqrt(a)\)S_(upright("yield")) > S_(upright("yield")) - delta / 2$, and set $T\(epsilon\):= exp\(\(S_(upright("yield")) - delta\)\/epsilon\)$. By (2.23) with $\(q_0\,v_0\)=\(0\,0\)$ and $E_(*) = V_(upright("el"))\(1\)$,

$ bb(P)_0 #scale(x: 120%, y: 120%)[\(] tau_E\(epsilon\)lt.eq T\(epsilon\)#scale(x: 120%, y: 120%)[\)] lt.eq #scale(x: 120%, y: 120%)[\(] 1 + K\(rho\)T\(epsilon\)#scale(x: 120%, y: 120%)[\)] exp #h(-0.167em) (- frac(S_(upright("yield")) - delta\/2, epsilon)) arrow.r 0 #h(2em)\(epsilon arrow.b 0\). $

By Markov's inequality, $bb(E)_0\[tau_E\(epsilon\)\]gt.eq T\(epsilon\)thin bb(P)_0\(tau_E\(epsilon\)> T\(epsilon\)\)gt.eq 1 / 2 T\(epsilon\)$ for small $epsilon$, whence $liminf_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_E\(epsilon\)\]gt.eq S_(upright("yield")) - delta$. Letting $delta arrow.b 0$ and applying (2.27) proves (2.29).

#strong[Part 3 (Exponential suppression of pre-yield basin entry).] Fix any $delta > 0$ and set $T_1\(epsilon\):= exp\(\(S_(upright("yield")) + delta\)\/epsilon\)$. Define the linear-elastic conservative-level hitting time $tau_(upright("cons"))^0\(epsilon\):= inf { t gt.eq 0 : H_0\(q_t^epsilon\,v_t^epsilon\)gt.eq V_(upright("cons"))\(q_(upright("coll"))\)}$ on the linear-elastic oscillator of Lemma 2.2 (coupled pathwise to (2.1) on $\[0\,tau_(upright("yield"))\]$). By (2.28) and pathwise linearity on $\[0\,tau_(upright("yield"))\]$,

$ bb(P)_0 #scale(x: 120%, y: 120%)[\(] tau_(upright("basin"))\(epsilon\)< tau_(upright("yield"))\(epsilon\)#scale(x: 120%, y: 120%)[\)] lt.eq bb(P)_0 #scale(x: 120%, y: 120%)[\(] tau_(upright("cons"))^0\(epsilon\)lt.eq T_1\(epsilon\)#scale(x: 120%, y: 120%)[\)] + bb(P)_0 #scale(x: 120%, y: 120%)[\(] tau_(upright("yield"))\(epsilon\)> T_1\(epsilon\)#scale(x: 120%, y: 120%)[\)] . $

For any $rho in\(0\,1 / 4\)$, Lemma 2.2(1) with $E_(*) = V_(upright("cons"))\(q_(upright("coll"))\)$ gives

$ bb(P)_0 #scale(x: 120%, y: 120%)[\(] tau_(upright("cons"))^0\(epsilon\)lt.eq T_1\(epsilon\)#scale(x: 120%, y: 120%)[\)] lt.eq #scale(x: 120%, y: 120%)[\(] 1 + K\(rho\)e^(\(S_(upright("yield")) + delta\)\/epsilon) #scale(x: 120%, y: 120%)[\)] exp #h(-0.167em) (- frac(\(1 - rho\)\(1 - gamma_0\/sqrt(a)\)S_(upright("cons")), epsilon))\, $

while Lemma 2.2(2) bounds $bb(P)_0\(tau_(upright("yield"))\(epsilon\)> T_1\(epsilon\)\)lt.eq exp\(- c_0 e^(delta\/\(2 epsilon\))\)$, which is double-exponentially small. Taking $limsup_(epsilon arrow.b 0) epsilon log\(dot.op\)$ gives at most $-\(1 - rho\)\(1 - gamma_0\/sqrt(a)\)S_(upright("cons")) + S_(upright("yield")) + delta$\; sending $rho arrow.b 0$ and then $delta arrow.b 0$ proves (2.30).
]

== A.4 Structural Estimates for Kinetic Collapse (Lemmas 3.1, 3.2, and 3.3)
We work in the dimensionless units $m = k = q_y = 1$ of Lemma 2.1, with $a = 1 - theta > 0$, $b = theta - alpha > 0$, $S_(upright("yield")) = c a$, $p_(upright("coll")) = a\/b$, $q_(upright("coll")) =\(a + b\)\/b$, and $g\(q\,p\)= a\(q - q_(upright("eq"))\(p\)\)$.

#emph[Damping-regime note on unrestricted vs.~constrained reverse-wall exit costs (Section 2.2).] Each $B_plus.minus\(p\)$ in (2.15) is the Freidlin--Wentzell quasipotential of the #emph[unrestricted] linear oscillator centered at $q_(upright("eq"))\(p\)$ to reach ${ q = p plus.minus 1 }$. For the reverse wall $q = p - 1$ when $p > 0$, an optimal unrestricted path can strike the nearer forward wall $q = p + 1$ first (for instance at weak damping or for $p$ near $p_(upright("coll"))$), whereas for $c gt.eq 2 sqrt(a)$ the time-reversed overdamped descent from rest on the reverse wall approaches $q_(upright("eq"))\(p\)$ monotonically without hitting the forward wall and realizes $B_(-)\(p\)$ as the constrained infimum. Thus $B_(-)\(p\)$ is a valid (and sometimes strict) lower bound on constrained reverse-wall exit; Lemma 3.1 below controls reverse yield directly through the energy threshold $V_(-)\(p_0\)$.

For $\(q\,v\,p\)in cal(A)$, write $z := q - q_(upright("eq"))\(p\)= q - frac(a + b, a) p$, and define the instantaneous elastic energy, cross-coupled Lyapunov functional, and supercritical saddle correction

#num-eq("3.3")[
$ E_(upright("el"))\(q\,v\,p\):= 1 / 2 v^2 + 1 / 2 a z^2\,#h(2em) tilde(E)\(q\,v\,p\):= E_(upright("el"))\(q\,v\,p\)+ gamma_0 v z\,#h(2em) Psi_gamma\(p\):= frac(b\(a + b\), 2 a)\(p - p_(upright("coll"))\)_(+)^2\, $
]

with $hat(E)\(q\,v\,p\):= tilde(E)\(q\,v\,p\)- Psi_gamma\(p\)$, where $delta_0 = frac(a, c^2 + 2 a)$, $gamma_0 = delta_0 c rho$, $rho in\(0\,1 / 4\)$, and $beta = frac(2 c\(1 - rho\), epsilon)$ match Lemma 2.2 (Appendix A.3).

#statement-block[Lemma 3.1 (Hypoelliptic Modified-Energy Exponential Supermartingale with Forward Plastic Drift).][
#emph[Fix $gamma gt.eq 0$, $p_(upright("init")) in\[0\,p_(upright("coll")) + gamma\)$, and any initial state $x =\(q_0\,v_0\,p_(upright("init"))\)in cal(A)$ with $\|q_0\|< q_(upright("coll")) + gamma$. Define the first reverse-yield time $tau_(upright("rev")) := inf { t gt.eq 0 : q_t^epsilon - p_t^epsilon = - 1 }$ and $tau_(upright("coll")\,gamma) := inf { t gt.eq 0 :\|q_t^epsilon\|gt.eq q_(upright("coll")) + gamma }$. Then on ${ t < tau_(upright("rev")) and tau_(upright("coll")\,gamma) }$, the process $Z_t := exp #scale(x: 120%, y: 120%)[\(] beta hat(E)\(q_t^epsilon\,v_t^epsilon\,p_t^epsilon\)#scale(x: 120%, y: 120%)[\)]$ satisfies]

#num-eq("3.4")[
$ d Z_t lt.eq K\(rho\)thin d t + beta sqrt(epsilon) thin\(v_t^epsilon + gamma_0 z_t^epsilon\)Z_t thin d W_t\, $
]

#emph[where $K\(rho\)= c\(1 - rho\)e^(C\(rho\)) < oo$ is the exact $epsilon$- and $p_(upright("init"))$-independent constant of Lemma 2.2. Consequently, for every $E_(*) > 0$ and deterministic $T > 0$, letting $tau_(E_(*)) := inf { t gt.eq 0 : E_(upright("el"))\(X_t^epsilon\)gt.eq E_(*) }$ and $epsilon.alt_gamma := frac(b\(a + b\), 2 a) gamma^2$,]

#num-eq("3.5")[
$ bb(P)_x #scale(x: 120%, y: 120%)[\(] tau_(E_(*)) lt.eq T and tau_(upright("rev")) and tau_(upright("coll")\,gamma) #scale(x: 120%, y: 120%)[\)] lt.eq #scale(x: 180%, y: 180%)[\[] e^(beta\(1 + gamma_0\/sqrt(a)\)E_(upright("el"))\(x\)) + K\(rho\)thin T #scale(x: 180%, y: 180%)[\]] exp #h(-0.167em) #scale(x: 180%, y: 180%)[\(] - beta #scale(x: 120%, y: 120%)[\(]\(1 - gamma_0 / sqrt(a)\)E_(*) - epsilon.alt_gamma #scale(x: 120%, y: 120%)[\)] #scale(x: 180%, y: 180%)[\)] . $
]
]

To make the controlled-path construction uniform in $p$, fix an arbitrary tolerance $eta > 0$ and choose the geometric parameters $\(p_0\,delta_(*)\,gamma\,delta'\,r\)$ strictly in the following order:

+ #strong[Core radius $p_0$:] Choose $p_0 in #scale(x: 120%, y: 120%)[\(] 0\,min #scale(x: 120%, y: 120%)[\(] 1 / 2 p_(upright("coll"))\,frac(min\(c^2\,a\), 12 a)\,frac(eta, 6 c b) #scale(x: 120%, y: 120%)[\)] #scale(x: 120%, y: 120%)[\)]$ with $3 c a p_0 lt.eq eta / 8$, and set

  #num-eq("3.6")[
$ kappa := 1 / 2 c b p_0 > 0\, $
]

  so $kappa lt.eq eta / 12$ and $kappa / 8 lt.eq eta / 96$.

+ #strong[Saddle buffer $delta_(*)$, overshoot $gamma$, and equilibrium neighborhood $cal(N)_r$:] Define

  #num-eq("3.7")[
$ cal(N)_r := #scale(x: 120%, y: 120%)[{]\(q\,v\,p\)in cal(A) :\|q\|< q_(upright("coll")) + gamma\,thick\|p\|< p_(upright("coll")) + gamma\,thick E_(upright("el"))\(q\,v\,p\)lt.eq r^2 #scale(x: 120%, y: 120%)[}] . $
]

  Choose $delta_(*) in\(0\,1 / 4 p_(upright("coll"))\)$, $gamma in\(0\,1 / 4 delta_(*)\)$, and $r > 0$ small enough that:

  - $sqrt(2\/a) thin r < b / a gamma$ (so $\|q\|< q_(upright("coll")) + gamma$ and $E_(upright("el"))\(q\,v\,p\)lt.eq r^2$ automatically force $\|p\|< p_(upright("coll")) + gamma$);
  - $2 c epsilon.alt_gamma = c frac(b\(a + b\), a) gamma^2 lt.eq kappa / 4$\;
  - $\(1 + gamma_0 / sqrt(a)\)2 c r^2 lt.eq kappa / 4$ (for $rho$ chosen in the proof of Theorem 2);
  - for every $x =\(q_0\,v_0\,p\)in cal(N)_r$ with $\|p\|lt.eq p_(upright("coll")) - delta_(*)$, the unit-time cubic Hermite bridge on $\[0\,1\]$ from $\(q_0\,v_0\,p\)$ to $\(q_(upright("eq"))\(p\)\,0\,p\)$ stays inside $\|q - p\|< 1$ with action $lt.eq kappa / 8$\;
  - for every $x =\(q_0\,v_0\,p\)in cal(N)_r$ with $p in\[p_(upright("coll")) - delta_(*)\,p_(upright("coll")) + gamma\)$, the cubic Hermite push on $\[0\,2\]$ to $\(q_(upright("coll")) + 2 gamma\,0\)$ obeys $q - p > 0 > - 1$ with action $lt.eq 1 / 4 S_(upright("yield")) lt.eq S_(upright("yield")) - 2 kappa$.

+ #strong[Outer sub-step $delta'$:] Choose $delta' > 0$ obeying the uniform cap

  #num-eq("3.8")[
$ delta' lt.eq min #h(-0.167em) (p_0 / 4 \, thick frac(b, 4 a) thin p_0 \, thick 1 / 2 delta_(*) \, thick frac(min\(c^2\,a\), 2 a) (b / a delta_(*))^2) . $
]

  The bound $delta' lt.eq 1 / 2 delta_(*)$ guarantees that for every $p in\[p_0\,p_(upright("coll")) - delta_(*)\]$, the target $p' = p + delta' lt.eq p_(upright("coll")) - 1 / 2 delta_(*)$ remains strictly below the collapse saddle.

#statement-block[Lemma 3.2 (Two-Scale $\(p_0\,delta'\)$ Three-Phase Controlled Path and Last-Cell Saddle Push).][
#emph[With $\(p_0\,delta_(*)\,gamma\,delta'\,r\)$ chosen as above:]

+ #emph[\(Runaway inclusion and plastic strip invariance)] #emph[For every $gamma > 0$, $tau_(upright("coll"))\(epsilon\)or tau_(upright("basin"))\(epsilon\)lt.eq tau_(upright("coll")\,gamma)\(epsilon\)$ almost surely from virgin rest $\(0\,0\,0\)$. Moreover, from any initial state $x =\(q_0\,v_0\,p_(upright("init"))\)in cal(A)$ with $\|p_(upright("init"))\|< p_(upright("coll")) + gamma$, we have $\|p_t^epsilon\|< p_(upright("coll")) + gamma$ for all $t < tau_(upright("coll")\,gamma)\(epsilon\)$ almost surely.]

+ #emph[\(Outer three-phase path)] #emph[There exists a deterministic duration $T_0 gt.eq 2$ (independent of $p$) such that for every $p in\[p_0\,p_(upright("coll")) - delta_(*)\]$, there is a control $u_p in L^2\(0\,T_0\)$ steering $\(q_(upright("eq"))\(p\)\,0\,p\)$ into ${ E_(upright("el"))\(q\,v\,p'\)lt.eq r^2\/16\,thick p' = p + delta' }$ while keeping $q^u\(t\)- p^u\(t\)> - 1$ strictly on $\[0\,T_0\]$ and obeying]

  #num-eq("3.9")[
$ I_(T_0)\[u_p\]lt.eq B_(+)\(p\)+ 2 c integral_p^(p + delta') F_(+)\(s\)thin d s + kappa / 8 lt.eq S_(upright("yield")) - 15 / 8 kappa . $
]

+ #emph[\(Core-exit three-phase path)] #emph[There exists a deterministic duration $T_(upright("core")) < oo$ (independent of $p$) such that for every $p in\[0\,p_0\]$, there is a control $u_p^(upright("core")) in L^2\(0\,T_(upright("core"))\)$ steering $\(q_(upright("eq"))\(p\)\,0\,p\)$ into ${ E_(upright("el"))\(q\,v\,p'\)lt.eq r^2\/16\,thick p' = 3 / 2 p_0 }$ with $q^u\(t\)- p^u\(t\)> - 1$ throughout and action]

  #num-eq("3.10")[
$ I_(T_(upright("core")))\[u_p^(upright("core"))\]lt.eq S_(upright("yield")) + eta / 6 . $
]

+ #emph[\(Last-cell saddle push)] #emph[For every $x =\(q_0\,v_0\,p\)in cal(N)_r$ with $p in\[p_(upright("coll")) - delta_(*)\,p_(upright("coll")) + gamma\)$, the cubic Hermite control $u_(upright("last")) in L^2\(0\,2\)$ steering $\(q_0\,v_0\)$ to $\(q_(upright("coll")) + 2 gamma\,0\)$ satisfies $q^u\(2\)= q_(upright("coll")) + 2 gamma > q_(upright("coll")) + gamma$, keeps $q^u\(t\)- p^u\(t\)> 0 > - 1$ strictly on $\[0\,2\]$, and obeys $I_2\[u_(upright("last"))\]lt.eq 1 / 4 S_(upright("yield")) lt.eq S_(upright("yield")) - 2 kappa$.]
]

The proof of Lemma 3.2 below is purely analytic; Figure 3 (Section 3.2) illustrates the three-phase geometry and Online Resource 1 (Section S3, Table S6) records five illustrative theorem-admissible parameter tuples and RK4 consistency checks.

#statement-block[Lemma 3.3 (Signed Cameron--Martin Tube Bounds and Uniform Foster--Lyapunov Return).][
#emph[Fix common deterministic trial durations $T_(upright("step")) := 1 + T_0 gt.eq 3$ and $T_(upright("launch")) := 1 + T_(upright("core")) gt.eq 2$ (with $T_0\,T_(upright("core"))$ from Lemma 3.2). Partition $cal(N)_r$ into the core $cal(N)_r^(upright("core")) := { x in cal(N)_r :\|p\|< p_0 }$ and outer shell $cal(N)_r^(upright("out")) := { x in cal(N)_r :\|p\|gt.eq p_0 }$. Define the return-or-collapse stopping time $sigma_(cal(N)_r) := inf { t gt.eq 0 : X_t^epsilon in cal(N)_r upright(" or ")\|q_t^epsilon\|gt.eq q_(upright("coll")) + gamma }$, its expectation $h\(y\):= bb(E)_y\[sigma_(cal(N)_r)\]$, and the Lyapunov energy $H_(upright("lyap"))\(q\,v\,p\):= 1 / 2 v^2 + 1 / 2\(a + b\)\(q - p\)^2$. Then for all sufficiently small $epsilon > 0$:]

+ #emph[\(Signed outer step probability)] #emph[For every $x =\(q_0\,v_0\,p\)in cal(N)_r^(upright("out"))$,]

  #num-eq("3.15")[
$ bb(P)_x #scale(x: 180%, y: 180%)[\(] #scale(x: 120%, y: 120%)[\(] X_(T_(upright("step")))^epsilon in cal(N)_r upright(" and ") "sgn"\(p\)thin p_(T_(upright("step")))^epsilon gt.eq\|p\|+ 1 / 2 delta' #scale(x: 120%, y: 120%)[\)] upright(" or ") tau_(upright("coll")\,gamma) lt.eq T_(upright("step")) #scale(x: 180%, y: 180%)[\)] gt.eq exp #h(-0.167em) (- frac(S_(upright("yield")) - 4 / 3 kappa, epsilon)) = : q_(upright("fwd"))\(epsilon\). $
]

+ #emph[\(Core exit probability)] #emph[For every $x in cal(N)_r^(upright("core"))$,]

  #num-eq("3.16")[
$ bb(P)_x #scale(x: 120%, y: 120%)[\(] X_(T_(upright("launch")))^epsilon in cal(N)_r^(upright("out")) upright(" or ") tau_(upright("coll")\,gamma) lt.eq T_(upright("launch")) #scale(x: 120%, y: 120%)[\)] gt.eq exp #h(-0.167em) (- frac(S_(upright("yield")) + eta / 3, epsilon)) = : q_(upright("core"))\(epsilon\). $
]

+ #emph[\(Uniform Foster--Lyapunov return and energy moment bound)] #emph[There exist constants $C_4\,C_(upright("lyap"))\,C_(upright("ret"))\,C_(upright("trial")) < oo$ independent of $epsilon in\(0\,epsilon_0\]$ such that]

  #num-eq("3.17")[
$ h\(y\)= bb(E)_y\[sigma_(cal(N)_r)\]lt.eq C_4 #scale(x: 120%, y: 120%)[\(] 1 + H_(upright("lyap"))\(y\)#scale(x: 120%, y: 120%)[\)] #h(2em) forall y in cal(A) upright(" with ")\|q\|< q_(upright("coll")) + gamma\, $
]

  #num-eq("3.18")[
$ sup_(x in cal(N)_r) thick sup_(t gt.eq 0) bb(E)_x #scale(x: 120%, y: 120%)[\[] H_(upright("lyap"))\(X_t^epsilon\)upright(bold(1))_({ t < tau_(upright("coll")\,gamma) }) #scale(x: 120%, y: 120%)[\]] lt.eq C_(upright("lyap"))\,#h(2em) sup_(x in cal(N)_r) thick sup_(t gt.eq 0) bb(E)_x #scale(x: 120%, y: 120%)[\[] h\(X_t^epsilon\)upright(bold(1))_({ t < tau_(upright("coll")\,gamma) }) #scale(x: 120%, y: 120%)[\]] lt.eq C_(upright("ret"))\, $
]

  #emph[and setting $C_(upright("trial")) := T_(upright("step")) + C_(upright("ret"))$, $sup_(x in cal(N)_r) bb(E)_x #scale(x: 120%, y: 120%)[\[] T_(upright("step")) + h\(X_(T_(upright("step")))^epsilon\)upright(bold(1))_({ T_(upright("step")) < tau_(upright("coll")\,gamma) }) #scale(x: 120%, y: 120%)[\]] lt.eq C_(upright("trial"))$ (where by the Markov property $bb(E)_x\[h\(X_t^epsilon\)upright(bold(1))_({ t < tau_(upright("coll")\,gamma) })\]= bb(E)_x\[\(sigma_(cal(N)_r) compose theta_t\)upright(bold(1))_({ t < tau_(upright("coll")\,gamma) })\]$).]
]

#proof-block(label-text: [Proof of Lemma 3.1.], ends-with-block: false)[
On ${ t < tau_(upright("rev")) and tau_(upright("coll")\,gamma) }$, the reverse yield boundary $q_t^epsilon - p_t^epsilon = - 1$ has not been hit, so by (2.4) plastic slip occurs solely on the positive branch with $d p_t^epsilon = v_t^epsilon upright(bold(1))_({ q_t^epsilon - p_t^epsilon = + 1\,thin v_t^epsilon > 0 }) thin d t gt.eq 0$. Moreover, $p_t^epsilon$ increases only when $q_t^epsilon = p_t^epsilon + 1 < q_(upright("coll")) + gamma$, so $p_t^epsilon in\[p_(upright("init"))\,p_(upright("coll")) + gamma\)$ strictly and $0 lt.eq Psi_gamma\(p_t^epsilon\)lt.eq epsilon.alt_gamma$.

Since $g\(q\,p\)= a z$ holds identically on both elastic and plastic branches and $d z_t^epsilon = v_t^epsilon thin d t - frac(a + b, a) thin d p_t^epsilon$ with $p^epsilon$ of finite variation, Itô's formula yields

$ d E_(upright("el")) & = #scale(x: 180%, y: 180%)[\(] - c\(v_t^epsilon\)^2 + epsilon / 2 #scale(x: 180%, y: 180%)[\)] d t + sqrt(epsilon) thin v_t^epsilon thin d W_t -\(a + b\)z_t^epsilon thin d p_t^epsilon\,\
d\(v_t^epsilon z_t^epsilon\) & = #scale(x: 120%, y: 120%)[\(]\(v_t^epsilon\)^2 - c v_t^epsilon z_t^epsilon - a\(z_t^epsilon\)^2 #scale(x: 120%, y: 120%)[\)] d t + sqrt(epsilon) thin z_t^epsilon thin d W_t - frac(a + b, a) thin v_t^epsilon thin d p_t^epsilon\,\
d Psi_gamma\(p_t^epsilon\) & = frac(b\(a + b\), a)\(p_t^epsilon - p_(upright("coll"))\)_(+) thin d p_t^epsilon . $

On the support ${ q_t^epsilon - p_t^epsilon = + 1\,thin v_t^epsilon > 0 }$ of $d p_t^epsilon$, we have $z_t^epsilon =\(p_t^epsilon + 1\)- frac(a + b, a) p_t^epsilon = b / a\(p_(upright("coll")) - p_t^epsilon\)$. Summing all plastic-slip contributions to $d hat(E)_t = d E_(upright("el")) + gamma_0 d\(v z\)- d Psi_gamma\(p\)$ therefore gives

$  & -\(a + b\)#h(-0.167em) [b / a \( p_(upright("coll")) - p_t^epsilon \) + b / a \( p_t^epsilon - p_(upright("coll")) \)_(+)] d p_t^epsilon - gamma_0 frac(a + b, a) thin v_t^epsilon thin d p_t^epsilon\
 & #h(2em) = - frac(b\(a + b\), a)\(p_(upright("coll")) - p_t^epsilon\)_(+) thin d p_t^epsilon - gamma_0 frac(a + b, a) thin\(v_t^epsilon\)^2 upright(bold(1))_({ q - p = 1\,thin v > 0 }) thin d t lt.eq 0 $

pointwise identically.

Because $Psi_gamma$ does not depend on $\(q\,v\)$, the quadratic variation of $hat(E)_t$ equals $epsilon\(v_t^epsilon + gamma_0 z_t^epsilon\)^2 thin d t$. Dropping the non-positive plastic drift and applying (2.26) from Lemma 2.2 gives

$ frac(d Z_t^(upright("drift")), beta Z_t thin d t) lt.eq Q_rho\(v_t^epsilon\,z_t^epsilon\)+ epsilon / 2 lt.eq - 2 c_1 rho E_(upright("el"))\(X_t^epsilon\)+ epsilon / 2 . $

Where $E_(upright("el")) gt.eq frac(epsilon, 4 c_1 rho)$, the drift of $Z_t$ is non-positive; where $E_(upright("el")) < frac(epsilon, 4 c_1 rho)$, $Psi_gamma gt.eq 0$ gives $beta hat(E) lt.eq beta tilde(E) lt.eq C\(rho\)$ and hence drift $lt.eq 1 / 2 beta epsilon e^(C\(rho\)) = K\(rho\)$, proving (3.4).

If $E_(upright("el"))\(x\)gt.eq E_(*)$, then $\(1 + gamma_0\/sqrt(a)\)E_(upright("el"))\(x\)gt.eq\(1 - gamma_0\/sqrt(a)\)E_(*) - epsilon.alt_gamma$ and (3.5) is trivial. For $E_(upright("el"))\(x\)< E_(*)$, stop at $tau := tau_(E_(*)) and tau_(upright("rev")) and tau_(upright("coll")\,gamma) and T$. On $\[0\,tau\]$, continuity keeps $E_(upright("el"))\(X_t^epsilon\)lt.eq E_(*)$, so $Z_t$ and $\(v_t^epsilon + gamma_0 z_t^epsilon\)Z_t$ are bounded, the stochastic integral is a true martingale on $\[0\,T\]$, and $Z_(t and tau) - K\(rho\)\(t and tau\)$ is a supermartingale. Dynkin's formula, $Z_0 lt.eq e^(beta\(1 + gamma_0\/sqrt(a)\)E_(upright("el"))\(x\))$, and Markov's inequality on ${ tau_(E_(*)) lt.eq T and tau_(upright("rev")) and tau_(upright("coll")\,gamma) }$ (where $hat(E)\(X_tau^epsilon\)gt.eq\(1 - gamma_0\/sqrt(a)\)E_(*) - epsilon.alt_gamma$) yield (3.5).
]

#proof-block(label-text: [Proof of Lemma 3.2.], ends-with-block: false)[
#strong[Part 1 (Plastic strip invariance and runaway inclusion).] By (2.4), $p_t^epsilon$ increases only when $q_t^epsilon = p_t^epsilon + 1$ and decreases only when $q_t^epsilon = p_t^epsilon - 1$. On ${ t < tau_(upright("coll")\,gamma) }$ (where $\|q_s^epsilon\|< q_(upright("coll")) + gamma = p_(upright("coll")) + gamma + 1$ for $s in\[0\,t\]$), whenever $\|p_(upright("init"))\|< p_(upright("coll")) + gamma$ we have $\|p_t^epsilon\|lt.eq max #scale(x: 120%, y: 120%)[\(]\|p_(upright("init"))\|\,thin sup_(0 lt.eq s lt.eq t)\(\|q_s^epsilon\|- 1\)_(+) #scale(x: 120%, y: 120%)[\)] < p_(upright("coll")) + gamma$ strictly.

Next, at $t = tau_(upright("coll")\,gamma)\(epsilon\)$ started from $\(0\,0\,0\)$, take $q_t^epsilon = +\(q_(upright("coll")) + gamma\)$ by symmetry. Because $q^epsilon in C^1\(\[0\,oo\)\)$ a.s. and $q_s^epsilon < q_(upright("coll")) + gamma$ for $s < t$, we have $v_t^epsilon = dot(q)_t^epsilon gt.eq 0$, $p_t^epsilon lt.eq q_(upright("coll")) + gamma - 1 = p_(upright("coll")) + gamma$ by the support property, and $\|q_t^epsilon - p_t^epsilon\|lt.eq 1 arrow.r.double.long p_t^epsilon gt.eq p_(upright("coll")) + gamma$\; thus $p_t^epsilon = p_(upright("coll")) + gamma$, $q_t^epsilon - p_t^epsilon = + 1$, and $v_t^epsilon gt.eq 0$ a.s. Along the unforced ($u equiv 0$) deterministic trajectory started from $\(q_(upright("coll")) + gamma\,v_(*)\,p_(upright("coll")) + gamma\)$ with $v_(*) gt.eq 0$, as long as $q\(s\)- p\(s\)> - 1$, $p\(s\)gt.eq p_(upright("coll")) + gamma$ and $q\(s\)- p\(s\)lt.eq 1$ imply

$ g\(q\(s\)\,p\(s\)\)= a\(q\(s\)- p\(s\)\)- b p\(s\)lt.eq a - b\(p_(upright("coll")) + gamma\)= - b gamma < 0 . $

Hence $dot.double(q) + c dot(q) = - g\(q\,p\)gt.eq b gamma > 0$, so $v\(s\)gt.eq v_(*) e^(- c s) + frac(b gamma, c)\(1 - e^(- c s)\)> 0$ for all $s > 0$. Thus $q\(s\)$ increases strictly, $q\(s\)- p\(s\)equiv + 1 > - 1$ for all $s gt.eq 0$, and $q\(s\)arrow.r + oo$, proving $X_(tau_(upright("coll")\,gamma))^epsilon in cal(B)_(upright("runaway"))$ and hence $tau_(upright("coll")) or tau_(upright("basin")) lt.eq tau_(upright("coll")\,gamma)$.

#strong[Parts 2 and 3 (Outer and core three-phase paths).] Treat the outer case ($p in\[p_0\,p_(upright("coll")) - delta_(*)\]$, $Delta p = delta'$) and core case ($p in\[0\,p_0\]$, $Delta p = 3 / 2 p_0 - p in\[1 / 2 p_0\,3 / 2 p_0\]$) in parallel.

#emph[Phase 2 (Monotone forward plastic slide).] Construct this phase backward from $\(p + Delta p + 1\,0\,p + Delta p\)$ under $u = 2 c v$. Setting $y\(tilde(t)\):=\(p + Delta p + 1\)- q\(tau_2 - tilde(t)\)gt.eq 0$, time reversal converts $dot.double(q) - c dot(q) + F_(+)\(q - 1\)= 0$ into

$ dot.double(y) + c dot(y) = F_(+)\(p + Delta p - y\)= a - b\(p + Delta p - y\)> 0\,#h(2em) y\(0\)= dot(y)\(0\)= 0 . $

We verify a uniform positive lower bound on $F_(+)$ separately on each interval: on the outer interval, $delta' lt.eq 1 / 2 delta_(*)$ in (3.8) gives $p + delta' lt.eq p_(upright("coll")) - 1 / 2 delta_(*) < p_(upright("coll"))$, so $F_(+)\(s\)gt.eq F_(+)\(p_(upright("coll")) - 1 / 2 delta_(*)\)= 1 / 2 b delta_(*) > 0$ for all $s in\[p\,p + delta'\]$\; on the core interval, $p_0 < 1 / 2 p_(upright("coll"))$ gives $p + Delta p = 3 / 2 p_0 < 3 / 4 p_(upright("coll"))$, so $F_(+)\(s\)gt.eq F_(+)\(3 / 4 p_(upright("coll"))\)= 1 / 4 a > 0$ for all $s in\[p\,3 / 2 p_0\]$.

In both cases $dot(y)\(tilde(t)\)> 0$ for all $tilde(t) > 0$, and $y$ hits $Delta p$ at a finite time $tau_2\(p\)lt.eq tau_(2\,max) < oo$ (uniform in $p$) with impact speed $v_1 := dot(y)\(tau_2\(p\)\)> 0$. Multiplying by $dot(y)$ and integrating over $\[0\,tau_2\(p\)\]$ gives

#num-eq("3.11")[
$ 1 / 2 v_1^2 + c integral_0^(tau_2\(p\)) dot(y)^2 thin d tilde(t) = integral_p^(p + Delta p) F_(+)\(s\)thin d s lt.eq a thin Delta p arrow.r.double.long 0 < v_1 < sqrt(2 a thin Delta p) . $
]

In the outer case, $z_0 := Delta q_(+)\(p\)= 1 - b / a p gt.eq b / a delta_(*)$ and (3.8) give $2 a delta' lt.eq min\(c^2\,a\)\(b / a delta_(*)\)^2 lt.eq min\(c^2\,a\)z_0^2$\; in the core case, $z_0 gt.eq 1 / 2$ and $p_0 < frac(min\(c^2\,a\), 12 a)$ give $2 a Delta p lt.eq 3 a p_0 < 1 / 4 min\(c^2\,a\)lt.eq min\(c^2\,a\)z_0^2$. Hence in both cases,

#num-eq("3.12")[
$ 0 < v_1 < min\(c\,sqrt(a)\)thin z_0 . $
]

Reversing time yields a monotone forward plastic slide from $\(p + 1\,v_1\,p\)$ to $\(p + Delta p + 1\,0\,p + Delta p\)$ with $u\(t\)= 2 c v\(t\)$ and $dot(p) = v > 0$.

#emph[Phase 1 (Purely elastic ramp across all damping regimes).] Reversing time in $dot.double(q) - c dot(q) + a\(q - q_(upright("eq"))\(p\)\)= 0$ yields the free damped linear oscillator $dot.double(tilde(z)) + c dot(tilde(z)) + a tilde(z) = 0$ ($tilde(z) = tilde(q) - q_(upright("eq"))\(p\)$) started from $tilde(z)\(0\)= z_0 = Delta q_(+)\(p\)> 0$, $dot(tilde(z))\(0\)= - v_1 < 0$. We verify $\|tilde(z)\(t\)\|< z_0 lt.eq Delta q_(-)\(p\)$ for all $t > 0$:

- #emph[Underdamped ($c < 2 sqrt(a)$):] With $gamma_d := c\/2$ and $omega_d := sqrt(a - c^2\/4)$, $tilde(z)\(t\)= R thin e^(- gamma_d t) cos\(omega_d t - phi.alt\)$ where $R^2 = z_0^2 +\(gamma_d z_0 - v_1\)^2\/omega_d^2 =\(a z_0^2 - c z_0 v_1 + v_1^2\)\/omega_d^2$. At every turning point $t_k > 0$ ($dot(tilde(z))\(t_k\)= 0$), $tan\(omega_d t_k - phi.alt\)= - gamma_d\/omega_d$ gives $\|cos\(omega_d t_k - phi.alt\)\|= omega_d\/sqrt(a)$, so by (3.12),

  #num-eq("3.13")[
$ \|tilde(z)\(t_k\)\|= e^(- gamma_d t_k) sqrt(z_0^2 - c / a z_0 v_1 + 1 / a v_1^2) = e^(- gamma_d t_k) sqrt(z_0^2 - v_1 / a\(c z_0 - v_1\)) < e^(- gamma_d t_k) z_0 < z_0 . $
]

  Since $tilde(z)\(0\)= z_0$ and $dot(tilde(z))\(0\)= - v_1 < 0$, $tilde(z)$ decreases on $\[0\,t_1\]$ to $tilde(z)\(t_1\)in\(- z_0\,z_0\)$ and every subsequent extremum stays strictly inside $\(- z_0\,z_0\)$.

- #emph[Critically damped ($c = 2 sqrt(a)$):] Here $tilde(z)\(t\)=\(z_0 +\(sqrt(a) thin z_0 - v_1\)t\)e^(- sqrt(a) t) > 0$ and $dot(tilde(z))\(t\)=\(- v_1 - sqrt(a)\(sqrt(a) thin z_0 - v_1\)t\)e^(- sqrt(a) t) < 0$ for all $t gt.eq 0$ by (3.12), so $0 < tilde(z)\(t\)< z_0$ for all $t > 0$.

- #emph[Overdamped ($c > 2 sqrt(a)$):] Let $- lambda_1 < - lambda_2 < 0$ be the roots of $r^2 + c r + a = 0$ ($lambda_1 > sqrt(a) > lambda_2 > 0$). By (3.12), $lambda_1 z_0 - v_1 > 0$, so $tilde(z)\(t\)= z_0 e^(- lambda_1 t) + frac(lambda_1 z_0 - v_1, lambda_1 - lambda_2)\(e^(- lambda_2 t) - e^(- lambda_1 t)\)> 0$ for all $t gt.eq 0$. If $v_1 gt.eq lambda_2 z_0$ then $dot(tilde(z))\(t\)< 0$ immediately; if $v_1 < lambda_2 z_0$, setting $dot(tilde(z))\(t\)= 0$ requires $e^(\(lambda_1 - lambda_2\)t) = frac(lambda_1\(lambda_2 z_0 - v_1\), lambda_2\(lambda_1 z_0 - v_1\)) < 1$, impossible for $t > 0$. Hence $0 < tilde(z)\(t\)< z_0$ for all $t > 0$.

Since $p gt.eq 0$ implies $Delta q_(-)\(p\)= 1 + b / a p gt.eq z_0$, we have $- Delta q_(-)\(p\)< tilde(z)\(t\)< Delta q_(+)\(p\)$ for all $t > 0$: Phase 1 stays strictly inside $\|q - p\|< 1$ with zero premature forward or reverse yield. Because $upright(bold(A))_0$ is Hurwitz and $sqrt(z_0^2 + v_1^2) lt.eq sqrt(1 + 2 a)$ uniformly, choose a uniform truncation time $T_1 < oo$ so that the unit-time cubic Hermite bridge on $\[0\,1\]$ from $\(q_(upright("eq"))\(p\)\,0\)$ to $\(q_(upright("eq"))\(p\)+ tilde(z)\(T_1\)\,- dot(tilde(z))\(T_1\)\)$ remains inside $\|q - p\|< 1$ with action $lt.eq kappa / 8$.

#emph[Action accounting.] Along Phase 1 + Phase 2, $u equiv 2 c v$ and $dot(p) gt.eq 0$. By (2.21) and $H\(q\,v\,p\)= H\(q_(upright("eq"))\(p\)\,0\,p\)+ E_(upright("el"))\(q\,v\,p\)$,

$ I_(upright(P 1 + P 2))\[u_p\]= 2 c #scale(x: 180%, y: 180%)[\(] H\(p + Delta p + 1\,0\,p + Delta p\)- H\(q_(upright("eq"))\(p\)\,0\,p\)+\(a + b\)Delta p - E_(upright("el"))\(tilde(z)\(T_1\)\,- dot(tilde(z))\(T_1\)\)#scale(x: 180%, y: 180%)[\)] . $

Since $H\(p + 1\,0\,p\)- H\(q_(upright("eq"))\(p\)\,0\,p\)= V_(+)\(p\)$ and $frac(d, d s)\[H\(s + 1\,0\,s\)+\(a + b\)s\]= - b\(s + 1\)+\(a + b\)= a - b s = F_(+)\(s\)$, dropping $- 2 c E_(upright("el")) lt.eq 0$ yields

#num-eq("3.14")[
$ I_(upright(P 1 + P 2))\[u_p\]lt.eq B_(+)\(p\)+ 2 c integral_p^(p + Delta p) F_(+)\(s\)thin d s . $
]

For $p in\[p_0\,p_(upright("coll")) - delta_(*)\]$ and $Delta p = delta'$ (using $p_0 lt.eq 1 / 2 p_(upright("coll"))$ and $delta' lt.eq frac(b, 4 a) p_0$),

$ B_(+)\(p\)lt.eq B_(+)\(p_0\)= c a - 2 c b p_0 + frac(c b^2, a) p_0^2 lt.eq c a - 3 / 2 c b p_0\,#h(2em) 2 c integral_p^(p + delta') F_(+)\(s\)thin d s lt.eq 2 c a delta' lt.eq 1 / 2 c b p_0\, $

whose sum is $lt.eq c a - c b p_0 = S_(upright("yield")) - 2 kappa$\; adding the $lt.eq kappa / 8$ truncation bridge proves (3.9). For $p in\[0\,p_0\]$ and $Delta p = 3 / 2 p_0 - p lt.eq 3 / 2 p_0$, $B_(+)\(p\)lt.eq S_(upright("yield"))$ and $2 c integral_p^(p_1) F_(+)\(s\)thin d s lt.eq 3 c a p_0 lt.eq eta / 8$, plus $kappa / 8 lt.eq eta / 96$ proves (3.10).

#emph[Phase 3 (Damped return, padded to uniform duration).] Setting $u equiv 0$ from $\(p + Delta p + 1\,0\,p + Delta p\)$ gives a uniform return duration because $p + Delta p < p_(upright("coll"))$ strictly in both cases: the shifted equilibrium $\(q_(upright("eq"))\(p + Delta p\)\,0\,p + Delta p\)$ lies in the interior of $cal(A)$, and elastic energy decays monotonically from $V_(+)\(p + Delta p\)< V_(-)\(p + Delta p\)$, keeping $\|q -\(p + Delta p\)\|< 1$ for all $t > 0$ and entering ${ E_(upright("el")) lt.eq r^2\/16 }$ in a uniform time $T_3 < oo$. Setting $T_0 := max\(2\,1 + T_1 + tau_(2\,max) + T_3\)$ and padding Phase 3 with $u equiv 0$ of duration $tau_(2\,max) - tau_2\(p\)gt.eq 0$ makes $T_0$ independent of $p$ (and similarly $T_(upright("core"))$ in Part 3).

#strong[Part 4 (Last-cell saddle push).] For $x =\(q_0\,v_0\,p\)in cal(N)_r$ with $p in\[p_(upright("coll")) - delta_(*)\,p_(upright("coll")) + gamma\)$, we have $\|q_(upright("eq"))\(p\)- q_(upright("coll"))\|= frac(a + b, a)\|p - p_(upright("coll"))\|lt.eq frac(a + b, a) delta_(*)$ (since $gamma < 1 / 4 delta_(*)$), $\|q_0 - q_(upright("eq"))\(p\)\|lt.eq sqrt(2\/a) thin r$, and $\|v_0\|lt.eq sqrt(2) thin r$. Let $q\(t\)$ be the unique cubic polynomial on $\[0\,2\]$ satisfying $q\(0\)= q_0$, $dot(q)\(0\)= v_0$, $q\(2\)= q_(upright("coll")) + 2 gamma$, and $dot(q)\(2\)= 0$. Since $\|q\(2\)- q_0\|lt.eq C\(delta_(*) + gamma + r\)$, the cubic Hermite basis bounds yield $sup_(t in\[0\,2\])\|q\(t\)- q_0\|lt.eq C_H\(delta_(*) + gamma + r\)$ and $sup_(t in\[0\,2\])\(\|dot(q)\(t\)\|+\|dot.double(q)\(t\)\|\)lt.eq C_H\(delta_(*) + gamma + r\)$.

To verify the play constraint, note $q_0 - p = 1 + b / a\(p - p_(upright("coll"))\)+\(q_0 - q_(upright("eq"))\(p\)\)gt.eq 1 - b / a delta_(*) - sqrt(2\/a) thin r$. Choosing $delta_(*)\,gamma\,r$ small enough that $b / a delta_(*) + sqrt(2\/a) thin r + 2 C_H\(delta_(*) + gamma + r\)< 1$ gives, for all $0 lt.eq s lt.eq t lt.eq 2$,

$ q\(t\)- p =\(q_0 - p\)+\(q\(t\)- q_0\)> 0\,#h(2em) q\(t\)- #scale(x: 120%, y: 120%)[\(] q\(s\)- 1 #scale(x: 120%, y: 120%)[\)] = 1 - #scale(x: 120%, y: 120%)[\(] q\(s\)- q\(t\)#scale(x: 120%, y: 120%)[\)] gt.eq 1 - 2 C_H\(delta_(*) + gamma + r\)> 0 . $

Hence $tilde(p)\(t\):= max #scale(x: 120%, y: 120%)[\(] p\,max_(0 lt.eq s lt.eq t)\(q\(s\)- 1\)#scale(x: 120%, y: 120%)[\)]$ is non-decreasing with $tilde(p)\(0\)= p$, increases only when $q\(t\)- tilde(p)\(t\)= + 1$, and obeys $0 < q\(t\)- tilde(p)\(t\)lt.eq 1$ on $\[0\,2\]$. By uniqueness in (2.3), $p\(t\)equiv tilde(p)\(t\)$, so $q\(t\)- p\(t\)> 0 > - 1$ on $\[0\,2\]$ and $\|p\(t\)- p_(upright("coll"))\|= O\(delta_(*) + gamma + r\)$.

Finally, $\|g\(q\(t\)\,p\(t\)\)\|=\|a\(q\(t\)- q_(upright("coll"))\)-\(a + b\)\(p\(t\)- p_(upright("coll"))\)\|lt.eq C'\(delta_(*) + gamma + r\)$, so $u_(upright("last"))\(t\):= dot.double(q) + c dot(q) + g\(q\,p\)$ satisfies $I_2\[u_(upright("last"))\]lt.eq C''\(delta_(*) + gamma + r\)^2 lt.eq 1 / 4 S_(upright("yield")) lt.eq S_(upright("yield")) - 2 kappa$.
]

#proof-block(label-text: [Proof of Lemma 3.3.], ends-with-block: false)[
#strong[Parts 1 and 2 (Signed Cameron--Martin tube bounds).] By odd symmetry assume $p gt.eq 0$ for $x =\(q_0\,v_0\,p\)in cal(N)_r$ (with $\|p\|< p_(upright("coll")) + gamma$ by (3.7)). Define the fixed-duration deterministic control $u in L^2\(0\,T\)$ in three cases:

- If $p in\[p_0\,p_(upright("coll")) - delta_(*)\]$, concatenate the unit-time bridge on $\[0\,1\]$ to $\(q_(upright("eq"))\(p\)\,0\,p\)$ (cost $lt.eq kappa / 8$) with $u_p$ from Lemma 3.2(2) on $\[1\,1 + T_0\]$ (duration $T = T_(upright("step"))$, action $lt.eq S_(upright("yield")) - 7 / 4 kappa$, terminal plastic state $p^u\(T_(upright("step"))\)= p + delta' lt.eq p_(upright("coll")) - 1 / 2 delta_(*)$ with $E_(upright("el"))\(X_(T_(upright("step")))^u\)lt.eq r^2\/16$).
- If $p in\[p_(upright("coll")) - delta_(*)\,p_(upright("coll")) + gamma\)$, take $u_(upright("last"))$ on $\[0\,2\]$ from Lemma 3.2(4) extended by $u_(upright("last"))\(t\):= 0$ on $\(2\,T_(upright("step"))\]$ (duration $T = T_(upright("step"))$, action $I_(T_(upright("step")))\[u_(upright("last"))\]= I_2\[u_(upright("last"))\]lt.eq S_(upright("yield")) - 2 kappa$, reaching $q^u\(2\)= q_(upright("coll")) + 2 gamma$).
- If $p in\[0\,p_0\)$, concatenate the unit-time bridge with $u_p^(upright("core"))$ from Lemma 3.2(3) (duration $T = T_(upright("launch"))$, action $lt.eq S_(upright("yield")) + eta / 6 + kappa / 8 lt.eq S_(upright("yield")) + eta / 4$, terminal plastic state $p^u\(T_(upright("launch"))\)= 3 / 2 p_0$ with $E_(upright("el"))\(X_(T_(upright("launch")))^u\)lt.eq r^2\/16$).

Define the Girsanov measure $bb(Q)$ by $frac(d bb(Q), d bb(P)) = exp #scale(x: 120%, y: 120%)[\(] 1 / sqrt(epsilon) integral_0^T u thin d W_s - 1 / epsilon I_T\[u\]#scale(x: 120%, y: 120%)[\)]$, under which $W_t^u := W_t - 1 / sqrt(epsilon) integral_0^t u\(s\)thin d s$ is a standard $bb(Q)$-Brownian motion. By Lemma 2.1 with $xi^(\(1\)) = sqrt(epsilon) W^u$, $xi^(\(2\)) equiv 0$, $u^(\(1\)) = u^(\(2\)) = u$,

$ sup_(0 lt.eq t lt.eq T) #scale(x: 120%, y: 120%)[\(]\|q_t^epsilon - q_t^u\|+\|v_t^epsilon - v_t^u\|+\|p_t^epsilon - p_t^u\|#scale(x: 120%, y: 120%)[\)] lt.eq 2 e^(K_0 T) sup_(0 lt.eq t lt.eq T)\|sqrt(epsilon) W_t^u\|. $

Pick $rho_1 > 0$ small enough that $2 e^(K_0 T) rho_1 < min #scale(x: 120%, y: 120%)[\(] 1 / 4 delta'\,1 / 4 p_0\,1 / 2 gamma #scale(x: 120%, y: 120%)[\)]$ and ensures $E_(upright("el"))\(q\,v\,p\)lt.eq r^2$ whenever $E_(upright("el"))\(q^u\,v^u\,p^u\)lt.eq r^2\/16$ and $lr(bar.v.double X - X^u bar.v.double)_1 lt.eq 2 e^(K_0 T) rho_1$. On the symmetric half-ball event

$ A_(rho_1) := {sup_(0 lt.eq t lt.eq T) \| W_t^u \| lt.eq rho_1 / sqrt(epsilon)} inter {integral_0^T u \( s \) thin d W_s^u lt.eq 0}\, $

the $bb(Q)$-preserving reflection $W^u mapsto - W^u$ yields $bb(Q)\(A_(rho_1)\)gt.eq 1 / 2 bb(Q)\(sup_(0 lt.eq t lt.eq T)\|W_t^u\|lt.eq rho_1\/sqrt(epsilon)\)gt.eq 1 / 4$ for small $epsilon > 0$.

In the first case, $A_(rho_1)$ gives $p_(T_(upright("step")))^epsilon gt.eq p + 3 / 4 delta' gt.eq p + 1 / 2 delta'$ and $p_(T_(upright("step")))^epsilon < p_(upright("coll")) < p_(upright("coll")) + gamma$ with $E_(upright("el")) lt.eq r^2$, hence $X_(T_(upright("step")))^epsilon in cal(N)_r$ (or $tau_(upright("coll")\,gamma) lt.eq T_(upright("step"))$). In the second case, $A_(rho_1)$ gives $q_2^epsilon > q_(upright("coll")) + 3 / 2 gamma > q_(upright("coll")) + gamma$, hence $tau_(upright("coll")\,gamma) lt.eq 2 < T_(upright("step"))$. In the third case, $A_(rho_1)$ gives $p_(T_(upright("launch")))^epsilon gt.eq 5 / 4 p_0 gt.eq p_0$ and $X_(T_(upright("launch")))^epsilon in cal(N)_r^(upright("out"))$ (or $tau_(upright("coll")\,gamma) lt.eq T_(upright("launch"))$). Pointwise on $A_(rho_1)$, $frac(d bb(P), d bb(Q)) = exp #scale(x: 120%, y: 120%)[\(] - 1 / sqrt(epsilon) integral_0^T u thin d W^u - 1 / epsilon I_T\[u\]#scale(x: 120%, y: 120%)[\)] gt.eq exp\(- I_T\[u\]\/epsilon\)$, so $bb(P)_x\(A_(rho_1)\)gt.eq 1 / 4 exp\(- I_T\[u\]\/epsilon\)$. Since $7 / 4 > 4 / 3$ and $1 / 4 < 1 / 3$, this establishes (3.15) and (3.16) for all small $epsilon > 0$.

#strong[Part 3 (Uniform Foster--Lyapunov moments and return time).] On ${\|q\|< q_(upright("coll")) + gamma }$, $g\(q\,p\)=\(a + b\)\(q - p\)- b q$ and $\(q - p\)thin d p_t^epsilon =\|d p_t^epsilon\|gt.eq 0$. Applying Itô's formula to $H_(upright("lyap"))\(q\,v\,p\)= 1 / 2 v^2 + 1 / 2\(a + b\)\(q - p\)^2$ gives

$ d H_(upright("lyap")) = #scale(x: 180%, y: 180%)[\(] - c v^2 + b q v + epsilon / 2 #scale(x: 180%, y: 180%)[\)] d t + sqrt(epsilon) thin v thin d W_t -\(a + b\)\|d p_t^epsilon\|. $

Dropping $-\(a + b\)\|d p_t^epsilon\|lt.eq 0$, applying $\|b q v\|lt.eq b\(q_(upright("coll")) + gamma\)\|v\|lt.eq c / 2 v^2 + frac(b^2\(q_(upright("coll")) + gamma\)^2, 2 c)$, and noting $1 / 2\(a + b\)\(q - p\)^2 lt.eq 1 / 2\(a + b\)$ on $cal(A)$ yield, for all $epsilon in\(0\,1\]$,

#num-eq("3.19")[
$ cal(L) H_(upright("lyap")) lt.eq - c / 2 v^2 + C_0 lt.eq - c H_(upright("lyap")) + C_1\, $
]

with $C_0 := frac(b^2\(q_(upright("coll")) + gamma\)^2, 2 c) + 1 / 2$ and $C_1 := C_0 + c / 2\(a + b\)$ independent of $epsilon$. Applying Itô's formula to $e^(c t) H_(upright("lyap"))\(X_t^epsilon\)$ up to $t and tau_(upright("coll")\,gamma) and tau_R$ ($tau_R := inf { s gt.eq 0 :\|v_s^epsilon\|gt.eq R }$), using $cal(L)\(e^(c t) H_(upright("lyap"))\)lt.eq C_1 e^(c t)$ on ${ t < tau_(upright("coll")\,gamma) }$, and letting $R arrow.r oo$ via Fatou's lemma gives

$ bb(E)_x #scale(x: 120%, y: 120%)[\[] e^(c t) H_(upright("lyap"))\(X_t^epsilon\)upright(bold(1))_({ t < tau_(upright("coll")\,gamma) }) #scale(x: 120%, y: 120%)[\]] lt.eq bb(E)_x #scale(x: 120%, y: 120%)[\[] e^(c\(t and tau_(upright("coll")\,gamma)\)) H_(upright("lyap"))\(X_(t and tau_(upright("coll")\,gamma))^epsilon\)#scale(x: 120%, y: 120%)[\]] lt.eq H_(upright("lyap"))\(x\)+ C_1 / c\(e^(c t) - 1\). $

Dividing by $e^(c t)$ yields $bb(E)_x\[H_(upright("lyap"))\(X_t^epsilon\)upright(bold(1))_({ t < tau_(upright("coll")\,gamma) })\]lt.eq e^(- c t) H_(upright("lyap"))\(x\)+ C_1 / c lt.eq C_(upright("lyap"))$ uniformly in $t gt.eq 0$, $x in cal(N)_r$, and $epsilon in\(0\,1\]$, proving the first bound in (3.18).

Next, choose $V_0 > 0$ so $c / 2 V_0^2 gt.eq 2 C_0$ and define the compact set $K_(V_0)^gamma := {\(q\,v\,p\)in cal(A) :\|q\|lt.eq q_(upright("coll")) + gamma\,thick\|v\|lt.eq V_0 }$. Outside $K_(V_0)^gamma$ on ${\|q\|< q_(upright("coll")) + gamma }$, (3.19) gives $cal(L) H_(upright("lyap")) lt.eq - C_0$, so the hitting time $tau_K := inf { t gt.eq 0 : X_t^epsilon in K_(V_0)^gamma upright(" or ")\|q_t^epsilon\|gt.eq q_(upright("coll")) + gamma }$ obeys $bb(E)_y\[tau_K\]lt.eq H_(upright("lyap"))\(y\)\/C_0$.

Along any deterministic $u equiv 0$ trajectory started at $z in K_(V_0)^gamma$, the state function $H\(q\,v\,p\)$ of (2.20) satisfies $frac(d, d t) H\(q\(t\)\,v\(t\)\,p\(t\)\)= - c v\(t\)^2 -\(a + b\)\|dot(p)\(t\)\|lt.eq - c v\(t\)^2 lt.eq 0$. If the trajectory remains inside ${\|q\|lt.eq q_(upright("coll")) + 3 / 2 gamma }$ for all $t gt.eq 0$, then $\|p\(t\)\|lt.eq\|q\(t\)\|+ 1$ and $v\(t\)^2$ remain bounded (as $H\(X\(t\)\)lt.eq H\(z\)$ and the potential part of $H$ is bounded below on that slab), so the orbit is precompact in $cal(A)$. By LaSalle's invariance principle @LaSalle1960 applied to $H$ on $cal(A)$, its $omega$-limit set lies inside the largest invariant subset of ${ v = 0 }$, namely ${ v = 0\,g\(q\,p\)= 0 } = cal(M)_(upright("eq"))$. The set $cal(N)_(r\/2)^compose := {\(q\,v\,p\)in cal(A) :\|q\|< q_(upright("coll")) + gamma\,thick\|p\|< p_(upright("coll")) + gamma\,thick E_(upright("el"))\(q\,v\,p\)< r^2\/4 }$ is open in the relative topology of $cal(A)$ and contains all of $cal(M)_(upright("eq"))$ (including the saddle equilibria $plus.minus\(q_(upright("coll"))\,0\,p_(upright("coll"))\)in partial cal(A)$). Every deterministic orbit from $z in K_(V_0)^gamma$ therefore enters the relatively open set $cal(O) := cal(N)_(r\/2)^compose union {\(q\,v\,p\)in cal(A) :\|q\|> q_(upright("coll")) + 3 / 2 gamma }$ in finite time $t\(z\)< oo$.

By compactness of $K_(V_0)^gamma$ and Lemma 2.1, there exists a uniform $T_(upright("rel")) < oo$ such that $inf_(z in K_(V_0)^gamma) bb(P)_z\(sigma_(cal(N)_r) lt.eq T_(upright("rel"))\)gt.eq 1 / 2$ for small $epsilon > 0$. Define a single relaxation trial starting from $z in K_(V_0)^gamma$ by running up to $sigma_(cal(N)_r) and T_(upright("rel"))$ and, on the failure event ${ T_(upright("rel")) < sigma_(cal(N)_r) }$ (which implies $T_(upright("rel")) < tau_(upright("coll")\,gamma)$), continuing for the additional time $tau_K compose theta_(T_(upright("rel")))$ until the trajectory either returns to $K_(V_0)^gamma$ or collapses ($\|q\|gt.eq q_(upright("coll")) + gamma$). By the Markov property at $T_(upright("rel"))$ and $bb(E)_y\[tau_K\]lt.eq H_(upright("lyap"))\(y\)\/C_0$, the expected post-trial return-or-collapse duration obeys

$ bb(E)_z #scale(x: 120%, y: 120%)[\[] upright(bold(1))_({ T_(upright("rel")) < sigma_(cal(N)_r) })\(tau_K compose theta_(T_(upright("rel")))\)#scale(x: 120%, y: 120%)[\]] lt.eq 1 / C_0 sup_(z in K_(V_0)^gamma) bb(E)_z #scale(x: 120%, y: 120%)[\[] H_(upright("lyap"))\(X_(T_(upright("rel")))^epsilon\)upright(bold(1))_({ T_(upright("rel")) < tau_(upright("coll")\,gamma) }) #scale(x: 120%, y: 120%)[\]] lt.eq C_2 < oo . $

Iterating these trials with success probability $gt.eq 1 / 2$ yields $sup_(z in K_(V_0)^gamma) bb(E)_z\[sigma_(cal(N)_r)\]lt.eq 2\(T_(upright("rel")) + C_2\)$, which combines with $bb(E)_y\[tau_K\]lt.eq H_(upright("lyap"))\(y\)\/C_0$ to prove (3.17). Conditioning on $cal(F)_t$ and combining (3.17) with the uniform moment bound proves the second inequality in (3.18) and the $C_(upright("trial"))$ bound.
]

== A.5 Regeneration Proof of Theorem 2
#proof-block(label-text: [Proof of Theorem 2.], ends-with-block: false)[
Theorem 1 established $liminf_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_bullet\(epsilon\)\]gt.eq S_(upright("yield"))$ for $bullet in { upright("yield")\,upright("basin")\,upright("coll") }$. By Lemma 3.2(1), $tau_(upright("coll"))\(epsilon\)or tau_(upright("basin"))\(epsilon\)lt.eq tau_(upright("coll")\,gamma)\(epsilon\)$ a.s., so it suffices to show $limsup_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_(upright("coll")\,gamma)\(epsilon\)\]lt.eq S_(upright("yield")) + eta$ for our fixed arbitrary $eta > 0$. Abbreviate $tau_(*) := tau_(upright("coll")\,gamma)\(epsilon\)$ and set

#num-eq("3.20")[
$ T_(upright("blk"))\(epsilon\):= exp #h(-0.167em) (frac(S_(upright("yield")) - kappa, epsilon))\,#h(2em) N_(*)\(epsilon\):= ⌊exp #h(-0.167em) (frac(S_(upright("yield")) - 7 / 6 kappa, epsilon))⌋\,#h(2em) M := ⌈frac(p_(upright("coll")) + gamma - p_0, delta'\/2)⌉\, $
]

noting that $M < oo$ is independent of $epsilon$.

#strong[Step 1 (Forward progress in the outer region).] Fix $x =\(q_0\,v_0\,p\)in cal(N)_r^(upright("out"))$\; by symmetry assume $p gt.eq p_0$. Define $sigma_0 := 0$,

$ sigma_(k + 1) := tau_(*) and inf #scale(x: 120%, y: 120%)[{] t gt.eq\(sigma_k + T_(upright("step"))\)and tau_(*) : X_t^epsilon in cal(N)_r #scale(x: 120%, y: 120%)[}] #h(2em)\(k gt.eq 0\)\, $

the advance time $zeta\(x\):= inf #scale(x: 120%, y: 120%)[{] t gt.eq 0 :\(X_t^epsilon in cal(N)_r upright(" and ") "sgn"\(p\)thin p_t^epsilon gt.eq\|p\|+ 1 / 2 delta'\)upright(" or ") t = tau_(*) #scale(x: 120%, y: 120%)[}]$, and the $k$-th trial success event

$ A_k := { p_(sigma_k)^epsilon < p_0 } union { tau_(*) lt.eq sigma_(k + 1) } union #scale(x: 120%, y: 120%)[{] X_(sigma_(k + 1))^epsilon in cal(N)_r upright(" and ") p_(sigma_(k + 1))^epsilon gt.eq p_(sigma_k)^epsilon + 1 / 2 delta' #scale(x: 120%, y: 120%)[}] . $

On the intersection of (i) $tau_(upright("rev")) > T_(upright("blk"))\(epsilon\)and tau_(*)$, (ii) $sigma_(N_(*)) lt.eq T_(upright("blk"))\(epsilon\)$, and (iii) $union.big_(k = 0)^(N_(*) - 1) A_k$, let $k < N_(*)$ be minimal with $A_k$ occurring. If $tau_(*) lt.eq sigma_(k + 1)$, then $tau_(*) lt.eq sigma_(N_(*)) lt.eq T_(upright("blk"))\(epsilon\)$\; otherwise $sigma_k < sigma_(k + 1) < tau_(*)$ and $sigma_k lt.eq T_(upright("blk"))\(epsilon\)$, so (i) rules out reverse yield up to $sigma_k$, forcing $p_(sigma_k)^epsilon gt.eq p gt.eq p_0$ and hence $p_(sigma_(k + 1))^epsilon gt.eq p_(sigma_k)^epsilon + 1 / 2 delta' gt.eq p + 1 / 2 delta'$ with $X_(sigma_(k + 1))^epsilon in cal(N)_r$. In either case $zeta\(x\)lt.eq T_(upright("blk"))\(epsilon\)$.

We bound the three failure events separately:

- #emph[Reverse yield:] Since $B_(-)\(p_0\)= S_(upright("yield"))\(1 + b / a p_0\)^2 > S_(upright("yield")) + 2 c b p_0 = S_(upright("yield")) + 4 kappa$, choose $rho in\(0\,1 / 4\)$ so $\(1 - rho\)\(1 - gamma_0 / sqrt(a)\)B_(-)\(p_0\)gt.eq S_(upright("yield")) + 7 / 2 kappa$. Using $2 c epsilon.alt_gamma lt.eq kappa / 4$ and $\(1 + gamma_0 / sqrt(a)\)2 c r^2 lt.eq kappa / 4$, Lemma 3.1 with $E_(*) = V_(-)\(p_0\)$ gives

  $ bb(P)_x #scale(x: 120%, y: 120%)[\(] tau_(upright("rev")) lt.eq T_(upright("blk"))\(epsilon\)and tau_(*) #scale(x: 120%, y: 120%)[\)] lt.eq #scale(x: 180%, y: 180%)[\(] e^(kappa\/\(4 epsilon\)) + K\(rho\)thin e^(\(S_(upright("yield")) - kappa\)\/epsilon) #scale(x: 180%, y: 180%)[\)] exp #h(-0.167em) (- frac(S_(upright("yield")) + 13 / 4 kappa, epsilon)) lt.eq C'\(rho\)thin e^(- 3 kappa\/epsilon) . $

- #emph[Trial-time overrun:] By Lemma 3.3(3) and the strong Markov property, $bb(E)\[sigma_(k + 1) - sigma_k divides cal(F)_(sigma_k)\]lt.eq C_(upright("trial"))$, so $bb(E)_x\[sigma_(N_(*))\]lt.eq N_(*) C_(upright("trial"))$ and Markov's inequality gives

  $ bb(P)_x #scale(x: 120%, y: 120%)[\(] sigma_(N_(*)) > T_(upright("blk"))\(epsilon\)#scale(x: 120%, y: 120%)[\)] lt.eq frac(N_(*) C_(upright("trial")), T_(upright("blk"))\(epsilon\)) lt.eq C_(upright("trial")) thin e^(- kappa\/\(6 epsilon\)) . $

- #emph[Failure of all $N_(*)$ forward trials:] At each $sigma_k$, if $tau_(*) lt.eq sigma_k$ or $p_(sigma_k)^epsilon < p_0$ then $A_k$ holds trivially; otherwise $X_(sigma_k)^epsilon in cal(N)_r^(upright("out"))$ with $p_(sigma_k)^epsilon gt.eq p_0 > 0$, so (3.15) and the strong Markov property give $bb(P)\(A_k^c divides cal(F)_(sigma_k)\)lt.eq 1 - q_(upright("fwd"))\(epsilon\)$. Inducting over $k = 0\,dots.h\,N_(*) - 1$ yields

  $ bb(P)_x #scale(x: 180%, y: 180%)[\(] inter.big_(k = 0)^(N_(*) - 1) A_k^c #scale(x: 180%, y: 180%)[\)] lt.eq #scale(x: 120%, y: 120%)[\(] 1 - q_(upright("fwd"))\(epsilon\)#scale(x: 120%, y: 120%)[\)]^(N_(*)) lt.eq exp #h(-0.167em) #scale(x: 120%, y: 120%)[\(] - N_(*) q_(upright("fwd"))\(epsilon\)#scale(x: 120%, y: 120%)[\)] lt.eq exp #h(-0.167em) (- 1 / 2 e^(+ kappa\/\(6 epsilon\))) . $

By the union bound, $inf_(x in cal(N)_r^(upright("out"))) bb(P)_x\(zeta\(x\)lt.eq T_(upright("blk"))\(epsilon\)\)gt.eq 1 - frac(1, 2 M)$ for all small $epsilon > 0$. Because $\|p\|< p_(upright("coll")) + gamma$ on $cal(N)_r$ and Lemma 3.2(1) preserves $\|p_t^epsilon\|< p_(upright("coll")) + gamma$ on ${ t < tau_(*) }$, at most $M$ advances of size $gt.eq 1 / 2 delta'$ must reach $tau_(*)$. Iterating the strong Markov property $M$ times establishes

#num-eq("3.21")[
$ inf_(x in cal(N)_r^(upright("out"))) bb(P)_x #scale(x: 120%, y: 120%)[\(] tau_(*) lt.eq M thin T_(upright("blk"))\(epsilon\)#scale(x: 120%, y: 120%)[\)] gt.eq (1 - frac(1, 2 M))^M gt.eq 1 / 2 . $
]

#strong[Step 2 (Regeneration bound via monotone convergence).] Define a single $\(cal(F)_t\)$-stopping time $tau_1$ representing one regeneration cycle from any $x in cal(N)_r$:

- #emph[From $x in cal(N)_r^(upright("out"))$:] Run up to $tau_(*) and M T_(upright("blk"))\(epsilon\)$\; on ${ tau_(*) lt.eq M T_(upright("blk"))\(epsilon\)}$ terminate immediately at $tau_1 := tau_(*)$, and on the survival event ${ tau_(*) > M T_(upright("blk"))\(epsilon\)}$ continue until $tau_1 := inf { t gt.eq M T_(upright("blk"))\(epsilon\): X_t^epsilon in cal(N)_r upright(" or ") t = tau_(*) }$. Denote this outer-cycle stopping time by $tau_1^(upright("out"))$.
- #emph[From $x in cal(N)_r^(upright("core"))$:] Run the launch phase up to the stopping time $tau_(*) and T_(upright("launch"))$. On ${ tau_(*) lt.eq T_(upright("launch")) }$, terminate immediately at $tau_1 := tau_(*)$. On the survival event ${ tau_(*) > T_(upright("launch")) } in cal(F)_(T_(upright("launch")))$, inspect $X_(T_(upright("launch")))^epsilon$: on $F_(upright("out")) := { tau_(*) > T_(upright("launch"))\,thick X_(T_(upright("launch")))^epsilon in cal(N)_r^(upright("out")) }$, run an outer block up to $tau_(*) and t_1$ ($t_1 := T_(upright("launch")) + M T_(upright("blk"))\(epsilon\)$) and if still unstopped at $t_1$ wait until $tau_1 := inf { t gt.eq t_1 : X_t^epsilon in cal(N)_r upright(" or ") t = tau_(*) }$ (i.e., $tau_1 = T_(upright("launch")) + tau_1^(upright("out")) compose theta_(T_(upright("launch")))$); on $F_(upright("miss")) := { tau_(*) > T_(upright("launch"))\,thick X_(T_(upright("launch")))^epsilon in.not cal(N)_r^(upright("out")) }$, wait immediately until $tau_1 := inf { t gt.eq T_(upright("launch")) : X_t^epsilon in cal(N)_r upright(" or ") t = tau_(*) }$ (i.e., $tau_1 = T_(upright("launch")) + sigma_(cal(N)_r) compose theta_(T_(upright("launch")))$).

Because every branch decision at $T_(upright("launch"))$ or $M T_(upright("blk"))\(epsilon\)$ is made solely on the survival event in the corresponding filtration, $tau_1$ is a bona fide $\(cal(F)_t\)$-stopping time satisfying $X_(tau_1)^epsilon in cal(N)_r$ on ${ tau_1 < tau_(*) }$. For any $y in cal(N)_r^(upright("out"))$, decomposing $tau_1^(upright("out")) =\(tau_(*) and M T_(upright("blk"))\(epsilon\)\)+ upright(bold(1))_({ tau_(*) > M T_(upright("blk"))\(epsilon\)})\(sigma_(cal(N)_r) compose theta_(M T_(upright("blk"))\(epsilon\))\)$ and applying the Markov property together with (3.18) and (3.21) yields

$ bb(E)_y\[tau_1^(upright("out"))\]lt.eq M T_(upright("blk"))\(epsilon\)+ bb(E)_y #scale(x: 120%, y: 120%)[\[] upright(bold(1))_({ tau_(*) > M T_(upright("blk"))\(epsilon\)}) thin h\(X_(M T_(upright("blk"))\(epsilon\))^epsilon\)#scale(x: 120%, y: 120%)[\]] lt.eq M T_(upright("blk"))\(epsilon\)+ C_(upright("ret"))\,#h(2em) bb(P)_y\(tau_(*) lt.eq tau_1^(upright("out"))\)gt.eq 1 / 2 . $

Now take $x in cal(N)_r^(upright("core"))$, set $E_(upright("enter")) := { tau_(*) lt.eq T_(upright("launch")) } union F_(upright("out"))$ (disjoint union), and write $p_(upright("enter"))\(x\):= bb(P)_x\(E_(upright("enter"))\)gt.eq q_(upright("core"))\(epsilon\)$ by (3.16). Pathwise,

$ tau_1 =\(tau_(*) and T_(upright("launch"))\)+ upright(bold(1))_(F_(upright("miss")))\(sigma_(cal(N)_r) compose theta_(T_(upright("launch")))\)+ upright(bold(1))_(F_(upright("out")))\(tau_1^(upright("out")) compose theta_(T_(upright("launch")))\). $

Since $F_(upright("miss")) subset { tau_(*) > T_(upright("launch")) }$ and $h gt.eq 0$, conditioning on $cal(F)_(T_(upright("launch")))$ and applying (3.18) directly gives

$ bb(E)_x #scale(x: 120%, y: 120%)[\[] upright(bold(1))_(F_(upright("miss")))\(sigma_(cal(N)_r) compose theta_(T_(upright("launch")))\)#scale(x: 120%, y: 120%)[\]] = bb(E)_x #scale(x: 120%, y: 120%)[\[] upright(bold(1))_(F_(upright("miss"))) thin h\(X_(T_(upright("launch")))^epsilon\)#scale(x: 120%, y: 120%)[\]] lt.eq bb(E)_x #scale(x: 120%, y: 120%)[\[] upright(bold(1))_({ tau_(*) > T_(upright("launch")) }) thin h\(X_(T_(upright("launch")))^epsilon\)#scale(x: 120%, y: 120%)[\]] lt.eq C_(upright("ret"))\, $

while on $F_(upright("out"))$ we have $X_(T_(upright("launch")))^epsilon in cal(N)_r^(upright("out"))$, so the Markov property at $T_(upright("launch"))$ and the outer-cycle bound above give

$ bb(E)_x #scale(x: 120%, y: 120%)[\[] upright(bold(1))_(F_(upright("out")))\(tau_1^(upright("out")) compose theta_(T_(upright("launch")))\)#scale(x: 120%, y: 120%)[\]] = bb(E)_x #scale(x: 120%, y: 120%)[\[] upright(bold(1))_(F_(upright("out"))) thin bb(E)_(X_(T_(upright("launch")))^epsilon)\[tau_1^(upright("out"))\]#scale(x: 120%, y: 120%)[\]] lt.eq bb(P)_x\(F_(upright("out"))\)#scale(x: 120%, y: 120%)[\(] M T_(upright("blk"))\(epsilon\)+ C_(upright("ret")) #scale(x: 120%, y: 120%)[\)] lt.eq p_(upright("enter"))\(x\)#scale(x: 120%, y: 120%)[\(] M T_(upright("blk"))\(epsilon\)+ C_(upright("ret")) #scale(x: 120%, y: 120%)[\)] . $

Similarly, ${ tau_(*) lt.eq tau_1 }$ holds with certainty on ${ tau_(*) lt.eq T_(upright("launch")) }$ and with conditional probability at least $1 / 2$ on $F_(upright("out"))$ by (3.21), yielding

$ bb(E)_x\[tau_1\]lt.eq T_(upright("launch")) + C_(upright("ret")) + p_(upright("enter"))\(x\)#scale(x: 120%, y: 120%)[\(] M thin T_(upright("blk"))\(epsilon\)+ C_(upright("ret")) #scale(x: 120%, y: 120%)[\)]\,#h(2em) bb(P)_x\(tau_(*) lt.eq tau_1\)gt.eq bb(P)_x\(tau_(*) lt.eq T_(upright("launch"))\)+ 1 / 2 bb(P)_x\(F_(upright("out"))\)gt.eq 1 / 2 thin p_(upright("enter"))\(x\). $

In the cycle ratio, $p_(upright("enter"))\(x\)$ cancels in the outer-block term:

$ frac(bb(E)_x\[tau_1\], bb(P)_x\(tau_(*) lt.eq tau_1\)) lt.eq frac(2\(T_(upright("launch")) + C_(upright("ret"))\), q_(upright("core"))\(epsilon\)) + 2 #scale(x: 120%, y: 120%)[\(] M thin T_(upright("blk"))\(epsilon\)+ C_(upright("ret")) #scale(x: 120%, y: 120%)[\)] = : K_epsilon . $

For $x in cal(N)_r^(upright("out"))$, the outer-cycle bounds already give $bb(E)_x\[tau_1\]\/bb(P)_x\(tau_(*) lt.eq tau_1\)lt.eq 2\(M T_(upright("blk"))\(epsilon\)+ C_(upright("ret"))\)lt.eq K_epsilon$. Since $T_(upright("blk"))\(epsilon\)= e^(\(S_(upright("yield")) - kappa\)\/epsilon) lt.double e^(\(S_(upright("yield")) + eta\/3\)\/epsilon) = q_(upright("core"))\(epsilon\)^(- 1)$, we have $K_epsilon lt.eq e^(\(S_(upright("yield")) + eta\)\/epsilon)$ for all sufficiently small $epsilon > 0$.

Iterating this cycle yields stopping times $0 = tau_0 lt.eq tau_1 lt.eq tau_2 lt.eq dots.h$ in which every unsuccessful cycle ($tau_k < tau_(*)$) advances time by at least $min\(T_(upright("launch"))\,M T_(upright("blk"))\(epsilon\)\)gt.eq 1$. This minimum duration precludes cycle accumulation before $tau_(*)$ on ${ tau_(*) < oo }$ and forces $tau_n arrow.t oo$ on ${ tau_(*) = oo }$, so $tau_(*) and tau_n arrow.t tau_(*)$ pointwise everywhere. Setting $u_n\(x\):= bb(E)_x\[tau_(*) and tau_n\]$ for $x in cal(N)_r$, we have $u_0 equiv 0 lt.eq K_epsilon$\; assuming $sup_(y in cal(N)_r) u_n\(y\)lt.eq K_epsilon$, the strong Markov property at $tau_1$ gives

$ u_(n + 1)\(x\) & = bb(E)_x\[tau_(*) and tau_1\]+ bb(E)_x #scale(x: 120%, y: 120%)[\[] upright(bold(1))_({ tau_1 < tau_(*) }) u_n\(X_(tau_1)^epsilon\)#scale(x: 120%, y: 120%)[\]]\
 & lt.eq bb(E)_x\[tau_1\]+ #scale(x: 120%, y: 120%)[\(] 1 - bb(P)_x\(tau_(*) lt.eq tau_1\)#scale(x: 120%, y: 120%)[\)] K_epsilon lt.eq bb(P)_x\(tau_(*) lt.eq tau_1\)K_epsilon + #scale(x: 120%, y: 120%)[\(] 1 - bb(P)_x\(tau_(*) lt.eq tau_1\)#scale(x: 120%, y: 120%)[\)] K_epsilon = K_epsilon . $

Passing to $n arrow.r oo$ by the Monotone Convergence Theorem gives

$ bb(E)_0\[tau_(upright("coll"))\(epsilon\)or tau_(upright("basin"))\(epsilon\)\]lt.eq bb(E)_0\[tau_(*)\]= lim_(n arrow.r oo) u_n\(0\)lt.eq K_epsilon lt.eq exp #h(-0.167em) (frac(S_(upright("yield")) + eta, epsilon)) $

for all small $epsilon > 0$. Since $eta > 0$ was arbitrary, $limsup_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_(upright("coll"))\]$ and $limsup_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_(upright("basin"))\]$ are both at most $S_(upright("yield"))$, completing the proof of (3.1).
]

== A.6 Verification of the Overdamped Quadrature (Proposition 2)
#proof-block(label-text: [Proof of Proposition 2.], ends-with-block: false)[
First note the stopping-boundary geometry on $Omega_(upright("stop")) :=\[- q_y\,q_y\]times\[- p_(upright("stop"))\,p_(upright("stop"))\]$. Since $\|q\|=\|p + s\|lt.eq\|p\|+\|s\|lt.eq p_(upright("stop")) + q_y$, equality $\|q\|= q_y + p_(upright("stop"))$ occurs if and only if $\(s\,p\)$ hits one of the equal-sign corners $\(+ q_y\,+ p_(upright("stop"))\)$ or $\(- q_y\,- p_(upright("stop"))\)$. Along $s = plus.minus q_y$ ($\|p\|< p_(upright("stop"))$), reflection acts along $\(minus.plus 1\,plus.minus 1\)$\; at the opposite-sign corners $\(- q_y\,+ p_(upright("stop"))\)$ and $\(+ q_y\,- p_(upright("stop"))\)$, $\|q\|=\|p_(upright("stop")) - q_y\|< q_y + p_(upright("stop"))$ and reflection points strictly into $\(- p_(upright("stop"))\,p_(upright("stop"))\)$. Thus the stopped process stays inside $Omega_(upright("stop"))$ and exits solely through ${\(+ q_y\,+ p_(upright("stop"))\)\,thin\(- q_y\,- p_(upright("stop"))\)}$.

We verify directly that the explicit $C^oo\(Omega_(upright("stop"))\)$ function (4.7) solves the backward Kolmogorov boundary-value problem pointwise:

+ #emph[Interior PDE:] Differentiating (4.7) in $s$ gives

  #num-eq("4.10")[
$ T_s\(s\,p\)= e^(2 c V\(s\;p\)\/epsilon) #h(-0.167em) [e^(- 2 c V_(+)\(p\)\/epsilon) A' \( p \) + frac(2 c^2, epsilon) integral_s^(q_y) e^(- 2 c V\(w\;p\)\/epsilon) thin d w] . $
]

  Multiplying by $e^(- 2 c V\(s\;p\)\/epsilon)$ and differentiating in $s$ gives $partial_s #scale(x: 120%, y: 120%)[\(] e^(- 2 c V\(s\;p\)\/epsilon) T_s #scale(x: 120%, y: 120%)[\)] = - frac(2 c^2, epsilon) e^(- 2 c V\(s\;p\)\/epsilon)$, which rearranges to

  #num-eq("4.11")[
$ frac(epsilon, 2 c^2) T_(s s)\(s\,p\)- 1 / c V'\(s\;p\)T_s\(s\,p\)= - 1 #h(2em) forall\(s\,p\)in Omega_(upright("stop")) . $
]

+ #emph[Upper oblique condition ($s = + q_y$):] Evaluating (4.7) and (4.10) at $s = + q_y$ gives $T\(+ q_y\,p\)= A\(p\)$ and $T_s\(+ q_y\,p\)= A'\(p\)= T_p\(+ q_y\,p\)$ for all $p in\[- p_(upright("stop"))\,p_(upright("stop"))\]$.

+ #emph[Lower oblique condition ($s = - q_y$):] From (4.6), $A'\(p\)= - frac(e^(2 c V_(+)\(p\)\/epsilon), R\(p\))\(U\(p\)+ J_(+)\(p\)\)$. Evaluating (4.7) at $s = - q_y$ gives

  $ T\(- q_y\,p\)= A\(p\)- R\(p\)e^(- 2 c V_(+)\(p\)\/epsilon) A'\(p\)- J_(+)\(p\)= A\(p\)+ U\(p\)= B\(p\). $

  Using $J_(+)\(p\)+ J_(-)\(p\)= frac(2 c^2, epsilon) R\(p\)integral_(- q_y)^(q_y) e^(- 2 c V\(w\;p\)\/epsilon) thin d w$ in (4.10) at $s = - q_y$ gives

  $ T_s\(- q_y\,p\)= frac(e^(2 c V_(-)\(p\)\/epsilon), R\(p\)) #scale(x: 120%, y: 120%)[\(] J_(-)\(p\)- U\(p\)#scale(x: 120%, y: 120%)[\)] . $

  Since $U'\(p\)= phi.alt\(p\)U\(p\)+ Q\(p\)$, differentiating $B\(p\)= A\(p\)+ U\(p\)$ gives

  $ B'\(p\) & = - e^(2 c V_(+)\/epsilon) / R\(U + J_(+)\)+ frac(e^(2 c V_(+)\/epsilon) - e^(2 c V_(-)\/epsilon), R) U + frac(e^(2 c V_(+)\/epsilon) J_(+) + e^(2 c V_(-)\/epsilon) J_(-), R)\
   & = e^(2 c V_(-)\/epsilon) / R\(J_(-) - U\)= T_s\(- q_y\,p\)\, $

  confirming $T_s\(- q_y\,p\)= T_p\(- q_y\,p\)$ on $\[- p_(upright("stop"))\,p_(upright("stop"))\]$.

+ #emph[Symmetry and absorbing corners:] Because $V\(s\;- p\)= V\(- s\;p\)$, we have $V_plus.minus\(- p\)= V_minus.plus\(p\)$, $R\(- p\)= R\(p\)$, and $J_plus.minus\(- p\)= J_minus.plus\(p\)$. Hence $phi.alt$ is odd, $Phi$ and $Q$ are even, and $U$ is odd (so $U\(0\)= 0$). Differentiating $B\(- p\)- A\(p\)$ gives the exact cancellation

  $ - B'\(- p\)- A'\(p\)= - frac(e^(2 c V_(+)\(p\)\/epsilon), R\(p\)) #scale(x: 120%, y: 120%)[\(] J_(+)\(p\)+ U\(p\)#scale(x: 120%, y: 120%)[\)] + frac(e^(2 c V_(+)\(p\)\/epsilon), R\(p\)) #scale(x: 120%, y: 120%)[\(] U\(p\)+ J_(+)\(p\)#scale(x: 120%, y: 120%)[\)] = 0 . $

  Since $B\(0\)- A\(0\)= U\(0\)= 0$, we obtain $B\(- p\)= A\(p\)$ identically, so $T\(+ q_y\,+ p_(upright("stop"))\)= A\(p_(upright("stop"))\)= 0$ and $T\(- q_y\,- p_(upright("stop"))\)= B\(- p_(upright("stop"))\)= 0$.

Applying Itô's formula with finite-variation boundary regulators $L^plus.minus$ to $T\(s_t^epsilon\,p_t^epsilon\)$ along (4.1) on $\[0\,tau_(upright("stop")) and n\]$ ($n gt.eq 1$) yields

$ d T\(s_t^epsilon\,p_t^epsilon\)= (frac(epsilon, 2 c^2) T_(s s) - 1 / c V' T_s) d t + sqrt(epsilon) / c T_s thin d W_t + #scale(x: 120%, y: 120%)[\(] T_p - T_s #scale(x: 120%, y: 120%)[\)]\(+ q_y\,p_t^epsilon\)thin d L_t^(+) + #scale(x: 120%, y: 120%)[\(] T_s - T_p #scale(x: 120%, y: 120%)[\)]\(- q_y\,p_t^epsilon\)thin d L_t^(-) . $

Both boundary terms vanish identically, the drift equals $- 1$ by (4.11), and $T_s$ is bounded on $Omega_(upright("stop"))$, so the stochastic integral is a martingale. Taking expectations yields

$ T\(s\,p\)= bb(E)_(\(s\,p\))\[tau_(upright("stop")) and n\]+ bb(E)_(\(s\,p\)) #scale(x: 120%, y: 120%)[\[] T\(s_(tau_(upright("stop")) and n)^epsilon\,p_(tau_(upright("stop")) and n)^epsilon\)#scale(x: 120%, y: 120%)[\]] #h(2em) forall n gt.eq 1 . $

With $M_T := sup_(Omega_(upright("stop")))\|T\|< oo$, this forces $bb(E)_(\(s\,p\))\[tau_(upright("stop")) and n\]lt.eq 2 M_T$\; Monotone Convergence yields $bb(E)_(\(s\,p\))\[tau_(upright("stop"))\]lt.eq 2 M_T < oo$ and $tau_(upright("stop")) < oo$ a.s. Passing $n arrow.r oo$ by Bounded Convergence and using $T\(plus.minus q_y\,plus.minus p_(upright("stop"))\)= 0$ proves $T\(s\,p\)= bb(E)_(\(s\,p\))\[tau_(upright("stop"))\]$. At virgin rest $\(0\,0\)$, the strong Markov property at $tau_(upright("yield"))$ with $T\(plus.minus q_y\,0\)= A\(0\)$ gives (4.8). Finally, differentiating $R\(p\)$ using $partial_p V\(s\;p\)= - b / a partial_s V\(s\;p\)$ gives $R'\(p\)= - b / a\(e^(2 V_(+)\(p\)\/h) - e^(2 V_(-)\(p\)\/h)\)$, so $phi.alt\(p\)= - a / b R'\(p\)\/R\(p\)$ and integrating over $\[0\,p\]$ proves (4.9).
]

== A.7 Overdamped Ratio Asymptotics (Theorem 3)
#proof-block(label-text: [Proof of Theorem 3.], ends-with-block: false)[
By (2.10), $bb(E)_0\[tau_(upright("stop"))\(epsilon\,c\)\]\/bb(E)_0\[tau_(upright("yield"))\(epsilon\,c\)\]$ depends on $\(epsilon\,c\)$ solely through $h := epsilon\/c$. Write $a = 1 - theta > 0$, $b = theta - alpha > 0$, $Z_0 := sqrt(frac(pi h, a k))$, $V_0 = 1 / 2 a k q_y^2$, and $S_(upright("yield")) = 2 c V_0 = c a k q_y^2$, so $epsilon / S_(upright("yield")) = frac(h, a k q_y^2)$. Standard Laplace expansion of $T_(upright("yield"))\(epsilon\,c\)$ in (4.8) yields

#num-eq("4.15")[
$ T_(upright("yield"))\(epsilon\,c\)= frac(2 c, h) dot.op frac(h, 2 a k q_y) e^(2 V_0\/h) dot.op 1 / 2 Z_0 #scale(x: 120%, y: 120%)[\(] 1 + O\(h\/\(a k q_y^2\)\)#scale(x: 120%, y: 120%)[\)] = frac(c Z_0, 2 a k q_y) e^(2 V_0\/h) #scale(x: 120%, y: 120%)[\(] 1 + O\(h\/\(a k q_y^2\)\)#scale(x: 120%, y: 120%)[\)] . $
]

Split $A\(0\)= integral_0^(p_(upright("stop"))) frac(e^(2 V_(+)\(p\)\/h), R\(p\))\(U\(p\)+ J_(+)\(p\)\)thin d p$ at the boundary-layer cutoff

$ p_L := q_y (frac(h, a k q_y^2))^(3\/4) = q_y (epsilon / S_(upright("yield")))^(3\/4) lt.double min\(p_(upright("stop"))\,thin p_(upright("coll"))\). $

#strong[Step 1 (Outer tail on $\[p_L\,p_(upright("stop"))\]$, including $p > p_(upright("coll"))$).] Define $m\(p\):= min_(\|s\|lt.eq q_y) V\(s\;p\)$. For every $p in\[0\,p_(upright("stop"))\]$, $V_(-)\(p\)- V_(+)\(p\)= 2 b k q_y p gt.eq 0$, so $phi.alt\(p\)lt.eq 0$ and $e^(Phi\(p\)- Phi\(u\)) lt.eq 1$ for $0 lt.eq u lt.eq p lt.eq p_(upright("stop"))$. By convexity of $s mapsto V\(s\;p\)$ at $s = - q_y$ where $- V'\(- q_y\;p\)= a k\(q_y + s_(upright("eq"))\(p\)\)lt.eq a k\(q_y + s_(upright("eq"))\(p_(upright("stop"))\)\)= : M_(upright("stop"))$, we have $V\(s\;p\)gt.eq V_(-)\(p\)- M_(upright("stop"))\(s + q_y\)$ on $\[- q_y\,q_y\]$ and hence

#num-eq("4.16")[
$ R\(p\)gt.eq e^(2 V_(-)\(p\)\/h) integral_(- q_y)^(q_y) e^(- 2 M_(upright("stop"))\(s + q_y\)\/h) thin d s gt.eq c'_0 h thin e^(2 V_(-)\(p\)\/h) #h(2em) forall p in\[0\,p_(upright("stop"))\]\, $
]

with $c'_0 > 0$ independent of $h in\(0\,h_0\]$.

#emph[Direct $J_(+)$ tail:] On $\[p_L\,p_(upright("coll")) and p_(upright("stop"))\]$, $s_(upright("eq"))\(p\)in\[0\,q_y\]$, $m\(p\)= 0$, $V_(+)\(p\)- V_0 = - b k q_y p + frac(b^2 k, 2 a) p^2 lt.eq - 1 / 2 b k q_y p$, and $integral_s^(q_y) e^(- 2 V\(w\;p\)\/h) thin d w lt.eq Z_0$, so $J_(+)\(p\)\/R\(p\)lt.eq frac(2 c, h) Z_0$. By (4.15),

$ 1 / T_(upright("yield")) integral_(p_L)^(p_(upright("coll")) and p_(upright("stop"))) frac(e^(2 V_(+)\(p\)\/h), R\(p\)) J_(+)\(p\)thin d p lt.eq C_1 / h integral_(p_L)^oo e^(- b k q_y p\/h) thin d p = O #h(-0.167em) (e^(- 1 / lambda\(S_(upright("yield"))\/epsilon\)^(1\/4))) . $

On $\[p_(upright("coll"))\,p_(upright("stop"))\]$ (when $p_(upright("stop")) > p_(upright("coll"))$), $s_(upright("eq"))\(p\)gt.eq q_y$, so $V\(dot.op thin\;p\)$ decreases strictly on $\[- q_y\,q_y\]$ with minimum $V_(+)\(p\)$. Hence $integral_s^(q_y) e^(- 2 V\(w\;p\)\/h) thin d w lt.eq 2 q_y e^(- 2 V_(+)\(p\)\/h)$, $J_(+)\(p\)lt.eq frac(4 c q_y, h) e^(- 2 V_(+)\(p\)\/h) R\(p\)$, and $frac(e^(2 V_(+)\(p\)\/h), R\(p\)) J_(+)\(p\)lt.eq frac(4 c q_y, h)$. Integrating over $\[p_(upright("coll"))\,p_(upright("stop"))\]$ and dividing by $T_(upright("yield")) = Theta\(c h^(1\/2) e^(2 V_0\/h)\)$ gives an exponentially small $O\(h^(- 3\/2) e^(- 2 V_0\/h)\)$ contribution.

#emph[Indirect $U$ tail:] For $u in\[0\,p_(upright("coll")) and p_(upright("stop"))\]$, splitting $J_(-)\(u\)$ at $s = s_(upright("eq"))\(u\)$ yields $J_(-)\(u\)lt.eq frac(2 c, h)\(2 q_y\)^2 + frac(4 c q_y, h) Z_0 e^(2 V_(+)\(u\)\/h) lt.eq C h^(- 1) e^(2 V_0\/h) lt.eq C' h^(- 3\/2) T_(upright("yield"))$ (by (4.15)), while $e^(2 V_(+)\/h) / R J_(+) lt.eq frac(2 c, h) Z_0 e^(2 V_0\/h) lt.eq C' h^(- 1) T_(upright("yield"))$\; combining with (4.16) gives $Q\(u\)lt.eq C_2 h^(- 5\/2) T_(upright("yield"))$. For $u in\[p_(upright("coll"))\,p_(upright("stop"))\]$, monotonicity of $V\(dot.op thin\;u\)$ gives $V\(s\;u\)- V\(w\;u\)lt.eq 0$ for $- q_y lt.eq w lt.eq s lt.eq q_y$, so $J_(-)\(u\)lt.eq frac(8 c q_y^2, h) = O\(h^(- 1)\)$\; together with (4.16) and $e^(2 V_(+)\/h) / R J_(+) lt.eq frac(4 c q_y, h)$, $Q\(u\)lt.eq C'_2 h^(- 2) lt.eq C_2 h^(- 5\/2) T_(upright("yield"))$ uniformly on $\[0\,p_(upright("stop"))\]$. Since $phi.alt lt.eq 0$, $U\(p\)lt.eq integral_0^p Q\(u\)thin d u lt.eq C_2 p_(upright("stop")) h^(- 5\/2) T_(upright("yield"))$. Combining (4.16) with $V_(-)\(p\)- V_(+)\(p\)= 2 b k q_y p$ gives $frac(e^(2 V_(+)\(p\)\/h), R\(p\)) lt.eq\(c'_0 h\)^(- 1) e^(- 4 b k q_y p\/h)$, whence

$ 1 / T_(upright("yield")) integral_(p_L)^(p_(upright("stop"))) frac(e^(2 V_(+)\(p\)\/h), R\(p\)) U\(p\)thin d p lt.eq frac(C_2 p_(upright("stop")), c'_0 h^(7\/2)) integral_(p_L)^oo e^(- 4 b k q_y p\/h) thin d p = O #h(-0.167em) (h^(- 5\/2) thin e^(- 4 / lambda\(S_(upright("yield"))\/epsilon\)^(1\/4))) . $

#strong[Step 2 (Inner expansion on $\[0\,p_L\]$ and cancellation).] Introduce the stretched coordinate

$ y := frac(2 b k q_y, h) thin p in\[0\,Y_epsilon\]\,#h(2em) Y_epsilon := frac(2 b k q_y, h) thin p_L = 2 / lambda (S_(upright("yield")) / epsilon)^(1\/4) arrow.r oo . $

The common quadratic barrier shift $frac(b^2 k, a h) p^2 = frac(epsilon y^2, 4 S_(upright("yield")))$ obeys $frac(epsilon Y_epsilon^2, 4 S_(upright("yield"))) = 1 / lambda^2\(epsilon\/S_(upright("yield"))\)^(1\/2) arrow.r 0$ uniformly on $\[0\,Y_epsilon\]$ and enters $V_plus.minus\(p\)$ with the same sign:

#num-eq("4.17")[
$ frac(2 V_plus.minus\(p\), h) = frac(2 V_0, h) minus.plus y + frac(epsilon y^2, 4 S_(upright("yield"))) . $
]

In terms of Dawson's integral $F_D\(x\):= e^(- x^2) integral_0^x e^(t^2) thin d t = frac(1, 2 x) + O\(x^(- 3)\)$,

$ R\(p\)= sqrt(frac(h, a k)) #scale(x: 180%, y: 180%)[\(] e^(2 V_(+)\(p\)\/h) F_D\(a_p\)+ e^(2 V_(-)\(p\)\/h) F_D\(b_p\)#scale(x: 180%, y: 180%)[\)]\,#h(2em) a_p\,b_p := sqrt(frac(a k, h)) #scale(x: 120%, y: 120%)[\(] q_y minus.plus s_(upright("eq"))\(p\)#scale(x: 120%, y: 120%)[\)] . $

Using $s_(upright("eq"))\(p\)\/q_y = frac(epsilon y, 2 S_(upright("yield")))$, uniform expansion of $F_D\(a_p\)\,F_D\(b_p\)$ on $\[0\,Y_epsilon\]$ yields

#num-eq("4.18")[
$ R\(p\)= frac(h, a k q_y) thin e^(2 V_0\/h) e^(frac(epsilon y^2, 4 S_(upright("yield")))) cosh\(y\)thin #scale(x: 180%, y: 180%)[\(] 1 + O #h(-0.167em) #scale(x: 120%, y: 120%)[\(] epsilon / S_(upright("yield"))\(1 + y\)#scale(x: 120%, y: 120%)[\)] #scale(x: 180%, y: 180%)[\)] . $
]

By (4.9), $e^(Phi\(p\)) =\(R\(p\)\/R\(0\)\)^(- lambda)$ becomes

#num-eq("4.19")[
$ e^(Phi\(p\)) =\(cosh y\)^(- lambda) thin e^(- frac(lambda epsilon y^2, 4 S_(upright("yield")))) #scale(x: 180%, y: 180%)[\(] 1 + O #h(-0.167em) #scale(x: 120%, y: 120%)[\(] epsilon / S_(upright("yield"))\(1 + y\)#scale(x: 120%, y: 120%)[\)] #scale(x: 180%, y: 180%)[\)] =\(cosh y\)^(- lambda) #scale(x: 180%, y: 180%)[\(] 1 + O #h(-0.167em) #scale(x: 120%, y: 120%)[\(] epsilon / S_(upright("yield"))\(1 + y + y^2\)#scale(x: 120%, y: 120%)[\)] #scale(x: 180%, y: 180%)[\)] . $
]

For $J_(+)\(p\)$, on $s_(upright("eq"))\(p\)lt.eq s lt.eq w lt.eq q_y$ monotonicity gives $V\(s\;p\)lt.eq V\(w\;p\)$, so the upper subinterval contributes at most $frac(2 c^2, epsilon)\(2 q_y\)^2 = O\(c^2\/epsilon\)$ (exponentially negligible relative to $T_(upright("yield"))$). Near $s = - q_y$, the inner integral $integral_s^(q_y) e^(- 2 V\(w\;p\)\/h) thin d w$ traverses the full Gaussian well $s_(upright("eq"))\(p\)$ and equals $Z_0\(1 + O\(e^(- c_0 S_(upright("yield"))\/epsilon)\)\)$ (twice the half-Gaussian $1 / 2 Z_0$ in $T_(upright("yield"))$). Symmetrically for $J_(-)\(p\)$ near $s = + q_y$, comparing with (4.15) gives uniformly on $\[0\,Y_epsilon\]$:

#num-eq("4.20")[
$ J_plus.minus\(p\)= 2 thin T_(upright("yield")) thin e^(plus.minus y) e^(frac(epsilon y^2, 4 S_(upright("yield")))) #scale(x: 180%, y: 180%)[\(] 1 + O #h(-0.167em) #scale(x: 120%, y: 120%)[\(] epsilon / S_(upright("yield"))\(1 + y\)#scale(x: 120%, y: 120%)[\)] #scale(x: 180%, y: 180%)[\)] . $
]

In $Q\(p\)=\(e^(2 V_(+)\/h) J_(+) + e^(2 V_(-)\/h) J_(-)\)\/R\(p\)$, the factors $e^(minus.plus y) e^(plus.minus y) = 1$ cancel, giving

$ Q\(p\)thin d p = frac(2 lambda T_(upright("yield")), cosh y) thin d y thin #scale(x: 180%, y: 180%)[\(] 1 + O #h(-0.167em) #scale(x: 120%, y: 120%)[\(] epsilon / S_(upright("yield"))\(1 + y + y^2\)#scale(x: 120%, y: 120%)[\)] #scale(x: 180%, y: 180%)[\)]\,#h(2em) frac(e^(2 V_(+)\(p\)\/h), R\(p\)) thin d p = lambda / 2\(1 - tanh y\)thin d y thin #scale(x: 180%, y: 180%)[\(] 1 + O #h(-0.167em) #scale(x: 120%, y: 120%)[\(] epsilon / S_(upright("yield"))\(1 + y\)#scale(x: 120%, y: 120%)[\)] #scale(x: 180%, y: 180%)[\)] . $

Substituting into $U\(p\)= e^(Phi\(p\)) integral_0^p e^(- Phi\(u\)) Q\(u\)thin d u$ yields

$ frac(U\(p\), T_(upright("yield"))) = 2 lambda\(cosh y\)^(- lambda) #h(-0.167em) (integral_0^y \( cosh t \)^(lambda - 1) thin d t) #scale(x: 180%, y: 180%)[\(] 1 + O #h(-0.167em) #scale(x: 120%, y: 120%)[\(] epsilon / S_(upright("yield"))\(1 + y + y^2\)#scale(x: 120%, y: 120%)[\)] #scale(x: 180%, y: 180%)[\)] . $

Since $integral_0^oo\(1 + y + y^2\)\(cosh y\)^(- lambda)\(integral_0^y\(cosh t\)^(lambda - 1) thin d t\)thin d y < oo$ for every $lambda > 0$ and truncating at $Y_epsilon arrow.r oo$ incurs stretched-exponential error, (4.8) becomes

#num-eq("4.21")[
$ frac(A\(0\), T_(upright("yield"))) = lambda^2 integral_0^oo\(1 - tanh y\)\(cosh y\)^(- lambda) #h(-0.167em) (integral_0^y \( cosh t \)^(lambda - 1) thin d t) #h(-0.167em) d y + lambda integral_0^oo frac(d y, cosh y) + O #h(-0.167em) (epsilon / S_(upright("yield"))) . $
]

Integrating the $- tanh y$ term by parts with $lambda\(cosh y\)^(- lambda) tanh\(y\)thin d y = d #scale(x: 120%, y: 120%)[\(] -\(cosh y\)^(- lambda) #scale(x: 120%, y: 120%)[\)]$ and $F\(y\):= integral_0^y\(cosh t\)^(lambda - 1) thin d t$ (noting $\(cosh y\)^(- lambda) F\(y\)arrow.r 0$ as $y arrow.r oo$ and $F\(0\)= 0$) gives

$ - lambda^2 integral_0^oo\(cosh y\)^(- lambda) tanh\(y\)thin F\(y\)thin d y = - lambda integral_0^oo frac(d y, cosh y)\, $

which cancels $+ lambda integral_0^oo frac(d y, cosh y)$ in (4.21) identically. Adding $1$ from $T_(upright("yield"))\/T_(upright("yield"))$ establishes (4.12) and the first representation in (4.13).

#strong[Step 3 (Elliptic representation and asymptotics).] Substitute $r := log cosh y in\(0\,oo\)$ and $s := log cosh t in\(0\,r\)$ in (4.13), so $d y = d r\/sqrt(1 - e^(- 2 r))$ and $d t = d s\/sqrt(1 - e^(- 2 s))$. Setting $u := r - s in\(0\,oo\)$ and applying Tonelli's theorem gives

$ C_(upright("od"))\(lambda\)- 1 = lambda^2 integral_0^oo e^(- lambda u) #h(-0.167em) (integral_0^oo frac(e^(- s) thin d s, sqrt(\(1 - e^(- 2 s)\)\(1 - e^(- 2 u) e^(- 2 s)\)))) #h(-0.167em) d u . $

Substituting $x := e^(- s) in\(0\,1\)$ identifies the inner integral with $K\(e^(- u)\)= integral_0^1\[\(1 - x^2\)\(1 - e^(- 2 u) x^2\)\]^(- 1\/2) thin d x$ (modulus $k = e^(- u)$, @OlverLozierBoisvertClark2010[§19.2]), proving the second form in (4.13). From this:

- #emph[Lower bound:] $1 - e^(- 2 u) x^2 < 1$ implies $K\(e^(- u)\)> pi / 2$ for all $u > 0$, whence $C_(upright("od"))\(lambda\)> 1 + pi / 2 lambda$ (at $lambda = 1\/9$, $1 + pi\/18 approx 1.17453$ and direct evaluation gives $1.17864204 dots.h$).

- #emph[Closed forms:] At $lambda = 1$, $C_(upright("od"))\(1\)= 1 + integral_0^oo frac(y, cosh y) thin d y = 1 + 2 sum_(n = 0)^oo frac(\(- 1\)^n, \(2 n + 1\)^2) = 1 + 2 G$. At $lambda = 2$, $C_(upright("od"))\(2\)= 1 + 4 integral_0^oo frac(sinh y, cosh^2 y) thin d y = 5$. At $lambda = 4$, $integral_0^y cosh^3 t thin d t = sinh y + 1 / 3 sinh^3 y$ and $u =\(cosh y\)^(- 1)$ give $integral_0^oo frac(sinh y, cosh^4 y) thin d y = 1 / 3$ and $integral_0^oo frac(sinh^3 y, cosh^4 y) thin d y = 2 / 3$, so $C_(upright("od"))\(4\)= 1 + 16\(1 / 3 + 2 / 9\)= 89 / 9$.

- #emph[Large-$lambda$ asymptotics:] Writing $x = cos phi$ with $k := e^(- u)$ and $k' := sqrt(1 - e^(- 2 u))$ gives $K\(e^(- u)\)= integral_0^(pi\/2)\(k' ""^2 + k^2 sin^2 phi\)^(- 1\/2) thin d phi$. On $u in\(0\,log 2\]$, $2 / pi phi lt.eq sin phi lt.eq phi$ and $phi^2 - sin^2 phi lt.eq 1 / 3 phi^4$ imply $#scale(x: 120%, y: 120%)[\|]\(k' ""^2 + k^2 sin^2 phi\)^(- 1\/2) -\(k' ""^2 + k^2 phi^2\)^(- 1\/2) #scale(x: 120%, y: 120%)[\|] lt.eq C phi$ uniformly, while $integral_0^(pi\/2)\(k' ""^2 + k^2 phi^2\)^(- 1\/2) thin d phi = 1 / k "arsinh" #h(-0.167em) (frac(k pi, 2 k')) = 1 / 2 log\(1\/u\)+ O\(1\)$ (cf. @OlverLozierBoisvertClark2010[§19.12]). Since $K\(e^(- u)\)in\[pi / 2\,K\(1 / 2\)\]$ on $u > log 2$, splitting (4.13) at $u = log 2$ gives

  $ C_(upright("od"))\(lambda\)- 1 = lambda^2 integral_0^(log 2) e^(- lambda u) #h(-0.167em) (1 / 2 log 1 / u + O \( 1 \)) #h(-0.167em) d u + O\(lambda e^(- lambda log 2)\)= 1 / 2 lambda log lambda + O\(lambda\)#h(2em)\(lambda arrow.r oo\). $
]

== A.8 Hardening Transition and Crossover Limits (Theorem 4)
#proof-block(label-text: [Proof of Theorem 4.], ends-with-block: false)[
Write $h := epsilon\/c$, $a := 1 - theta > 0$, $beta_h := alpha - theta = - b$, and split $A\(0\)= A_U\(0\)+ A_J\(0\)$ in (4.8), where

$ A_U\(0\):= integral_0^(p_(upright("ult"))) frac(e^(2 V_(+)\(p\)\/h), R\(p\)) U\(p\)thin d p\,#h(2em) A_J\(0\):= integral_0^(p_(upright("ult"))) frac(e^(2 V_(+)\(p\)\/h), R\(p\)) J_(+)\(p\)thin d p . $

#strong[Part 1 (Fixed hardening $alpha in\[0\,1\)$).] For $alpha < theta$, Theorem 3 gives $bb(E)_0\[tau_(upright("ult"))\]\/T_(upright("yield")) arrow.r C_(upright("od"))\(lambda\)in\(1\,oo\)$, so $epsilon log bb(E)_0\[tau_(upright("ult"))\]arrow.r S_(upright("yield"))$. The critical case $alpha = theta$ follows from Part 2 since $epsilon log\(epsilon^(- 2)\)arrow.r 0$.

Now fix $alpha > theta$, so $beta_h > 0$ and $s_(upright("eq"))\(p\)= - beta_h / a p lt.eq 0$ on $\[0\,p_(upright("ult"))\]$. For every $p in\[0\,p_(upright("ult"))\]$, $V\(dot.op thin\;p\)$ attains its maximum on $\[- q_y\,q_y\]$ at $s = + q_y$ with slope $0 < a k q_y lt.eq V'\(+ q_y\;p\)lt.eq M_1 := a k q_y + beta_h k p_(upright("ult"))$. Convexity gives $V\(s\;p\)gt.eq V_(+)\(p\)- M_1\(q_y - s\)$, whence

$ frac(h, 2 M_1) #scale(x: 120%, y: 120%)[\(] 1 - e^(- 4 M_1 q_y\/h) #scale(x: 120%, y: 120%)[\)] thin e^(2 V_(+)\(p\)\/h) lt.eq R\(p\)lt.eq 2 q_y thin e^(2 V_(+)\(p\)\/h) #h(2em) forall p in\[0\,p_(upright("ult"))\]. $

Hence $\|epsilon log R\(p\)- 2 c V_(+)\(p\)\|lt.eq C epsilon log\(1\/epsilon\)arrow.r 0$ and $epsilon log\(e^(2 V_(+)\(p\)\/h)\/R\(p\)\)arrow.r 0$ uniformly on $\[0\,p_(upright("ult"))\]$. By (4.9) and $a / beta_h\(V_(+)\(p\)- V_0\)= a k q_y p + 1 / 2 beta_h k p^2 = V_(upright("cons"))\(q_y + p\)- V_0$,

#num-eq("4.27")[
$ epsilon Phi\(p\)= a / beta_h thin epsilon log frac(R\(p\), R\(0\)) arrow.r 2 c #scale(x: 120%, y: 120%)[\(] V_(upright("cons"))\(q_y + p\)- V_0 #scale(x: 120%, y: 120%)[\)] #h(2em) upright("uniformly on ") p in\[0\,p_(upright("ult"))\]. $
]

Let $m\(u\):= min_(\|s\|lt.eq q_y) V\(s\;u\)$, which equals $0$ on $\[0\,a / beta_h q_y\]$ and $V_(-)\(u\)$ for $u > a / beta_h q_y$. By Laplace's principle on the integration triangles of $J_plus.minus\(u\)$ (for $u > a / beta_h q_y$, $V\(dot.op thin\;u\)$ increases on $\[- q_y\,q_y\]$ so $max_(s lt.eq w)\(V\(s\;u\)- V\(w\;u\)\)= 0 = V_(-)\(u\)- m\(u\)$),

$ lim_(epsilon arrow.b 0) epsilon log J_(-)\(u\)= 2 c #scale(x: 120%, y: 120%)[\(] V_(+)\(u\)- m\(u\)#scale(x: 120%, y: 120%)[\)]\,#h(2em) lim_(epsilon arrow.b 0) epsilon log J_(+)\(u\)= 2 c #scale(x: 120%, y: 120%)[\(] V_(-)\(u\)- m\(u\)#scale(x: 120%, y: 120%)[\)] $

uniformly on $\[0\,p_(upright("ult"))\]$. Thus $lim_(epsilon arrow.b 0) epsilon log A_J\(0\)= max_(0 lt.eq p lt.eq p_(upright("ult"))) 2 c\(V_(-)\(p\)- m\(p\)\)= S_(upright("yield"))$, while both terms in $Q\(u\)=\(e^(2 V_(+)\/h) J_(+) + e^(2 V_(-)\/h) J_(-)\)\/R$ share the same exponent:

#num-eq("4.28")[
$ lim_(epsilon arrow.b 0) epsilon log Q\(u\)= 2 c #scale(x: 120%, y: 120%)[\(] V_(-)\(u\)- m\(u\)#scale(x: 120%, y: 120%)[\)] #h(2em) upright("uniformly on ") u in\[0\,p_(upright("ult"))\]. $
]

Laplace's principle on the simplex ${ 0 lt.eq u lt.eq p lt.eq p_(upright("ult")) }$ then gives

$ lim_(epsilon arrow.b 0) epsilon log A_U\(0\)= max_(0 lt.eq u lt.eq p lt.eq p_(upright("ult"))) #scale(x: 180%, y: 180%)[{] 2 c #scale(x: 120%, y: 120%)[\(] V_(upright("cons"))\(q_y + p\)- V_(upright("cons"))\(q_y + u\)#scale(x: 120%, y: 120%)[\)] + 2 c #scale(x: 120%, y: 120%)[\(] V_(-)\(u\)- m\(u\)#scale(x: 120%, y: 120%)[\)] #scale(x: 180%, y: 180%)[}] . $

Now $u mapsto - V_(upright("cons"))\(q_y + u\)+ V_(-)\(u\)- m\(u\)$ is strictly decreasing on $\[0\,p_(upright("ult"))\]$: on $\(0\,a / beta_h q_y\)$ its derivative is $-\(a k q_y + beta_h k u\)- beta_h k\(q_y - beta_h / a u\)< 0$, and on $\(a / beta_h q_y\,p_(upright("ult"))\]$ we have $V_(-)\(u\)- m\(u\)equiv 0$ so its derivative is $- V'_(upright("cons"))\(q_y + u\)< 0$. Meanwhile $p mapsto V_(upright("cons"))\(q_y + p\)$ is strictly increasing. The unique global maximum occurs at $\(u\,p\)=\(0\,p_(upright("ult"))\)$ with value $2 c V_(upright("cons"))\(q_(upright("ult"))\)> S_(upright("yield"))$. Combining $bb(E)_0\[tau_(upright("ult"))\]= T_(upright("yield")) + A_J\(0\)+ A_U\(0\)$ (whose three positive terms have logarithmic limits $S_(upright("yield"))$, $S_(upright("yield"))$, and $2 c V_(upright("cons"))\(q_(upright("ult"))\)$ respectively) yields $lim_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_(upright("ult"))\]= max #scale(x: 120%, y: 120%)[\(] S_(upright("yield"))\,thin S_(upright("yield"))\,thin 2 c V_(upright("cons"))\(q_(upright("ult"))\)#scale(x: 120%, y: 120%)[\)] = 2 c V_(upright("cons"))\(q_(upright("ult"))\)$, proving (4.22).

#strong[Part 2 (Critical hardening $alpha = theta$).] Here $s_(upright("eq"))\(p\)equiv 0$, so $V\(s\;p\)= V\(s\;0\)$, $V_(+) = V_(-) = V_0$, $R\(p\)equiv R_0$, $J_plus.minus\(p\)equiv J_0$, $phi.alt equiv 0$, $Phi equiv 0$, and $Q\(p\)equiv 2 e^(2 V_0\/h) / R_0 J_0$. Direct integration of (4.6) gives $U\(p\)= 2 e^(2 V_0\/h) / R_0 J_0 p$ and

$ A\(0\)= (e^(2 V_0\/h) / R_0)^2 J_0 p_(upright("ult"))^2 + e^(2 V_0\/h) / R_0 J_0 p_(upright("ult")) $

for all $epsilon > 0$. Substituting $R_0 = frac(h, a k q_y) e^(2 V_0\/h)\(1 + O\(epsilon\/S_(upright("yield"))\)\)$ and $J_0 = 2 T_(upright("yield"))\(1 + O\(epsilon\/S_(upright("yield"))\)\)$ yields (4.23).

#strong[Part 3 (Fixed $xi$, $alpha - theta = O\(epsilon\)$).] If $xi = 0$, Part 2 gives $frac(epsilon, Delta Lambda) log\(bb(E)_0\[tau_(upright("ult"))\]\/T_(upright("yield"))\)= O\(epsilon log\(1\/epsilon\)\)arrow.r 0 = cal(F)_(upright("LD"))\(0\)$. For fixed $xi eq.not 0$, set $beta_h = frac(xi epsilon, 2 c k q_y p_(upright("ult")))$ and $p = p_(upright("ult")) x$ ($x in\[0\,1\]$). Uniformly on $\[0\,1\]$, $s_(upright("eq"))\(p_(upright("ult")) x\)= O\(h\)$ and $frac(2 V_plus.minus\(p_(upright("ult")) x\), h) = frac(2 V_0, h) plus.minus xi x + O\(h\)$. Repeating (4.18) and (4.20) uniformly on $\[0\,1\]$ gives

$ R\(p_(upright("ult")) x\)= frac(h, a k q_y) e^(2 V_0\/h) cosh\(xi x\)#scale(x: 120%, y: 120%)[\(] 1 + O\(h\)#scale(x: 120%, y: 120%)[\)]\,#h(2em) J_plus.minus\(p_(upright("ult")) x\)= 2 T_(upright("yield")) thin e^(minus.plus xi x) #scale(x: 120%, y: 120%)[\(] 1 + O\(h\)#scale(x: 120%, y: 120%)[\)]\, $

$ Q\(p_(upright("ult")) x\)= frac(4 a k q_y, h cosh\(xi x\)) thin T_(upright("yield")) #scale(x: 120%, y: 120%)[\(] 1 + O\(h\)#scale(x: 120%, y: 120%)[\)]\, $

and (4.9) gives $epsilon Phi\(p_(upright("ult")) x\)= Psi_xi\(x\)+ O\(h\)$ uniformly with $Psi_xi\(x\):= 2 c a F_y p_(upright("ult")) frac(log cosh\(xi x\), xi)$. Since $e^(2 V_(+)\/h) / R$ and $Q / T_(upright("yield"))$ are $Theta\(h^(- 1)\)$, $epsilon log\(A_J\(0\)\/T_(upright("yield"))\)arrow.r 0$, while Laplace's principle on ${ 0 lt.eq s lt.eq x lt.eq 1 }$ gives

$ lim_(epsilon arrow.b 0) epsilon log frac(A_U\(0\), T_(upright("yield"))) = max_(0 lt.eq s lt.eq x lt.eq 1) #scale(x: 120%, y: 120%)[\(] Psi_xi\(x\)- Psi_xi\(s\)#scale(x: 120%, y: 120%)[\)] = cases(delim: "{", 0\, & xi < 0 upright(" (") Psi_xi upright(" strictly decreasing)")\,, Psi_xi\(1\)= 2 c a F_y p_(upright("ult")) frac(log cosh xi, xi)\, & xi > 0 upright(" (") Psi_xi upright(" strictly increasing)") .) $

Combining the three positive terms in $bb(E)_0\[tau_(upright("ult"))\]\/T_(upright("yield")) = 1 + A_J\(0\)\/T_(upright("yield")) + A_U\(0\)\/T_(upright("yield"))$ yields $lim_(epsilon arrow.b 0) epsilon log\(bb(E)_0\[tau_(upright("ult"))\]\/T_(upright("yield"))\)= max\(0\,thin 0\,thin max\(0\,Psi_xi\(1\)\)\)= Delta Lambda thin cal(F)_(upright("LD"))\(xi\)$, proving (4.24).

#strong[Part 4 (Fixed $sigma$, $alpha - theta = O\(epsilon^2\)$).] Set $beta_h = frac(sigma epsilon^2, 2 c^2 a k^2 q_y^2 p_(upright("ult"))^2)$, so $xi = frac(sigma h, a k q_y p_(upright("ult"))) = O\(h\)$ and $frac(2 V_plus.minus\(p_(upright("ult")) x\), h) = frac(2 V_0, h) plus.minus xi x + frac(beta_h^2 k p_(upright("ult"))^2 x^2, a h)$ with the common quadratic shift $O\(h^3\)$ uniformly on $\[0\,1\]$. Using $sinh\(xi x\)= xi x\(1 + O\(h^2\)\)$ and $R\(p_(upright("ult")) x\)= frac(h, a k q_y) e^(2 V_0\/h)\(1 + O\(h\)\)$, we obtain uniformly on $\[0\,1\]$:

$ phi.alt\(p_(upright("ult")) x\)thin p_(upright("ult")) = frac(2 e^(2 V_0\/h) exp #scale(x: 120%, y: 120%)[\(] frac(beta_h^2 k p_(upright("ult"))^2 x^2, a h) #scale(x: 120%, y: 120%)[\)] sinh\(xi x\), R\(p_(upright("ult")) x\)) thin p_(upright("ult")) = 2 sigma x + O\(h\)arrow.r.double.long Phi\(p_(upright("ult")) x\)= sigma x^2 + O\(h\)\, $

$ frac(e^(2 V_(+)\(p_(upright("ult")) x\)\/h), R\(p_(upright("ult")) x\)) = frac(a k q_y, h) #scale(x: 120%, y: 120%)[\(] 1 + O\(h\)#scale(x: 120%, y: 120%)[\)]\,#h(2em) J_(+)\(p_(upright("ult")) x\)= 2 T_(upright("yield")) #scale(x: 120%, y: 120%)[\(] 1 + O\(h\)#scale(x: 120%, y: 120%)[\)]\,#h(2em) Q\(p_(upright("ult")) x\)= frac(4 a k q_y, h) T_(upright("yield")) #scale(x: 120%, y: 120%)[\(] 1 + O\(h\)#scale(x: 120%, y: 120%)[\)] . $

Evaluating $A_J\(0\)$ and $A_U\(0\)$ after integration (noting $U\(0\)= 0$ while $J_(+)\(0\)> 0$) gives

$ frac(A_J\(0\), T_(upright("yield"))) = p_(upright("ult")) integral_0^1 e^(2 V_(+)\/h) / R thin J_(+) / T_(upright("yield")) thin d x = frac(2 a k q_y p_(upright("ult")), h) #scale(x: 120%, y: 120%)[\(] 1 + O\(h\)#scale(x: 120%, y: 120%)[\)] = O\(h^(- 1)\)\, $

$ frac(A_U\(0\), T_(upright("yield"))) & = p_(upright("ult"))^2 (frac(a k q_y, h)) (frac(4 a k q_y, h)) #h(-0.167em) (integral_0^1 e^(sigma x^2) #h(-0.167em) (integral_0^x e^(- sigma s^2) thin d s) #h(-0.167em) d x) #scale(x: 120%, y: 120%)[\(] 1 + O\(h\)#scale(x: 120%, y: 120%)[\)]\
 & = 2 (frac(c a F_y p_(upright("ult")), epsilon))^2 cal(M)\(sigma\)#scale(x: 120%, y: 120%)[\(] 1 + O\(h\)#scale(x: 120%, y: 120%)[\)] . $

Since $1 + A_J\(0\)\/T_(upright("yield")) = O\(h\)thin A_U\(0\)\/T_(upright("yield"))$, dividing by $2\(c a F_y p_(upright("ult"))\/epsilon\)^2$ and sending $epsilon arrow.b 0$ proves (4.25).

Finally, for the tails (4.26): at $sigma = 0$, $cal(M)\(0\)= 2 integral_0^1 x thin d x = 1$. As $sigma arrow.r + oo$, split the outer integral as $cal(M)\(sigma\)= 2 integral_0^(1\/2) + 2 integral_(1\/2)^1$. On $\[0\,1\/2\]$, $integral_0^x e^(- sigma s^2) thin d s lt.eq frac(sqrt(pi), 2 sqrt(sigma))$ and $e^(sigma x^2) lt.eq e^(sigma\/4)$, so $2 integral_0^(1\/2) = O\(sigma^(- 1\/2) e^(sigma\/4)\)$. On $\[1\/2\,1\]$, the Gaussian tail approximation $integral_0^x e^(- sigma s^2) thin d s = frac(sqrt(pi), 2 sqrt(sigma)) #scale(x: 120%, y: 120%)[\(] 1 + O\(e^(- sigma\/4)\)#scale(x: 120%, y: 120%)[\)]$ holds uniformly in $x in\[1\/2\,1\]$, while integrating $integral_(1\/2)^1 frac(1, 2 sigma x) thin d\(e^(sigma x^2)\)$ by parts gives $integral_(1\/2)^1 e^(sigma x^2) thin d x = frac(e^sigma, 2 sigma)\(1 + O\(sigma^(- 1)\)\)$\; combining both intervals yields $cal(M)\(sigma\)= sqrt(pi) / 2 sigma^(- 3\/2) e^sigma\(1 + O\(sigma^(- 1)\)\)$. For $sigma = - mu < 0$, setting $u = sqrt(mu) thin x$ and $v = sqrt(mu) thin s$ gives $cal(M)\(- mu\)= 2 / mu integral_0^(sqrt(mu)) F_D\(u\)thin d u$\; equivalently, substituting $s = x sqrt(1 - z)$ ($z in\[0\,1\]$) and integrating over $x in\[0\,1\]$ first gives

$ cal(M)\(- mu\)= integral_0^1 1 / sqrt(1 - z) #h(-0.167em) (integral_0^1 x thin e^(- mu z x^2) thin d x) #h(-0.167em) d z = frac(1, 2 mu) integral_0^1 frac(1 - e^(- mu z), z sqrt(1 - z)) thin d z . $

Splitting $1 / sqrt(1 - z) = 1 + #scale(x: 120%, y: 120%)[\(] 1 / sqrt(1 - z) - 1 #scale(x: 120%, y: 120%)[\)]$ gives $integral_0^1 frac(1 - e^(- mu z), z) thin d z = log mu + gamma_E + O\(mu^(- 1) e^(- mu)\)$ and $integral_0^1 frac(1 - e^(- mu z), z) #scale(x: 120%, y: 120%)[\(] 1 / sqrt(1 - z) - 1 #scale(x: 120%, y: 120%)[\)] thin d z = integral_0^1 frac(1 - sqrt(1 - z), z sqrt(1 - z)) thin d z + O\(mu^(- 1)\)= log 4 + O\(mu^(- 1)\)$ (via $w = sqrt(1 - z)$), proving $cal(M)\(- mu\)= frac(1, 2 mu)\(log\(4 mu\)+ gamma_E + O\(mu^(- 1)\)\)$ as $mu arrow.r + oo$.
]

== A.9 Frame Action Estimates (Work--Energy Bound (5.4) and Proposition 3)
#proof-block(label-text: [Derivation of the Work--Energy Bound (5.4).], ends-with-block: false)[
Under proportional damping $upright(bold(C)) = c upright(bold(M))$ ($c > 0$) with $M_(upright("tot")) = sum_(i = 1)^N m_i$, let $T^(*) in\(0\,T\]$ be the first time a control $u in L^2\(0\,T\)$ hits $max_j\|d_j\(t\)\|\/d_(j\,upright("coll")) = 1$, say at story $i$. Applying Cauchy--Schwarz to the base-excitation power gives $\(upright(bold(1))^T upright(bold(M)) dot(upright(bold(u)))\)^2 lt.eq M_(upright("tot")) thin dot(upright(bold(u)))^T upright(bold(M)) dot(upright(bold(u)))$, so completing the square in the $N$-DOF energy balance yields $I_T\[u\]gt.eq frac(2 c, M_(upright("tot")))\(H^(\(N\))\(T^(*)\)+ D_p^(\(N\))\(T^(*)\)\)$. At $T^(*)$, every non-collapsing story $j eq.not i$ satisfies $\|d_j\(T^(*)\)\|lt.eq d_(j\,upright("coll"))$ and therefore contributes nonnegative stored elastic energy plus accumulated plastic dissipation $gt.eq V_(upright("cons")\,j)\(d_j\(T^(*)\)\)gt.eq 0$ (by the scalar minimization of Proposition 1 inside its collapse interval), while story $i$ contributes at least $V_(upright("cons")\,i)\(d_(i\,upright("coll"))\)= Delta V_i$. Dropping kinetic energy and all $j eq.not i$ terms gives (5.4).
]

#strong[Exact Rational Calculations for Remark 5.1.] On the counterexample frame ($N = 2$, $m_1 = m_2 = 1$, $M_(upright("tot")) = 2$, $upright(bold(C)) = upright(bold(I))$, $k_1 = k_2 = 10$, $theta_1 = theta_2 = 0.9$, $alpha_1 = alpha_2 = 0$, $d_(y 1) = d_(y 2) = 1$), we have $\(1 - theta_i\)k_i = 1$ and $upright(bold(K))_(upright("eff")) = mat(delim: "(", 2, - 1; - 1, 1)$. Solving $upright(bold(A)) bold(Sigma) + bold(Sigma) upright(bold(A))^T + upright(bold(b)) upright(bold(b))^T = upright(bold(0))$ yields the exact rational virgin drift covariance

$ upright(bold(D)) := upright(bold(H)) bold(Sigma) upright(bold(H))^T = 1 / 22 mat(delim: "(", 17, 8; 8, 5)\,#h(2em) "Var"\(d_1\)= 17 / 22\,#h(2em) "Var"\(d_2\)= 5 / 22\, $

whence $S_(y\,1) = 11 / 17 approx 0.647059 = S_min$ and the unrestricted Story-2 hyperplane cost is $S_(y\,2) = 11 / 5 = 2.200000$. Its unconstrained minimizer on ${ d_2 = 1 }$ has $d_1 = 8 / 5 > 1$, violating Story 1's virgin yield wall; minimizing the drift-endpoint quadratic form $1 / 2 upright(bold(d))^T upright(bold(D))^(- 1) upright(bold(d))$ subject to $\|d_1\|lt.eq 1\,d_2 = 1$ gives the strictly higher constrained Story-2-first lower bound

$ min_(\|d_1\|lt.eq 1) 11 / 21 #scale(x: 120%, y: 120%)[\(] 5 d_1^2 - 16 d_1 + 17 #scale(x: 120%, y: 120%)[\)] = 22 / 7 approx 3.142857 > 11 / 5 = 2.200000 . $

Meanwhile $Delta V_1 = Delta V_2 = frac(1 - 0.9, 2 times 0.9) dot.op 10 = 5 / 9$, giving $S_(upright("CS")) = frac(2\(1\), 2) dot.op 5 / 9 = 5 / 9 approx 0.555556 < 11 / 17 = S_min$. The exact Story-1 first-yield instanton is $upright(bold(x))_1^(*) =\(u_1^(*)\,u_2^(*)\,v_1^(*)\,v_2^(*)\)^T =\(1\,thin 25 / 17\,thin 0\,thin 2 / 17\)^T$, whose total mechanical energy is $H\(upright(bold(x))_1^(*)\)= 1 / 2\(0 + 4 / 289 + 1 + 64 / 289\)= 21 / 34 approx 0.617647 > 5 / 9 = Delta V_1$.

#proof-block(label-text: [Proof of Proposition 3.], ends-with-block: false)[
#strong[Step 1 (Conditional-expectation rebound identity).] Fix $i in arg min_(1 lt.eq k lt.eq N) S_(y\,k)$ and consider the stationary Gaussian Ornstein--Uhlenbeck process $\(upright(bold(X))_t\)_(t gt.eq 0)$ solving $d upright(bold(X))_t = upright(bold(A)) upright(bold(X))_t thin d t + upright(bold(b)) thin d W_t$ with $upright(bold(X))_0 tilde.op cal(N)\(upright(bold(0))\,bold(Sigma)\)$. For every $t gt.eq 0$, $upright(bold(X))_t = e^(upright(bold(A)) t) upright(bold(X))_0 + upright(bold(Z))_t$, where $upright(bold(Z))_t := integral_0^t e^(upright(bold(A))\(t - s\)) upright(bold(b)) thin d W_s tilde.op cal(N)\(upright(bold(0))\,bold(Sigma)_t\)$ is independent of $upright(bold(X))_0$ and $bold(Sigma)_t := integral_0^t e^(upright(bold(A)) s) upright(bold(b)) upright(bold(b))^T e^(upright(bold(A))^T s) thin d s > 0$ for every $t > 0$ by controllability of $\(upright(bold(A))\,upright(bold(b))\)$.

By Gaussian conditioning, the unforced ($u equiv 0$) linear trajectory $upright(bold(x))^(upright("lin"))\(t\):= e^(upright(bold(A)) t) upright(bold(x))_i^(*)$ from $upright(bold(x))_i^(*) = frac(d_(y i), upright(bold(h))_i^T bold(Sigma) upright(bold(h))_i) bold(Sigma) upright(bold(h))_i$ coincides identically with $bb(E)\[upright(bold(X))_t divides d_i\(0\)= d_(y i)\]$, giving story drift $d_j^(upright("lin"))\(t\)= frac(d_(y i), "Var"\(d_i\)) "Cov"\(d_j\(t\)\,d_i\(0\)\)$. Because $upright(bold(Z))_t$ is independent of $upright(bold(X))_0$ and $upright(bold(h))_j^T bold(Sigma)_t upright(bold(h))_j > 0$ for all $t > 0$ and all $j$, we have $"Var"\(upright(bold(h))_j^T e^(upright(bold(A)) t) upright(bold(X))_0\)= "Var"\(d_j\)- upright(bold(h))_j^T bold(Sigma)_t upright(bold(h))_j < "Var"\(d_j\)$ strictly. Applying Cauchy--Schwarz gives, for all $t > 0$ and $j in { 1\,dots.h\,N }$,

#num-eq("5.6")[
$ frac(\|d_j^(upright("lin"))\(t\)\|, d_(y j)) = d_(y i) / d_(y j) thin frac(#scale(x: 120%, y: 120%)[\|] "Cov"\(upright(bold(h))_j^T e^(upright(bold(A)) t) upright(bold(X))_0\,thin d_i\(0\)\)#scale(x: 120%, y: 120%)[\|], "Var"\(d_i\)) lt.eq d_(y i) / d_(y j) sqrt(frac("Var"\(upright(bold(h))_j^T e^(upright(bold(A)) t) upright(bold(X))_0\), "Var"\(d_i\))) < d_(y i) / d_(y j) sqrt(frac("Var"\(d_j\), "Var"\(d_i\))) = sqrt(S_(y\,i) / S_(y\,j)) lt.eq 1\, $
]

using $S_(y\,i) = S_min lt.eq S_(y\,j)$. At $t = 0$, the same bound gives $\|d_j^(upright("lin"))\(0\)\|\/d_(y j) lt.eq 1$. Because $\|d_j^(upright("lin"))\(t\)\|< d_(y j)$ strictly for all $t > 0$ and all $j$, $upright(bold(x))^(upright("lin"))\(t\)$ satisfies $upright(bold(p))\(t\)equiv upright(bold(0))$ for all $t gt.eq 0$ and is identically the true nonlinear elastoplastic (and conservative-twin) unforced solution from $\(upright(bold(x))_i^(*)\,upright(bold(0))\)$, decaying exponentially to $upright(bold(0))$.

#strong[Step 2 (Compactness, decay, and shifted-well contradiction).] Clearly $S_(upright("path"))^(\(N upright("-DOF")\)) gt.eq S_min$ because every collapsing path first hits $partial cal(Y) = { max_j\|d_j\|\/d_(y j) = 1 }$. Suppose for contradiction that there exist $T_n > 0$ and $u_n in L^2\(0\,T_n\)$ steering $\(upright(bold(0))\,upright(bold(0))\)$ to $max_j\|d_j^(u_n)\(T_n\)\|\/d_(j\,upright("coll")) gt.eq 1$ with $I_(T_n)\[u_n\]arrow.r S_min$. Let $T_(y\,n) in\(0\,T_n\)$ be the first hitting time of $partial cal(Y)$ by $upright(bold(x))_n := upright(bold(X))^(u_n)$. On $\[0\,T_(y\,n)\]$, $upright(bold(p))_n equiv upright(bold(0))$ and the dynamics are linear, so

$ I_(T_(y\,n))\[u_n\]gt.eq 1 / 2 upright(bold(x))_n\(T_(y\,n)\)^T bold(Sigma)_(T_(y\,n))^(- 1) upright(bold(x))_n\(T_(y\,n)\)> 1 / 2 upright(bold(x))_n\(T_(y\,n)\)^T bold(Sigma)^(- 1) upright(bold(x))_n\(T_(y\,n)\)gt.eq S_min . $

Writing $I_(T_n)\[u_n\]= I_(T_(y\,n))\[u_n\]+ delta_n arrow.r S_min$ with $delta_n := 1 / 2 integral_(T_(y\,n))^(T_n) u_n\(t\)^2 thin d t$, we must have $delta_n arrow.r 0$ and $1 / 2 upright(bold(x))_n\(T_(y\,n)\)^T bold(Sigma)^(- 1) upright(bold(x))_n\(T_(y\,n)\)arrow.r S_min$. By compactness of ${ 1 / 2 upright(bold(x))^T bold(Sigma)^(- 1) upright(bold(x)) lt.eq S_min + 1 } inter partial cal(Y)$, along a subsequence $upright(bold(x))_n\(T_(y\,n)\)arrow.r plus.minus upright(bold(x))_i^(*)$ for some $i in arg min_k S_(y\,k)$ (take $+ upright(bold(x))_i^(*)$ by symmetry).

Set $M_A := sup_(tau gt.eq 0) lr(bar.v.double e^(upright(bold(A)) tau) bar.v.double) < oo$ (as $upright(bold(A))$ is Hurwitz) and choose $rho_0 > 0$ so $2 M_A rho_0 lr(bar.v.double bold(Sigma)^(- 1\/2) bar.v.double) lt.eq 1 / 4 sqrt(2 S_min)$ and $2 rho_0 max_j lr(bar.v.double upright(bold(h))_j bar.v.double) < 1 / 4 min_j d_(y j)$. Since $e^(upright(bold(A)) t) upright(bold(x))_i^(*) arrow.r upright(bold(0))$, pick $T_(upright("decay")) < oo$ with $lr(bar.v.double e^(upright(bold(A)) T_(upright("decay"))) upright(bold(x))_i^(*) bar.v.double) < 1 / 2 rho_0$. Extending $u_n\(t\):= 0$ for $t > T_n$ gives $lr(bar.v.double u_n \( T_(y\,n) + dot.op \) bar.v.double)_(L^2\(0\,T_(upright("decay"))\)) lt.eq sqrt(2 delta_n) arrow.r 0$. By the $N$-DOF analogue of Lemma 2.1, $upright(bold(x))_n\(T_(y\,n) + dot.op\)arrow.r upright(bold(x))^(upright("lin"))\(dot.op\)$ and $upright(bold(p))_n\(T_(y\,n) + dot.op\)arrow.r upright(bold(0))$ uniformly on $\[0\,T_(upright("decay"))\]$. Because $sup_(t gt.eq 0) max_j\|d_j^(upright("lin"))\(t\)\|\/d_(j\,upright("coll")) lt.eq max_j d_(y j)\/d_(j\,upright("coll")) < 1$ strictly, for all large $n$ we have $T_n > t_n^(*) := T_(y\,n) + T_(upright("decay"))$, $lr(bar.v.double upright(bold(x))_n \( t_n^(*) \) bar.v.double) lt.eq rho_0$, and $lr(bar.v.double upright(bold(p))_n \( t_n^(*) \) bar.v.double) arrow.r 0$.

Now let $upright(bold(x))_(upright("eq")\,n) :=\(\(upright(bold(B))^(- 1) upright(bold(d))_(upright("eq"))\(upright(bold(p))_n\(t_n^(*)\)\)\)^T\,upright(bold(0))^T\)^T arrow.r upright(bold(0))$ be the shifted static equilibrium ($d_(upright("eq")\,j) = frac(1 - alpha_j, 1 - theta_j) p_(n\,j)\(t_n^(*)\)$), and let $T'_(y\,n) in\(t_n^(*)\,T_n\)$ be the first time after $t_n^(*)$ that some story $j$ hits its shifted yield wall $\|d_(n\,j)\(t\)- p_(n\,j)\(t_n^(*)\)\|= d_(y j)$. On $\[t_n^(*)\,T'_(y\,n)\]$, $upright(bold(p))_n\(t\)equiv upright(bold(p))_n\(t_n^(*)\)$ is constant, so $tilde(upright(bold(x)))_n\(t\):= upright(bold(x))_n\(t\)- upright(bold(x))_(upright("eq")\,n)$ solves $dot(tilde(upright(bold(x))))_n = upright(bold(A)) tilde(upright(bold(x)))_n + upright(bold(b)) thin u_n\(t\)$. By variation of constants and Cauchy--Schwarz,

$ sqrt(2 delta_n) & gt.eq (integral_(t_n^(*))^(T'_(y\,n)) u_n \( t \)^2 thin d t)^(1\/2) gt.eq lr(bar.v.double tilde(upright(bold(x)))_n \( T'_(y\,n) \) - e^(upright(bold(A))\(T'_(y\,n) - t_n^(*)\)) tilde(upright(bold(x)))_n \( t_n^(*) \) bar.v.double)_(bold(Sigma)^(- 1))\
 & gt.eq lr(bar.v.double tilde(upright(bold(x)))_n \( T'_(y\,n) \) bar.v.double)_(bold(Sigma)^(- 1)) - M_A lr(bar.v.double bold(Sigma)^(- 1\/2) bar.v.double) thin lr(bar.v.double tilde(upright(bold(x)))_n \( t_n^(*) \) bar.v.double) . $

For large $n$, $lr(bar.v.double tilde(upright(bold(x)))_n \( t_n^(*) \) bar.v.double) lt.eq 2 rho_0$ and $\|upright(bold(h))_j^T tilde(upright(bold(x)))_n\(T'_(y\,n)\)\|gt.eq d_(y j) - O\(lr(bar.v.double upright(bold(p))_n \( t_n^(*) \) bar.v.double)\)$, so $lr(bar.v.double tilde(upright(bold(x)))_n \( T'_(y\,n) \) bar.v.double)_(bold(Sigma)^(- 1)) gt.eq 3 / 4 sqrt(2 S_min)$ while $M_A lr(bar.v.double bold(Sigma)^(- 1\/2) bar.v.double) thin lr(bar.v.double tilde(upright(bold(x)))_n \( t_n^(*) \) bar.v.double) lt.eq 1 / 4 sqrt(2 S_min)$. Hence $sqrt(2 delta_n) gt.eq 1 / 2 sqrt(2 S_min)$, i.e., $delta_n gt.eq 1 / 4 S_min$, contradicting $delta_n arrow.r 0$. For the conservative twin, $upright(bold(p))_n equiv upright(bold(0))$ throughout and the identical contradiction holds.
]

== A.10 Frame First Yield and Equilibrium Decoupling (Proposition 4)
#proof-block(label-text: [Proof of Proposition 4.], ends-with-block: false)[
#strong[Part 1 (Localization and lower bound).] Couple the virgin linear Ornstein--Uhlenbeck process $tilde(upright(bold(X)))_t^epsilon$ solving (5.2) from $tilde(upright(bold(X)))_0^epsilon = upright(bold(0))$ pathwise to $upright(bold(X))_t^epsilon$ using the same Brownian motion $W_t$. Since $upright(bold(p))_t^epsilon equiv upright(bold(0))$ until first yield, $upright(bold(X))_t^epsilon = tilde(upright(bold(X)))_t^epsilon$ on $\[0\,tau_(upright("yield"))^(\(N upright("-DOF")\))\]$ and $tau_(upright("yield"))^(\(N upright("-DOF")\)) = inf { t gt.eq 0 : max_j\|tilde(d)_j^epsilon\(t\)\|\/d_(y j) = 1 }$, where $tilde(d)_j^epsilon\(t\):= upright(bold(h))_j^T tilde(upright(bold(X)))_t^epsilon$. Write $D_j := upright(bold(h))_j^T bold(Sigma) upright(bold(h))_j = d_(y j)^2\/\(2 S_(y\,j)\)$ and $G_j\(t\):= tilde(d)_j^epsilon\(t\)\/sqrt(epsilon) = upright(bold(h))_j^T tilde(upright(bold(X)))_t^1$.

#emph[Unit-window concentration and lower bound:] For every $t gt.eq 0$, $"Cov"\(tilde(upright(bold(X)))_t^1\)= bold(Sigma)_t prec.curly.eq bold(Sigma)$, so $"Var"\(G_j\(t\)\)lt.eq D_j$. On each unit interval $\[n\,n + 1\]$ ($n in bb(Z)_(gt.eq 0)$), $tilde(upright(bold(X)))_(n + s)^1 = e^(upright(bold(A)) s) tilde(upright(bold(X)))_n^1 + integral_0^s e^(upright(bold(A))\(s - r\)) upright(bold(b)) thin d W_(n + r)$ gives $bb(E)\[sup_(t in\[n\,n + 1\])\|G_j\(t\)\|\]lt.eq C_j < oo$ uniformly in $n$. Applying the Borell--TIS Gaussian supremum inequality @AdlerTaylor2007[Thm. 2.1.1] to $+ G_j$ and $- G_j$ yields, uniformly in $n gt.eq 0$ as $epsilon arrow.b 0$,

$ bb(P)_0 #h(-0.167em) (sup_(t in\[n\,n + 1\]) \| tilde(d)_j^epsilon \( t \) \| gt.eq d_(y j)) lt.eq 2 exp #h(-0.167em) (- frac(\(d_(y j)\/sqrt(epsilon) - C_j\)^2, 2 D_j)) = exp #h(-0.167em) (- frac(S_(y\,j) - o\(1\), epsilon)) . $

For any $eta in\(0\,S_min\)$, summing over $n = 0\,dots.h\,floor.l T_(-) floor.r$ with $T_(-) := exp\(\(S_min - eta\)\/epsilon\)$ gives $bb(P)_0\(tau_(upright("yield"))^(\(N upright("-DOF")\)) lt.eq T_(-)\)lt.eq N\(T_(-) + 1\)exp\(-\(S_min - o\(1\)\)\/epsilon\)arrow.r 0$, so $bb(E)_0\[tau_(upright("yield"))^(\(N upright("-DOF")\))\]gt.eq T_(-) bb(P)_0\(tau_(upright("yield"))^(\(N upright("-DOF")\)) > T_(-)\)$ proves $liminf_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_(upright("yield"))^(\(N upright("-DOF")\))\]gt.eq S_min = S_(y\,i^(*))$.

#emph[Fixed-block exceedance and upper bound:] Fix $eta > 0$. Since $bold(Sigma)_L arrow.t bold(Sigma)$ as $L arrow.r oo$, pick $L > 0$ so $d_(y i^(*))^2\/\(2 thin upright(bold(h))_(i^(*))^T bold(Sigma)_L upright(bold(h))_(i^(*))\)< S_(y\,i^(*)) + eta\/4$. Conditional on $cal(F)_(m L)$, $tilde(d)_(i^(*))^epsilon\(\(m + 1\)L\)$ is Gaussian with mean $mu_m := upright(bold(h))_(i^(*))^T e^(upright(bold(A)) L) tilde(upright(bold(X)))_(m L)^epsilon$ and variance $sigma_L^2\(epsilon\):= epsilon thin upright(bold(h))_(i^(*))^T bold(Sigma)_L upright(bold(h))_(i^(*))$. Because the centered interval probability $mu mapsto bb(P)\(\|cal(N)\(mu\,sigma^2\)\|< d_(y i^(*))\)= Phi #scale(x: 120%, y: 120%)[\(]\(mu + d_(y i^(*))\)\/sigma #scale(x: 120%, y: 120%)[\)] - Phi #scale(x: 120%, y: 120%)[\(]\(mu - d_(y i^(*))\)\/sigma #scale(x: 120%, y: 120%)[\)]$ (with $Phi$ the standard normal cumulative distribution function) attains its unique maximum at $mu = 0$, the exceedance probability $bb(P)\(\|cal(N)\(mu\,sigma^2\)\|gt.eq d_(y i^(*))\)$ is minimized at $mu = 0$. Uniformly over all starting states we therefore have, for small $epsilon > 0$ and $Z tilde.op cal(N)\(0\,1\)$,

$ bb(P) #h(-0.167em) (sup_(t in\[m L\,\(m + 1\)L\]) \| tilde(d)_(i^(*))^epsilon \( t \) \| gt.eq d_(y i^(*)) thick #scale(x: 180%, y: 180%)[\|] thick cal(F)_(m L)) gt.eq bb(P) #h(-0.167em) (\| Z \| gt.eq frac(d_(y i^(*)), sigma_L\(epsilon\))) gt.eq exp #h(-0.167em) (- frac(S_(y\,i^(*)) + eta\/2, epsilon)) = : p_L\(epsilon\). $

Iterating over disjoint blocks of length $L$ gives $bb(P)_0\(tau_(upright("yield"))^(\(N upright("-DOF")\)) > k L\)lt.eq\(1 - p_L\(epsilon\)\)^k$, hence $bb(E)_0\[tau_(upright("yield"))^(\(N upright("-DOF")\))\]lt.eq L\/p_L\(epsilon\)$ (proving $lim_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_(upright("yield"))^(\(N upright("-DOF")\))\]= S_(y\,i^(*))$) and $bb(P)_0\(tau_(upright("yield"))^(\(N upright("-DOF")\)) > T_(+)\)lt.eq exp\(- floor.l T_(+)\/L floor.r p_L\(epsilon\)\)arrow.r 0$ for $T_(+) := exp\(\(S_(y\,i^(*)) + eta\)\/epsilon\)$.

#emph[Localization and collapse lower bound:] Choosing $eta in #scale(x: 120%, y: 120%)[\(] 0\,1 / 2 min_(j eq.not i^(*))\(S_(y\,j) - S_(y\,i^(*))\)#scale(x: 120%, y: 120%)[\)]$ and summing the unit-window bound over $n lt.eq T_(+)$ shows that the probability of any story $j eq.not i^(*)$ hitting $\|tilde(d)_j^epsilon\|= d_(y j)$ before $T_(+)$ tends to $0$, while $bb(P)_0\(tau_(upright("yield"))^(\(N upright("-DOF")\)) > T_(+)\)arrow.r 0$. Thus $bb(P)_0\(upright("first yield occurs at story ") i^(*)\)arrow.r 1$. Since $d_(j\,upright("coll")) > d_(y j)$ for every $j$, $tau_(upright("coll"))^(\(N upright("-DOF")\)) gt.eq tau_(upright("yield"))^(\(N upright("-DOF")\))$ pointwise, proving (5.7).

#strong[Part 2 (Single-axis equilibrium decoupling for the elastoplastic frame).] For the elastoplastic frame (5.1), because $upright(bold(B))$ is invertible ($det upright(bold(B)) = 1$), $upright(bold(B))^T upright(bold(g))\(upright(bold(d))_(upright("eq"))\,p_(i^(*)) upright(bold(e))_(i^(*))\)= upright(bold(0))$ is equivalent to $g_j\(d_(upright("eq")\,j)\,p_j\)= 0$ for each story $j$ independently. Setting $p_j = 0$ for $j eq.not i^(*)$ gives $d_(upright("eq")\,j) = 0$ ($j eq.not i^(*)$) and $d_(upright("eq")\,i^(*)) = frac(1 - alpha_(i^(*)), 1 - theta_(i^(*))) p_(i^(*))$. Inside the shifted elastic polyhedron around $upright(bold(x))_(upright("eq"))\(p_(i^(*))\)$, $tilde(upright(bold(x))) := upright(bold(x)) - upright(bold(x))_(upright("eq"))\(p_(i^(*))\)$ solves the identical linear SDE (5.2) with covariance $bold(Sigma)$, while the shifted hyperplane yield distances are $Delta d_(i^(*)\,plus.minus) = d_(y i^(*))\(1 minus.plus p_(i^(*))\/p_(i^(*)\,upright("coll"))\)$ and $Delta d_(j\,plus.minus) = d_(y j)$ ($j eq.not i^(*)$). Evaluating (5.3) gives (5.8).
]

#strong[Explicit Algebraic Obstruction Calculations for Remark 5.2.] For the Lyapunov quadratic $L\(tilde(upright(bold(x)))\):= 1 / 2 tilde(upright(bold(x)))^T bold(Sigma)^(- 1) tilde(upright(bold(x)))$, multiplying $upright(bold(A)) bold(Sigma) + bold(Sigma) upright(bold(A))^T + upright(bold(b)) upright(bold(b))^T = upright(bold(0))$ on both sides by $bold(Sigma)^(- 1)$ gives $bold(Sigma)^(- 1) upright(bold(A)) + upright(bold(A))^T bold(Sigma)^(- 1) = - bold(Sigma)^(- 1) upright(bold(b)) upright(bold(b))^T bold(Sigma)^(- 1)$, so the linear deterministic drift of $L$ is $- 1 / 2\(upright(bold(b))^T bold(Sigma)^(- 1) tilde(upright(bold(x)))\)^2$ (rank-one negative semidefinite, vanishing along the $\(2 N - 1\)$-dimensional hyperplane ${ upright(bold(b))^T bold(Sigma)^(- 1) tilde(upright(bold(x))) = 0 }$). During active positive Story-1 slip ($d_1 = p_1 + d_(y 1)\,dot(d)_1 > 0$), the plastic contribution to $d L$ is $- tilde(upright(bold(x)))^T bold(Sigma)^(- 1)\(partial_(p_1) upright(bold(x))_(upright("eq"))\)thin d p_1$. On the Remark 5.1 frame, $partial_(p_1) upright(bold(x))_(upright("eq")) = 10\(1\,1\,0\,0\)^T$ and exact rational inversion yields

$ bold(Sigma)^(- 1)\(1\,1\,0\,0\)^T =\(38\,- 24\,8\,- 12\)^T . $

Evaluating at $upright(bold(p)) = upright(bold(0))$ and $upright(bold(x)) =\(1\,1\,1\,3\)^T$ (where Story 1 sits on its upper yield wall $d_1 = 1$ with positive slip velocity $dot(d)_1 = 1 > 0$ while Story 2 is elastic, $d_2 = 0$), the plastic drift equals

$ - tilde(upright(bold(x)))^T bold(Sigma)^(- 1)\(partial_(p_1) upright(bold(x))_(upright("eq"))\)thin d p_1 = - 10\(38 - 24 + 8 - 36\)thin d p_1 = + 140 thin d p_1 > 0\, $

reversing the pointwise non-positive sign that underpinned (3.4).

== A.11 Finite-Correlation-Time Ornstein--Uhlenbeck Noise (Theorem 5)
We abbreviate $y := q_y > 0$, $A :=\(1 - theta\)k > 0$, $B :=\(theta - alpha\)k > 0$, $ell :=\(A + B\)\/A > 1$, $p_(*) := p_(upright("coll")) = y\/\(ell - 1\)$, $Q := q_(upright("coll")) = p_(*) + y = ell p_(*)$, and write $S := S_(upright("yield"))^(upright("od"))\(t_c\)= y^2\/\(2 D_(upright("od"))\(t_c\)\)$ throughout this section.

#strong[Step 0 (Action functional, covariances, and variation of constants).] For any $u in L^2\(0\,T\)$, solving $t_c dot(eta) = - eta + u$ from $eta\(0\)= 0$ gives $eta in H^1\(0\,T\)$ with $u = eta + t_c dot(eta)$ a.e. Expanding $\(eta + t_c dot(eta)\)^2 = eta^2 + t_c^2 dot(eta)^2 + t_c frac(d, d t)\(eta^2\)$ and using $eta\(0\)= 0$ proves (4.30) via the continuous Ornstein--Uhlenbeck and Moreau solution maps (finite-horizon global Lipschitz stability follows identically to Lemma 2.1).

With $p equiv 0$, the unit-noise ($epsilon = 1$) virgin linear systems $d upright(bold(X))_t = upright(bold(A))_(upright("lin")) upright(bold(X))_t thin d t + upright(bold(b)) thin d W_t$ are specified by

#num-eq("4.35")[
$ upright(bold(A))_(upright("od")) := mat(delim: "(", - A\/c, 1\/c; 0, - 1\/t_c)\,quad upright(bold(b))_(upright("od")) := vec(0, 1\/t_c)\,#h(2em) upright(bold(A))_(upright("kin")) := mat(delim: "(", 0, 1, 0; - A\/m, - c\/m, 1\/m; 0, 0, - 1\/t_c)\,quad upright(bold(b))_(upright("kin")) := vec(0, 0, 1\/t_c) . $
]

Both $upright(bold(A))_(upright("od"))$ and $upright(bold(A))_(upright("kin"))$ are Hurwitz, and direct inspection of the controllability matrices $\[upright(bold(b))_(upright("od"))\,upright(bold(A))_(upright("od")) upright(bold(b))_(upright("od"))\]$ and $\[upright(bold(b))_(upright("kin"))\,upright(bold(A))_(upright("kin")) upright(bold(b))_(upright("kin"))\,upright(bold(A))_(upright("kin"))^2 upright(bold(b))_(upright("kin"))\]$ shows full rank for every $m\,c\,A\,t_c > 0$. Solving $upright(bold(A))_(upright("od")) bold(Sigma)_(upright("od")) + bold(Sigma)_(upright("od")) upright(bold(A))_(upright("od"))^T + upright(bold(b))_(upright("od")) upright(bold(b))_(upright("od"))^T = upright(bold(0))$ yields $Sigma_(eta eta) = frac(1, 2 t_c)$, $Sigma_(q eta) = frac(1, 2\(c + A t_c\))$, and $D_(upright("od"))\(t_c\)= Sigma_(q q) = frac(1, 2 A\(c + A t_c\))$. Solving $upright(bold(A))_(upright("kin")) bold(Sigma)_(upright("kin")) + bold(Sigma)_(upright("kin")) upright(bold(A))_(upright("kin"))^T + upright(bold(b))_(upright("kin")) upright(bold(b))_(upright("kin"))^T = upright(bold(0))$ yields $Sigma_(eta eta) = frac(1, 2 t_c)$, $Sigma_(q eta) = frac(t_c, 2\(m + c t_c + A t_c^2\))$, $Sigma_(v eta) = frac(1, 2\(m + c t_c + A t_c^2\))$, $Sigma_(q v) = 0$, $Sigma_(v v) = Sigma_(v eta)\/c$, and $D_(upright("kin"))\(t_c\)= Sigma_(q q) = frac(m + c t_c, 2 c A\(m + c t_c + A t_c^2\))$, verifying (4.31).

In the physical overdamped Ornstein--Uhlenbeck system (4.29) started at $x =\(q_0\,eta_0\,p_i\)in cal(A)_(upright("od")) := {\(q\,eta\,p\)in bb(R)^3 :\|q - p\|lt.eq y }$, rewriting $c frac(d, d t)\(q - ell p_i\)= - A\(q - ell p_i\)+\(A + B\)\(p - p_i\)+ eta$, integrating by variation of constants, and integrating the plastic term by parts (noting $p in W_(upright("loc"))^(1\,1)$ a.s. and $J\(tau\):= frac(A + B, A)\(1 - e^(- A tau\/c)\)$ satisfies $J\(0\)= 0$, $J'\(tau\)= frac(A + B, c) e^(- A tau\/c) > 0$) yields (4.34):

#num-eq("4.36")[
$ q\(t\)= ell p_i + r\(t\)+ G^epsilon\(t\)+ M\(t\)\,#h(2em) M\(t\):= integral_0^t J\(t - s\)thin d p\(s\)\, $
]

where the frozen deterministic transient and zero-start frozen Gaussian output are

$ r\(t\):= e^(- A t\/c)\(q_0 - ell p_i\)+ eta_0 / c integral_0^t e^(- A\(t - s\)\/c) e^(- s\/t_c) thin d s\,#h(2em) G^epsilon\(t\):= sqrt(epsilon) integral_0^t k_(upright("ou"))\(t - s\)thin d W_s\, $

with strictly positive frozen impulse response

#num-eq("4.37")[
$ k_(upright("ou"))\(tau\):= frac(1, c t_c) integral_0^tau e^(- A\(tau - u\)\/c) e^(- u\/t_c) thin d u > 0 quad\(forall tau > 0\)\,#h(2em) D_T := integral_0^T k_(upright("ou"))\(tau\)^2 thin d tau arrow.t D_(upright("od"))\(t_c\)= : D quad\(T arrow.r oo\). $
]

Note that $sup_(t gt.eq 0)\|r\(t\)\|lt.eq\|q_0 - ell p_i\|+ 1 / A\|eta_0\|$. Fix a small overshoot $gamma > 0$, set $tau_(upright("coll")\,gamma)\(epsilon\):= inf { t gt.eq 0 :\|q_t^epsilon\|gt.eq Q + gamma } gt.eq tau_(upright("coll"))\(epsilon\)$, and for $r > 0$ small enough that $r <\(ell - 1\)gamma$ define the equilibrium neighborhood

$ cal(N)_r := #scale(x: 120%, y: 120%)[{]\(q\,eta\,p\)in cal(A)_(upright("od")) :\|q\|< Q + gamma\,thick\|p\|< p_(*) + gamma\,thick\|q - ell p\|+\|eta\|lt.eq r #scale(x: 120%, y: 120%)[}]\, $

noting that $\|q\|< Q + gamma$ and $\|q - ell p\|<\(ell - 1\)gamma$ automatically enforce $\|p\|< p_(*) + gamma$, while plastic strip invariance preserves $\|p_t^epsilon\|< p_(*) + gamma$ on ${ t < tau_(upright("coll")\,gamma) }$. Denote $rho_r := sup_(x in cal(N)_r) sup_(t gt.eq 0)\|r\(t\)\|lt.eq max\(1\,1\/A\)thin r$.

#statement-block[Lemma A.1 (Reverse-Yield Suppression via Drawdown Monotonicity).][
#emph[Fix any $L in\(0\,S\)$ and choose $d in\(0\,y\)$ such that $d^2\/\(2 D\)> L$. Choose $r > 0$ small enough that $rho_r < y - d$. Then uniformly over all initial states $x =\(q_0\,eta_0\,p_i\)in cal(N)_r$ with $p_i gt.eq 0$, letting $tau_(upright("rev")) := inf { t gt.eq 0 : q_t^epsilon - p_t^epsilon = - y }$,]

#num-eq("4.38")[
$ bb(P)_x #scale(x: 120%, y: 120%)[\(] tau_(upright("rev")) lt.eq e^(L\/epsilon) #scale(x: 120%, y: 120%)[\)] lt.eq bb(P) #h(-0.167em) (sup_(0 lt.eq t lt.eq e^(L\/epsilon)) \| G^epsilon \( t \) \| > d) lt.eq exp #h(-0.167em) (frac(L - d^2\/\(2 D\)+ o\(1\), epsilon)) arrow.r 0 #h(2em)\(epsilon arrow.b 0\). $
]
]

#proof-block(label-text: [Proof of Lemma A.1.], ends-with-block: false)[
On $\[0\,tau_(upright("rev"))\]$, reverse yield has not occurred, so $d p\(s\)gt.eq 0$ and the play operator gives $p\(t\)= max #scale(x: 120%, y: 120%)[{] p_i\,thick max_(0 lt.eq s lt.eq t)\(q\(s\)- y\)#scale(x: 120%, y: 120%)[}]$. Because $J gt.eq 0$ is nondecreasing and $d p gt.eq 0$, for any $0 lt.eq t_1 lt.eq t_2 lt.eq tau_(upright("rev"))$,

$ M\(t_2\)- M\(t_1\)= integral_0^(t_1) #scale(x: 120%, y: 120%)[\(] J\(t_2 - s\)- J\(t_1 - s\)#scale(x: 120%, y: 120%)[\)] thin d p\(s\)+ integral_(t_1)^(t_2) J\(t_2 - s\)thin d p\(s\)gt.eq 0\, $

so $M$ is nonnegative and nondecreasing on $\[0\,tau_(upright("rev"))\]$. Write $F\(s\):= r\(s\)+ G^epsilon\(s\)$ and suppose $tau_(upright("rev")) lt.eq e^(L\/epsilon)$ with $t := tau_(upright("rev"))$ (so $q\(t\)= p\(t\)- y$).

- If $p\(t\)= p_i$, then $M\(t\)= 0$ and (4.36) gives $F\(t\)= p_i - y - ell p_i = -\(y +\(ell - 1\)p_i\)lt.eq - y$, so $sup_(0 lt.eq s lt.eq t)\|F\(s\)\|gt.eq y$.

- If $p\(t\)> p_i$, continuity of $q$ yields an earlier record time $s_(*) in\[0\,t\)$ where $q\(s_(*)\)- y = p\(t\)$, i.e., $q\(s_(*)\)= p\(t\)+ y$. Subtracting (4.36) at $t$ from $s_(*)$ and using $M\(t\)- M\(s_(*)\)gt.eq 0$ yields

  $ 2 y = q\(s_(*)\)- q\(t\)= F\(s_(*)\)- F\(t\)- #scale(x: 120%, y: 120%)[\(] M\(t\)- M\(s_(*)\)#scale(x: 120%, y: 120%)[\)] lt.eq F\(s_(*)\)- F\(t\)lt.eq 2 sup_(0 lt.eq s lt.eq t)\|F\(s\)\|\, $

  so again $sup_(0 lt.eq s lt.eq t)\|F\(s\)\|gt.eq y$.

Since $sup_(s gt.eq 0)\|r\(s\)\|lt.eq rho_r < y - d$, we have ${ tau_(upright("rev")) lt.eq e^(L\/epsilon) } subset { sup_(0 lt.eq s lt.eq e^(L\/epsilon))\|G^epsilon\(s\)\|> d }$. Because $G^epsilon\(t\)= sqrt(epsilon) thin upright(bold(h))^T tilde(upright(bold(X)))_t^1$ is a coordinate of the zero-start unit-noise linear Ornstein--Uhlenbeck process $\(upright(bold(A))_(upright("od"))\,upright(bold(b))_(upright("od"))\)$ with $"Var"\(upright(bold(h))^T tilde(upright(bold(X)))_t^1\)= D_t < D$ and uniformly bounded unit-window expected supremum $bb(E)\[sup_(s in\[0\,1\])\|upright(bold(h))^T tilde(upright(bold(X)))_(n + s)^1\|\]lt.eq C_G < oo$, applying the Borell--TIS Gaussian supremum inequality @AdlerTaylor2007[Thm. 2.1.1] on each unit block $\[n\,n + 1\]$ and summing over $n = 0\,dots.h\,floor.l e^(L\/epsilon) floor.r$ (identically to Appendix A.10) proves (4.38).
]

#statement-block[Lemma A.2 (Sub-Yield Forward Advances Away from the Core and Near the Saddle).][
#emph[Fix any core radius $p_0 in\(0\,p_(*)\/2\)$. Then for every sufficiently small saddle buffer $delta_(*) in\(0\,p_(*)\/4\)$ there exist small positive parameters $Delta\,gamma\,r$ (chosen in order $delta_(*)$, then $Delta\,gamma$, then $r$, then horizon $T$), a deterministic horizon $T > 0$, and an action ceiling $S_1 < S$ such that for all sufficiently small $epsilon > 0$ and every $x =\(q_0\,eta_0\,p_i\)in cal(N)_r^(upright("out")) := { x in cal(N)_r :\|p\|gt.eq p_0 }$ (taking $p_i gt.eq p_0$ by symmetry),]

#num-eq("4.39")[
$ bb(P)_x #scale(x: 120%, y: 120%)[\(] tau_(upright("rev")) lt.eq T upright(" or ") tau_(upright("coll")\,gamma) lt.eq T upright(" or ") p_T^epsilon gt.eq p_i + Delta #scale(x: 120%, y: 120%)[\)] gt.eq exp #h(-0.167em) (- S_1 / epsilon) . $
]
]

#proof-block(label-text: [Proof of Lemma A.2.], ends-with-block: false)[
For $p_i in\[p_0\,p_(*) - delta_(*)\]$, set $h\(p_i\):= y -\(ell - 1\)p_i + Delta + rho_r lt.eq y -\(ell - 1\)p_0 + Delta + rho_r$. Choosing $Delta\,r$ small enough that $y -\(ell - 1\)p_0 + Delta + rho_r < y$ strictly and picking $T > 0$ large enough that $D_T$ is sufficiently close to $D$, we obtain $sup_(p_i in\[p_0\,p_(*) - delta_(*)\]) frac(h\(p_i\)^2, 2 D_T) lt.eq S_0 < S$. On the event ${ G^epsilon\(T\)gt.eq h\(p_i\)} inter { tau_(upright("rev")) > T }$, nonnegativity of $M\(T\)$ in (4.36) gives

$ q^epsilon\(T\)= ell p_i + r\(T\)+ G^epsilon\(T\)+ M\(T\)gt.eq ell p_i - rho_r + #scale(x: 120%, y: 120%)[\(] y -\(ell - 1\)p_i + Delta + rho_r #scale(x: 120%, y: 120%)[\)] = p_i + y + Delta\, $

forcing $p_T^epsilon gt.eq q^epsilon\(T\)- y gt.eq p_i + Delta$. For $p_i in\[p_(*) - delta_(*)\,p_(*) + gamma\)$, note $Q + gamma - ell p_i = ell\(p_(*) - p_i\)+ gamma lt.eq ell delta_(*) + gamma$\; set $h_(upright("sad")) := ell delta_(*) + gamma + rho_r$. Choosing $delta_(*)\,gamma\,r$ small enough makes $h_(upright("sad"))^2\/\(2 D_T\)lt.eq S_0 < S$ as well. On ${ G^epsilon\(T\)gt.eq h_(upright("sad")) } inter { tau_(upright("rev")) > T }$, (4.36) yields $q^epsilon\(T\)gt.eq ell p_i - rho_r + h_(upright("sad")) gt.eq Q + gamma$, hence $tau_(upright("coll")\,gamma) lt.eq T$. In both cases, because $G^epsilon\(T\)tilde.op cal(N)\(0\,epsilon D_T\)$ is Gaussian,

$ bb(P)_x #scale(x: 120%, y: 120%)[\(] G^epsilon\(T\)gt.eq h #scale(x: 120%, y: 120%)[\)] = macron(Phi) #h(-0.167em) (h / sqrt(epsilon D_T)) gt.eq exp #h(-0.167em) (- S_1 / epsilon) $

for any fixed $S_1 in\(S_0\,S\)$ and all sufficiently small $epsilon > 0$. Since ${ G^epsilon\(T\)gt.eq h } subset { tau_(upright("rev")) lt.eq T } union\({ G^epsilon\(T\)gt.eq h } inter { tau_(upright("rev")) > T }\)$, this proves (4.39).
]

#statement-block[Lemma A.3 (Core Launch Without Reversal and Uniform Foster--Lyapunov Return).][
#emph[Fix any tolerance $delta > 0$. For sufficiently small $p_0\,gamma\,r > 0$ (chosen compatible with Lemmas A.1--A.2):]

+ #emph[\(Core launch)] #emph[There exist finitely many deterministic durations $T_(upright("launch")\,1)\,dots.h\,T_(upright("launch")\,m) in\[1\,T_(upright("launch"))^max\]$ and an assignment $x mapsto T_(upright("launch"))\(x\)in { T_(upright("launch")\,1)\,dots.h\,T_(upright("launch")\,m) }$ on $cal(N)_r^(upright("core")) := { x in cal(N)_r :\|p\|< p_0 }$ such that for all sufficiently small $epsilon > 0$,]

  #num-eq("4.40")[
$ inf_(x in cal(N)_r^(upright("core"))) bb(P)_x #scale(x: 120%, y: 120%)[\(] X_(T_(upright("launch"))\(x\))^epsilon in cal(N)_r^(upright("out")) upright(" or ") tau_(upright("coll")\,gamma) lt.eq T_(upright("launch"))\(x\)#scale(x: 120%, y: 120%)[\)] gt.eq exp #h(-0.167em) (- frac(S + delta, epsilon)) = : q_(upright("core"))\(epsilon\). $
]

+ #emph[\(Uniform return-or-collapse bound)] #emph[Setting $sigma_(cal(N)_r) := inf { t gt.eq 0 : X_t^epsilon in cal(N)_r upright(" or ")\|q_t^epsilon\|gt.eq Q + gamma }$ and $h\(y\):= bb(E)_y\[sigma_(cal(N)_r)\]$, there exist constants $C_4\,C_(upright("ret")) < oo$ independent of $epsilon in\(0\,epsilon_0\]$ such that]

  #num-eq("4.41")[
$ h\(y\)lt.eq C_4 #scale(x: 120%, y: 120%)[\(] 1 + eta_0^2 #scale(x: 120%, y: 120%)[\)] quad\(forall y =\(q_0\,eta_0\,p_0\)in cal(A)_(upright("od"))\,thick\|q_0\|< Q + gamma\)\,#h(2em) sup_(x in cal(N)_r) sup_(t gt.eq 0) bb(E)_x #scale(x: 120%, y: 120%)[\[] h\(X_t^epsilon\)upright(bold(1))_({ t < tau_(upright("coll")\,gamma) }) #scale(x: 120%, y: 120%)[\]] lt.eq C_(upright("ret")) . $
]
]

#proof-block(label-text: [Proof of Lemma A.3.], ends-with-block: false)[
#strong[Part 1 (Unforced Lyapunov convergence and return bound (4.41)).] Along any unforced ($u equiv 0$) deterministic orbit of (4.29), the stored mechanical potential $V_(upright("mech"))\(q\,p\):= - 1 / 2 B q^2 + 1 / 2\(A + B\)\(q - p\)^2$ satisfies $frac(d, d t) V_(upright("mech"))\(q\,p\)= g\(q\,p\)dot(q) -\(A + B\)y\|dot(p)\|= - c dot(q)^2 + eta dot(q) -\(A + B\)y\|dot(p)\|$. Augmenting with the filter energy $frac(t_c, 2 c) eta^2$ (whose derivative is $- 1 / c eta^2$) and applying Young's inequality $eta dot(q) lt.eq c / 2 dot(q)^2 + frac(1, 2 c) eta^2$ yields the strict Lyapunov functional $cal(V)\(q\,eta\,p\):= V_(upright("mech"))\(q\,p\)+ frac(t_c, 2 c) eta^2$:

#num-eq("4.42")[
$ frac(d, d t) cal(V)\(q\,eta\,p\)lt.eq - c / 2 dot(q)^2 - frac(1, 2 c) eta^2 -\(A + B\)y\|dot(p)\|lt.eq 0 . $
]

Every unforced orbit remaining inside ${\|q\|lt.eq Q + 3 / 2 gamma }$ for all $t gt.eq 0$ is precompact in $cal(A)_(upright("od"))$ (since $\|p\|lt.eq\|q\|+ y$ and $eta\(t\)= eta_0 e^(- t\/t_c)$). By LaSalle's invariance principle @LaSalle1960, its $omega$-limit set lies inside the largest invariant subset of ${ dot(q) = 0\,eta = 0\,dot(p) = 0 }$, namely the locked equilibrium manifold $cal(M)_(upright("eq"))^(upright("od")) = {\(ell p\,0\,p\):\|p\|lt.eq p_(*) } subset cal(N)_(r\/2)^compose$. Hence every unforced orbit enters the relatively open set $cal(O) := cal(N)_(r\/2)^compose union {\|q\|> Q + 3 / 2 gamma }$ in finite time.

For the stochastic return bound, the autonomous filter SDE $t_c d eta_t^epsilon = - eta_t^epsilon thin d t + sqrt(epsilon) thin d W_t$ satisfies $cal(L)\(eta^2\)= - 2 / t_c eta^2 + epsilon / t_c^2$ and exact second moment $bb(E)_x\[\(eta_t^epsilon\)^2\]= e^(- 2 t\/t_c) eta_0^2 + frac(epsilon, 2 t_c)\(1 - e^(- 2 t\/t_c)\)lt.eq eta_0^2 + frac(1, 2 t_c)$ for all $epsilon in\(0\,1\]$. Choosing $M_eta := 1\/sqrt(t_c)$ and defining the compact set $K_eta^gamma := {\(q\,eta\,p\)in cal(A)_(upright("od")) :\|q\|lt.eq Q + gamma\,thick\|eta\|lt.eq M_eta }$, outside $K_eta^gamma$ we have $cal(L)\(eta^2\)lt.eq - 1 / t_c^2$, so $tau_K := inf { t gt.eq 0 : X_t^epsilon in K_eta^gamma upright(" or ")\|q_t^epsilon\|gt.eq Q + gamma }$ obeys $bb(E)_y\[tau_K\]lt.eq t_c^2 eta_0^2$. Compactness of $K_eta^gamma$, LaSalle entry into $cal(O)$, and finite-time sup-norm continuity of (4.29) give a uniform $T_(upright("rel")) < oo$ with $inf_(z in K_eta^gamma) bb(P)_z\(sigma_(cal(N)_r) lt.eq T_(upright("rel"))\)gt.eq 1 / 2$ for small $epsilon > 0$. Geometric retries of duration $T_(upright("rel"))$ followed by $tau_K$ (identically to Lemma 3.3(3)) yield (4.41).

#strong[Part 2 (Core launch (4.40)).] By symmetry split $overline(cal(N)_r^(upright("core")))$ into $K_(+) := overline(cal(N)_r^(upright("core"))) inter { p_i gt.eq 0 }$ and $K_(-) := overline(cal(N)_r^(upright("core"))) inter { p_i lt.eq 0 }$\; consider $x =\(q_0\,eta_0\,p_i\)in K_(+)$. Choose $p_0\,r > 0$ small and $T_1 > 0$ large so that for $h_(upright("core")) := y + 3 / 2 p_0 + rho_r$, the positive minimum-action frozen control

$ u^(*)\(s\):= h_(upright("core")) / D_(T_1) thin k_(upright("ou"))\(T_1 - s\)thin upright(bold(1))_(\[0\,T_1\])\(s\)gt.eq 0 $

satisfies $I := I_(T_1)\[u^(*)\]= frac(h_(upright("core"))^2, 2 D_(T_1)) lt.eq S + delta / 2$ and $sqrt(2 D I) + 2 rho_r < 2 y$ strictly (possible since $sqrt(2 D S) = y < 2 y$). Because $k_(upright("ou")) > 0$ and $u^(*) gt.eq 0$ (zero-padded on $\(T_1\,oo\)$), the controlled zero-start frozen output obeys, by Cauchy--Schwarz,

$ 0 lt.eq G^(u^(*))\(t\)= integral_0^t k_(upright("ou"))\(t - s\)u^(*)\(s\)thin d s lt.eq sqrt(D) sqrt(2 I) = sqrt(2 D I) #h(2em) forall t gt.eq 0 . $

Consequently reverse yield is impossible along the controlled-then-relaxed orbit $X^(u^(*))\(t\)$ for all $t gt.eq 0$: if $p^(u^(*))\(t\)= p_i$ then $q^(u^(*))\(t\)= ell p_i + r\(t\)+ G^(u^(*))\(t\)gt.eq ell p_i - rho_r > p_i - y$\; if $p^(u^(*))\(t\)> p_i$, the drawdown inequality of Lemma A.1 would force $2 y lt.eq\(r\(s_(*)\)+ G^(u^(*))\(s_(*)\)\)-\(r\(t\)+ G^(u^(*))\(t\)\)lt.eq 2 rho_r + sqrt(2 D I)$, contradicting $sqrt(2 D I) + 2 rho_r < 2 y$. Thus $p^(u^(*))$ never decreases on $\[0\,oo\)$, and at $t = T_1$ nonnegativity of $M\(T_1\)$ gives $q^(u^(*))\(T_1\)gt.eq ell p_i - rho_r + h_(upright("core")) gt.eq y + 3 / 2 p_0$, forcing $p^(u^(*))\(t\)gt.eq 3 / 2 p_0$ for all $t gt.eq T_1$.

After $T_1$, $u^(*) equiv 0$, so by Part 1 every $x in K_(+)$ has a finite relaxation duration $T_(upright("rel"))\(x\)gt.eq 0$ such that either $sup_(0 lt.eq t lt.eq T_1 + T_(upright("rel"))\(x\))\|q^(u^(*))\(t\)\|> Q + 3 / 2 gamma$ or $X^(u^(*))\(T_1 + T_(upright("rel"))\(x\)\)in cal(N)_(r\/2)^compose$ (with $p^(u^(*)) gt.eq 3 / 2 p_0$). By continuous dependence on $x$ and compactness of $K_(+)$, finitely many durations $T_(upright("launch")\,1)\,dots.h\,T_(upright("launch")\,m)$ cover $K_(+)$ (and by symmetry $K_(-)$) with a uniform tube radius $rho_1 > 0$. Applying Girsanov's theorem on the symmetric half-ball event ${ sup_(0 lt.eq t lt.eq T_(upright("launch"))\(x\))\|W_t^(u^(*))\|lt.eq rho_1\/sqrt(epsilon) } inter { integral_0^(T_(upright("launch"))\(x\)) u^(*) thin d W_t^(u^(*)) lt.eq 0 }$ (identically to Lemma 3.3) yields (4.40) for all small $epsilon > 0$.
]

#statement-block[Lemma A.4 (Mean-Time Closure, Matching Lower Bound, and Strict Single-Path Separation).][
#emph[Lemmas A.1--A.3 close Theorem 5.]
]

#proof-block(label-text: [Proof of Lemma A.4 (and Theorem 5).], ends-with-block: false)[
#strong[Part 1 (Overdamped stochastic upper bound).] Fix arbitrary $delta > 0$, choose parameters satisfying Lemmas A.1--A.3, and pick $L\,L'$ with $S_1 < L' < L < S$ (choosing $d in\(0\,y\)$ in Lemma A.1 with $d^2\/\(2 D\)> L$). Set $T_(upright("blk"))\(epsilon\):= e^(L\/epsilon)$, $N_(*)\(epsilon\):= floor.l e^(L'\/epsilon) floor.r$, and $M := ceil.l\(p_(*) + gamma - p_0\)\/Delta ceil.r$. From any $x in cal(N)_r^(upright("out"))$ (say $p_i gt.eq p_0$), run up to $N_(*)$ outer trials of duration $T$ followed by return-or-collapse $sigma_(cal(N)_r)$, defining stopping times $sigma_0 := 0$ and $sigma_(k + 1) := tau_(upright("coll")\,gamma) and inf { t gt.eq\(sigma_k + T\)and tau_(upright("coll")\,gamma) : X_t^epsilon in cal(N)_r }$. By Lemma A.1, $bb(P)_x\(tau_(upright("rev")) lt.eq T_(upright("blk"))\(epsilon\)\)arrow.r 0$\; by Lemma A.3(2) and Markov's inequality, $bb(P)_x\(sigma_(N_(*)) > T_(upright("blk"))\(epsilon\)\)lt.eq N_(*)\(T + C_(upright("ret"))\)\/T_(upright("blk"))\(epsilon\)= O\(e^(-\(L - L'\)\/epsilon)\)arrow.r 0$\; and by Lemma A.2 and the strong Markov property, the probability that all $N_(*)$ trials fail to produce either $tau_(upright("rev")) lt.eq sigma_k + T$, $tau_(upright("coll")\,gamma) lt.eq sigma_k + T$, or $p_(sigma_k + T)^epsilon gt.eq p_(sigma_k)^epsilon + Delta$ is at most $\(1 - e^(- S_1\/epsilon)\)^(N_(*)) lt.eq exp\(- 1 / 2 e^(\(L' - S_1\)\/epsilon)\)arrow.r 0$. On the complementary event, no reverse yield occurs during $\[0\,T_(upright("blk"))\(epsilon\)\]$, so any plastic advance $gt.eq Delta$ survives the subsequent return to $cal(N)_r$. Chaining at most $M$ blocks via the strong Markov property gives $inf_(x in cal(N)_r^(upright("out"))) bb(P)_x\(tau_(upright("coll")\,gamma) lt.eq M T_(upright("blk"))\(epsilon\)\)gt.eq\(1 - frac(1, 2 M)\)^M gt.eq 1 / 2$ for small $epsilon > 0$.

Constructing the identical regeneration cycle $tau_1$ from Appendix A.5 (using launch horizon $T_(upright("launch"))\(x\)lt.eq T_(upright("launch"))^max$ from Lemma A.3(1) on $cal(N)_r^(upright("core"))$, where the outer-block time $M T_(upright("blk"))\(epsilon\)$ is incurred only on successful launch so $p_(upright("enter"))\(x\)$ cancels from the outer-block ratio) yields

$ sup_(x in cal(N)_r) frac(bb(E)_x\[tau_1\], bb(P)_x\(tau_(upright("coll")\,gamma) lt.eq tau_1\)) lt.eq frac(2\(T_(upright("launch"))^max + C_(upright("ret"))\), q_(upright("core"))\(epsilon\)) + 2 #scale(x: 120%, y: 120%)[\(] M T_(upright("blk"))\(epsilon\)+ C_(upright("ret")) #scale(x: 120%, y: 120%)[\)] = : K_epsilon lt.eq exp #h(-0.167em) (frac(S + 2 delta, epsilon)) $

for all small $epsilon > 0$. Truncated-cycle induction on $u_n\(x\):= bb(E)_x\[tau_(upright("coll")\,gamma) and tau_n\]$ and Monotone Convergence yield $bb(E)_0\[tau_(upright("coll"))\]lt.eq bb(E)_0\[tau_(upright("coll")\,gamma)\]lt.eq K_epsilon$\; sending $delta arrow.b 0$ proves $limsup_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_(upright("coll"))\(epsilon\)\]lt.eq S$.

#strong[Part 2 (First-yield exponent and lower bound in both models).] In both the overdamped and kinetic Ornstein--Uhlenbeck models started from virgin rest, $tau_(upright("coll")) gt.eq tau_(upright("yield"))$ pointwise since $Q > y$, and $p equiv 0$ on $\[0\,tau_(upright("yield"))\]$. Because $\(upright(bold(A))_(upright("od"))\,upright(bold(b))_(upright("od"))\)$ and $\(upright(bold(A))_(upright("kin"))\,upright(bold(b))_(upright("kin"))\)$ are Hurwitz and controllable with stationary displacement variances $D_(upright("od"))\(t_c\)$ and $D_(upright("kin"))\(t_c\)$, the exact unit-window Borell--TIS concentration lower bound and fixed-block Gaussian exceedance upper bound of Appendix A.10 apply verbatim, proving $lim_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_(upright("yield"))\(epsilon\)\]= y^2\/\(2 D\(t_c\)\)$ and hence $liminf_(epsilon arrow.b 0) epsilon log bb(E)_0\[tau_(upright("coll"))\(epsilon\)\]gt.eq y^2\/\(2 D\(t_c\)\)$ in both models.

#strong[Part 3 (Strict single-path separation $S_(upright("yield"))\(t_c\)< S_(upright("path"))\(t_c\)$ in both models).] Let $\(upright(bold(A))\,upright(bold(b))\,bold(Sigma)\,upright(bold(h))\)$ denote either the overdamped ($upright(bold(h)) =\(1\,0\)^T$) or kinetic ($upright(bold(h)) =\(1\,0\,0\)^T$) virgin linear Ornstein--Uhlenbeck system of (4.35), with $D = upright(bold(h))^T bold(Sigma) upright(bold(h))$ and $S_y = y^2\/\(2 D\)$. On the yield boundary ${\|q\|= y }$, the unique minimum-cost endpoints are $plus.minus upright(bold(x))^(*) := plus.minus y / D bold(Sigma) upright(bold(h))$. By the conditional-autocorrelation rebound bound of Proposition 3 (equation (5.6) in Appendix A.9) and controllability of $\(upright(bold(A))\,upright(bold(b))\)$, the unforced augmented linear rollout $e^(upright(bold(A)) t) upright(bold(x))^(*)$ obeys $\|q^(upright("lin"))\(t\)\|< y$ strictly for all $t > 0$, hence satisfies $p equiv 0$ and relaxes exponentially to $upright(bold(0))$. Suppose for contradiction that there exist $T_n > 0$ and $u_n in L^2\(0\,T_n\)$ steering virgin rest to $\|q^(u_n)\(T_n\)\|gt.eq Q$ with $I_(T_n)\[u_n\]arrow.r S_y$. At the first yield time $T_(y\,n) in\(0\,T_n\)$, linear Gramian optimality forces $upright(bold(x))_n\(T_(y\,n)\)arrow.r plus.minus upright(bold(x))^(*)$ along a subsequence and post-yield action $delta_n := 1 / 2 integral_(T_(y\,n))^(T_n) u_n\(t\)^2 thin d t arrow.r 0$. On a fixed decay interval $\[T_(y\,n)\,T_(y\,n) + T_(upright("decay"))\]$, finite-time continuity of the augmented Moreau flow implies uniform convergence to the unforced elastic rebound, landing inside an arbitrarily small neighborhood of the shifted equilibrium $\(ell p_n\(t_n^(*)\)\,0\)$ (or $\(ell p_n\(t_n^(*)\)\,0\,0\)$) with $p_n\(t_n^(*)\)arrow.r 0$. Reaching $\|q\|= Q > y$ then requires a subsequent shifted yield crossing $\|q - p_n\(t_n^(*)\)\|= y$, which by the frozen Gramian lower bound requires residual action $delta_n gt.eq 1 / 4 S_y > 0$, contradicting $delta_n arrow.r 0$. This proves both (4.32) and (4.33).
]

#bibliography("refs.bib", title: "References", style: "springer-mathphys")
