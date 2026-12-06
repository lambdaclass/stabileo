#let navy = rgb("#1B3A5C")
#let tint = rgb("#F4F7FA")
#let rule-gray = rgb("#CBD5E1")

#set page(
  paper: "us-letter",
  margin: (x: 0.65in, y: 0.64in),
  columns: 2,
  numbering: "1",
  header: context {
    if counter(page).get().first() > 1 {
      set text(size: 7.8pt, fill: luma(100), style: "italic")
      grid(
        columns: (1fr, auto),
        align: (left, right),
        [Certified Lower Bounds for Non-Associative Cohesive-Frictional Geomechanics],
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
#set text(font: "New Computer Modern", size: 9.05pt, fill: luma(20))
#set par(justify: true, leading: 0.54em)
#set heading(numbering: "1.1")
#set math.equation(numbering: none)
#show heading.where(level: 1): it => block(above: 1.05em, below: 0.44em, sticky: true)[
  #set text(size: 10.0pt, weight: "bold", fill: navy)
  #it
]
#show heading.where(level: 2): it => block(above: 0.78em, below: 0.32em, sticky: true)[
  #set text(size: 9.2pt, weight: "bold", fill: luma(35))
  #it
]
#show figure.caption: it => {
  set text(size: 7.95pt, fill: luma(45))
  set par(justify: true, leading: 0.47em)
  it
}
#show figure: set block(above: 0.78em, below: 0.82em)

#let eq(body, lbl) = {
  set math.equation(numbering: "(1)")
  [#body #lbl]
}

#let thm-counter = counter("theorem")
#let theorem(title: none, body) = {
  thm-counter.step()
  block(
    above: 0.68em,
    below: 0.68em,
    inset: (left: 0.65em, right: 0.55em, y: 0.44em),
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
    #text(size: 13.0pt, weight: "bold", fill: navy)[
      End-to-End Certified Lower Bounds for Non-Associative\
      Cohesive-Frictional Geomechanics: General Dilation Angle $psi in [0, phi]$,\
      Davis Equivalence Breakdown, and Exact-$QQ$ Certification
    ]
    #v(0.40em)
    #text(size: 10.1pt, fill: luma(25))[
      Federico Carrone#super[1,2,\*], Bautista Chesta#super[1,2], and Diego Kingston#super[1,2]
    ]
    #v(0.20em)
    #text(size: 8.15pt, style: "italic", fill: luma(85))[
      #super[1]Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina \
      #super[2]Stabileo #h(0.8em) #super[\*]Corresponding author: `mail@fcarrone.com`
    ]
    #v(0.44em)
  ]
  #block(
    inset: (x: 1.35em, y: 0.58em),
    fill: tint,
    stroke: (y: 0.7pt + navy),
    width: 100%,
  )[
    #set text(size: 8.45pt)
    #set par(justify: true, leading: 0.49em)
    *Abstract.* Classical geotechnical limit analysis of slopes, retaining walls, shallow foundations, and jointed rock abutments assumes an associative Mohr--Coulomb flow rule ($psi = phi$), where maximizing statically admissible load multipliers $lambda$ is dual to minimizing the kinematic work functional $sum_j c_j L_j (tilde(s)_j^+ + tilde(s)_j^-) - P_0(tilde(u))$ over associative trial mechanisms with unit live power ($P_1(tilde(u)) = 1$). Within our discrete planar multi-block Mohr--Coulomb model, the kinematic work ratio of any associative trial mechanism upper-bounds every statically admissible load multiplier $lambda$, so the convex associative optimum $lambda_"assoc"$ upper-bounds the minimum physical non-associative collapse load $lambda_"true" := inf {lambda : "non-associative collapse state"}$ ($0 <= psi_j < phi_j$) and is therefore potentially unsafe. To retain linear tractability, practice widely adopts Davis's~(1968) reduced associative proxy $(phi^*, c^*)$. Extending Paper~10's dry zero-dilation masonry framework to cohesive-frictional dilatant geomechanics, we make three contributions. First, we formalize Mohr--Coulomb discontinuities with cohesion $c_j >= 0$, friction $mu_j = tan phi_j > 0$, and arbitrary dilation $eta_j = tan psi_j in [0, mu_j]$ in Lean~4 (`GeomechanicsLimit`, *32 kernel-audited theorems*, zero `sorry`, core axioms `{propext, Classical.choice, Quot.sound}` only), proving the non-associative dissipation defect $(mu_j - eta_j) N_j$, trial-mechanism associative upper-bound duality, unconditional one-sided slip reduction, safe dilatant Radenković lower bounds, and *Cohesive-Dilatant Split-Slip Regularization*: cohesion $c_j > 0$ alone bounds $s_j^+ + s_j^-$ at bounded total dissipation even when $N_j = 0$, while dilation $eta_j > 0$ caps $eta_j (s_j^+ + s_j^-) <= min(g_j^+, g_j^-)$. Second, formalizing Davis's factor $beta(phi, psi)$ over $RR$, we prove a closed-form *Two-Sided Davis Breakdown Theorem* on a reproducible Pythagorean dipping-toe assembly ($tan phi = 3\/4$, bedding dip $tan alpha = 5\/12$): Lean~4 proves $617\/342 < 31\/15 < 5021\/2226 < 131\/51$ between associative loads and subcritical non-associative witnesses ($lambda_"true" <= 31\/15$ for all $eta in [0, 5\/12]$), analytically exposing a continuous unsafe Davis region $psi in (9.16 degree, 22.62 degree]$ ($59.5\%$ of $[0, alpha]$); pairing with `certcheckgeo` lower-bound certificates ($lambda >= 31\/15$) confirms exact $lambda_"true" = 31\/15$ at $psi = 0$ (Davis $-12.7\%$ conservative), $psi = arctan(7\/24)$ (Davis $+9.1\%$ *unsafe*), and $psi = arctan(5\/12)$ (Davis $+16.24\%$ *unsafe*), while associative plasticity overshoots by $+24.3\%$. Third, our compiled zero-trust exact-$QQ$ verifier (`certcheckgeo`) certifies all *16/16* benchmarks (slopes, walls, fixed-fan strip footings with an $N$-wedge refinement study, and anchored rock dams) in 24--112~ms with $<= 1.3 times 10^(-5)\%$ dual--witness gap ($0.00\%$ on 15/16) while rejecting 4/4 tampered certificates.
  ]
  #v(0.54em)
]

