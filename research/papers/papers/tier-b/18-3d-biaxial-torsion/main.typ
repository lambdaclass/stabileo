#let navy = rgb("#1B3A5C")
#let tint = rgb("#F4F7FA")
#let rule-gray = rgb("#CBD5E1")

#set page(
  paper: "us-letter",
  margin: (x: 0.62in, y: 0.64in),
  columns: 2,
  numbering: "1",
  header: context {
    if counter(page).get().first() > 1 {
      set text(size: 7.5pt, fill: luma(100), style: "italic")
      grid(
        columns: (1fr, auto),
        align: (left, right),
        [Energy Lower Bounds for Idealized Biaxial Yielding & Elastic Diaphragm Torsion],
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
#show heading.where(level: 1): it => block(above: 0.88em, below: 0.34em, sticky: true)[
  #set text(size: 9.65pt, weight: "bold", fill: navy)
  #it
]
#show heading.where(level: 2): it => block(above: 0.66em, below: 0.24em, sticky: true)[
  #set text(size: 9.0pt, weight: "bold", fill: luma(35))
  #it
]
#show figure.caption: it => {
  set text(size: 7.65pt, fill: luma(45))
  set par(justify: true, leading: 0.44em)
  it
}
#show figure: set block(above: 0.54em, below: 0.58em)

#let eq(body, lbl) = {
  set math.equation(numbering: "(1)")
  [#body #lbl]
}

#let thm-counter = counter("theorem")
#let theorem(title: none, body) = {
  thm-counter.step()
  block(
    above: 0.48em,
    below: 0.48em,
    inset: (left: 0.55em, right: 0.45em, y: 0.35em),
    fill: tint,
    stroke: (left: 2pt + navy),
    radius: (right: 2pt),
    width: 100%,
    breakable: false,
  )[
    #text(fill: navy, weight: "bold")[Theorem #context thm-counter.display()]#if title != none [#text(fill: navy, weight: "bold")[ (#title). ]] else [#text(fill: navy, weight: "bold")[. ]]#emph(body)
  ]
}

#let remark(title: "Remark", body) = block(
  above: 0.38em,
  below: 0.42em,
  inset: (left: 0.54em, y: 0.25em),
  stroke: (left: 1.2pt + rgb("#117A65")),
  breakable: false,
)[
  #text(fill: rgb("#117A65"), weight: "bold")[#title. ]#body
]

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #align(center)[
    #text(size: 12.2pt, weight: "bold", fill: navy)[
      Energy Lower Bounds for Idealized Biaxial Yielding and Elastic\
      Diaphragm Torsion under Two-Component Excitation
    ]
    #v(0.32em)
    #text(size: 9.8pt, fill: luma(25))[
      Federico Carrone#super[1,2,\*], Bautista Chesta#super[1,2], and Diego Kingston#super[1,2]
    ]
    #v(0.16em)
    #text(size: 7.9pt, fill: luma(75), style: "italic")[
      #super[1]Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina\
      #super[2]Stabileo #h(0.7em) #super[\*]Corresponding author: `mail@fcarrone.com`
    ]
    #v(0.16em)
    #text(size: 7.9pt, fill: luma(90))[
      Working Draft --- Machine-Checked Idealized Mechanics & 52-Pair Benchmark Note (Paper 18; `BiaxialTorsion`, 36 Lean~4 Theorems)
    ]
    #v(0.34em)
  ]
  #block(
    inset: (x: 1.15em, y: 0.48em),
    fill: tint,
    stroke: (y: 0.7pt + navy),
    width: 100%,
  )[
    #set text(size: 8.2pt)
    #set par(justify: true, leading: 0.46em)
    *Abstract.* We derive and machine-check in Lean~4 (`BiaxialTorsion`, 36 kernel-audited theorems, zero `sorry`, standard axioms `[Classical.choice, Quot.sound, propext]` only) conservative input-energy lower bounds for idealized biaxially yielding and rigid-diaphragm 3-DOF torsional models subjected to simultaneous two-component horizontal ground acceleration $(a_x (t), a_y (t))$.
    First, for a coupled passive $n$-DOF system $M dot.double(q) + C dot(q) + f(q,p) = -B a_g (t)$ with symmetric positive-semidefinite (PSD) $M, C$ and solvable damping equation $C Z = B$, matrix square completion yields a symmetric PSD $2 times 2$ compliance matrix $K = B^T Z$ certifying $4(S(T)-S(0)) <= integral_0^T Q_K (a_x, a_y) dif t <= lambda_max (K) integral_0^T (a_x^2 + a_y^2) dif t$, where $lambda_max (K)$ strictly exceeds $max(k_(x x), k_(y y))$ whenever $k_(x y) != 0$.
    Second, for a lumped 2D story with circular yield surface $f_x^2 + f_y^2 <= F_y^2$ and associative normal flow, we prove a coupled nonlinear + $P$--$Delta$ ODE lower bound and quantify exact geometric ratios for static octagonal force surrogates ($2 times$ diagonal first-yield elastic energy overestimate for independent squares; $200\/169 approx 1.1834$ squared-norm protrusion and $10 sqrt(2)\/13 approx 1.0879$ radial force excess at $alpha = 0.30$; sharp inscribed-octagon threshold $alpha^* = sqrt(2)-1 approx 0.41421$) and synchronous component-attenuated supply ratios ($200\/109 approx 1.835$ for $(1, 0.3)$ versus $(1, 1)$ at equal diagonal compliance).
    Third, for an elastic rigid-diaphragm 3-DOF model with *stiffness-proportional damping* $C = beta K_s$ and two-way stiffness eccentricity $(e_x, e_y)$, solving $C Z = B$ explicitly produces a conservative edge-displacement lower bound reduced by $[(1 + eta_x^2 + eta_y^2)(1 + eta_c^2)]^(-1)$ relative to the symmetric zero-torsion bound ($5000\/15871 approx 0.3150 < 1\/3$, a $68.496\%$ reduction of the lower bound at $e_x\/r_k = e_y\/r_k = 0.30, x_c\/r_k = -1$, of which $36.992\%$ occurs continuously within the unrestricted certificate and the remainder reflects switching away from the symmetric $theta equiv 0$ certificate). We also prove a mass-damped multi-column nonlinear subset lower bound, conditional ratios for balanced and kinematically constrained uniform-tilt $N$-story spines, a mixed viscous--polar dissipation barrier, and $op("SO")(2)$ invariance of total two-component input intensity.
    Finally, we evaluate the scalar lower bounds numerically via 4-substep RK4 Incremental Dynamic Analysis across 52 recorded orthogonal horizontal station pairs (12 historical events, $M_w$ 6.2--8.3), verifying 0 violations across 936 scalar inequality comparisons while comparing separate uniaxial, component-attenuated $(1, plus.minus 0.3)$, and full simultaneous histories and documenting the model-specific limitations of each bound.
  ]
  #v(0.40em)
]

= Introduction

Evaluating three-dimensional structures under simultaneous two-component horizontal shaking involves two classical interactions: coupled biaxial yield surfaces in columns or stories @nigam1970 @takizawa1976 @drucker1952 and translational--torsional coupling in plan-asymmetric diaphragms @chopra2012 @goel1990 @paulay2001 @destefano2008. In current seismic standards, directional combination rules depend explicitly on the analysis procedure: ASCE/SEI~7-22~§12.5.1.2(a) @asce7 and EN~1998-1:2004~§4.3.3.5.1 @eurocode8 use the 100%--30% combination of *orthogonal force effects* (originating from linear probabilistic analysis @rosenblueth1977 @wilson1995 @menun1998) for equivalent lateral force and modal response-spectrum procedures, whereas both ASCE/SEI~7-22~§12.5.1.2(b) and EN~1998-1:2004~§4.3.3.5.1(7)P explicitly mandate *simultaneous orthogonal ground-motion pairs* for spatial linear and nonlinear response-history analysis.

