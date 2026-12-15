#let navy = rgb("#1B3A5C")
#let tint = rgb("#F4F7FA")
#let rule-gray = rgb("#CBD5E1")

#set page(
  paper: "us-letter",
  margin: (x: 0.60in, y: 0.62in),
  columns: 2,
  numbering: "1",
  header: context {
    if counter(page).get().first() > 1 {
      set text(size: 7.6pt, fill: luma(100), style: "italic")
      grid(
        columns: (1fr, auto),
        align: (left, right),
        [Globally Certified Minimum-Weight Truss Optimization with Euler Buckling and Singular Optima],
        [#counter(page).display()],
      )
      v(-0.55em)
      line(length: 100%, stroke: 0.45pt + rule-gray)
    }
  },
  footer: context {
    if counter(page).get().first() == 1 {
      align(center)[#text(size: 8pt, fill: luma(110))[1]]
    }
  },
)
#set text(font: "New Computer Modern", size: 8.75pt, fill: luma(20))
#set par(justify: true, leading: 0.49em, first-line-indent: 0pt)
#set heading(numbering: "1.1")
#set math.equation(numbering: none, supplement: [Eq.])
#show heading.where(level: 1): it => block(above: 0.92em, below: 0.38em, sticky: true)[
  #set text(size: 9.7pt, weight: "bold", fill: navy)
  #it
]
#show heading.where(level: 2): it => block(above: 0.68em, below: 0.26em, sticky: true)[
  #set text(size: 9.05pt, weight: "bold", fill: luma(35))
  #it
]
#show figure.caption: it => {
  set text(size: 7.7pt, fill: luma(45))
  set par(justify: true, leading: 0.44em)
  it
}
#show figure: set block(above: 0.62em, below: 0.65em)

#let eq(body, lbl) = {
  set math.equation(numbering: "(1)")
  [#body #lbl]
}

#let thm-counter = counter("theorem")
#let theorem(title: none, body) = {
  thm-counter.step()
  block(
    above: 0.65em,
    below: 0.65em,
    inset: (left: 0.62em, right: 0.52em, y: 0.42em),
    fill: tint,
    stroke: (left: 2pt + navy),
    radius: (right: 2pt),
    width: 100%,
    breakable: false,
  )[
    #text(fill: navy, weight: "bold")[Theorem #context thm-counter.display()]#if title != none [#text(fill: navy, weight: "bold")[ (#title). ]] else [#text(fill: navy, weight: "bold")[. ]]#emph(body)
  ]
}

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #align(center)[
    #text(size: 12.8pt, weight: "bold", fill: navy)[
      Globally Certified Minimum-Weight Truss Optimization with Euler Buckling\
      and Singular Optima: Exact-$QQ$ Positivstellensatz Certificates,\
      Topology-Branch Elimination of Singularities, and Lean 4 Verification
    ]
    #v(0.42em)
    #text(size: 10.1pt, fill: luma(25))[
      Federico Carrone#super[1,2,\*], Bautista Chesta#super[1,2], and Diego Kingston#super[1,2]
    ]
    #v(0.22em)
    #text(size: 8.2pt, style: "italic", fill: luma(85))[
      #super[1]Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina \
      #super[2]Stabileo #h(0.8em) #super[\*]Corresponding author: `mail@fcarrone.com`
    ]
    #v(0.42em)
  ]
  #block(
    inset: (x: 1.35em, y: 0.58em),
    fill: tint,
    stroke: (y: 0.7pt + navy),
    width: 100%,
  )[
    #set text(size: 8.45pt)
    #set par(justify: true, leading: 0.50em)
    *Abstract.* Classical Michell truss layout optimization is a convex linear program whose plastic yield-only formulation omits two major nonconvex phenomena of structural trusses: (i)~*Euler member buckling* ($-N_e <= c_e A_e^2$ for geometrically similar cross-sections $I_e = kappa A_e^2$), which induces concave economies of scale in compression ($W prop |N|^(1/2) L^2$) and leaves naive Michell-rescaled designs up to $+39.7\%$ heavier than certified feasible designs; and (ii)~*design-dependent stress singularities* ($A_e > 0 => |sigma_e| <= overline(sigma)_e$) in elastic trusses, which place the global optimum on a lower-dimensional degenerate whisker detached from the full-dimensional interior. We present a machine-checked Lean~4 certification library (`CertifiedTrussOpt`, *27 kernel-audited theorems*, zero `sorry`, core axioms `{Classical.choice, Quot.sound, propext}` only) paired with a compiled exact-rational verifier (`certchecktruss`) addressing *two distinct truss model classes*. For *Model Class~A* (general planar force-equilibrium trusses with yield and local Euler buckling, without elastic compatibility; `TrussModel`, `BranchTree`, `certchecktruss --mode buckling`), we formalize a three-level duality hierarchy over $RR$: classical Michell LP duality, a zero-branching *Global Quadratic-SOS Conic Dual* built on $d_e A_e^2 + lambda_e^2 \/ (4 d_e) >= lambda_e A_e$ for $d_e > 0$ (improving on Michell LP by up to $+48.3\%$ without branching), and big-$M$-free *Spatial-and-Topology Branching Positivstellensatz Trees* paired with a *Self-Consistent Weight-Cut Rule* that eliminates artificial area caps $A_"max"$. For *Model Class~B* (elastic-compatibility 3-bar trusses with vanishing-bar stress constraints; `KirschSingular`, `certchecktruss --mode kirsch_singular`), we provide an exact symbolic worked proof of Kirsch's~(1990) singular optimum over $RR$, proving that $W^* = 4$ on the 1D whisker $A_3 = 0$ lies at Euclidean distance $>= sqrt(6)$ from the entire positive-area branch $A_3 > 0$ ($W_"int" = 40/7$, $+42.86\%$ gap) and is certified globally by the disjunction $A_3 = 0 or A_3 > 0$. Using exact force-density/volume coordinates ($q_e = N_e \/ L_e$, $V_e = L_e A_e$) with conservative rational length lower bounds in `certchecktruss` and symmetric exact-$QQ$ primal feasibility audits with conservative length upper bounds, we certify all *11/11* benchmarks---spanning the rational 3-4-5 Kirsch truss ($W^* = 50$ vs. trapped NLP $571\/7$, $+63.14\%$), 1- to 36-bar Michell cantilevers, and Warren/Pratt bridges---to $<= 0.40\%$ dual--primal optimality gap ($0.5$--$584$~ms total solve, $0.6$--$364$~KB certificates, $40$--$65$~ms Lean checking) while rejecting 5/5 tampered certificates.
  ]
  #v(0.55em)
]