= Introduction

Stability assessment of cohesive-frictional soil slopes, gravity retaining walls, strip shallow foundations, and jointed rock dam abutments rests on Mohr--Coulomb limit analysis @terzaghi1943 @chen1975 @sloan2013. When the plastic flow rule is associative ($psi = phi$), Drucker's normality theorems yield dual convex linear programs (LPs) whose collapse load $lambda_"assoc"$ is unique @drucker1954. Real sands, gravels, overconsolidated clays, and rough rock discontinuities, however, exhibit strongly non-associative dilation $0 <= psi < phi$ @drescher1993 @loukidis2009. Because associative kinematics enforce excessive volumetric expansion, minimizing associative kinematic dissipation upper-bounds the true minimum non-associative collapse load $lambda_"true"$ and can severely overestimate safety on slopes, retaining walls, and shallow foundations @krabbenhoft2012.

Two classical workarounds dominate practice. First, Radenković's bound @radenkovic1961 (generalized to cohesive-frictional dilatant assemblies by lowering friction to $phi_"eff" = psi$ or incorporating normal-force floors @casapulla2001) is provably safe, yet frequently infeasible on dipping strata or conservative by $60\%$--$100\%$. Second, Davis @davis1968 proposed solving an associative proxy with reduced parameters $(phi^*, c^*)$ derived from continuum coaxiality along velocity characteristics. Although widely adopted @drescher1993 @krabbenhoft2012, Davis's proxy carries *no* universal lower-bound guarantee on general multi-block or rotating-sliding assemblies.

*Relation to Paper~10 (Shared Core vs. Geomechanics Extensions).* Our certification pipeline shares its abstract degree-2 bilinear Positivstellensatz and big-$M$-free sign-disjunction soundness engine (`FrictionalDuality/BilinearRLT.lean`: `bilinear_rlt_cert_sound` and `bilinear_sign_split_tree_sound`) and exact-$QQ$ RREF/simplex-vertex lifting paradigm with Paper~10's dry zero-dilation masonry framework. Everything specific to cohesive-frictional dilatant geomechanics is newly formalized here in `GeomechanicsLimit` and `certcheckgeo`: (i)~cohesive shear intercepts $c_j >= 0$ ($C_j = c_j L_j$) in the Mohr--Coulomb yield cone and dissipation identity; (ii)~general nonzero dilation $eta_j = tan psi_j in [0, mu_j]$ modifying the endpoint opening cone $d_j^(plus.minus) = g_j^(plus.minus) - eta_j (s_j^+ + s_j^-)$, the non-associativity defect $(mu_j - eta_j) N_j$, and the one-sided slip proof; (iii)~symbolic formalization of Davis's~(1968) parameters $(phi^*, c^*)$ and exact two-sided breakdown proofs; (iv)~cohesive-dilatant split-slip regularization theorems; and (v)~the dedicated exact-$QQ$ schema and verifier `GeoAssemblyRat` / `certcheckgeo` (`geomechanics-cert.v1`) checking arbitrary $(c_j, mu_j, eta_j)$ from raw wedge coordinates.

= Cohesive-Frictional Dilatant Mechanics

In our planar discrete rigid-block model (`GeomechanicsLimit/CohesiveContact.lean`), an assembly comprises $n_b$ rigid soil wedges or structural blocks interacting across $n_j$ straight Mohr--Coulomb discontinuities. Block $k$ carries centroid $(c_(x,k), c_(y,k))$, dead wrench $(f_(0 x,k), f_(0 y,k), m_(0,k))$ (self-weight, fixed overburden, or anchor prestress), and proportional live wrench $(f_(1 x,k), f_(1 y,k), m_(1,k))$ (bearing load, hydrostatic thrust, or pseudo-static seismic inertia). Discontinuity $j$ of length $L_j = 2 h_j > 0$ connects bedrock (`none`) or block $a_j$ to block $b_j$ with normal $bold(n)_j$, tangent $bold(t)_j = (-n_(y,j), n_(x,j))$, cohesion $c_j >= 0$ ($C_j = c_j L_j$), friction $mu_j = tan phi_j > 0$, and dilation $eta_j = tan psi_j in [0, mu_j]$.