This working note develops conservative *input-energy lower bounds*---extending dissipative storage--supply duality @willems1972 @arias1970 @drenick1970 @takewaki2007 to two-component excitation---and formalizes every analytical inequality in Lean~4 (`BiaxialTorsion/`). Because lower bounds depend strongly on the assumed constitutive, kinematic, and damping models, we emphasize both what the theorems establish and where they remain idealized:
+ *Anisotropic damping compliance (`Core.lean`, 10 theorems):* $n$-DOF two-column damping certificates $C Z = B$, symmetry/PSD of $K = B^T Z$, ODE storage barriers, spectral ellipse envelope, critical azimuth attainment, damping monotonicity, and an exact-attainment equality witness.
+ *Lumped circular/elliptical yield & static octagon surrogates (`BiaxialYieldInteraction.lean`, 9 theorems):* Coupled 2D nonlinear + $P$--$Delta$ ODE lower bound under associative normal flow, exact static polygon containment ($alpha^* = sqrt(2)-1$), synchronous component-attenuated supply ratios, and a diagonal non-vacuity witness.
+ *Rigid-diaphragm 3-DOF torsion (`TorsionalCoupling.lean`, 9 theorems):* Center-of-Stiffness (CS) energy decoupling, exact stiffness-damped compliance $K$ for $C = beta K_s$, conservative elastic edge-displacement lower bound, mass-damped multi-column nonlinear subset inequality, and linear symmetric zero-torsion invariance.
+ *Idealized balanced, uniform-tilt, and mixed-dissipation models (`PerimeterSpineCure.lean`, 8 theorems; `verify_biaxial.py`):* Conditional static balance identities, kinematically constrained $N$-story uniform-tilt barriers, mixed viscous--polar dissipation bounds, $op("SO")(2)$ invariance of total input intensity, and numerical checks across 52 recorded horizontal station pairs from 12 historical earthquakes.

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig1_biaxial_yield_and_100_30_breakdown.svg", width: 99%),
    caption: [Static yield-disk geometry, synchronous supply ratios, and 52-pair descriptive Arias ratios. (a)~Assumed circular yield disk $f_x^2 + f_y^2 <= F_y^2$ (navy) versus uncoupled square (crimson, $2 times$ diagonal first-yield elastic energy overestimate), $alpha = 0.30$ octagon (amber, vertex $(10\/13, 10\/13)$ with squared-norm ratio $200\/169 approx 1.1834$ and radial excess $8.79\%$), and sharp inscribed octagon ($alpha^* = sqrt(2)-1$, teal). (b)~Compliance-weighted supply ratio $Q_K (1, 1) \/ Q_K (1, alpha)$ for synchronous matched-sign inputs as cross-compliance $rho = k_(x y)\/sqrt(k_(x x) k_(y y)) in [0, 1)$ increases ($200\/109 approx 1.835$ to $400\/169 approx 2.367$ for $alpha = 0.30$). (c)~Descriptive histogram of $I_(A,min)\/I_(A,max)$ across the 52 recorded pairs (median $0.810$; $52\/52$ exceed the author-chosen reference line $0.30^2 = 0.09$).],
  ) <fig:biaxial>
]

= Anisotropic Damping Compliance Duality

In `BiaxialTorsion/Core.lean`, consider a coupled $n$-DOF horizontal structural model (e.g., $n = 3$ for a single rigid diaphragm $(u_x, u_y, theta_z)$ or $n = 3 N$ for an $N$-story rigid-diaphragm stack) under two-component horizontal ground acceleration $(a_x (t), a_y (t))$:
#eq($ M dot.double(q) + C dot(q) + f(q, p) = -b_x a_x (t) - b_y a_y (t), $, <eq:ndof-ode>)
with influence matrix $B = [b_x, b_y] in RR^(n times 2)$ and symmetric PSD matrices $M, C in RR^(n times n)$ (`IsSymmMat`, `IsPSDMat`). Assuming solvability $op("range")(B) subset.eq op("range")(C)$, let $Z = [z_x, z_y] in RR^(n times 2)$ be any two-column certificate satisfying `DampingCert`:
#eq($ C z_x = b_x, quad C z_y = b_y, quad K := B^T Z = mat(k_(x x), k_(x y); k_(x y), k_(y y)), $, <eq:cert>)
where $k_(x x) = b_x^T z_x$, $k_(x y) = b_x^T z_y = b_y^T z_x$, and $k_(y y) = b_y^T z_y$. Even when $C$ is singular and $Z$ is nonunique, $K = B^T C^+ B$ is well-defined and independent of the particular solution $Z$ (`compliance_matrix_symm_and_psd` proves $k_(x x) >= 0$, $k_(y y) >= 0$, $k_(x x) k_(y y) - k_(x y)^2 >= 0$; for a 2D story with $B = m I_2$, $m > 0$ requires $C$ invertible). Defining $w := v + frac(1, 2)(a_x z_x + a_y z_y)$, matrix square completion (`biaxial_damping_square_completion`) gives
#eq($ -(b_x^T v a_x + b_y^T v a_y) - v^T C v &= frac(1, 4) Q_K (a_x, a_y) - w^T C w \ &<= frac(1, 4) Q_K (a_x, a_y), $, <eq:sq-comp>)
where $Q_K (a_x, a_y) := k_(x x) a_x^2 + 2 k_(x y) a_x a_y + k_(y y) a_y^2$. Integrating @eq:sq-comp on $[0, T]$ for any sufficiently smooth trajectory whose restoring force is passive with respect to a differentiable storage function $U(t)$ ($dot(U) <= v^T f$) yields the general storage-increment bound:

#theorem(title: [Anisotropic Damping Compliance Barrier & Spectral Envelope, `Core.lean`])[
  Let $M, C in RR^(n times n)$ be symmetric PSD (with `ndof_biaxial_ode_damping_barrier` requiring symmetric $M$; PSD $M$ ensures nonnegative kinetic energy) and let $C Z = B$ admit a solution.
  + *(Anisotropic ODE barrier --- `biaxial_torsional_damping_barrier`, `ndof_biaxial_ode_damping_barrier`).* Every continuous/differentiable solution of @eq:ndof-ode on $[0, T]$ with passive storage $S(t) = frac(1, 2) dot(q)^T M dot(q) + U(t)$ obeys
    #eq($ 4(S(T) - S(0)) <= integral_0^T (k_(x x) a_x^2 + 2 k_(x y) a_x a_y + k_(y y) a_y^2) dif t. $, <eq:aniso-barrier>)
  + *(Spectral envelope --- `biaxial_anisotropic_ellipse_envelope`, `biaxial_isotropic_spectral_barrier`).* With eigenvalues $lambda_(max, min) (K) = frac(1, 2)(k_(x x) + k_(y y) plus.minus sqrt((k_(x x) - k_(y y))^2 + 4 k_(x y)^2))$,
    #eq($ 4(S(T) - S(0)) <= lambda_max (K) integral_0^T (a_x^2 + a_y^2) dif t. $, <eq:spec-barrier>)
  + *(Maximum directional compliance & coordinate-axis gap --- `biaxial_critical_incidence_angle`, `biaxial_optimal_incidence_attainment`).* Directional compliance $kappa(phi) = Q_K (cos phi, sin phi)$ attains $kappa(phi^*) = lambda_max (K)$ at $phi^* = frac(1, 2) op("atan2")(2 k_(x y), k_(x x) - k_(y y)) mod pi$ (degenerate when $k_(x x) = k_(y y)$ and $k_(x y) = 0$); whenever $k_(x y) != 0$, coordinate-axis checks strictly underestimate $lambda_max (K)$: $max(k_(x x), k_(y y)) < lambda_max (K)$.
  + *(Damping monotonicity & equality witness --- `biaxial_rayleigh_damping_matrix_monotone`, `biaxial_damping_exact_attainment_witness`).* For fixed $B$ and admissible certificates, increasing PSD damping ($C_2 succ.eq C_1$) *does not increase* $Q_K$ in any direction or $lambda_max (K)$. On the general storage-increment inequality @eq:aniso-barrier, the 2-DOF exponentially growing trajectory $u_j (t) = e^(zeta_j t) sin t$ (with nonzero initial velocity $v_j (0) = 1$) achieves zero-gap equality under its matching forcing; this demonstrates algebraic sharpness of @eq:aniso-barrier rather than finite-time from-rest attainment for later drift thresholds.
]