= Introduction

Pin-jointed truss layout optimization began with Michell's analytical optimal frames @michell1904 and the ground-structure linear programming (LP) formulation of Dorn, Gomory, and Greenberg @dorn1964 @hemp1973. In the yield-only plastic model ($-sigma_C A_e <= N_e <= sigma_T A_e$), minimizing weight $W = sum_e rho_e L_e A_e$ subject to nodal equilibrium $B N = f$ is a convex LP whose strong dual immediately certifies global optimality.

Real steel, aluminum, and timber trusses violate this convex idealization in two severe ways. First, slender compressed struts fail by *local Euler buckling* long before reaching material yield. For geometrically similar cross-sections ($I_e = kappa A_e^2$, e.g., solid circular bars with $kappa = 1/(4 pi)$ or fixed-$D/t$ tubes), Euler's critical load scales quadratically with area, $-N_e <= c_e A_e^2$ where $c_e = pi^2 E kappa / L_e^2$ @achtziger1999 @mela2014. Because $A_e >= sqrt(max(0, -N_e)/c_e)$ is a *concave* lower bound on area, the feasible set is nonconvex: splitting a compressive load across parallel members penalizes weight by $sqrt(2)$, while subdividing a long strut with lateral bracing cuts volume by $L^2$ @stolpe2004 @weldeyesus2019. Consequently, local NLP solvers become trapped in suboptimal topologies, while post-sizing a Michell LP layout for buckling wastes substantial material.

Second, elastic trusses with design-dependent stress constraints ($A_e > 0 => |sigma_e| <= overline(sigma)_e$) exhibit *singular optima* @sved1968 @kirsch1990 @cheng1992 @rozvany2001: vanishing bars remove their stress constraints discontinuously, creating low-dimensional feasible "whiskers" detached from the full-dimensional interior. Smooth relaxations such as $epsilon$-relaxation @cheng1997 can fail to converge to the true global optimum @stolpe2001 @guo2001, and standard interior-point/SQP methods remain permanently trapped in the interior component.

Existing global branch-and-bound methods @stolpe2004 @mela2014 @tawarmalani2005 rely on floating-point MILP/NLP solvers and artificial big-$M$ or $A_"max"$ bounds, offering no independently auditable proof of global optimality. Extending the formally verified exact-$QQ$ Positivstellensatz methodology initiated for rigid-block limit analysis in Paper~10 (and verified LP bounds @obua2005), we formalize *two complementary, clearly separated truss model classes* inside Lean~4 (`CertifiedTrussOpt`, 27 theorems, zero `sorry`):
+ *Model Class~A — Equilibrium + yield + local Euler buckling (`TrussModel`, `BranchTree`, `RatCheckTruss` mode `buckling`):* Machine-checked real-valued theorems covering Michell LP duality, single-shot global quadratic-SOS conic buckling duality, exact single-strut $L^2$ scaling, and big-$M$-free spatial/topology branch trees with a self-consistent weight-cut rule eliminating artificial $A_"max"$ caps, backed by a native exact-$QQ$ verifier (`certchecktruss`) in Schek--Hemp force-density/volume coordinates @schek1974.
+ *Model Class~B — Elastic-compatibility singular-optimum worked example (`KirschSingular`, `RatCheckTruss` mode `kirsch_singular`):* An exact symbolic Lean~4 formalization of the canonical Kirsch~(1990) 3-bar elastic truss proving positive-area Euclidean disconnection ($>= sqrt(6)$) and single-disjunction global repair, paired with an exact-$QQ$ rational Kirsch verifier.
+ *Two-sided certified benchmark audit:* Global certification of 11/11 benchmarks (up to 36 bars) to $<= 0.40\%$ dual--primal optimality gap—combining Lean-checked exact-$QQ$ dual lower bounds with an exact-$QQ$ primal feasibility audit—alongside transparent solve/check timings and a direct baseline comparison against fixed-box spatial B&B and off-the-shelf HiGHS piecewise-linear MILP.

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig1_kirsch_singular_whisker.svg", width: 95%),
    caption: [(a)~Model Class~B worked example: canonical Kirsch~(1990) symmetric 3-bar elastic truss with design-dependent Bar-3 stress limit ($A_3 > 0 => |sigma_3| <= 1/4$). (b)~Exact 2D design space $(x, A_3)$ proved symbolically over $RR$ in `KirschSingular.lean`: the global optimum $(sqrt(2), 0)$ ($W^* = 4$, crimson star) sits on the detached 1D singular whisker $A_3 = 0$ at Euclidean distance $>= sqrt(6) approx 2.45$ from every interior feasible design ($A_3 > 0$), trapping continuous NLP solvers at $W_"int" = 40/7 approx 5.71$ ($+42.9\%$ heavier).],
  ) <fig:kirsch>
]