No-tension compressive endpoint reactions $r_j^(plus.minus) >= 0$ (total normal $N_j = r_j^+ + r_j^-$) and tangential shear $V_j$ obey the cohesive-frictional Mohr--Coulomb slacks:
#eq($ y_j^(plus.minus) = c_j L_j + mu_j N_j plus.minus V_j >= 0. $, <eq:yield>)
Together with block equilibrium $bold(E)_k (lambda, r) = bold(0)$ ($forall k$), @eq:yield defines *static admissibility* (`GeoStaticallyAdmissible`). Block velocities $u_k = (v_(x,k), v_(y,k), omega_k)$ normalized to unit live power ($P_1(u) = 1$) induce endpoint normal gaps $g_j^(plus.minus)(u)$ and center slip $v_(t,j)(u) = s_j^+ - s_j^-$ ($s_j^(plus.minus) >= 0$). Non-associative plastic dilation enforces *kinematic admissibility* (`GeoKinematicallyAdmissible`):
#eq($ d_j^(plus.minus)(u, s^+, s^-) := g_j^(plus.minus)(u) - eta_j (s_j^+ + s_j^-) >= 0, $, <eq:dilgap>)
while associative kinematic admissibility replaces $eta_j$ by $mu_j$. A discrete physical non-associative collapse state (`GeoCollapseState`) is a tuple $(lambda, r, u, s^+, s^-)$ satisfying static admissibility, kinematic admissibility, and complementarity $r_j^+ d_j^+ = r_j^- d_j^- = y_j^+ s_j^+ = y_j^- s_j^- = 0$. The critical non-associative collapse load of the discrete assembly is $lambda_"true" := inf {lambda : (lambda, r, u, s^+, s^-) in cal(C)_"NA"}$, and our goal is to certify exact lower bounds $L <= lambda$ holding for *every* collapse state in $cal(C)_"NA"$ (hence $L <= lambda_"true"$).

#theorem(title: [Trial-Mechanism Power Comparison, Dissipation Defect & Minimization Bounds])[
  Let $A$ be a cohesive-frictional dilatant assembly with $c_j >= 0$, $mu_j > 0$, and $eta_j in [0, mu_j]$.
  + *Exact collapse dissipation identity:* On every physical collapse state $(lambda, r, u, s^+, s^-) in cal(C)_"NA"$,
    #eq($ &lambda + P_0(u) \ &= sum_(j=0)^(n_j - 1) (c_j L_j + (mu_j - eta_j) N_j)(s_j^+ + s_j^-) >= 0, $, <eq:diss>)
    isolating the non-associativity dissipation defect $(mu_j - eta_j) N_j$, which vanishes iff $eta_j = mu_j$.
  + *Associative trial-mechanism comparison & minimization:* For *any* statically admissible pair $(lambda, r)$ and *any* associative trial mechanism $(tilde(u), tilde(s)^+, tilde(s)^-)$ ($P_1(tilde(u)) = 1$, $g_j^(plus.minus)(tilde(u)) >= mu_j (tilde(s)_j^+ + tilde(s)_j^-)$),
    #eq($ lambda <= sum_(j=0)^(n_j - 1) c_j L_j (tilde(s)_j^+ + tilde(s)_j^-) - P_0(tilde(u)). $, <eq:assoc-cmp>)
    Consequently, minimizing the right-hand side over associative trial mechanisms yields $lambda_"true" <= lambda <= lambda_"assoc"$ for every collapse state in $cal(C)_"NA"$. Conversely, when $eta_j = mu_j$ on every joint, every statically admissible load $hat(lambda)$ satisfies $hat(lambda) <= lambda$, establishing exact convex strong duality $max_"stat" hat(lambda) = lambda_"assoc" = min_"assoc. kin." (sum_j c_j L_j (tilde(s)_j^+ + tilde(s)_j^-) - P_0(tilde(u)))$.
  + *One-sided slip & safe dilatant lower bound:* Every collapse state admits an equivalent state with identical $(lambda, r, u)$ and $s_j^+ = 0 or s_j^- = 0$ at every joint. Moreover, any statically equilibrated field $(hat(lambda), hat(r))$ obeying the dilation-reduced cone $|hat(V)_j| <= c_j L_j + eta_j hat(N)_j$ (Radenković $phi_"eff" = psi$) satisfies $hat(lambda) <= lambda$ for all $(lambda, r, u, s^+, s^-) in cal(C)_"NA"$.
]

*Three-line power derivation.* (1)~Exact virtual power (`geo_virtual_power_identity`) for any statically admissible $(lambda, r)$ and any trial velocity $tilde(u)$ with $P_1(tilde(u)) = 1$ gives $0 = P_0(tilde(u)) + lambda + sum_j (r_j^+ g_j^+(tilde(u)) + r_j^- g_j^-(tilde(u)) + V_j v_(t,j)(tilde(u)))$. (2)~Evaluating on a collapse state $(u, s^+, s^-)$ and substituting $r_j^(plus.minus) g_j^(plus.minus) = eta_j r_j^(plus.minus) (s_j^+ + s_j^-)$ and $V_j (s_j^+ - s_j^-) = -(c_j L_j + mu_j N_j)(s_j^+ + s_j^-)$ from complementarity immediately yields @eq:diss. (3)~For any associative trial mechanism $(tilde(u), tilde(s)^+, tilde(s)^-)$, adding the nonnegative pairing $sum_j [r_j^+ (g_j^+(tilde(u)) - mu_j (tilde(s)_j^+ + tilde(s)_j^-)) + r_j^- (g_j^-(tilde(u)) - mu_j (tilde(s)_j^+ + tilde(s)_j^-)) + y_j^+ tilde(s)_j^+ + y_j^- tilde(s)_j^-] >= 0$ cancels $N_j$ and $V_j$ identically, leaving @eq:assoc-cmp.