Converting @eq:aniso-barrier into a drift lower bound requires an additional lower bound on $S(T)$ at the target limit state. Notice also that for a general rotating two-component accelerogram, the integrated supply in @eq:aniso-barrier depends on the record's full $2 times 2$ uncentered second-moment matrix, not merely its scalar energy.

= Idealized Biaxial Yield & Static Polygon Surrogates

In `BiaxialTorsion/BiaxialYieldInteraction.lean`, we model a lumped 2D story or column with horizontal displacement $(u_x, u_y)$, plastic displacement $(p_x, p_y)$, elastic deformation $(e_x, e_y) = (u_x - p_x, u_y - p_y)$, secondary stiffness $k_p in RR$ (allowing negative $P$--$Delta$ geometric stiffness $k_p < 0$), elastic-plastic spring $k_e >= 0$, and an assumed circular yield disk $e_x^2 + e_y^2 <= u_"yield"^2$ (restoring-force disk $f_(e,x)^2 + f_(e,y)^2 <= F_y^2 = (k_e u_"yield")^2$). We treat this as a simplified lumped force--deformation idealization; real reinforced-concrete and steel columns depend additionally on axial-load level, biaxial moment--curvature interaction, and section orientation @takizawa1976.

Assuming the normal-cone associative flow rule @drucker1952 on the disk yields the dissipation inequality
#eq($ e_x dot(p)_x + e_y dot(p)_y >= u_"yield" sqrt(dot(p)_x^2 + dot(p)_y^2), $, <eq:drucker>)
which holds with equality during active plastic flow by Cauchy--Schwarz. For any fixed unit vector $(c, s)$ ($c^2 + s^2 = 1$), Cauchy--Schwarz gives $u_"yield" (c dot(p)_x + s dot(p)_y) <= e_x dot(p)_x + e_y dot(p)_y$ (`biaxial_drucker_normality_projection`). At terminal time $T$, if $r(T) := sqrt(u_x (T)^2 + u_y (T)^2) > 0$, choosing $(c, s) = (u_x (T), u_y (T)) \/ r(T)$ makes the transverse component $u_perp (T) = -s u_x (T) + c u_y (T) = 0$ at $t = T$ (the case $r(T) = 0$ is handled separately, where $V_"biax" (0) <= 0$). In the exact storage identity (`biaxial_radial_storage_identity`), the transverse term $frac(1, 2) k_p u_perp (T)^2$ therefore vanishes at $t = T$, yielding a lower bound valid even when $k_p < 0$:

#theorem(title: [Coupled 2D Circular-Yield + $P$--$Delta$ ODE Lower Bound, `BiaxialYieldInteraction.lean`])[
  Define the radial lower-bounding potential $V_"biax" (r) := k_e u_"yield" (r - u_"yield"\/2) + frac(1, 2) k_p r^2$. For every $C^2$ trajectory from rest ($u(0) = dot(u)(0) = p(0) = 0$) of the coupled 2D circular-yield ODE $m dot.double(u) + C dot(u) + k_p u + k_e (u - p) = -m a_g (t)$ with symmetric PSD damping $C$ ($C Z = m I_2$, forcing $C succ 0$), $k_e >= 0$, and $k_p in RR$ (`biaxial_coupled_ode_barrier`):
  #eq($ 4 V_"biax" (sqrt(u_x (T)^2 + u_y (T)^2)) <= integral_0^T Q_K (a_x, a_y) dif t. $, <eq:biax-ode>)
  For the gravity-$P$--$Delta$ parameterization $k_e = k_0$, $k_p = -theta k_0$ ($0 < theta < 1$, initial net stiffness $(1 - theta) k_0$), $V_"biax"$ attains its global maximum at $r_"peak" = u_"yield" \/ theta$ with $V_"biax" (r_"peak") = frac(1, 2) k_0 u_"yield"^2 (1\/theta - 1)$ (`biaxial_pdelta_radial_collapse_barrier`; note $V_"biax"$ is a lower-bounding potential whose peak defines an idealized first-passage limit state, not a complete physical collapse criterion, and becomes negative for large $r$). Non-vacuity of the hypotheses is witnessed on $[0, 1]$ by an explicit diagonal trajectory (`biaxial_circular_yield_nonvacuous_witness`).
]

Classical yield and reversal histories are piecewise smooth (absolutely continuous) rather than globally $C^2$; extending the Lean proof to absolutely continuous trajectories is straightforward via the same integral inequality. Next, we state exact static polygon and synchronous supply identities for the assumed circular disk (@fig:biaxial):

#theorem(title: [Static Admissible-Force Polygons & Synchronous Supply Ratios])[
  + *(Independent square vs. circular disk --- `biaxial_circular_yield_capacity_reduction`, `asce7_100_30_rule_unsafe_factor_two`).* Along $f_x^2 + f_y^2 = F_y^2$, resultant yield strength remains $F_y$ and elastic yield energy $F_y^2\/(2 k)$ is isotropic; along $45 degree$, each *component* is $F_y \/ sqrt(2)$, and orthogonal shear $f_y = beta F_y$ limits the remaining component to $f_x^2 <= F_y^2 (1 - beta^2)$. For equal independent elastic stiffnesses $k$, the uncoupled square corner $(F_y, F_y)$ has elastic energy $F_y^2\/k$, overestimating diagonal first-yield elastic energy by an exact factor of $2$. Under isotropic compliance and identical input components $(a, a)$, splitting a fixed total squared-acceleration budget assigns half to each axis.
  + *(Synchronous component-attenuated supply ratio).* Comparing identical-component synchronous forcing $(g, g)$ against component-attenuated $(g, 0.3 g)$ gives an unweighted squared-input ratio of $200\/109 approx 1.835$ (for a general unequal-energy pair, the ratio is $(I_x + I_y)\/(I_x + 0.09 I_y)$). Under normalized compliance matrix $mat(1, rho; rho, 1)$ with matched-sign synchronous inputs and $rho in [0, 1)$, the compliance-weighted supply ratio is
    #eq($ frac(Q_K (1, 1), Q_K (1, 0.3)) = frac(2(1 + rho), 1.09 + 0.6 rho) in [frac(200, 109), frac(400, 169)). $, <eq:asce-ratio>)
    Note that @eq:asce-ratio depends on the sign of $rho$: for the torsion example in Section~4 ($rho = -9\/109 < 0$), the positive--positive ratio drops to $approx 1.764$.
  + *(Static octagonal force surrogate & sharp inscribed threshold --- `exact_inscribed_octagon_threshold_sqrt2_minus_1`).* The vertex $(frac(10, 13) F_y, frac(10, 13) F_y)$ satisfies the static octagonal constraints $|f_x| + 0.3 |f_y| <= F_y$ and $0.3 |f_x| + |f_y| <= F_y$ with equality, yet has radial force $frac(10 sqrt(2), 13) F_y approx 1.0879 F_y$ ($+8.79\%$ force excess) and squared norm $frac(200, 169) F_y^2 approx 1.1834 F_y^2$ ($+18.34\%$). For $alpha >= 0$, the octagon $max(|x| + alpha |y|, alpha |x| + |y|) <= 1$ is contained in $x^2 + y^2 <= 1$ *if and only if*
    #eq($ alpha >= alpha^* := sqrt(2) - 1 approx 0.41421. $, <eq:oct-thresh>)
    Rounding down to $0.414$ still protrudes slightly ($2\/1.414^2 approx 1.00030$), so $0.415$ is the smallest three-decimal conservative value for this static surrogate.
]