= Model Class~A: Equilibrium--Buckling Formulation and Three-Level Duality

In Model Class~A (`CertifiedTrussOpt/TrussModel.lean`), a pin-jointed ground structure specifies an equilibrium matrix $B in RR^(n_"dof" times m)$, member lengths $L_e > 0$, densities $rho_e > 0$ (bar weight coefficient $w_e = rho_e L_e$), yield stresses $sigma_(T,e), sigma_(C,e) > 0$, Euler buckling coefficients $c_e = K_(E,e) / L_e^2 > 0$ (where $K_(E,e) = pi^2 E kappa$), and external nodal load $f in RR^(n_"dof")$. As in classical plastic/buckling ground-structure design @achtziger1999 @stolpe2004, elastic compatibility is not imposed in Model Class~A: a design $(A, N) in RR^m times RR^m$ is buckling-feasible iff $A_e >= 0$, $B N = f$, $N_e <= sigma_(T,e) A_e$, $-N_e <= sigma_(C,e) A_e$, and
#eq($ -N_e <= c_e A_e^2 quad forall e in {0, dots, m-1}. $, <eq:euler>)
Total weight is $W(A) = sum_e w_e A_e$. From raw equilibrium we prove exact nodal virtual work, $f^T u = sum_e (B^T u)_e N_e$, and classical convex Michell LP duality: any $(u, tau, gamma)$ with $tau, gamma >= 0$, $(B^T u)_e = tau_e - gamma_e$, and $tau_e sigma_(T,e) + gamma_e sigma_(C,e) <= w_e$ certifies $f^T u <= W(A)$.

== Exact Single-Strut Scaling and Nonconvexity

Before certifying general indeterminate trusses, we isolate the exact physics of a single compressed strut.

#theorem(title: [Exact Strut Envelope, $L^2$ Scaling & $sqrt(2)$ Split Penalty])[
  For a compressed strut of length $L > 0$, axial compression $P = -N > 0$, yield limit $sigma_C > 0$, and buckling rigidity $K_E > 0$ ($c = K_E / L^2$):
  + Every feasible area obeys $A >= A^*(P) := max(P / sigma_C, sqrt(P / c))$, with strict attainment.
  + Euler buckling strictly governs iff $P < P_"tr" := sigma_C^2 / c = sigma_C^2 L^2 / K_E$, in which case exact minimum volume obeys $V_"buck" = sqrt(P / K_E) L^2 > (P / sigma_C) L = V_"Michell"$.
  + In the buckling-governed regime ($P <= sigma_C^2 / c$), splitting compression $P$ equally across two identical parallel struts multiplies total required area by exactly $sqrt(2)$: $2 sqrt((P/2)/c) = sqrt(2) sqrt(P/c)$.
]

Theorem~1 explains both failure modes of classical Michell designs under buckling (@fig:scaling(a)): long lightly-loaded compression chords incur an $L^2$ volume penalty that favors intermediate bracing, while parallel load sharing incurs a strict $sqrt(2)$ concavity penalty that eliminates Michell's fine fan webs.

== Level 1: Global Quadratic-SOS Conic Buckling Dual

Because @eq:euler is nonconvex, no purely linear dual without domain bounds can improve upon Michell's LP. However, squaring total weight exposes nonnegative quadratic terms $W^2 = (sum_e w_e A_e)^2 >= sum_e w_e^2 A_e^2$, unlocking a *zero-branching* degree-2 sum-of-squares dual via the exact AM-GM identity $d_e A_e^2 + lambda_e^2 / (4 d_e) >= lambda_e A_e$ for $d_e > 0$ (handling $d_e = 0$ separately with $lambda_e = 0$ and omitting that bar from the sum).