Setting static generators $S_p in {y_j^+, y_j^-, r_j^+, r_j^-, 1}$ and dilated kinematic generators $K_q in {s_j^+, s_j^-, d_j^+, d_j^-, 1}$ ($p, q in {0, dots, 4 n_j}$), every degree-2 bilinear Positivstellensatz identity $lambda - L = sum_(p,q) c_(p,q) S_p K_q$ ($c_(p,q) >= 0$ off-diagonal, free on diagonal $p = q < 4 n_j$) proves $L <= lambda$ over all collapse states in $cal(C)_"NA"$, lifting directly via `FrictionalDuality/BilinearRLT.lean` to big-$M$-free sign-disjunction trees branching solely on $s_j^+ = 0 or s_j^- = 0$.

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig1_mohr_coulomb_and_davis_gap.svg", width: 100%),
    caption: [(a)~Canonical Pythagorean dipping-toe assembly ($W_0 = 3$, $W_1 = 5$, bedding dip $tan alpha = 5\/12$, $alpha = 22.62 degree$, friction $tan phi = 3\/4$, $phi = 36.87 degree$). (b)~Exact two-sided breakdown of Davis's~(1968) rule across $psi\/phi in [0, 1]$ at $c = 0$, labeled by evidence status: *Lean Thm.~2 + `certcheckgeo` exact* (filled teal diamonds at $psi = 0$ and $arctan(7\/24)$, proving exact $lambda_"true" = 31\/15$ vs. Davis $617\/342$ conservative and $5021\/2226$ *unsafe*); *9 additional `certcheckgeo` + witness exact grid points* (open teal circles at $eta in {1\/10, 1\/6, 1\/4, 1\/3, 5\/12, 11\/24, 1\/2, 5\/8, 3\/4}$, certifying exact $31\/15$ up to $psi = alpha$ and $131\/51$ above); *41-point RLT LP sweep* (navy curve) matching Thm.~2's symbolic subcritical witness $lambda_"true" <= 31\/15$; and the *analytical Davis-unsafe region* $psi in (9.16 degree, 22.62 degree]$ ($59.5\%$ of $[0, alpha]$, amber shading).],
  ) <fig:davis>
]

= Davis Equivalence Breakdown and Cohesive Discontinuity Regularization

We formalize Davis's~(1968) coaxiality reduction @davis1968 over $RR$:
#eq($ beta(phi, psi) := (cos psi cos phi) / (1 - sin psi sin phi), med tan phi^* = beta tan phi, med c^* = beta c. $, <eq:davis>)
Symbolically over $RR$, for all $0 <= psi < phi < pi\/2$, $0 < beta(phi, psi) < 1$, $0 < tan phi^* < tan phi$, $0 < c^* < c$ (for $c > 0$), $beta(phi, phi) = 1$, $beta(phi, 0) = cos phi$, and $beta(phi, psi)$ is strictly increasing in $psi$ via the identity
$ &cos psi_2 (1 - sin psi_1 sin phi) - cos psi_1 (1 - sin psi_2 sin phi) \
  &= cos psi_2 (1 - cos(psi_2 - psi_1)) \
  &quad + (sin phi - sin psi_2) sin(psi_2 - psi_1) > 0. $

Crucially, however, $tan phi^* > tan psi$ whenever $psi < phi$. Unlike Radenković's safe dilation-reduced bound ($phi_"eff" = psi$), Davis's associative proxy $(phi^*, c^*)$ has *no* universal lower-bound guarantee whenever non-associative kinematics reverse internal inter-wedge shear.

== Reproducible Dipping-Toe Specification & Exact Witnesses

To ensure 100% independent reproducibility directly from the paper, we record the exact rational coordinates, loads, and witnesses of `dippingToeAssembly` (`DavisAndDiscontinuity.lean`, @fig:davis(a)):
- *Blocks:* Block~0 has centroid $(1\/2, 3\/2)$, dead wrench $(0, -3, 0)$, live wrench $(1, 0, 0)$ (horizontal thrust $lambda$); Block~1 has centroid $(11\/5, 1\/2)$, dead wrench $(0, -5, 0)$, live wrench $(0, 0, 0)$.
- *Joints* (uniform $c = 0$, $mu = 3\/4$, general $eta in [0, 3\/4]$): Joint~0 (`ground` $->$ B0) midpoint $(1\/2, 0)$, normal $(0, 1)$, half-length $h_0 = 1\/2$; Joint~1 (`ground` $->$ B1, bedding dip $tan alpha = 5\/12$) midpoint $(11\/5, -1\/2)$, unit normal $(5\/13, 12\/13)$, $h_1 = 13\/10$; Joint~2 (B0 $->$ B1) midpoint $(1, 3\/4)$, normal $(1, 0)$, $h_2 = 3\/4$.
- *Exact subcritical collapse witness ($forall eta in [0, 5\/12]$, $lambda = 31\/15$):* Static reactions $(r^+, r^-, V)$ are $r_0 = (0, 19\/5, 1)$, $r_1 = (106\/195, 38\/13, 13\/5)$, $r_2 = (16\/15, 0, 4\/5)$ (independent of $eta$); kinematic velocities are $u_0 = (1, 1\/3, -2\/3)$ and $u_1 = ((12 + 5 eta)/(12(1+eta^2)), (12 eta - 5)/(12(1+eta^2)), 0)$, with $s^+ = (0, 0, 0)$ and $s^- = (0, 13/(12(1+eta^2)), (5 - 12 eta)/(12(1+eta^2))) >= 0$.