For unequal orthogonal strengths $F_(y x) != F_(y y)$, `biaxial_elliptical_yield_interaction_barrier` proves that the elliptical surface $(f_x\/F_(y x))^2 + (f_y\/F_(y y))^2 <= 1$ limits directional force along $(c, s)$ to
#eq($ F_y (c, s) = [(c \/ F_(y x))^2 + (s \/ F_(y y))^2]^(-1\/2), $, <eq:ellip>)
so at $45 degree$ each squared component satisfies $f_x^2 = f_y^2 <= (F_(y x)^2 F_(y y)^2) \/ (F_(y x)^2 + F_(y y)^2)$ (one-half the harmonic mean of $F_(y x)^2$ and $F_(y y)^2$), while the squared resultant equals the exact harmonic mean $2 F_(y x)^2 F_(y y)^2 \/ (F_(y x)^2 + F_(y y)^2)$.

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig2_torsional_eccentricity_cliff.svg", width: 99%),
    caption: [Rigid-diaphragm 3-DOF asymmetric-resistance square model ($20"m" times 20"m"$, $b = 10"m"$, $r_g = r_k = 8.165"m"$, $Omega_theta = 1$). (a)~Plan layout showing CM at $(0, 0)$, CS at $(e_x, e_y)$, four corner resisting elements with $k_c = (K_0\/4)(1 plus.minus g)^2$ ($g = e\/b$), and the maximizing direction $phi^* = 135 degree$ of the stiffness-damped compliance matrix $K$. (b)~Directional stiffness-damping compliance $kappa(phi)\/kappa_0$ for $C = beta K_s$ showing $lambda_max = 1.18$ versus coordinate-axis $k_(x x) = 1.09$ at $e_x\/r_k = e_y\/r_k = 0.30$ ($118\/109$ ratio). (c)~Un-rescaled Theorem~4 unrestricted elastic lower bound (teal dash-dot, starting at $1\/(1 + b^2\/r_k^2) = 0.400$ at $e = 0$ and falling to $0.255$ at $e\/r_k = 0.30$) alongside the separate symmetry-improved $theta equiv 0$ point $(0, 1.0)$ (teal diamond, illustrating the certificate switch at $e = 0^+$), compliance factor $(1 + 2(e\/r_k)^2)^(-1)$ (navy dashed), and 52-pair empirical first-passage medians for the elastic stiffness-damped model ($-53.0\%$, crimson) and the separate nonlinear 4-column mass-damped model ($-40.2\%$, amber).],
  ) <fig:torsion>
]

= Rigid-Diaphragm 3-DOF Plan Eccentricity Lower Bounds

In `BiaxialTorsion/TorsionalCoupling.lean`, consider a rigid horizontal diaphragm of mass $m > 0$, polar mass moment of inertia $I_theta = m r_g^2 > 0$ (mass radius of gyration $r_g = sqrt(I_theta \/ m)$), CM at $(0, 0)$, and $m_E$ uncoupled local lateral elements at coordinates $(x_k, y_k)$ with small-rotation drifts $delta_(x,k) = u_x - y_k theta_z$ and $delta_(y,k) = u_y + x_k theta_z$. Defining total stiffnesses $K_x, K_y > 0$, CS offsets $(e_x, e_y)$, and torsional stiffness about CS $K_theta > 0$ (with *stiffness radius* $r_k := sqrt(K_theta \/ K_0)$ when $K_x = K_y = K_0$, distinct from $r_g$ unless $Omega_theta := r_k \/ r_g = 1$), `torsional_diaphragm_strain_energy_cs_decomp` proves exact CS energy decoupling:
#eq($ U = frac(1, 2) K_x (u_x - e_y theta_z)^2 + frac(1, 2) K_y (u_y + e_x theta_z)^2 + frac(1, 2) K_theta theta_z^2, $, <eq:cs-decomp>)
yielding the symmetric PSD $3 times 3$ stiffness matrix $K_s$ (`torsional_stiffness_matrix_psd`).

For the homogeneous linear torsional equation $I_theta dot.double(theta)_z + c_theta dot(theta)_z + K_theta theta_z = 0$ (arising on an elastic symmetric plan $e_x = e_y = 0$), `symmetric_plan_zero_torsion_invariance` proves $theta_z (t) equiv 0$ from rest under any translational ground motion. Crucially, *initial elastic stiffness balance alone does not preserve zero torsion after yield*: as established in the inelastic torsion literature @goel1990 @paulay2001, strength eccentricity generates restoring torque once one side yields, so nonlinear zero-torsion invariance additionally requires matching element strengths, yield surfaces, and hysteretic laws.

When $e_x, e_y$ are nonzero, two static/certificate mechanisms reduce the *elastic lower bound* for reaching a prescribed signed flexible-edge displacement $delta_c = u_y + x_c theta_z$:
1. *Static corner-drift energy relaxation (`torsional_corner_min_energy_cliff`):* Minimizing elastic strain energy @eq:cs-decomp over *all* static configurations $(u_y, theta_z)$ satisfying $u_y + x_c theta_z = delta_c$ yields the sharp Cauchy--Schwarz bound with $eta_c^2 := K_y (x_c - e_x)^2 \/ K_theta$ (strict for $delta_c != 0, x_c != e_x$):
   #eq($ frac(frac(1, 2) K_y delta_c^2, 1 + eta_c^2) <= frac(1, 2) K_y (u_y + e_x theta_z)^2 + frac(1, 2) K_theta theta_z^2. $, <eq:corner-cliff>)