#theorem(title: [Global Quadratic-SOS Conic Dual])[
  Let $mu_2, mu_1 >= 0$ with $mu_2 + mu_1 > 0$, dual displacement $u in RR^(n_"dof")$, and multipliers $tau_e, gamma_e, beta_e >= 0$, $lambda_e in RR$ satisfy $(B^T u)_e = tau_e - gamma_e - beta_e$, $d_e := mu_2 w_e^2 - beta_e c_e >= 0$ (with $lambda_e = 0$ whenever $d_e = 0$), and $tau_e sigma_(T,e) + gamma_e sigma_(C,e) <= mu_1 w_e + lambda_e$. Then every buckling-feasible truss obeys
  #eq($ mu_2 W(A)^2 + mu_1 W(A) >= f^T u - sum_(e : d_e > 0) frac(lambda_e^2, 4 d_e). $, <eq:sos-dual>)
]

Theorem~2 requires *zero* branching and *zero* upper bounds on $A_e$, recovers Michell LP at $mu_2 = 0$, is $100\%$ *exact* for single buckling struts at $mu_1 = 0$, and is computed as a single small SOCP. On the 5-bar cantilever at slenderness $Lambda = 4.47$ (@fig:scaling(b)), it raises the global lower bound from $13.67$ (Michell LP) to $20.27$ ($+48.3\%$) with zero splits.

== Level 2: Exact Buckling Secant Positivstellensatz & Self-Consistent Weight-Cut

To close the remaining global gap to $<= 0.40\%$ on indeterminate trusses, we exploit the exact degree-2 Positivstellensatz secant identity on any interval $a_e <= A_e <= b_e$:
#eq($
  c_e (a_e + b_e) A_e - c_e a_e b_e + N_e \
  = (c_e A_e^2 + N_e) + c_e (A_e - a_e)(b_e - A_e) >= 0.
$, <eq:secant>)
Crucially, traditional spatial branch-and-bound requires an artificial area upper bound $A_e <= A_"max"$ at the root, risking excluding valid designs. We eliminate $A_"max"$ completely via a self-consistent weight cut:

#theorem(title: [Self-Consistent Weight-Cut & Branch Tree Soundness])[
  To certify $W_"cert" <= W(A)$ over all buckling-feasible designs with unbounded $A_e in [0, infinity)$, it suffices to certify $W_"cert" <= W(A)$ on the compact root box $A_e <= W_"cert" \/ w_e$ (since any design violating that box already satisfies $W(A) > W_"cert"$). Combining @eq:secant with binary area splits ($A_e <= theta or theta <= A_e$) and topology splits ($A_e = 0 or A_e > 0$) yields a big-$M$-free certificate tree $t$ proving $t."bound" <= W(A)$ globally whenever $t$ passes `validPath` from root lower bounds $0$, root upper caps $(t."bound") \/ w_e$ (or `none` without weight-cut), and all forced-zero flags false; inside the rational volume-coordinate verifier, branch lower bounds $v_("lo",e) <= V_e$ ($W_"lo" = sum_e rho_e v_("lo",e)$) tighten the branch cutoff to $V_e <= v_("lo",e) + (W_"cert" - W_"lo") \/ rho_e$.
]

*Role of topology splits ($A_e = 0 or A_e > 0$).* Beyond merely clamping primal variables to $(A_e, N_e) = (0, 0)$, marking bar $e$ as forced-zero (`forcedZero e = true` in `BranchTree` and `RatCheckTruss`) deletes bar $e$'s dual equilibrium equation $(B^T u)_e = tau_e - gamma_e - beta_e$ and dual cost inequality on the $A_e = 0$ leaf—allowing dual displacements $u$ to violate bar $e$'s yield/secant slopes freely without degenerate $0 <= V_e <= 0$ constraints. On the active branch ($A_e > 0$), Model Class~A does not incur a stress discontinuity at $A_e = 0$, so tightening the quadratic buckling secant envelope relies on spatial volume splits (`splitVol`) rather than `splitTopo`; accordingly, all 10 buckling certificates in @tab:bench close using `splitVol` alone, whereas `splitTopo` directly isolates the vanishing-bar discontinuity in stress-singularity problems such as Model Class~B below.

For a single buckling-governed strut ($P <= sigma_C^2 / c_0$), a single spatial split at $theta = sqrt(P / c_0)$ certifies the exact optimum $W^* = w_0 sqrt(P/c_0)$ with zero gap; with the self-consistent weight cut enabled, even a *1-leaf* root certificate closes the gap on `strut_buckling_1bar` to $0.03\%$.

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig2_michell_vs_euler_buckling.svg", width: 93%),
    caption: [Exact Model Class~A benchmark topologies plotted directly from `verified_results.json` (navy = tension, crimson = compression/buckling, dotted = eliminated $A_e = 0$, linewidth $prop sqrt(A_e)$). Top~(a--b): 10-bar slender cantilever, where Euler buckling eliminates the long compressed diagonal in favor of a shorter vertical post (naive Michell rescaling is $+7.2\%$ heavier than the certified feasible design). Bottom~(c--d): 25-bar Michell ground structure, where buckling breaks the single long compressed strut into two shorter braced segments (naive rescaling is $+16.8\%$ heavier), certified to $0.40\%$ gap in 3 Lean leaves.],
  ) <fig:topologies>
]