#theorem(title: [Exact Two-Sided Davis Breakdown & Continuous Unsafe Interval])[
  On the canonical dipping-toe assembly (@fig:davis(a)) with $c = 0$, $tan phi = 3\/4$ ($sin phi = 3\/5$, $cos phi = 4\/5$), and dipping bedding plane $tan alpha = 5\/12$:
  + For every associative friction $mu in [3\/5, 3\/4]$, every associative collapse state satisfies
    #eq($ lambda_"assoc" (mu) = 1 + (5 (12 mu - 5)) / (12 + 10 mu - 12 mu^2), $, <eq:dipping-assoc>)
    attained by explicit static and kinematic witnesses and yielding $lambda_"assoc" (3\/4) = 131\/51 approx 2.5686$.
  + For every subcritical dilation $eta = tan psi in [0, 5\/12]$ ($psi <= alpha$), the explicit witness above satisfies all `GeoCollapseState` equations at $lambda = 31\/15 approx 2.0667$, so $lambda_"true" (psi) <= 31\/15$ (proving an associative excess of at least $128\/527 approx +24.3\%$ unsafe).
  + Evaluating Davis's reduced friction at $psi = 0$ ($tan phi^* = 3\/5$) and $psi = arctan(7\/24) approx 16.26 degree$ ($tan phi^* = 9\/13$) yields exact associative Davis loads $lambda_"Davis" (0) = 617\/342 approx 1.8041$ and $lambda_"Davis" (arctan(7\/24)) = 5021\/2226 approx 2.2556$, obeying the strict chain $617\/342 < 31\/15 < 5021\/2226 < 131\/51$. Pairing these symbolic witnesses with exact-$QQ$ `certcheckgeo` lower-bound certificates ($lambda >= 31\/15$, @tab:bench) proves exact $lambda_"true" = 31\/15$ at both dilations, confirming exact signed Davis errors $-449\/3534 approx -12.7\%$ (conservative) at $psi = 0$ and $+2103\/23002 approx +9.1\%$ (*unsafe*) at $psi = arctan(7\/24)$.
  + At the subcritical endpoint $psi = arctan(5\/12)$, $tan phi^* = 18\/25$ gives exact $lambda_"Davis" = 1499\/624 approx 2.4022$, exceeding the witness $31\/15$ by $349\/1040$ (relative excess $>= 1047\/6448 approx +16.24\%$ unsafe; `certcheckgeo` certifies $lambda >= 31\/15$ here as well, confirming exact $+16.24\%$).
]

*Analytical parametric unsafe region.* Differentiating @eq:dipping-assoc yields numerator $5((12 mu - 5)^2 + 169) > 0$ identically, so $lambda_"assoc" (mu)$ is strictly increasing on $[3\/5, 3\/4]$. Solving $lambda_"assoc" (mu^*_"crit") = 31\/15$ reduces to $192 (mu^*_"crit")^2 + 740 mu^*_"crit" - 567 = 0$, giving exact $mu^*_"crit" = (-185 + sqrt(61441)) / 96 approx 0.654927$. Inverting $tan phi^* (psi) = (3 cos psi) / (5 - 3 sin psi) = mu^*_"crit"$ yields $psi_"crit" approx 9.164 degree$ ($psi_"crit" \/ phi approx 0.2486$). By `davis_beta_strict_mono`, @eq:dipping-assoc, and Theorem~2(2), Davis's rule is analytically guaranteed *strictly unsafe* ($lambda_"Davis" (psi) > 31\/15 >= lambda_"true" (psi)$) across the entire continuous interval $psi in (9.164 degree, 22.620 degree]$---*59.5%* of the subcritical dilation domain $[0, alpha]$. Furthermore, independent `certcheckgeo` checks across 9 additional rational sweep points ($eta in {1\/10, 1\/6, 1\/4, 1\/3, 5\/12}$ certifying exact $31\/15$ and $eta in {11\/24, 1\/2, 5\/8, 3\/4}$ certifying exact $131\/51$, each in 24--40~ms; @fig:davis(b)) confirm the exact step transition across $psi = alpha$.

We also generalize Paper~10's unloadable-contact split-slip analysis to cohesive-frictional dilatant Level-1 RLT relaxations @ferris2001 @gilbert2006 @trentadue2025.

#theorem(title: [Cohesive & Dilatant Split-Slip Regularization])[
  Suppose a constant $N_("min", j_0) >= 0$ satisfies $N_(j_0)(r) >= N_("min", j_0)$ for *every* statically admissible load--reaction pair $(lambda, r)$. Then:
  + Every Level-1 RLT feasible state satisfies
    #eq($ &(c_(j_0) L_(j_0) + (mu_(j_0) - eta_(j_0)) N_("min", j_0))(s_(j_0)^+ + s_(j_0)^-) \ &<= lambda + P_0(u). $, <eq:coh-ray>)
    In particular, positive cohesion $c_(j_0) > 0$ _alone_ bounds split slip at bounded dissipation $lambda + P_0(u)$ even when $N_("min", j_0) = 0$, and forbids simultaneous two-sided yield.
  + Positive dilation $eta_(j_0) > 0$ geometrically bounds split slip via $eta_(j_0) (s_(j_0)^+ + s_(j_0)^-) <= min(g_(j_0)^+(u), g_(j_0)^-(u))$.
  + At bounded $lambda + P_0(u)$ and bounded normal gaps $g_(j_0)^(plus.minus)(u)$, diverging split slip requires $c_(j_0) = 0$, $eta_(j_0) = 0$, and $N_("min", j_0) = 0$. For any two statically admissible pairs $(lambda^((1)), r^((1)))$ and $(lambda^((2)), r^((2)))$ on a cohesionless contact ($c_(j_0) = 0$) with $N_(j_0)(r^((1))) = N_(j_0)(r^((2))) = 0$, and any $s^+, s^- >= 0$ and $p > 0$, both slack evaluations $y_(j_0)^+(r^((1))) = 0$ and $y_(j_0)^-(r^((2))) = 0$ and the lifted dissipation increment vanish identically, while enforcing either branch of $s^+ + p = 0 or s^- + p = 0$ is algebraically impossible.
]

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig2_bearing_capacity_Ngamma.svg", width: 88%),
    caption: [Fixed-fan discrete rigid-block footing strength vs. classical continuum bearing capacity ($B = 2$, $(1\/2) gamma B^2 = 2$, $c = 0$): (a)~One-sided 4-wedge discrete associative LP vs. two-sided continuum correlations (Vesić 1973, Meyerhof 1963), Vesić Davis curves, and exact-$QQ$ `certcheckgeo` fixed-4-wedge benchmarks at $phi = 26.6 degree, psi = 0 degree$ ($N_gamma = 17.79$) and $phi = 31.0 degree, psi = 14.0 degree$ ($N_gamma = 36.56$); (b)~Dilation sweep on the fixed one-sided 4-wedge, 7-joint fan (inset) at $phi = 31.0 degree$, separating fixed-fan Davis conservatism ($-18.9\%$ at $14 degree$ relative to the certified fixed-4-wedge diamond) from continuum Vesić Davis.],
  ) <fig:footing>
]