2. *Stiffness-proportional damping compliance (`torsional_coupled_two_way_stiffness_certificate`, `torsional_two_way_eigenvalues_exact`):* *Specifically under stiffness-proportional damping $C = beta K_s$ ($beta > 0$)*---giving modal damping ratios $zeta_j = beta omega_j \/ 2$---solving $C Z = B$ for CM translational excitation yields
   #eq($ K = frac(m^2, beta) mat(frac(1, K_x) + frac(e_y^2, K_theta), -frac(e_x e_y, K_theta); -frac(e_x e_y, K_theta), frac(1, K_y) + frac(e_x^2, K_theta)). $, <eq:k-exact>)
   For $K_x = K_y = K_0$, $K$ has exact eigenvalues $lambda_min (K) = m^2 \/ (beta K_0)$ along $(e_x, e_y)$ and $lambda_max (K) = frac(m^2, beta K_0)(1 + eta_x^2 + eta_y^2)$ along the orthogonal direction $(e_y, -e_x)$ ($phi^* = 135 degree$ when $e_x = e_y > 0$), where $eta_x = e_x \/ r_k$ and $eta_y = e_y \/ r_k$. *Damping-model dependence:* under mass-proportional damping $C = c_M M$, $B^T C^(-1) B = (m \/ c_M) I_2$ is completely independent of eccentricity even though the diaphragm still twists; for general Rayleigh or modal damping @chopra2016, $B^T C^(-1) B$ must be recomputed directly.

#theorem(title: [Elastic Edge-Displacement Bound ($C = beta K_s$) & Multi-Column Nonlinear Subset Bound, `TorsionalCoupling.lean`])[
  + *(Elastic lower bound for prescribed edge displacement under stiffness-proportional damping --- `torsional_eccentricity_cliff_exact`).* For every solution from rest of the linear two-way eccentric 3-DOF ODE with $C = beta K_s$ and $K_x = K_y = K_0$ reaching signed flexible-edge displacement $delta_c (T) = u_y (T) + x_c theta_z (T)$,
    #eq($ frac((4 beta K_0 \/ m^2) (frac(1, 2) K_0 delta_c (T)^2), (1 + eta_x^2 + eta_y^2)(1 + eta_c^2)) <= integral_0^T (a_x^2 + a_y^2) dif t. $, <eq:double-cliff>)
    On the dimensionless stiffness-radius benchmark ($K_x = K_y = K_theta = 1 => r_k = 1$, per-axis $e_x = e_y = 0.30$, edge $x_c = -1$), `torsional_asymmetric_concrete_example` verifies $lambda_max \/ k_(x x) = 118\/109 approx 1.0826$ and normalized factor $R(0.30) = 1 \/ (1.18 times 2.69) = 5000\/15871 approx 0.31504 < 1\/3$ (a *$68.496\%$ reduction* of the lower bound relative to the symmetric $theta equiv 0$ floor $1.0$).
  + *(Mass-damped multi-column circular-yield subset bound --- `torsional_nonlinear_multi_element_3dof_ode_barrier`).* For $m_E$ biaxially yielding columns at $(x_k, y_k)$ with circular associative flow and mass-proportional damping $C = c_M M$ ($c_M > 0$), every subset $S subset.eq "Fin" m_E$ (with $k_(p,k) >= 0$ outside $S$) satisfies
    #eq($ frac(4 c_M, m) sum_(k in S) V_("biax",k) (r_k (T)) <= integral_0^T (a_x^2 + a_y^2) dif t, $, <eq:nl-3dof>)
    where $r_k (T) = sqrt(delta_(x,k) (T)^2 + delta_(y,k) (T)^2)$ is column $k$'s radial drift.
]

#remark(title: "Certificate Switch at e = 0+ & Scope of Theorem 4")[
  Two caveats are essential when interpreting Theorem~4:
  (i) *Certificate switch, not a physical discontinuity:* In @eq:double-cliff, the unrestricted static-energy bound is continuous through $e = 0$, giving $R(0) = 1\/(1 + (x_c\/r_k)^2)$ ($0.500$ for $x_c = -r_k$, and $0.400$ for the $20"m" times 20"m"$ square where $b\/r_k = sqrt(6)\/2$). Thus moving from $e = 0$ to $e_x\/r_k = e_y\/r_k = 0.30$ lowers the *unrestricted* bound continuously by $36.992\%$ ($0.500 -> 0.31504$ in the dimensionless example; $0.400 -> 0.255$ in @fig:torsion c). The additional jump from $1.0$ to $R(0)$ arises from switching from the dynamics-based symmetric $theta equiv 0$ certificate to the static relaxation @eq:corner-cliff, which minimizes energy over all $(u_y, theta_z)$ without enforcing dynamic reachability from rest.
  (ii) *Subset bound vs. localization:* Choosing $S = {k_"flex"}$ in @eq:nl-3dof produces a valid conservative lower bound by discarding nonnegative potentials of other columns; it does *not* prove that yielding localizes exclusively into one corner. On the asymmetric 4-column square layout $k_c = (K_0\/4)(1 plus.minus g)^2$ with $g = e\/b = 0.30 times (2\/sqrt(6)) approx 0.2449$, the flexible corner carries $(1 - g)^2\/4 = 14.25\%$ ($approx 14.3\%$) of total initial stiffness.
]

= Idealized Balanced, Kinematically Constrained, and Mixed-Dissipation Models

`BiaxialTorsion/PerimeterSpineCure.lean` formalizes conditional lower-bound identities for three idealized structural configurations (each conditional on its explicit kinematic and constitutive hypotheses):

1. *Conditional static stiffness balance (`balanced_perimeter_spine_torsional_cure`, `perimeter_vs_core_torsional_ratio`):* Conditional on supplying added elements with counter-moments $M_(x,"add") = -K_0 e_y$ and $M_(y,"add") = -K_0 e_x$ (which for additions confined to $|x| <= b$ requires feasibility $K_(y,"add") b >= K_0 |e_x|$) and positive torsional contribution $K_(theta,"perim")$ about CS, net static eccentricity vanishes ($e_(x,"tot") = e_(y,"tot") = 0$, $k_(x y,"tot") = 0$), torsional stiffness increases to $K_(theta,"tot") = K_theta + K_0 (e_x^2 + e_y^2) + K_(theta,"perim")$, and (for unchanged $m, beta$) the stiffness-damped edge bound increases by at least $(1 + eta_x^2 + eta_y^2)(1 + eta_c^2)$. Relocating a single wall of stiffness $K_w$ from radius $r_c$ to perimeter half-width $L\/2$ multiplies *that wall's own torsional stiffness contribution* by $(L\/(2 r_c))^2$ (with background torsional stiffness $K_b > 0$, total stiffness scales as $[K_b + K_w (L\/2)^2]\/[K_b + K_w r_c^2]$).
2. *Kinematically constrained uniform-tilt $N$-story spine (`biaxial_3d_rocking_spine_exact_barrier`, `biaxial_3d_rocking_spine_amplification_ge_N`):* Motivated by pin-supported and rocking-wall systems @alavi2004 @qu2012 @aghagholizadeh2018, this model *imposes* rigid uniform-tilt kinematics $u_(x,i) = H_i phi_x (t)$, $u_(y,i) = H_i phi_y (t)$, $theta_(z,i) = 0$ (the theorem does not prove that a finite-stiffness wall enforces these constraints). Using self-contained Faulhaber sums for $N$ equal floor masses and story heights $h$, the ratio between the uniform-tilt spine barrier and a stipulated single-story-with-corner-factor comparator $[(4 c_M \/ (N m)) V] \/ (1 + eta_c^2)$ equals
   #eq($ Lambda_("spine") (N, eta_c) = frac(2 N (2 N + 1), 3(N + 1))(1 + eta_c^2) >= N(1 + eta_c^2), $, <eq:3d-spine>)
   giving $4.8(1 + eta_c^2)$ at $N = 4$ (a ratio of conservative lower bounds, not a proof of identical capacity ratios across real buildings).