= Model Class~B: Symbolic Worked Example of Kirsch's Singular Optimum

To demonstrate formal certification of *elastic-compatibility stress singularities*—a distinct model class not captured by equilibrium-only Model Class~A—we provide an exact symbolic worked example of the known Kirsch~(1990) 3-bar symmetric elastic truss @kirsch1990 in `CertifiedTrussOpt/KirschSingular.lean` (@fig:kirsch(a)): outer bars $1, 2$ connecting $(0, 0)$ to $(-1, 1)$ and $(1, 1)$ ($L_1 = L_2 = sqrt(2)$, shared area $x > 0$, $|sigma_1|, |sigma_2| <= 1$); middle bar $3$ connecting $(0, 0)$ to $(0, 1)$ ($L_3 = 1$, area $A_3 >= 0$) with *design-dependent* stress constraint $A_3 > 0 => |sigma_3| <= 1/4$; external load $bold(F) = (1, -1)$; $E = rho = 1$; and weight $W(x, A_3) = 2 sqrt(2) x + A_3$.

From raw nodal equilibrium and linear elastic compatibility, $u_x = sqrt(2)/x$ and $u_y = -1/(x/sqrt(2) + A_3)$, yielding $sigma_1 = 1/(sqrt(2) x) + 1/(2 Z)$ and $sigma_3 = 1/Z$ with $Z := x/sqrt(2) + A_3$.

#theorem(title: [Kirsch Optimum Separation & Single-Split Repair])[
  Over all feasible elastic Kirsch designs $(x, A_3, u_x, u_y)$:
  + *Whisker ($A_3 = 0$):* Unique minimum at $(sqrt(2), 0)$ with $W^* = 4$ and virtual stress $sigma_3 = 1 > 1/4$.
  + *Positive-area branch ($A_3 > 0$):* With $Z = x/sqrt(2) + A_3 >= 4$,
    #eq($ W(x, A_3) - frac(40, 7) >= frac(2(Z - 4)(7 Z - 5), 7(2 Z - 1)) >= 0, $, <eq:kirsch-factor>)
    attained at $(4 sqrt(2)/7, 24/7)$, proving exact gap $Delta W = 12/7$ ($+42.86\%$).
  + *Positive-area separation:* Every $A_3 > 0$ feasible design satisfies $(x - sqrt(2))^2 + A_3^2 >= 6$ (Euclidean distance $>= sqrt(6) approx 2.45$ from $(sqrt(2), 0)$).
  + *Exact repair:* Branching on $A_3 = 0 or A_3 > 0$ certifies $4 <= W(x, A_3)$ globally.
]

Because the open ball of radius $sqrt(6)$ around $(sqrt(2), 0)$ contains zero feasible points in $\{A_3 > 0\}$ (@fig:kirsch(b)), no strictly interior feasible sequence can converge to $(sqrt(2), 0)$ (trapping interior-initialized NLP runs at $W_"int" = 40/7$), whereas explicit binary topology disjunction ($A_3 = 0 or A_3 > 0$) removes the discontinuity cleanly and certifies the global minimum.

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig3_buckling_scaling_and_duality.svg", width: 95%),
    caption: [(a)~Exact single-strut minimum area $A^*(P) = max(P/sigma_C, sqrt(P/c_e))$ ($L = 4$, $sigma_C = 10$, $K_E = 100$) showing transition load $P_"tr" = 16$, $L^2$ Euler buckling penalty, and exact $sqrt(2)$ parallel-splitting nonconvexity penalty. (b)~Three-level duality hierarchy across slenderness $Lambda = sqrt(200/K_"buck")$ on the 5-bar cantilever: Global SOS conic dual (0 splits, $+48.3\%$ over Michell LP) and Root weight-cut secant (1 leaf) tighten monotonically toward the Branch-Tree global optimum $W^*$.],
  ) <fig:scaling>
]

= Exact-$QQ$ Verification: Dual Bounds & Primal Feasibility Audit

A subtle obstacle in certifying trusses directly from raw rational nodal coordinates $(x_i, y_i) in QQ^2$ is that diagonal lengths $L_e = sqrt(Delta x_e^2 + Delta y_e^2)$ are generally irrational (e.g., $sqrt(2)$ on $45 degree$ braces). We resolve this with *zero* floating-point trust via Schek--Hemp force-density and volume coordinates @schek1974:
#eq($ q_e := N_e / L_e, quad V_e := L_e A_e, quad L_e^2 = Delta x_e^2 + Delta y_e^2 in QQ_(>0). $, <eq:fd>)
Under @eq:fd, total weight $W = sum_e rho_e V_e$, static equilibrium $B_"raw" q = f$ (with rational incidence entries $plus.minus Delta x_e, plus.minus Delta y_e$), and yield constraints $-sigma_(C,e) V_e <= L_e^2 q_e <= sigma_(T,e) V_e$ are *100% rational* with zero square roots, while Euler buckling $-N_e <= (K_(E,e)/L_e^2) A_e^2$ becomes $-q_e <= (K_(E,e)/L_e^5) V_e^2$.