= Exact-$QQ$ Certification, 16-Benchmark Suite & Footing Refinement

The `GeomechanicsLimit` Lean~4 library organizes *32 kernel-audited core theorems* across three modules, with `CertCheckGeo.lean` compiling the standalone native verifier `certcheckgeo` reading `geomechanics-cert.v1` JSON certificates directly from raw rational coordinates. Running `scripts/check-axioms.sh` confirms zero `sorry`, zero warnings, and exclusive reliance on `{propext, Classical.choice, Quot.sound}`.

#block(above: 0.32em, below: 0.42em, inset: (left: 0.45em), stroke: (left: 1.2pt + rule-gray), breakable: false)[
  #set text(size: 7.3pt, fill: luma(45))
  #set par(justify: false, leading: 0.43em)
  *Representative theorem mapping (32 total):* `CohesiveContact` (Thm.~1: `geo_virtual_power_identity`, `geo_collapse_dissipation_identity`, `geo_associative_work_bound`, `geo_associative_upper_bound`, `geo_associative_static_lower_bound`, `geo_collapse_one_sided_slip`, `geo_radenkovic_dilation_lower_bound`, `geo_dual_positivstellensatz_sound`, `geo_sign_split_tree_sound`); `DavisAndDiscontinuity` (Thms.~2--3: `davis_beta_strict_mono`, `dippingToe_assoc_exact`, `dippingToe_subcritical_witness`, `davis_pythagorean_values`, `davis_exact_strict_gap`, `davis_exact_5_12_counterexample`, `cohesive_loaded_forbids_split_slip`, `cohesive_no_simultaneous_yield`, `dilatant_gap_bounds_split_slip`, `cohesive_rlt_discontinuity_repair`); `RatCheckGeo` (`checkGeoTreeRat_sound`).
]