3. *Mixed viscous--polar dissipation barrier & input rotational invariance (`biaxial_2d_radial_mixed_barrier`, `biaxial_pt_undamped_polar_barrier`, `biaxial_pt_self_centering_isotropy`):* For a mass-normalized 2D radial model ($E(t) >= frac(1, 2)(v_x^2 + v_y^2)$, $E(0) = 0$) obeying $dot(E) <= -(v_x a_x + v_y a_y) - 2 tilde(zeta) (v_x^2 + v_y^2) - tilde(mu) sqrt(v_x^2 + v_y^2)$ (where $2 tilde(zeta) = c_M = 2 zeta omega_0$ has units $"s"^(-1)$ and $tilde(mu)$ has units $"m/s"^2$), regularizing $H_epsilon = 8 tilde(zeta) E + 4 tilde(mu) (sqrt(2 E + epsilon^2) - epsilon)$ and letting $epsilon -> 0^+$ proves:

#theorem(title: [Mixed Viscous--Polar Barrier & Input Intensity Invariance, `PerimeterSpineCure.lean`])[
  For any 2D trajectory from rest satisfying the mixed viscous--polar dissipation inequality above with $tilde(zeta) >= 0$, $tilde(mu) >= 0$, and nonnegative potential $U >= 0$:
  #eq($ 8 tilde(zeta) E(T) + 4 tilde(mu) sqrt(2 E(T)) <= integral_0^T (a_x^2 + a_y^2) dif t. $, <eq:mixed-2d>)
  At $tilde(zeta) = 0$, @eq:mixed-2d reduces to $4 tilde(mu) sqrt(2 U(T)) <= integral_0^T (a_x^2 + a_y^2) dif t$ (strictly positive only when *both* continuous polar dissipation $tilde(mu) > 0$ and $U(T) > 0$, witnessed on $[0, 1]$ by `biaxial_spine_nonvacuous_pt_witness`). Separately, `biaxial_pt_self_centering_isotropy` proves that for *any* two-component input $(a_x, a_y)$ and angle $phi in RR$, the rotated total input intensity $integral_0^T (a_(x,phi)^2 + a_(y,phi)^2) dif t$ equals $integral_0^T (a_x^2 + a_y^2) dif t$.
]

#remark(title: "Scope of the Polar Dissipation & Isotropy Declarations")[
  Theorem~5 does *not* prove recentering or zero residual drift, and the rotational identity in `biaxial_pt_self_centering_isotropy` is a property of the input vector norm, not of an arbitrary building. Moreover, in real hybrid post-tensioned walls @kurama2002, flag-shaped hysteresis loops dissipate energy through separate yielding dampers and do not automatically satisfy $tilde(mu) ||v|| <= v dot f$ during unloading; in Section~6, the idealized radial PT spine model uses a smoothed radial restoring potential plus a smoothed Coulomb-type velocity term matching @eq:mixed-2d.
]

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig3_real_52_pairs_biaxial_validation.svg", width: 99%),
    caption: [Numerical evaluation across 52 recorded orthogonal horizontal pairs (12 historical events, $M_w$ 6.2--8.3). (a)~First-passage total Arias intensity $I_(A,"tot")$ at radial ductility $Delta = 4$ versus the Lean~4 lower bound (`0.132 m/s`): *0/52 violations* (minimum margin *8.85×*, median *53.6×*). (b)~Share of pairs where a surrogate scale exceeds the full simultaneous scale ($s_"surr" > s_"full"$ at tolerance $10^(-4)$) alongside Lean~4 lower-bound violations (0/52 everywhere). (c)~Sorted squared scale ratios $(s_"surr" \/ s_"full")^2$ on a common base pair for component-attenuated $(1, plus.minus 0.3)$ histories and separate uniaxial 1D checks.],
  ) <fig:validation>
]

= Numerical Evaluation on 52 Recorded Horizontal Pairs

To test the scalar lower-bound inequalities numerically and compare full simultaneous histories against component-attenuated and uniaxial surrogates, we use all *52 two-component horizontal station pairs* present in our curated strong-motion catalog (`earthquake-benchmark/data/catalog_manifest.json`, zero synthetics), spanning *12 historical earthquakes* ($M_w$ 6.2--8.3): 29 pairs from INGV/ORFEUS ESM v3.0 @esmv3 (1999 Chi-Chi [6], Duzce [4], Izmit [4]; 2016 Norcia [5, stored as $M_w$ 6.6 in the local manifest; INGV reports $M_w$ 6.5]; 2023 Kahramanmaras Pazarcik [6] and Elbistan [4]), 12 pairs from GeoNet New Zealand FDSN (2011 Christchurch [5], 2016 Kaikoura [7]), and 11 pairs from EarthScope/IRIS FDSN (2014 Iquique [1], 2015 Illapel [4], 2018 Anchorage [4], 2021 Chignik [2]). Channel families comprise `38 HNE+HNN`, `12 HN1+HN2` (as-recorded orthogonal sensor axes), `1 HGE+HGN` (INGV RAN strong-motion accelerometer `IT.NRC`, units $"m/s"^2$), and `1 BNE+BNN` (`AK.CHN`, native $Delta t = 0.02"s"$, while all other 51 pairs have native $Delta t = 0.01"s"$). Total Arias intensity @arias1970 is defined over the full record duration as $I_(A,"tot") := frac(pi, 2 g) integral_0^(T_"rec") (a_x^2 + a_y^2) dif t$ ($g = 9.80665"m/s"^2$, units $"m/s"$), with discrete Riemann sum matching the integrator grid.

Across these 52 pairs, the smaller-to-larger component Arias ratio $I_(A,min)\/I_(A,max)$ has median $0.810$ (range $[0.164, 0.983]$, p10 = $0.599$, p90 = $0.938$, @fig:biaxial c); all 52 pairs exceed the reference line $0.30^2 = 0.09$. Numerical integration (`verify_biaxial.py`) uses 4 RK4 substeps per native sample interval ($Delta t\/4 = 0.0025"s"$ for 51 pairs, $0.005"s"$ for `AK.CHN`) with an explicit radial-return projection guard at each substep. For nonlinear limit states, Incremental Dynamic Analysis (IDA) brackets the first-passage scale from $0.25 s_"floor"$ upward (step factor $1.6$) followed by 32 bisection iterations (relative bracket width $< 10^(-9)$); because simple upward bracketing is not guaranteed to detect non-monotonic IDA resurrection and $I_(A,"tot")$ is evaluated over the full record rather than truncated at first passage, the resulting thresholds are reported as descriptive numerical benchmarks. Across all 18 scalar lower-bound comparisons per pair (3 in Section~6.1, 9 in Section~6.2, and 6 in Table~2), *0 / 936* comparisons violate the Lean~4 lower bounds.

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig4_perimeter_spine_cure_and_benchmarks.svg", width: 99%),
    caption: [Idealized 4-story models across 52 recorded pairs and single-pair azimuth sweep. (a)~Log-scale first-passage total Arias intensity (dots = 52-pair sample medians; bars = p10--p90 across-record interval; triangles = model-specific Lean~4 lower bounds, 0/52 violations). Because the six models differ in period, damping, kinematics, and dissipation, ratios compare specified models rather than isolating a single retrofit device. (b)~Single-record numerical azimuth sweep ($0 degree$--$350 degree$, $10 degree$ grid) on 2016 Norcia `8P.T1213`: asymmetric 3-DOF first-passage $I_A$ varies by *1.98×* elastically and *2.13×* nonlinearly, whereas the rotationally equivariant radial PT spine model shows $< 10^(-6)$ numerical spread.],
  ) <fig:cures>
]