*One-sided rational length enclosures (dual vs. primal).* Dual lower bounds and primal upper bounds require opposite conservative enclosures of $L_e$:
+ *Dual lower-bound checker (`certchecktruss`, Lean~4):* Supplying any rational *lower* bound $underline(ell)_e in QQ_(>0)$ certified inside Lean by $underline(ell)_e^2 <= Delta x_e^2 + Delta y_e^2$ (exact on Pythagorean bars; 9-digit rational floor on irrational diagonals) yields $c_e^"vol" := K_(E,e) / (underline(ell)_e (L_e^2)^2) >= K_(E,e) / L_e^5$, relaxing the buckling constraint so that any dual lower bound for $c_e^"vol"$ holds unconditionally for the true irrational truss. Each leaf stores $(u, tau, gamma, beta, alpha_"lo", alpha_"hi")$ checked in $O(m)$ exact-$QQ$ operations (`checkTrussCertRat_sound`), while `mode = "kirsch_singular"` checks rational 3-bar elastic Kirsch certificates (`checkKirschCertRat_sound`).
+ *Exact-$QQ$ primal feasibility audit:* To certify every upper bound with equal rigor, we independently audit exact rational primal witnesses $(q, V) in QQ^m times QQ_(>= 0)^m$ via exact rational arithmetic: solving $B_"raw" q = f$ to *zero equilibrium residual* by rational RREF, constructing 9-digit rational *upper* bounds $overline(ell)_e in QQ_(>0)$ with $overline(ell)_e^2 >= Delta x_e^2 + Delta y_e^2$ (exact on Pythagorean bars), and verifying exact rational yield $-sigma_(C,e) V_e <= L_e^2 q_e <= sigma_(T,e) V_e$ together with the conservative buckling inequality $(-q_e)(L_e^2)^2 overline(ell)_e <= K_(E,e) V_e^2$. Because $L_e <= overline(ell)_e$, this guarantees true Euclidean buckling feasibility $-q_e <= K_(E,e) V_e^2 \/ L_e^5$ unconditionally, and total weight $W(V) = sum_e rho_e V_e in QQ$ requires no further length approximation. Across all 11/11 benchmarks (including exact $W^* = 50\/1$ on `kirsch_3bar_345`), the audited exact-$QQ$ primal upper bounds match the floating-point `Glob UB` values to $<= 3.9 times 10^(-7)$, confirming every certified dual--primal optimality gap in @tab:bench.

Across the `CertifiedTrussOpt` Lean~4 library, all *27 core theorems* span four modules (`TrussModel`, `BranchTree`, `KirschSingular`, and `RatCheckTruss` + `CertCheckTruss.lean`). Audits via `scripts/check-axioms.sh` confirm zero `sorry`, zero warnings, zero `ofReduceBool`, and exclusive reliance on `{Classical.choice, Quot.sound, propext}`.

#block(above: 0.35em, below: 0.45em, inset: (left: 0.45em), stroke: (left: 1.2pt + rule-gray))[
  #set text(size: 7.35pt, fill: luma(45))
  #set par(justify: false, leading: 0.43em)
  *Representative theorem mapping (27 total):* `TrussModel` (Thms.~1--2: `virtual_work_truss`, `michell_lp_dual_lower_bound`, `euler_buckling_convex_envelope_tight`, `buckling_nonconvexity_economy_of_scale`, `totalWeight_sq_ge_sum_sq`, `quadratic_amgm_sos`, `buckling_conic_dual_lower_bound`, `buckling_conic_dual_weight_bound`, `buckling_secant_psatz`, `weight_cut_self_consistent_bound`); `BranchTree` (Thm.~3: `truss_branch_tree_sound`, `weight_cut_tree_sound`, `single_split_exact_for_buckling_strut`); `KirschSingular` (Thm.~4: `kirsch_stiffness_solution`, `kirsch_whisker_exact_optimum`, `kirsch_interior_strict_lower_bound`, `kirsch_topological_disconnection`, `kirsch_singular_optimum_exact_proof`); `RatCheckTruss` (`euler_buckling_in_vol_coords`, `checkTrussCertRat_sound`, `checkKirschCertRat_sound`).
]

= Computational Benchmarks, Timing, and Baseline Comparison