To generate certificates automatically, `code/solve_geomechanics.py` computes exact-$QQ$ static and kinematic nullspaces via `fractions.Fraction` RREF (with exact Farkas infeasibility certificates on infeasible branches), solves the reduced dual Positivstellensatz LP via HiGHS simplex, projects the basic vertex onto exact $QQ$ (using a tiny rational backoff only if simplex degeneracy arises), lifts unconstrained equality multipliers with an exact zero-residual self-audit, and branches on $s_j^+ = 0 or s_j^- = 0$ only when split-slip gaps appear.

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig3_slope_and_retaining_wall_mechanisms.svg", width: 88%),
    caption: [Representative certified geotechnical mechanisms plotted directly from exact-$QQ$ certificate JSON files: (a)~3-bench cohesive-frictional slope (`slope_3bench_coh_psi16`, $n_b = 3, n_j = 5$); (b)~active seismic gravity retaining wall with 4:3 Coulomb backfill (`wall_active_seismic_psi0`, exact $9\/23$ vs. $+13.4\%$ unsafe associative UB); (c)~anchored keyed concrete gravity dam on cohesive dipping rock (`dam_keyed_anchored_psi16`, where both Davis $+3.8\%$ and associative $+9.7\%$ overshoot unsafely).],
  ) <fig:mechs>
]

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    {
      set text(size: 7.25pt)
      table(
        columns: 11,
        align: (left, center, center, right, right, right, right, right, right, center, center),
        fill: (_, y) => if y == 0 { tint } else { none },
        stroke: (x, y) => if y == 0 { (top: 1.1pt + navy, bottom: 0.6pt + navy) } else if y == 16 { (bottom: 1.1pt + navy) } else if y in (5, 9, 13) { (bottom: 0.35pt + rule-gray) } else { none },
        inset: (x: 1.9pt, y: 1.8pt),
        [*Benchmark*], [$n_b\/n_j$], [$phi\/psi$ ($degree$)], [$c$], [*Rad. LB*], [*Davis*], [*Base RLT*], [*Cert. $L$*], [*$U_"feas"$ / Assoc.*], [*Lvs*], [*Exact-$QQ$ `certcheckgeo`*],
        [`slope_dipping_c0_psi0`], [2/3], [36.9/0.0], [0.00], [infeas], [1.8041], [2.0667], [*2.0667*], [2.0667 / 2.5686\*], [1], [`31/15` (25 ms)],
        [`slope_dipping_c0_psi16`], [2/3], [36.9/16.3], [0.00], [infeas], [2.2556\*], [2.0667], [*2.0667*], [2.0667 / 2.5686\*], [1], [`31/15` (30 ms)],
        [`slope_dipping_coh_psi16`], [2/3], [36.9/16.3], [0.25], [1.1162], [2.9347\*], [2.5928], [*2.5928*], [2.5928 / 3.3143\*], [1], [`1802/695` (29 ms)],
        [`slope_3bench_coh_psi0`], [3/5], [36.9/0.0], [0.20], [infeas], [6.0066], [8.4114], [*8.4114*], [8.4114 / 9.1539\*], [1], [`1472/175` (36 ms)],
        [`slope_3bench_coh_psi16`], [3/5], [36.9/16.3], [0.20], [2.8072], [7.7583], [8.6563], [*8.6563*], [8.6563 / 9.1539\*], [1], [`10604/1225` (36 ms)],
        [`wall_buttress_c0_psi0`], [2/3], [36.9/0.0], [0.00], [0.0000], [3.6000\*], [3.0784], [*3.5714*], [3.5714 / 4.5000\*], [2], [`25/7` (24 ms)],
        [`wall_buttress_coh_psi0`], [2/3], [36.9/0.0], [0.25], [0.7500], [4.2000], [4.3593], [*4.7143*], [4.7143 / 5.2500\*], [2], [`33/7` (24 ms)],
        [`wall_active_seismic_psi0`], [2/3], [36.9/0.0], [0.00], [-0.5714], [0.3196], [0.3913], [*0.3913*], [0.3913 / 0.4437\*], [1], [`9/23` (26 ms)],
        [`wall_active_seismic_coh_psi14`], [2/3], [36.9/14.0], [0.10], [-0.0677], [0.4202], [0.4675], [*0.4675*], [0.4675 / 0.4675], [1], [`187/400` (30 ms)],
        [`footing_prandtl_phi27_psi0`], [4/7], [26.6/0.0], [0.00], [-0.0004], [25.303], [35.585], [*35.585*], [35.585 / 35.585], [1], [exact $QQ$#super[†] (55 ms)],
        [`footing_prandtl_phi31_psi14`], [4/7], [31.0/14.0], [0.00], [7.8702], [59.333], [73.129], [*73.129*], [73.129 / 73.129], [1], [`3656443/50000`#super[‡] (39 ms)],
        [`footing_prandtl_coh_phi31_psi0`], [4/7], [31.0/0.0], [0.25], [3.0315], [53.576], [95.601], [*95.601*], [95.601 / 95.601], [1], [exact $QQ$#super[†] (112 ms)],
        [`footing_layered_inclined_psi0`], [2/3], [36.9/0.0], [0.10], [infeas], [3.5316], [3.8224], [*3.8224*], [3.8224 / 4.8212\*], [1], [`2389/625` (26 ms)],
        [`dam_keyed_c0_psi0`], [3/5], [36.9/0.0], [0.00], [infeas], [4.2472], [4.4764], [*4.4764*], [4.4764 / 4.9144\*], [1], [`1231/275` (24 ms)],
        [`dam_keyed_anchored_psi16`], [3/5], [36.9/16.3], [0.25], [4.5479], [6.2471\*], [6.0199], [*6.0199*], [6.0199 / 6.6014\*], [1], [`14237/2365` (30 ms)],
        [`dam_keyed_anchored_psi27`], [3/5], [36.9/26.6], [0.25], [5.4130], [6.4960], [6.6014], [*6.6014*], [6.6014 / 6.6014], [1], [`18517/2805` (39 ms)],
      )
    },
    caption: [Head-to-head audit across 16 geotechnical benchmarks in four families (Slopes, Retaining Walls, Shallow Footings, Dam Abutments). Asterisks (\*) mark unsafe overshoots above the physical witness $U_"feas"$ (11/16 for Associative UB, 4/16 for Davis 1968). On 15/16 rows, `certcheckgeo` exact-$QQ$ bound $L$ matches $U_"feas"$ to machine precision ($< 10^(-13)\%$); on #super[‡]`footing_prandtl_phi31_psi14`, simplex backoff yields `3656443/50000` $= 73.128860$ vs. $U_"feas" = 73.128869$ ($1.2 times 10^(-5)\%$ gap). #super[†]Exact reduced rational bounds for the two rationalized-geometry 4-wedge footings are `490200308396842219/13775416170291984` (17-digit den.) and `1150739828396577616450403757907/12036942753955906534976067840` (29-digit den.). All 16/16 certificates pass Lean~4 `certcheckgeo` in 24--112~ms (sizes 10--380~KB).],
  ) <tab:bench>
]

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig4_benchmark_audit_geomech.svg", width: 80%),
    caption: [Normalized safety and tightness audit ($lambda\/U_"feas"$ in percent) across all 16 benchmarks. Associative plasticity (crimson triangles) overshoots unsafely on 11/16 cases up to $+27.8\%$; Davis (1968) (amber squares) fails on both sides ($-44.0\%$ conservative to $+13.2\%$ unsafe); Split-RLT + Lean `certcheckgeo` (teal circles) achieves $100.0\%$ exactness ($<= 1.2 times 10^(-5)\%$ gap) on all 16/16 benchmarks.],
  ) <fig:audit>
]

@tab:bench, @fig:footing, @fig:mechs, and @fig:audit synthesize all 16 verified benchmarks:
+ *Two-sided failure of Davis (1968).* On dipping slopes (`slope_dipping_c0_psi16`, `slope_dipping_coh_psi16`), buttressed walls (`wall_buttress_c0_psi0`), and anchored keyed dams (`dam_keyed_anchored_psi16`), Davis overshoots the exact non-associative collapse load by $+0.8\%$ to $+13.2\%$ (*unsafe*). Conversely, on the fixed 4-wedge strip footing meshes (@fig:footing(b)) and multi-bench slopes, Davis underestimates fixed-fan strength by $-18.9\%$ to $-44.0\%$.
+ *Unsafety of associative limit analysis.* Associative plasticity ($psi = phi$) overshoots unsafely on 11/16 benchmarks, including $+27.8\%$ on cohesive dipping slopes, $+26.1\%$ on layered inclined footings, $+26.0\%$ on buttressed walls, $+13.4\%$ on seismic retaining walls (@fig:mechs(b)), and $+9.8\%$ on unanchored keyed gravity dams ($+9.7\%$ on the anchored dam in @fig:mechs(c)).
+ *Cohesion mitigates split-slip drops; 2-leaf branching closes them.* On `wall_buttress_c0_psi0`, unloadable Joint~0 drops Base RLT to $86.2\%$ ($3.0784$ vs. $25\/7$), repaired in 2 big-$M$-free leaves; adding $c = 1\/4$ (`wall_buttress_coh_psi0`) lifts Base RLT to $92.5\%$ ($4.3593$) by blocking simultaneous yield, and 2 leaves recover exact $33\/7$.
+ *Zero-trust verification & tamper rejection.* Running `scripts/verify-certs-geo.sh` verifies 16/16 exact-$QQ$ certificates via `certcheckgeo` in 24--112~ms each and rejects 4/4 tampered certificates (upward bound shift $+1\/1000$, negated off-diagonal Positivstellensatz multiplier, invalid dilation $eta > mu$, and inflated raw cohesion) with exit code~1.