== Lumped 2D Story: Surrogate Comparisons on 52 Pairs

For the unit-mass 2D circular-yield story ($T_0 = 0.60"s"$, $omega_0 = 2 pi \/ T_0$, $zeta = 0.05$, $C_y = 0.25 => u_"yield" = C_y g \/ omega_0^2 = 0.02236"m"$, $alpha = 0.02$ for $Delta = 4$, and $alpha = 0, theta = 0.10$ for the $P$--$Delta$ peak $r_"peak" = 10 u_"yield"$), we compare full simultaneous histories $(s a_x, s a_y)$ against: (i)~*separate uniaxial 1D analyses* ($s_"uniax" = min(s_x, s_y)$), (ii)~*component-attenuated $(1, plus.minus 0.3)$ simultaneous histories* ($s_(0.30) = min$ over $(1, plus.minus 0.3), (plus.minus 0.3, 1)$), and (iii)~*component-attenuated $(1, plus.minus (sqrt(2)-1))$ histories*. Table~1 and @fig:validation report the squared scale ratio $(s_"surr" \/ s_"full")^2$ on each common base pair (noting this is a common-record squared scale ratio, not the ratio of actually applied Arias intensities):
- *Lower-bound margins (`0/52` violations everywhere):* First yield ($Delta = 1$, $I_A^* = 0.0184"m/s"$, min margin $3.03 times$, median $20.2 times$), ductile drift ($Delta = 4$, $I_A^* = 0.132"m/s"$, min margin $8.85 times$, median $53.6 times$), and $P$--$Delta$ potential peak ($Delta = 10$, $I_A^* = 0.165"m/s"$, min margin $6.79 times$). These large margins confirm that the analytical lower bounds are conservative, not tight predictors of individual-record thresholds.
- *First yield ($Delta = 1$):* Because the pre-yield 2D oscillator is linear and isotropic, $x(t)^2 + 0.09 y(t)^2 <= x(t)^2 + y(t)^2$ pointwise, guaranteeing $1 <= (s_(0.30) \/ s_"full")^2 <= 200\/109 approx 1.835$ analytically; the 52-pair results (`min 1.00059`, `median 1.089`, `max 1.6755`, $52\/52$ above $1 + 10^(-4)$) serve as an implementation check inside this interval.
- *Inelastic & $P$--$Delta$ first passage:* Component-attenuated $(1, plus.minus 0.3)$ histories give $s_(0.30) > s_"full"$ on *39/52* (*75.0%*, median $1.18 times$, max $2.89 times$) at $Delta = 4$ and *45/52* (*86.5%*, median $1.23 times$, max $2.07 times$) at the $P$--$Delta$ peak. Raising the attenuation factor to $sqrt(2) - 1$ still leaves *39/52* pairs with $s_(alpha^*) > s_"full"$ (median $1.14 times$, max $2.71 times$), illustrating why ASCE~7-22~§12.5.1.2(b) and EN~1998-1~§4.3.3.5.1(7)P require full simultaneous pairs in nonlinear response-history analysis rather than attenuated surrogates.