Our Python optimizer (`code/solve_truss_opt.py`) pairs HiGHS box-secant LPs, Clarabel SOCP for Level-1 SOS bounds, multi-start concave IRLP primal optimization, best-first spatial branching on maximum buckling violation, and exact-$QQ$ dual projection (zero matrix inversion: $u$ is rounded to $QQ$, $(tau, gamma, beta)$ enforce exact dual cancellation, and $(alpha_"lo", alpha_"hi")$ absorb cost slack exactly). We evaluate 11 benchmarks across five families (@tab:bench, @fig:audit) and verify every exported `truss-cert.v1` JSON certificate with compiled Lean~4 `certchecktruss`.

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig4_truss_benchmark_audit.svg", width: 95%),
    caption: [(a)~Normalized weight audit relative to certified global optimum $W^* = 1.0$ across all 11 Lean-verified benchmarks: the buckling-free Michell LP lower bound (slate) quantifies the buckling-induced weight penalty ($7.7\%$--$21.9\%$ below $W^*$, or $+8.4\%$--$+28.0\%$ buckling penalty above Michell LP), Lean `certchecktruss` (teal) hugs $0.996$--$1.000$, while naive Michell rescaling (amber) wastes up to $+39.7\%$ and interior-initialized NLP (crimson) stalls up to $+116.6\%$ high ($+63.1\%$ on Kirsch 3-bar). (b)~Exact-$QQ$ certified dual--primal optimality gap ($<= 0.40\%$ on all 11 benchmarks), tree leaf counts ($1$--$18$), and compiled Lean~4 checking times ($40$--$65$~ms).],
  ) <fig:audit>
]

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    {
      set text(size: 7.05pt)
      table(
        columns: 12,
        align: (left, center, right, right, right, right, right, center, right, right, right, center),
        fill: (_, y) => if y == 0 { tint } else { none },
        stroke: (x, y) => if y == 0 { (top: 1.1pt + navy, bottom: 0.6pt + navy) } else if y == 11 { (bottom: 1.1pt + navy) } else { none },
        inset: (x: 1.7pt, y: 2.2pt),
        [*Benchmark*], [$n\/m$], [*Mich.*], [*Cert LB*], [*Exact UB*], [*Naive*], [*NLP*], [*Lvs*], [*Gap*], [*KB*], [*Solv/Ln*], [*Lean `certchecktruss`*],
        [`kirsch_3bar_345`#super[B]], [4/3], [50.00], [*50.000*], [50.000], [81.57\*], [81.57\*], [2], [0.00%], [0.6], [1 / 43], [`50/1` (`wInt=571/7`)],
        [`strut_buckling_1bar`], [2/1], [4.00], [*5.058*], [5.060], [5.06], [5.06], [1], [0.03%], [1.9], [58 / 43], [`50583/10000`],
        [`truss_3bar_cant`], [4/3], [10.00], [*11.449*], [11.455], [11.45], [11.45], [2], [0.05%], [6.1], [81 / 43], [`28623/2500`],
        [`truss_5bar_cant`], [4/5], [13.67], [*17.026*], [17.043], [17.04], [24.70\*], [2], [0.10%], [8.1], [68 / 48], [`34051/2000`],
        [`truss_10bar_mod`], [6/10], [22.00], [*24.151*], [24.200], [24.20], [27.75\*], [8], [0.20%], [48.8], [128 / 53], [`120757/5000`],
        [`truss_10bar_slend`], [6/10], [22.00], [*28.092*], [28.162], [30.19\*], [33.57\*], [11], [0.25%], [70.3], [105 / 50], [`280917/10000`],
        [`michell_15bar`], [8/15], [22.50], [*24.308*], [24.381], [24.38], [28.35\*], [18], [0.30%], [166.3], [234 / 58], [`6077/250`],
        [`michell_25bar`], [9/25], [12.50], [*14.893*], [14.953], [17.47\*], [26.29\*], [3], [0.40%], [42.2], [223 / 46], [`14893/1000`],
        [`michell_36bar`], [12/36], [20.00], [*22.729*], [22.820], [31.87\*], [49.43\*], [17], [0.40%], [364.1], [584 / 65], [`22729/1000`],
        [`bridge_warren_11`], [7/11], [25.78], [*30.479*], [30.541], [30.54], [30.54], [16], [0.20%], [110.0], [128 / 40], [`152397/5000`],
        [`bridge_pratt_17`], [8/17], [31.62], [*35.647*], [35.736], [35.74], [45.59\*], [4], [0.25%], [39.4], [109 / 46], [`35647/1000`],
      )
    },
    caption: [Global certification audit across all 11 benchmarks (#super[B] = Model Class~B elastic Kirsch; remaining 10 = Model Class~A equilibrium + Euler buckling; nodes $n$, bars $m$). `Mich.` = buckling-free Michell LP lower bound; `Cert LB` = Lean `certchecktruss` exact-$QQ$ dual lower bound; `Exact UB` = audited exact-$QQ$ primal feasible weight (matching floating-point UB to $<= 3.9 times 10^(-7)$); `KB` = JSON certificate size; `Solv/Ln` = full Python pipeline solve time (multi-start IRLP + SOS + B&B + exact-$QQ$ export) / compiled Lean checking time in ms. Asterisks (\*) mark overshoots by naive Michell rescaling (`Naive`, up to $+39.7\%$) or interior-initialized NLP (`NLP`, up to $+116.6\%$).],
  ) <tab:bench>
]

Five engineering and computational insights emerge from @tab:bench, @fig:topologies, and @fig:audit:
+ *Topology reorganization under buckling:* On `truss_10bar_slender_buckling` (@fig:topologies(a--b)), Euler buckling eliminates the long compressed bay-1 diagonal in favor of a shorter vertical compression post, leaving naive Michell rescaling $+7.2\%$ heavier than our certified feasible design (`Exact UB` $= 28.162$, certified interval $[28.092, 28.162]$). On `michell_25bar_cantilever` (@fig:topologies(c--d)) and `michell_36bar_cantilever`, buckling breaks Michell's long compressed bottom strut into braced shorter segments while keeping long tension ties intact, where naive Michell rescaling is $+16.8\%$ and $+39.7\%$ heavier than our certified designs ($14.953$ and $22.820$; equivalently $14.4\%$ and $28.4\%$ weight reduction relative to naive rescaling).
+ *Severe local-NLP trapping:* Interior-initialized smooth NLP stalls $+15\%$ to $+116.6\%$ above `Exact UB` on 8 of 11 benchmarks (and $+63.14\%$ above exact $W^* = 50$ on the rational 3-4-5 Kirsch truss, $571\/7$ vs. $50$).
+ *Pratt bridge with tension-dominated slender web:* On `bridge_pratt_17bar_cables`, the six X-braced web diagonals are modeled as tension-dominated slender members ($sigma_T = 18$, low positive compression/buckling capacity $sigma_C = 1$, $K_E = 2$, vs. $sigma_T = sigma_C = 14$, $K_E = 110$ on chords and vertical posts). Under Model Class~A, these positive $(sigma_C, K_E)$ parameters still permit small diagonal compression rather than strict no-compression ($N_e >= 0$), yet the certified optimum naturally loads two web diagonals in tension ($N_e = +7.071$) and eliminates the other four ($A_e = 0$), certifying $W^* in [35.647, 35.736]$ ($0.25\%$ gap) in 4 leaves and 46~ms.
+ *Timing breakdown & baseline spatial B&B / MILP comparison:* Full Python certificate generation (`Solv` in @tab:bench: $0.5$--$584$~ms) is dominated by multi-start IRLP, the 12-point Clarabel SOS sweep, and exact-$QQ$ dual projection; the pure weight-cut spatial B&B phase alone requires only $2.4$--$50.8$~ms across all 10 buckling instances ($1$--$18$ leaves, $1.9$--$364.1$~KB JSON, $40$--$65$~ms Lean check). In an apples-to-apples pure-B&B comparison against fixed-box spatial B&B without self-consistent weight-cut (imposing unverified artificial caps $V_"max" in {2, 5} W_"UB" \/ rho_e$), weight-cut B&B eliminates $A_"max"$ while cutting leaves and B&B time on the harder buckling instances (`truss_10bar_slender_buckling`: 11 vs. 19/21 leaves, $20.5$ vs. $30.7\/34.2$~ms; `bridge_warren_11bar`: 16 vs. 33/31 leaves, $25.8$ vs. $49.7\/46.2$~ms; `michell_36bar_cantilever`: 17 vs. 18/25 leaves, $50.8$ vs. $50.5\/70.0$~ms). Against an off-the-shelf SciPy HiGHS disaggregated 12-segment piecewise-linear MILP (convex-hull secant outer approximation on quadratic breakpoints over $[0, 1.05 W_"UB" \/ rho_e]$), HiGHS requires $26$--$2449$~ms on 3--25 bar instances (leaving $0.25\%$--$0.99\%$ fixed-grid gaps) and reaches the $3000$~ms limit on `michell_36bar_cantilever` at a $9.22\%$ gap—without producing an independently auditable rational proof.
+ *End-to-end tamper resistance:* In `scripts/verify-certs-truss.sh`, all 11/11 valid certificates verify, while all 5/5 negative tampering tests (inflated leaf bound, negated dual multiplier, inflated rational length lower bound `lenLo` above true Euclidean length, false Kirsch whisker bound $51 > 50$, and tampered raw tip load) are rejected with exit code~1.

= Conclusion and Scope

We have bridged structural truss optimization and interactive theorem proving across two explicitly separated model classes in Lean~4 (`CertifiedTrussOpt`, 27 theorems, zero `sorry`): Model Class~A for general planar force-equilibrium trusses with yield and local Euler buckling (three-level duality, single-strut $L^2$ scaling, and big-$M$-free spatial/topology branch trees without $A_"max"$), and Model Class~B as an exact symbolic and rational formalization of Kirsch's 3-bar elastic singular optimum. Pairing `certchecktruss` dual lower bounds with exact-$QQ$ primal feasibility audits certifies all 11/11 benchmarks to $<= 0.40\%$ dual--primal optimality gap in milliseconds directly from raw rational coordinates. Current scope covers single-load planar force-equilibrium trusses with local Euler buckling and the 3-bar analytical elastic singular benchmark; extending exact-$QQ$ certification to multi-load cases, general elastic compatibility coupled with buckling, global system buckling (eigenvalue SDP constraints @weldeyesus2019), and 3D space trusses is a natural sequel.

#show bibliography: set text(size: 7.5pt)
#show bibliography: set par(leading: 0.42em)
#bibliography("refs.bib", title: "References", style: "ieee")