== Fixed-Fan Footing Strength vs. Continuum Capacity & Wedge-Refinement Sensitivity

Care is required when interpreting the shallow-footing benchmarks in @tab:bench and @fig:footing. Each `certcheckgeo` bound certifies the exact discrete non-associative collapse load of a *fixed* $N$-wedge rigid-block assembly---*not* the continuum Prandtl/Terzaghi bearing capacity @meyerhof1963 @vesic1973 @michalowski1997 @martin2005, where slip surfaces can freely refine, form symmetric two-sided mechanisms, and re-orient as $psi$ drops below $phi$ @loukidis2009 @krabbenhoft2012. Specifically, our 4-wedge benchmarks model a *one-sided* active triangle under the full footing width $B = 2$ driving a single radial fan (whereas symmetric two-sided continuum collapse mobilizes two half-scale fans of width $B\/2$), and on a fixed monotonic radial fan without internal shear reversal the discrete non-associative collapse load coincides with the fixed-fan associative load (`Cert. L = Assoc.`).

To quantify discretization sensitivity directly, we refined the one-sided radial fan from $N = 3$ to $16$ wedges ($n_j = 2 N - 1$ joints, $c = 0$):
- *At $phi = arctan(1\/2) approx 26.57 degree, psi = 0 degree$* (continuum two-sided correlations: Vesić $N_gamma = 13.59$, Meyerhof $8.80$): along the benchmark's fixed $18 degree$ fan, exact-$QQ$ `certcheckgeo` certifies $N_gamma = 42.5003$ at $N = 3$ ($n_j = 5$, 52~ms), $17.7926$ at $N = 4$ ($n_j = 7$, 70~ms), and $16.2870$ at $N = 6$ ($n_j = 11$, 130~ms---an $-8.5\%$ drop from $N = 4$); along the classical log-spiral fan ($alpha_"fan" = phi$), discrete associative $N_gamma$ converges monotonically across $N in {3, 4, 6, 8, 12, 16}$ as $33.15 -> 19.58 -> 18.39 -> 18.20 -> 18.11 -> 18.09$ (within $0.14\%$ of its one-sided continuum limit).
- *At $phi = arctan(3\/5) approx 30.96 degree, psi = 14.04 degree$* (Vesić $25.85$, Meyerhof $18.45$): on the benchmark's $20 degree$ fan, `certcheckgeo` certifies $N_gamma = 36.5644$ at $N = 4$ (50~ms) and $32.6575$ at $N = 5$ ($n_j = 9$, 122~ms, $-10.7\%$), reaching $31.82$ at $N = 6$ ($n_j = 11$); on the $alpha_"fan" = phi$ log-spiral, $N = 3, 4, 6, 8, 12, 16$ converges monotonically as $100.52 -> 39.49 -> 36.17 -> 35.67 -> 35.43 -> 35.36$.
Thus, `certcheckgeo` delivers airtight exact lower bounds for any chosen discrete block/joint geometry, while true continuum bearing-capacity lower bounds require either continuum stress-field certification (Paper~8) or adaptive wedge/slip-line optimization.

= Conclusion

By lifting cohesive-frictional Mohr--Coulomb contact mechanics with arbitrary dilation $psi in [0, phi]$ into a degree-2 bilinear Positivstellensatz hierarchy (sharing its abstract RLT and big-$M$-free sign-disjunction core with Paper~10 via `FrictionalDuality/BilinearRLT.lean`) verified from raw coordinates in Lean~4, we replace unsafe associative upper bounds and unreliable Davis heuristics with machine-checked exact-$QQ$ safety certificates across discrete slopes, retaining walls, shallow footings, and rock dam abutments. Separately, Paper~8 (`ContinuumFEM/ContinuumLimitAnalysis.lean`, `ContinuumFEM/LimitVerifier.lean`, `certchecklimit`) formalizes associated continuum mesh static lower-bound certificates (2D Mohr--Coulomb and 3D Drucker--Prager bounded-box footings via exact-$QQ$ SOCP post-projection) together with an abstract static-supremum yield-inclusion lemma (`nonassociated_comparison_bound`: $K_"sub" subset.eq K => lambda_"stat"(K_"sub") <= lambda_"stat"(K)$). Current limitations of the discrete non-associative `certcheckgeo` pipeline include planar quasi-static rigid-block idealization, fixed block-mesh dependence (quantified above by our $N$-wedge sensitivity study), and quadratic scaling of dense RLT blocks beyond $tilde.op 15$ wedges; extending `certcheckgeo` to coupled pore-water uplift and adaptive wedge refinement is natural future work.

#{
  set text(size: 7.7pt)
  set par(leading: 0.41em, spacing: 0.42em)
  bibliography("refs.bib", title: "References", style: "ieee")
}