#figure(
  table(
    columns: (1.38fr, auto, auto, auto, auto, auto),
    inset: 3.3pt,
    stroke: (x: none, y: 0.45pt + rule-gray),
    fill: (_, row) => if row == 0 { navy } else if calc.odd(row) { tint } else { white },
    align: (left, right, right, right, right, right),
    [#text(fill: white, weight: "bold", size: 7.0pt)[First-Passage Limit State]],
    [#text(fill: white, weight: "bold", size: 7.0pt)[LB Viol.]],
    [#text(fill: white, weight: "bold", size: 7.0pt)[Uniax.]],
    [#text(fill: white, weight: "bold", size: 7.0pt)[$(1, .3)$]],
    [#text(fill: white, weight: "bold", size: 7.0pt)[Med.]],
    [#text(fill: white, weight: "bold", size: 7.0pt)[Max]],
    [#text(size: 7.0pt)[First Yield ($Delta=1$)]], [#text(size: 7.0pt, fill: rgb("#117A65"), weight: "bold")[0/52]], [#text(size: 7.0pt)[100%]], [#text(size: 7.0pt, fill: rgb("#C0392B"), weight: "bold")[100%]], [#text(size: 7.0pt)[1.09×]], [#text(size: 7.0pt)[1.68×]],
    [#text(size: 7.0pt)[Ductile 2D ($Delta=4$)]], [#text(size: 7.0pt, fill: rgb("#117A65"), weight: "bold")[0/52]], [#text(size: 7.0pt)[73.1%]], [#text(size: 7.0pt, fill: rgb("#C0392B"), weight: "bold")[75.0%]], [#text(size: 7.0pt)[1.18×]], [#text(size: 7.0pt)[2.89×]],
    [#text(size: 7.0pt)[$P$--$Delta$ Peak ($Delta=10$)]], [#text(size: 7.0pt, fill: rgb("#117A65"), weight: "bold")[0/52]], [#text(size: 7.0pt)[84.6%]], [#text(size: 7.0pt, fill: rgb("#C0392B"), weight: "bold")[86.5%]], [#text(size: 7.0pt)[1.23×]], [#text(size: 7.0pt)[2.07×]],
    [#text(size: 7.0pt)[3-DOF Asym. ($e\/r_g=.15$)]], [#text(size: 7.0pt, fill: rgb("#117A65"), weight: "bold")[0/52]], [#text(size: 7.0pt)[---]], [#text(size: 7.0pt, fill: rgb("#C0392B"), weight: "bold")[71.2%]], [#text(size: 7.0pt)[1.09×]], [#text(size: 7.0pt)[3.35×]],
    [#text(size: 7.0pt)[3-DOF Asym. ($e\/r_g=.30$)]], [#text(size: 7.0pt, fill: rgb("#117A65"), weight: "bold")[0/52]], [#text(size: 7.0pt)[---]], [#text(size: 7.0pt, fill: rgb("#C0392B"), weight: "bold")[78.8%]], [#text(size: 7.0pt)[1.20×]], [#text(size: 7.0pt)[3.38×]],
  ),
  caption: [Lower-bound violations (LB Viol., 0/52 everywhere) versus share of 52 pairs where separate uniaxial or component-attenuated $(1, plus.minus 0.3)$ scales exceed $s_"full"$ (tolerance $10^(-4)$). Med. and Max report the squared scale ratio $(s_(0.30)\/s_"full")^2$.],
) <tab:surrogates>

== 3-DOF Eccentricity Sweep & Idealized 4-Story Models

Sweeping per-axis eccentricity $e_x\/r_k = e_y\/r_k in {0.00, 0.15, 0.30}$ across all 52 pairs on the $20"m" times 20"m"$ square rigid diaphragm ($b = 10"m"$, $r_g = r_k = 8.165"m"$, $Omega_theta = 1$, $T_0 = 0.60"s"$) verifies *0 / 468* lower-bound violations (@fig:torsion c):
- *Elastic stiffness-damped 3-DOF ($C = beta K_s$, $beta = 2 zeta \/ omega_0$, target $|delta_c| = 0.10"m"$ at $x_c = -10"m"$):* Sample median first-passage $I_(A,"tot")$ drops from $12.45"m/s"$ ($e = 0$) to $8.55"m/s"$ (*$-31.4\%$* at $0.15$) and $5.85"m/s"$ (*$-53.0\%$* at $0.30$), with 0/52 violations of @eq:aniso-barrier (min margin $3.03$×--$3.63$×) and @eq:double-cliff (min margin $7.80$×--$9.45$×). At $e\/r_k = 0.30$, the signed uncentered cross-term $2 k_(x y) integral a_x a_y dif t$ shifts the diagonal compliance integral by $-4.14\%$ to $+2.58\%$ (median $+0.24\%$, positive on $33\/52$ pairs).
- *Nonlinear 4-column circular-yield 3-DOF (mass-damped $C = c_M M$, target corner radial drift $r_0 = 4 u_"yield"$):* Sample median first-passage $I_(A,"tot")$ drops from $7.08"m/s"$ ($e = 0$) to $5.97"m/s"$ (*$-15.7\%$*) and $4.24"m/s"$ (*$-40.2\%$*), while $(1, plus.minus 0.3)$ attenuated histories give $s_(0.30) > s_"full"$ on *41/52* pairs (*78.8%*, max $3.38 times$ squared scale ratio at $e\/r_g = 0.30$).

Table~2 and @fig:cures compare six idealized 4-story models ($N = 4$, floor mass $m_"fl" = 1$, story height $h = 3.5"m"$, common interstory radial target $4 u_"yield"$ except steel at its own $T = 0.90"s", C_y = 0.20, zeta = 3\%$) across all 52 pairs (*0 / 312* lower-bound violations): three 3-DOF soft-base rigid-diaphragm models carrying total mass $4 m_"fl"$ on 4 asymmetric/balanced first-story columns, and three 2-DOF uniform-tilt spine models ($phi_x, phi_y$, $theta_z equiv 0$, with hysteretic or smoothed radial PT flag restoring laws, $alpha_"PT" = 0.05, beta_"PT" = 0.60$). Reported ratios are ratios of 52-pair sample medians and model lower bounds relative to the asymmetric soft-base RC baseline ($5.216"m/s"$ median, $0.0204"m/s"$ lower bound). On the single-record azimuth sweep ($0 degree$--$350 degree$, $10 degree$ increments, 36 angles) of 2016 Norcia `8P.T1213` (@fig:cures b), asymmetric 3-DOF first-passage $I_A$ varies by *1.98×* elastically and *2.13×* nonlinearly, whereas the rotationally equivariant radial PT spine yields $94.8239"m/s"$ across all 36 angles (max relative difference $< 10^(-6)$ within bisection tolerance).

#figure(
  table(
    columns: (1.55fr, auto, auto, auto, auto),
    inset: 3.2pt,
    stroke: (x: none, y: 0.45pt + rule-gray),
    fill: (_, row) => if row == 0 { navy } else if calc.odd(row) { tint } else { white },
    align: (left, right, right, right, right),
    [#text(fill: white, weight: "bold", size: 6.9pt)[Idealized 4-Story Model (DOFs)]],
    [#text(fill: white, weight: "bold", size: 6.9pt)[Viol.]],
    [#text(fill: white, weight: "bold", size: 6.9pt)[$I_A^*$ [m/s]]],
    [#text(fill: white, weight: "bold", size: 6.9pt)[Med. [m/s]]],
    [#text(fill: white, weight: "bold", size: 6.9pt)[Ratio (Med/LB)]],
    [#text(size: 6.9pt)[Asym. Soft-Base RC (3-DOF, $.30$)]], [#text(size: 6.9pt, fill: rgb("#117A65"), weight: "bold")[0/52]], [#text(size: 6.9pt)[0.020]], [#text(size: 6.9pt)[5.22]], [#text(size: 6.9pt)[1.00× / 1.00×]],
    [#text(size: 6.9pt)[Asym. Soft-Base Steel (3-DOF, $.25$)]], [#text(size: 6.9pt, fill: rgb("#117A65"), weight: "bold")[0/52]], [#text(size: 6.9pt)[0.012]], [#text(size: 6.9pt)[6.27]], [#text(size: 6.9pt)[1.20× / 0.60×]],
    [#text(size: 6.9pt)[Balanced Square ($e=0,+25\% K$)]], [#text(size: 6.9pt, fill: rgb("#117A65"), weight: "bold")[0/52]], [#text(size: 6.9pt)[0.179]], [#text(size: 6.9pt)[10.03]], [#text(size: 6.9pt, weight: "bold")[1.92× / 8.77×]],
    [#text(size: 6.9pt)[Uniform-Tilt Hyst. Spine (2-DOF)]], [#text(size: 6.9pt, fill: rgb("#117A65"), weight: "bold")[0/52]], [#text(size: 6.9pt)[0.687]], [#text(size: 6.9pt)[35.72]], [#text(size: 6.9pt, weight: "bold")[6.85× / 33.7×]],
    [#text(size: 6.9pt)[Uniform-Tilt PT Spine ($zeta=5\%$)]], [#text(size: 6.9pt, fill: rgb("#117A65"), weight: "bold")[0/52]], [#text(size: 6.9pt)[1.672]], [#text(size: 6.9pt)[44.64]], [#text(size: 6.9pt, fill: rgb("#117A65"), weight: "bold")[8.56× / 82.0×]],
    [#text(size: 6.9pt)[Uniform-Tilt PT Spine ($zeta=0, mu>0$)]], [#text(size: 6.9pt, fill: rgb("#117A65"), weight: "bold")[0/52]], [#text(size: 6.9pt)[1.060]], [#text(size: 6.9pt)[28.87]], [#text(size: 6.9pt, fill: rgb("#117A65"), weight: "bold")[5.53× / 52.0×]],
  ),
  caption: [Comparison of six idealized 4-story models across the 52 recorded pairs (0/312 lower-bound violations; ratios of sample medians and lower bounds relative to the asymmetric 3-DOF soft-base RC model).],
) <tab:models>

= Formalization Audit, Limitations, and Open Questions

All *36 theorems* in `BiaxialTorsion/` (`Core.lean`: 10, `BiaxialYieldInteraction.lean`: 9, `TorsionalCoupling.lean`: 9, `PerimeterSpineCure.lean`: 8) are self-contained (zero external monograph dependencies) and compile cleanly under Lean~4.34.1 (`autoImplicit = false`). Running `papers/tier-b/18-3d-biaxial-torsion/scripts/check-axioms.sh` verifies that no file contains `sorry`, `admit`, `native_decide`, custom axioms, `@[extern]`, or `@[implemented_by]`, and confirms via `#print axioms` that all 36 declarations depend solely on `[Classical.choice, Quot.sound, propext]`.

*Conclusions & open questions.* This draft establishes machine-checked conservative input-energy lower bounds for idealized biaxially yielding and rigid-diaphragm 3-DOF systems, alongside exact static polygon containment ($alpha^* = sqrt(2) - 1$) and transparent 52-pair numerical benchmarks. Two concrete open questions motivate our next step: (1)~in the elastic 3-DOF case, can the static corner relaxation @eq:corner-cliff (and its $e -> 0^+$ certificate switch) be sharpened using dynamically reachable states---for example via the finite-horizon reachability Gramian $W_T$ under modal or Rayleigh damping? (2)~in the inelastic 3-DOF case, how do conservative lower bounds behave when *strength eccentricity* develops independently of initial elastic stiffness eccentricity @goel1990 @paulay2001, and which canonical asymmetric benchmark building best bridges preliminary inelastic torsion design and nonlinear response-history assessment?

#set text(size: 7.6pt)
#bibliography("refs.bib", style: "ieee", title: [References])
