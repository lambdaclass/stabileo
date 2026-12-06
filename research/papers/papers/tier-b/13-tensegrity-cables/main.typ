#let navy = rgb("#1B3A5C")
#let tint = rgb("#F4F7FA")
#let rule-gray = rgb("#CBD5E1")

#set page(
  paper: "us-letter",
  margin: (x: 0.56in, y: 0.55in),
  columns: 2,
  numbering: "1",
  header: context {
    if counter(page).get().first() > 1 {
      set text(size: 7.4pt, fill: luma(100), style: "italic")
      grid(
        columns: (1fr, auto),
        align: (left, right),
        [Formally Verified Static Tensegrity Superstability and 1-DOF Unilateral Cable Snap-Back Bounds],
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
#set text(font: "New Computer Modern", size: 8.4pt, fill: luma(20))
#set par(justify: true, leading: 0.45em, first-line-indent: 0pt)
#set heading(numbering: "1.1")
#set math.equation(numbering: none, supplement: [Eq.])
#show heading.where(level: 1): it => block(above: 0.78em, below: 0.30em, sticky: true)[
  #set text(size: 9.4pt, weight: "bold", fill: navy)
  #it
]
#show heading.where(level: 2): it => block(above: 0.56em, below: 0.22em, sticky: true)[
  #set text(size: 8.8pt, weight: "bold", fill: luma(35))
  #it
]
#show figure.caption: it => {
  set text(size: 7.45pt, fill: luma(45))
  set par(justify: true, leading: 0.42em)
  it
}
#show figure: set block(above: 0.50em, below: 0.52em)

#let eq(body, lbl) = {
  set math.equation(numbering: "(1)")
  [#body #lbl]
}

#let thm-counter = counter("theorem")
#let theorem(title: none, body) = {
  thm-counter.step()
  block(
    above: 0.52em,
    below: 0.52em,
    inset: (left: 0.55em, right: 0.45em, y: 0.36em),
    fill: tint,
    stroke: (left: 2pt + navy),
    radius: (right: 2pt),
    width: 100%,
    breakable: false,
  )[
    #text(fill: navy, weight: "bold")[Theorem #context thm-counter.display()]#if title != none [#text(fill: navy, weight: "bold")[ (#title). ]] else [#text(fill: navy, weight: "bold")[. ]]#emph(body)
  ]
}

#let prop-counter = counter("proposition")
#let proposition(title: none, body) = {
  prop-counter.step()
  block(
    above: 0.52em,
    below: 0.52em,
    inset: (left: 0.55em, right: 0.45em, y: 0.36em),
    fill: tint,
    stroke: (left: 2pt + rgb("#117A65")),
    radius: (right: 2pt),
    width: 100%,
    breakable: false,
  )[
    #text(fill: rgb("#117A65"), weight: "bold")[Proposition #context prop-counter.display()]#if title != none [#text(fill: rgb("#117A65"), weight: "bold")[ (#title). ]] else [#text(fill: rgb("#117A65"), weight: "bold")[. ]]#emph(body)
  ]
}

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #align(center)[
    #text(size: 12.1pt, weight: "bold", fill: navy)[
      Formally Verified Static Tensegrity Superstability and 1-DOF Unilateral\
      Cable Snap-Back Bounds: Exact-$QQ$ $L D L^T$ Stress-Matrix Certification\
      and Variational $L^2$ Slackening Envelopes in Lean~4
    ]
    #v(0.35em)
    #text(size: 9.8pt, fill: luma(25))[
      Federico Carrone#super[1,2,\*], Bautista Chesta#super[1,2], and Diego Kingston#super[1,2]
    ]
    #v(0.18em)
    #text(size: 8.0pt, style: "italic", fill: luma(85))[
      #super[1]Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina \
      #super[2]Stabileo #h(0.8em) #super[\*]Corresponding author: `mail@fcarrone.com`
    ]
    #v(0.35em)
  ]
  #block(
    inset: (x: 1.2em, y: 0.50em),
    fill: tint,
    stroke: (y: 0.7pt + navy),
    width: 100%,
  )[
    #set text(size: 8.15pt)
    #set par(justify: true, leading: 0.46em)
    *Abstract.* Prestressed tensegrities and tension-only cable structures confront two distinct non-classical mechanics challenges: (i)~*static underconstraint*, where kinematically indeterminate cable-strut assemblies ($m < 3n - 6$ in 3D) rely on prestress geometric stiffness in the Maxwell--Connelly stress matrix $Omega$, leaving floating-point rank and eigenvalue checks exposed to roundoff misclassification; and (ii)~*dynamic unilateral cable slackening*, where excursions past prestress ($|x| > delta_0$) switch off slack cables ($-50\%$ tangent stiffness drop in a symmetric opposing cable pair), invalidating linear taut-cable $L^2$ disturbance bounds and producing abrupt loading-rate jumps and high tension amplification upon re-tensioning. We present *two complementary, formally verified modules with explicitly disjoint mechanical scopes* inside Lean~4 (`TensegrityCables`, *33 kernel-audited theorems*, zero `sorry`, core axioms `{Classical.choice, Quot.sound, propext}` only). *Part~I (Static multi-node superstability; `Superstability.lean`, `RatCheckTensegrity.lean`, native binary `certchecktensegrity`):* we formalize Maxwell's~(1864) Load-Path Theorem, Connelly's~(1982) Global Superstability Theorem over $RR$ in all ambient dimensions $RR^(d')$ (for geometric constraints and non-smooth unilateral elastic energies via exact $L D L^T$, affine-kernel $P C + W V = I_n$, and dual no-conic-at-infinity witnesses), and Dirichlet-anchored uniqueness ($Omega_(F F) succ 0$). Directly from raw rational coordinates, `certchecktensegrity` certifies *8/8* canonical 2D/3D tensegrity and cable-dome benchmarks in 67--119~ms while rejecting *4/4* tampered certificates. *Part~II (Dynamic 1-DOF unilateral cable bounds; `CableSnapBack.lean`, checked analytically in Lean~4 and numerically by RK4---not by `certchecktensegrity`):* proving global $C^1$ differentiability of the unilateral cable potential, we prove damped $L^2$ Arias lower bounds for slackening onset ($4 zeta delta_0^2$), post-slackening excursions ($cal(E)^*_"slack" (Delta) = 2 zeta (Delta^2 + 2 Delta delta_0 - delta_0^2)$, proved variable-horizon sharp from exact rest via a time-reversed relaxation plus $C^2$ linear-regime launch), and two-phase rupture ($cal(E)^*_"rup" (Delta) = 2 zeta (Delta^2 + delta_0^2)$, whose sharpness vs. conservativeness under first-hit constraints we analyze explicitly), showing linear taut-cable formulas exceed these lower bounds by factors in $(1, 2)$ approaching *2×*, alongside closed-form re-tensioning velocity and single-cable DAF bounds verified by step-halving RK4 audits on four idealized 1-DOF parameterizations. Coupling static stress-matrix superstability to multi-DOF dynamic snap-back waves remains an explicit open problem.
  ]
  #v(0.42em)
]

= Introduction

Pin-jointed tensegrity sculptures and prestressed cable networks---pioneered by Snelson @snelson1965, Fuller @fuller1962, and Geiger~#cite(<geiger1986>)---suspend isolated compression struts inside a continuous web of tension cables @motro2003 @skelton2009. Because they routinely contain fewer members than Maxwell's bar-counting threshold ($m < 3 n - 6$ in 3D), linear stiffness analysis predicts zero-energy infinitesimal mechanisms @calladine1978 @pellegrino1986. Global static stability therefore relies entirely on *geometric prestress stiffness* encoded in the Maxwell--Connelly equilibrium stress matrix $Omega in RR^(n times n)$ @connelly1982 @connelly1996 @guest2006.

Connelly~(1982) proved the landmark *superstability* criterion @connelly1982 @connelly1999 @zhang2007: if a self-stressed tensegrity ($Omega p = 0$) possesses a positive-semidefinite stress matrix ($Omega succ.eq 0$) of maximum possible rank $n - d - 1$ (exact affine nullspace) and its edge directions do not lie on a conic at infinity, then it is globally rigid and strictly energy-minimizing in *every* ambient dimension $RR^(d')$, independent of material elastic moduli. Yet standard computational stability checks @zhang2015 rely on floating-point singular value decompositions and eigenvalue tolerances, where near-zero rigid modes, spurious tiny negative eigenvalues, or rank misclassifications prevent an airtight proof of global stability.

Independently of static prestress geometry, dynamic seismic, wind, or transient loads on individual stays or opposing cable pairs expose a second non-smooth hazard: *unilateral cable slackening and snap-back re-tensioning* @irvine1981 @goeller1971. Because cables carry zero compression, pushing a prestressed pair past $|x| = delta_0$ abruptly eliminates the leeward cable, dropping tangent stiffness by $50\%$. Linear taut-cable design models ignore this stiffness loss---overestimating the $L^2$ Arias disturbance energy @drenick1970 required to drive extreme excursions---and miss the abrupt loading-rate jump and high dynamic tension amplification when a slack cable re-tensions in a compliant single-degree-of-freedom (1-DOF) stay or tether.

*Architectural scope (two complementary, disjoint modules).* Rather than claiming a coupled multi-DOF dynamic bridge between static stress-matrix geometry and cable-wave propagation---which remains an open research problem---we organize `TensegrityCables` (33 Lean~4 theorems, zero `sorry`) into two clearly separated, independently verified modules:
+ *Part~I — Exact-$QQ$ Static Tensegrity Superstability (`Superstability.lean`, `RatCheckTensegrity.lean`, `certchecktensegrity`; 21 theorems):* Machine-checked real proofs of Maxwell's~(1864) Load-Path Theorem, exact $L D L^T$ PSD and affine-kernel rank certification ($P C + W V = I_n$), Connelly's all-dimensional superstability theorem for geometric constraints and unilateral elastic energies, and Dirichlet-anchored uniqueness ($Omega_(F F) succ 0$). Native binary `certchecktensegrity` certifies *8/8* static 2D/3D tensegrity and cable-dome benchmarks in 67--119~ms with *4/4* tamper rejection.
+ *Part~II — Analytical 1-DOF Unilateral Cable Slackening & Snap-Back Envelopes (`CableSnapBack.lean`; 12 theorems):* Machine-checked $C^1$ variational $L^2$ Arias lower bounds, finite-horizon anti-damped instanton energy identity (completed by a rigorous paper-level variable-horizon sharpness proof from exact rest and an explicit rupture-sharpness analysis), asymptotic 2× linear taut-cable unconservatism ratios, and closed-form compliant re-tensioning velocity and DAF bounds, audited by fully specified, step-halving RK4 simulations (outside `certchecktensegrity`) across idealized sweeps and four 1-DOF stay/tether parameterizations.

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig1_tensegrity_3d_certified_gallery.svg", width: 91%),
    caption: [Part~I static gallery: four canonical free-standing tensegrities certified end-to-end from raw rational coordinates by compiled Lean~4 `certchecktensegrity` (crimson = compression struts $omega_e < 0$; teal = tension cables $omega_e > 0$; navy = certified free nodes). (a)~2D Snelson X-module ($r = 1$). (b)~3D Snelson 3-strut simplex prism ($r = 2$, exact rational $y$-scaling $7\/4$). (c)~3D 4-strut prism ($m = 16 < 3n - 6 = 18$, three infinitesimal mechanisms yet globally superstable at $r = 4$). (d)~3D 6-strut Expanded Octahedron ($n = 12$, integer vertices $(plus.minus 2, plus.minus 1, 0)$ cyclic, 24 equal-length cables, $r = 8$).],
  ) <fig:gallery>
]

= Part~I: Static Stress-Matrix Theory and Connelly Superstability

In our $d$-dimensional static tensegrity model (`TensegrityCables/Superstability.lean`), a framework consists of $n$ nodal positions $p_i in RR^d$, $m$ members $(a_e, b_e)$ partitioned into tension cables ($e in E_C$, force density $omega_e > 0$) and compression struts ($e in E_S$, $omega_e < 0$), and signed incidence indicators $sigma_(e,i) := delta_(a_e, i) - delta_(b_e, i)$. Rather than assembling off-diagonals piecemeal, we define the $n times n$ Maxwell--Connelly *stress matrix* directly as a rank-1 incidence sum:
#eq($ Omega_(i j) := sum_(e = 0)^(m - 1) omega_e sigma_(e,i) sigma_(e,j). $, <eq:omega>)
Symmetry ($Omega_(i j) = Omega_(j i)$) and translational invariance ($sum_j Omega_(i j) = 0$) follow immediately. Swapping finite sums yields the exact Maxwell--Connelly energy form in *any* ambient dimension $d' in NN$:
#eq($ sum_(i, j) Omega_(i j) chevron.l q_i, q_j chevron.r = sum_(e = 0)^(m - 1) omega_e norm(q_(a_e) - q_(b_e))^2. $, <eq:connelly-quad>)
Defining net nodal internal forces $f_(i,c) := sum_e omega_e sigma_(e,i) (p_(a_e, c) - p_(b_e, c))$, self-stress equilibrium ($f = 0$) holds if and only if $Omega p^((c)) = 0$ for every coordinate $c in {0, dots, d-1}$, implying $sum_e omega_e norm(p_(a_e) - p_(b_e))^2 = 0$.

== Maxwell's (1864) Load-Path Theorem

Setting cable axial tensions $T_e = omega_e L_e$ ($e in E_C$) and strut axial compressions $C_e = (-omega_e) L_e$ ($e in E_S$) with exact Euclidean lengths $L_e = norm(p_(a_e) - p_(b_e))$, combining @eq:connelly-quad with nodal equilibrium proves Maxwell's~(1864) exact Load-Path Theorem @maxwell1864:

#theorem(title: [Maxwell Load-Path Balance])[
  For every pin-jointed framework in equilibrium with external nodal forces $f_i = (Omega p)_i$,
  #eq($ sum_(e in E_C) T_e L_e - sum_(e in E_S) C_e L_e = sum_(i = 0)^(n - 1) chevron.l f_i, p_i chevron.r. $, <eq:maxwell>)
  In particular, every self-stressed tensegrity ($f = 0$) obeys exact tension--compression load-path equality: $sum_(e in E_C) T_e L_e = sum_(e in E_S) C_e L_e$.
]

== Exact $L D L^T$ PSD, Affine-Kernel, and Non-Conic Certificates

To certify Connelly's three superstability hypotheses *without* floating-point eigenvalues or heavy matrix-rank machinery, we express each condition as a finite polynomial identity verifiable in exact rational arithmetic:
1. *Exact $L D L^T$ Sum-of-Squares:* Pivots $d_0, dots, d_(r-1) > 0$ and rows $V in RR^(r times n)$ satisfying $Omega_(i j) = sum_(k=0)^(r-1) d_k V_(k,i) V_(k,j)$. Then $x^T Omega x = sum_k d_k (V_k dot x)^2 >= 0$, with $x^T Omega x = 0 <=> V x = 0$.
2. *Exact Affine-Kernel Complement:* Let $P = [p^((0)), dots, p^((d-1)), bold(1)] in RR^(n times (d+1))$ be the augmented affine basis. Matrices $C in RR^((d+1) times n)$ and $W in RR^(n times r)$ satisfying
   #eq($ P C + W V = I_n $, <eq:pcwv>)
   immediately prove $V x = 0 => x = P (C x)$; combined with self-stress equilibrium ($Omega p^((c)) = 0$, $Omega bold(1) = 0$), this certifies $op("ker")(Omega) = "span"{bold(1), p^((0)), dots, p^((d-1))}$, hence $"rank"(Omega) = n - d - 1$ whenever $p$ is affinely full-dimensional (matching $r$ when $V$ has linearly independent rows).
3. *No-Conic-at-Infinity Tensor:* Let $Delta_e := p_(a_e) - p_(b_e) in RR^d$. A dual tensor $R_(a,b,e)$ satisfying
   #eq($ sum_(e = 0)^(m - 1) R_(a,b,e) Delta_(e,c) Delta_(e,c') = frac(delta_(a c) delta_(b c') + delta_(a c') delta_(b c), 2) $, <eq:nocon>)
   proves that every symmetric $S in "Sym"_d (RR)$ with $Delta_e^T S Delta_e = 0$ ($forall e$) must vanish identically ($S = 0$), forcing any edge-length-preserving linear map $A in RR^(d' times d)$ to satisfy $A^T A = I_d$.

#theorem(title: [Connelly Global Superstability in All Dimensions])[
  Suppose a tensegrity $(p, E, omega)$ satisfies self-stress equilibrium ($Omega p = 0$), positive $L D L^T$ factorization, affine-kernel complement (@eq:pcwv), and non-conic dual tensor (@eq:nocon). Then:
  + *Geometric superstability:* Every admissible configuration $q in (RR^(d'))^n$ in *any* ambient dimension $d' in NN$ obeying $norm(q_(a_e) - q_(b_e)) <= L_e$ on all cables and $>= L_e$ on all struts is *strictly congruent* to $p$: $norm(q_i - q_j) = norm(p_i - p_j)$ for *all* node pairs $(i, j)$.
  + *Unilateral elastic global minimality:* Given member stiffnesses $k_e > 0$ and rest lengths $0 < L_(0,e) < L_e$ on cables ($U_(e,C)(L) = frac(1,2) k_e (max(0, L - L_(0,e)))^2$) and $L_e < L_(0,e)$ on struts ($U_(e,S)(L) = frac(1,2) k_e (max(0, L_(0,e) - L))^2$) matching prestress $omega_e = k_e (L_e - L_(0,e)) \/ L_e$, total strain energy obeys $U(q) >= U(p)$ globally across *all* $q in (RR^(d'))^n$ ($d' in NN$, even with arbitrary subsets of cables slack), with $U(q) = U(p) => q tilde.equiv p$.
]

The key engine behind part~(2) is an exact global $L^2$-subgradient identity: in the taut regime $L >= L_0$,
#eq($ U_(e,C)(L) - U_(e,C)(L_e) - frac(omega_e, 2)(L^2 - L_e^2) = frac(k_e L_0, 2 L_e)(L - L_e)^2 >= 0, $, <eq:subgrad>)
while in the *slack* regime $0 <= L < L_0$, the identical difference equals $frac(k_e (L_e - L_0), 2 L_e)(L_e L_0 - L^2) > 0$ strictly. Thus static cable slackening never creates spurious lower-energy equilibrium states in a certified superstable tensegrity.

== Dirichlet-Anchored Cable-Nets and Coplanar-Anchor Obstruction

Real civil structures such as Geiger roof cable domes @geiger1986 and suspension-bridge cable-nets pin a boundary anchor set $A = {i : "isFixed"(i) = "true"}$ while leaving interior nodes $F$ free. We prove in `Superstability.lean` that if *full free-node equilibrium* holds---$(Omega p)_i = 0$ for every $i in F$ (zero external loads at free nodes)---and the free-node principal submatrix $Omega_(F F)$ admits an exact positive-definite factorization ($Omega_(F F) = sum_k d_k V_k V_k^T$ with $d_k > 0$ and $W V = I_F$), then *every* admissible configuration $q$ matching $p$ on $A$ satisfies $q_i = p_i$ identically (strict global uniqueness with zero rigid modes).

*Coplanar-anchor obstruction under free-node equilibrium.* Under the stated free-node equilibrium hypothesis $(Omega p)_i = 0$ ($forall i in F$), translational invariance $Omega bold(1) = 0$ implies $(Omega (p^((z)) - z_0 bold(1)))_i = 0$ for all $i in F$. Consequently, if every anchor $j in A$ lies in a single plane $z_j = z_0$, the vector $w := p^((z)) - z_0 bold(1)$ vanishes identically on $A$, reducing the free-node equilibrium rows to $Omega_(F F) w_F = 0$. Therefore, whenever at least one free node lies out of the anchor plane ($w_F != 0$), $w_F$ is a nonzero vector in $op("ker")(Omega_(F F))$, precluding $Omega_(F F) succ 0$! Our Geiger dome benchmark resolves this obstruction with two-tier perimeter ring-beam and column-base anchors ($z in {0, 3}$), restoring $Omega_(F F) succ 0$ cleanly.

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig2_stress_matrix_spectrum_and_certs.svg", width: 89%),
    caption: [Part~I static spectral audit. (a)~Normalized stress-matrix eigenvalue spectra $lambda_k \/ lambda_"max"$ across all 8 certified structures: the 6 free-standing tensegrities exhibit *exact* $d + 1$ zero affine modes (3 in 2D, 4 in 3D, open circles) separated by a clean spectral gap from all $r = n - d - 1$ strictly positive eigenvalues (teal); the 2 anchored 3D structures (\*) exhibit zero null modes on $Omega_(F F) succ 0$. (b)~Exact-$QQ$ $L D L^T$ pivot ranges $d_k > 0$ (crimson diamonds) and compiled Lean~4 `certchecktensegrity` static verification runtimes (67--119~ms; 8/8 pass, 4/4 tamper reject).],
  ) <fig:spectrum>
]

= Exact-$QQ$ Static Certification of Eight Benchmarks

`TensegrityCables/RatCheckTensegrity.lean` and `CertCheckTensegrity.lean` compile a zero-trust standalone native binary `certchecktensegrity` dedicated exclusively to *Part~I static certificates* (`tensegrity-cert.v1` JSON), reading raw rational node coordinates, cable/strut incidences, exact force densities $omega_e in QQ$, and rational witnesses (`pivots`, `factors`, `C`, `W`, `R`). Theorems `checkFreeSuperstabilityRat_sound`, `checkAnchoredTensegrityRat_sound`, and `checkTensegrityCertRat_sound` bridge every `Bool` check over $QQ$ to exact real global superstability/uniqueness over $RR$.

A key geometric feature of our static benchmark suite (`code/verify_tensegrity.py`) is constructing *exact-rational* realizations of classical 3D tensegrities normally written with irrational twist angles ($cos 30 degree = sqrt(3)\/2$, $cos 45 degree = 1\/sqrt(2)$):
- *3D Snelson 3-Strut Simplex Prism:* Scaling top-ring radius by $sqrt(3)$ relative to the bottom triangle makes all force densities exact rationals ($omega_b = 1$, $omega_t = 1\/3$, $omega_v = 1$, $omega_s = -1$), while applying any invertible rational affine $y$-scale ($7\/4 approx sqrt(3)$) preserves $Omega$, $Omega p = 0$, $Omega succ.eq 0$, rank $2$, and non-conic-at-infinity identically.
- *3D 4-Strut Tensegrity Prism:* Pairing a bottom square of radius $1$ with a $45 degree$-rotated top square of radius $sqrt(2)$ places *all 8 vertices on exact integers* with exact $C_4$ symmetry and $omega_b = 1, omega_t = 1\/2, omega_v = 1, omega_s = -1$. Despite being kinematically underconstrained ($m = 16 < 3n - 6 = 18$, three infinitesimal mechanisms), `certchecktensegrity` certifies global rank-$4$ superstability in 88~ms.
- *3D 6-Strut Expanded Octahedron:* Using the exact Jessen aspect ratio $b\/a = 2$ (vertices $(plus.minus 2, plus.minus 1, 0)$ cyclic) yields 24 equal-length cables ($L = sqrt(6)$, $omega_c = 1$), 6 equal-length struts ($L = 4$, $omega_s = -3\/2$), exact integer eigenvalues ${0^4, 1^3, 5^3, 6^2}$, and rank-$8$ certification in 67~ms.

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    {
      set text(size: 7.2pt)
      table(
        columns: 10,
        align: (left, center, center, center, center, right, right, right, right, center),
        fill: (_, y) => if y == 0 { tint } else { none },
        stroke: (x, y) => if y == 0 { (top: 1.1pt + navy, bottom: 0.6pt + navy) } else if y == 8 { (bottom: 1.1pt + navy) } else { none },
        inset: (x: 2.3pt, y: 2.1pt),
        [*Benchmark*], [*Mode*], [$d$], [$n$ (fix)], [*C / S*], [*Rank $r$*], [$lambda_"min"^+$], [*Pivot range*], [*$sum T_e L_e$ / $sum C_e L_e$*], [*Lean (ms)*],
        [`2d_snelson_x`], [free], [2], [4 (0)], [4 / 2], [1], [4.000], [1.00--1.00], [16.0 / 16.0], [*PASS* (85)],
        [`2d_arch_6node`], [free], [2], [6 (0)], [6 / 6], [3], [24.000], [14.40--19.00], [480.0 / 480.0], [*PASS* (86)],
        [`3d_snelson_3prism`], [free], [3], [6 (0)], [9 / 3], [2], [4.000], [1.50--2.00], [111.9 / 111.9], [*PASS* (83)],
        [`3d_4prism`], [free], [3], [8 (0)], [12 / 4], [4], [0.764], [0.25--2.00], [36.0 / 36.0], [*PASS* (88)],
        [`3d_expanded_oct`], [free], [3], [12 (0)], [24 / 6], [8], [1.000], [0.71--2.50], [144.0 / 144.0], [*PASS* (67)],
        [`3d_2stage_tower`], [free], [3], [12 (0)], [33 / 6], [8], [6.000], [3.85--17.67], [1594.5 / 1594.5], [*PASS* (78)],
        [`3d_geiger_dome`], [anch.], [3], [16 (8)], [20 / 4], [8], [2.000], [6.61--10.00], [480.0 / 72.0\*], [*PASS* (77)],
        [`3d_susp_deck_bay`], [anch.], [3], [16 (8)], [18 / 2], [8], [2.877], [5.53--11.50], [656.0 / 16.0\*], [*PASS* (119)],
      )
    },
    caption: [Part~I exact-$QQ$ static superstability audit across all 8 tensegrity and cable-net benchmarks verified by compiled Lean~4 `certchecktensegrity`. For all 6 free-standing tensegrities, $r = n - d - 1$ and Maxwell self-stress balance $sum T_e L_e = sum C_e L_e$ holds to machine precision ($0.00$). Asterisks (\*) on anchored systems balance exactly against external anchor reaction virials $sum chevron.l f_i, p_i chevron.r = 408.0$ (Geiger dome) and $640.0$ (suspension bay).],
  ) <tab:certs>
]

As summarized in @tab:certs and @fig:spectrum, all *8/8* positive static certificates pass `certchecktensegrity` in 67--119~ms, while `scripts/verify-certs-tensegrity.sh` confirms *4/4* negative tampering tests (node coordinate perturbation breaking $Omega p = 0$, negated $L D L^T$ pivot $d_0 < 0$, flipped cable sign $omega_e <= 0$ on a cable, and rank-deficient $r = n - d - 2$ witness) are rejected with exit code~1. Across `TensegrityCables`, all *33 kernel-audited core theorems* pass `scripts/check-axioms.sh` with zero `sorry`, zero warnings, and exclusive reliance on `{Classical.choice, Quot.sound, propext}`.

#block(above: 0.30em, below: 0.40em, inset: (left: 0.45em), stroke: (left: 1.2pt + rule-gray))[
  #set text(size: 7.2pt, fill: luma(45))
  #set par(justify: false, leading: 0.42em)
  *Representative theorem mapping (33 total):* *Part~I* — `Superstability` (18 thms; Thms.~1--2 & Dirichlet uniqueness: `maxwell_load_path_identity`, `maxwell_self_stress_balance`, `ldlt_cert_implies_psd`, `exact_kernel_dimension_from_ldlt`, `no_conic_at_infinity_implies_isometry`, `connelly_superstability_strict_global_minimum`, `unilateral_elastic_tensegrity_strict_global_minimum`, `anchored_tensegrity_global_uniqueness`) + `RatCheckTensegrity`/`CertCheckTensegrity.lean` (3 thms: `checkFreeSuperstabilityRat_sound`, `checkAnchoredTensegrityRat_sound`, `checkTensegrityCertRat_sound`). *Part~II* — `CableSnapBack` (12 thms; Thms.~3--4: `hasDerivAt_half_sq_max_zero`, `cablePairPotential_hasDerivAt`, `symCablePotential_regimes`, `cable_slackening_viscous_lower_bound`, `cable_slackening_first_hit_lower_bound`, `cable_slackening_instanton_exact_attainment`, `cable_rupture_viscous_lower_bound`, `prestressed_cable_linear_vs_slack_ratio`, `asymmetric_cable_unconservatism_ratio`, `cable_snapback_impact_velocity_bound`, `cable_snapback_rebound_tension_bound`, `single_cable_snapback_daf_bound`).
]

= Part~II: 1-DOF Unilateral Cable Slackening and Snap-Back Bounds

We now turn to the *independent 1-DOF dynamic module* (`TensegrityCables/CableSnapBack.lean`), which models a single prestressed opposing cable pair or single stay/tether (distinct from the static multi-node stress-matrix model of Part~I and not checked by `certchecktensegrity`):
#eq($ dot.double(x) + 2 zeta dot(x) + k_1 max(0, x + delta_1) - k_2 max(0, delta_2 - x) = u(t), $, <eq:cable-ode>)
with balanced prestress $k_1 delta_1 = k_2 delta_2 = T_0$. In normalized symmetric coordinates ($k_1 = k_2 = 1\/2$, $delta_1 = delta_2 = delta_0 > 0$, taut frequency $omega_0 = 1$), both cables remain taut on $|x| < delta_0$ ($F(x) = x$, $k_"taut" = 1$), with slackening thresholds at $|x| = delta_0$; for $|x| > delta_0$ one cable goes *slack*, cutting tangent stiffness abruptly by *50%* to $k_"slack" = 1\/2$ (@fig:snapback(a)).

Although $F(x)$ has slope corners at $x = plus.minus delta_0$, we prove directly in Lean~4 that the unilateral elastic strain energy
#eq($ V(x) = frac(1, 4)(max(0, x + delta_0))^2 + frac(1, 4)(max(0, delta_0 - x))^2 - frac(delta_0^2, 2) $, <eq:cable-pot>)
is *globally $C^1$ everywhere on $RR$* with exact derivative $V'(x) = F(x)$, evaluating to $V(x) = x^2\/2$ on $|x| <= delta_0$ and $V(x) = (x^2 + 2 x delta_0 - delta_0^2)\/4$ for $x >= delta_0$. Completing the Freidlin--Wentzell square @freidlin1998 @drenick1970 yields exact variational $L^2$ Arias lower bounds:

#theorem(title: [Slackening Arias Lower Bounds & Bound Ratios])[
  For every $zeta > 0$, $delta_0 > 0$, finite horizon $T >= 0$, and every $C^2$ trajectory of @eq:cable-ode (normalized $k_1 = k_2 = 1\/2$, continuous $u$ and $dot(x)$ on $[0, T]$) starting from rest at $x(0) = dot(x)(0) = 0$:
  + *Slackening onset & post-slackening peak:* Reaching $|x(T)| = delta_0$ requires $integral_0^T u^2 d t >= 4 zeta delta_0^2$, while reaching any post-slackening excursion $x(T) >= Delta >= delta_0$ requires
    #eq($ cal(E)^*_"slack" (Delta) &:= 2 zeta (Delta^2 + 2 Delta delta_0 - delta_0^2) \ &= 4 zeta Delta^2 - 2 zeta (Delta - delta_0)^2 <= integral_0^T u(t)^2 d t. $, <eq:arias-slack>)
    Separately, for any finite-horizon ($T >= 0$) solution of the anti-damped ODE $dot.double(x) - 2 zeta dot(x) + F(x) = 0$ driven by $u^*(t) = 4 zeta dot(x)(t)$, Lean proves the exact finite-horizon energy identity $integral_0^T (u^*(t))^2 d t = 8 zeta (E(T) - E(0))$.
  + *Sudden two-phase cable rupture:* For any globally $C^1$, piecewise-$C^2$ trajectory on $[0, T]$ (continuous $dot(x), u$ on $[0, T]$) from rest ($x(0) = dot(x)(0) = 0$) with switching instant $0 <= T_1 <= T$ satisfying $x(T_1) = delta_0$ and $x(T) = Delta$, obeying $dot.double(x) + 2 zeta dot(x) + x = u(t)$ on $(0, T_1)$ and $dot.double(x) + 2 zeta dot(x) + x\/2 = u(t)$ on $(T_1, T)$ (acceleration jumps by $+delta_0\/2$ across interior $T_1$), Lean certifies for arbitrary $Delta in RR$:
    #eq($ cal(E)^*_"rup" (Delta) := 2 zeta (Delta^2 + delta_0^2) <= integral_0^T u(t)^2 d t, $, <eq:arias-rup>)
    lying strictly below $cal(E)^*_"slack" (Delta)$ by $4 zeta delta_0 (Delta - delta_0)$ for $Delta > delta_0 > 0$.
  + *Linear-to-unilateral bound ratios:* For every $zeta > 0$ and $Delta > delta_0 > 0$, comparing the linear taut-cable barrier ($cal(E)_"lin" = 4 zeta Delta^2$) against the lower-bound formulas @eq:arias-slack and @eq:arias-rup yields
    #eq($ frac(cal(E)_"lin", cal(E)^*_"slack") = frac(2 Delta^2, Delta^2 + 2 Delta delta_0 - delta_0^2), quad frac(cal(E)_"lin", cal(E)^*_"rup") = frac(2 Delta^2, Delta^2 + delta_0^2), $, <eq:ratio>)
    both in $(1, 2)$ and converging monotonically to *2×* as $Delta \/ delta_0 -> infinity$; asymmetrically ($k_1, k_2, delta_1, delta_2 > 0$, $k_1 delta_1 = k_2 delta_2$, $Delta > delta_2$), $1 < V_"lin" \/ V_"slack" < (k_1 + k_2) \/ k_1$.
]

== Variable-Horizon Sharpness from Exact Rest & Rupture Analysis

Because $(0, 0)$ is an equilibrium of the anti-damped ODE $dot.double(x) - 2 zeta dot(x) + F(x) = 0$, an anti-damped trajectory initialized at exact rest stays at $(0, 0)$ forever; hence Lean's finite-horizon identity in Theorem~3(1) does not by itself construct a trajectory starting from $(0, 0)$. We close this analytical gap rigorously:

#proposition(title: [Variable-Horizon Sharpness from Exact Rest])[
  For every $zeta > 0$, $delta_0 > 0$, and $Delta >= delta_0$, the infimum of $integral_0^T u(t)^2 d t$ over all horizons $T > 0$ and all $C^2$ trajectories of @eq:cable-ode with continuous $u$ starting from *exact rest* $(x(0), dot(x)(0)) = (0, 0)$ and reaching $x(T) = Delta$ equals $cal(E)^*_"slack" (Delta)$ identically.
]

*Proof.* Let $y(tau)$ ($tau >= 0$) be the unique global $C^2$ solution of the unforced damped relaxation $dot.double(y) + 2 zeta dot(y) + F(y) = 0$ from $(y(0), dot(y)(0)) = (Delta, 0)$ ($F$ is globally Lipschitz). Its Lyapunov energy $E(tau) = frac(1,2) dot(y)^2 + V(y)$ obeys $dot(E) = -2 zeta dot(y)^2 <= 0$; because $V(y) > 0$ for $y != 0$, $V(y) -> infinity$ as $|y| -> infinity$, and $F(y) = 0 <=> y = 0$, LaSalle's invariance principle (and exponential linear decay once $E < delta_0^2\/2$) yields $E(tau) -> 0$ as $tau -> infinity$. Given $epsilon in (0, delta_0^2\/4)$, pick $T_2 > 0$ with $E(T_2) <= epsilon$, and set $(x_0, v_0) := (y(T_2), -dot(y)(T_2))$ and $a_0 := 2 zeta v_0 - x_0$. On $[0, 1]$, define the quintic Hermite launch $x_1(t) = c_3 t^3 + c_4 t^4 + c_5 t^5$ from $(0, 0, 0)$ to $(x_0, v_0, a_0)$ ($c_3 = 10 x_0 - 4 v_0 + frac(1,2) a_0$, $c_4 = -15 x_0 + 7 v_0 - a_0$, $c_5 = 6 x_0 - 3 v_0 + frac(1,2) a_0$). For $epsilon$ sufficiently small, $|x_1(t)| < delta_0$ throughout $[0, 1]$ (staying in the linear taut regime $F(x_1) = x_1$), its continuous control $u_1 := dot.double(x)_1 + 2 zeta dot(x)_1 + x_1$ matches $u^*(1^+) = 4 zeta v_0$ continuously at $t = 1$, and linearity in $(x_0, v_0)$ gives $integral_0^1 u_1^2 d t <= C(zeta) E(T_2) <= C(zeta) epsilon$. Splicing with $x_2(t) := y(1 + T_2 - t)$ on $[1, 1 + T_2]$ driven by $u^*(t) = 4 zeta dot(x)_2(t)$ yields a globally $C^2$ trajectory from exact rest $(0, 0)$ to $(Delta, 0)$ whose total $L^2$ cost by Theorem~3(1) obeys $integral_0^(1+T_2) u^2 d t = integral_0^1 u_1^2 d t + 8 zeta (V(Delta) - E(T_2)) <= cal(E)^*_"slack" (Delta) + (C(zeta) - 8 zeta) epsilon -> cal(E)^*_"slack" (Delta)$ as $epsilon -> 0^+$. $square$

*Sharpness vs. conservativeness of the rupture bound $cal(E)^*_"rup" (Delta)$.* Under Lean's prescribed-switch two-phase model (Theorem~3(2), requiring $x(T_1) = delta_0$ without prohibiting earlier crossings on $(0, T_1)$), $cal(E)^*_"rup" (Delta)$ is likewise asymptotically sharp from exact rest: evolve Phase-2 relaxation $dot.double(y)_2 + 2 zeta dot(y)_2 + y_2\/2 = 0$ from $(Delta, 0)$ to a downward crossing $y_2(tau_2) = delta_0$ with velocity $-v_1$, continue Phase-1 relaxation $dot.double(y)_1 + 2 zeta dot(y)_1 + y_1 = 0$ from $(delta_0, -v_1)$ to $E_1 <= epsilon$, prepend the $O(epsilon)$ quintic launch, and time-reverse with continuous $u = 4 zeta dot(x)$ (kinetic energy $frac(1,2) v_1^2$ cancels identically across $T_1$). Under a physical *first-hit* rupture model, however, the *first* downward crossing of $y_2$ gives large $v_1$ whose Phase-1 backward swing rebounds above $+delta_0$ (e.g., $1.83 delta_0$ at $Delta\/delta_0 = 3.5, zeta = 0.05$). Selecting the *last* downward crossing of $y_2$ keeps $v_1$ small enough that one-sided first-hit ($x(t) < +delta_0$ on $[0, T_1)$) still holds across light damping ($zeta <= 0.05$, verified numerically across 200 values of $Delta\/delta_0 in [1.05, 6.0]$, e.g., $0.000003\%$ gap at $Delta\/delta_0 = 3.5, zeta = 0.05$), whereas two-sided first-hit ($|x(t)| < delta_0$ on $[0, T_1)$, violated at $min_(t < T_1) x = -1.050 delta_0$ for $Delta\/delta_0 = 3.5, zeta = 0.05$) or heavier damping ($zeta >= 0.10$) renders this time-reversed construction inadmissible (so $cal(E)^*_"rup" (Delta)$ remains a certified lower bound whose exact two-sided first-hit sharpness remains open). Accordingly, we interpret `Lin/Slack` as the ratio of *variable-horizon forcing infima* (by Proposition~1) and `Lin/Rup` strictly as a *lower-bound formula ratio* (asymptotically sharp in the prescribed-switch model and at the sampled lightly damped one-sided first-hit cases, with general two-sided first-hit sharpness open).

== Compliant Re-Tensioning Loading-Rate Jump & DAF Bounds

In the stated compliant 1-DOF cable model ($k > 0$), re-tensioning across $x = delta_0$ (or $x = 0$) produces a finite *loading-rate jump* $dot(T)^+$ (a slope corner in tension rather than an infinite-stiffness impulse) followed by large peak tension amplification as kinetic energy converts into elastic strain energy @goeller1971:

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig3_cable_slackening_and_snapback_rk4.svg", width: 89%),
    caption: [Part~II 1-DOF unilateral mechanics. (a)~Normalized unilateral bilinear-elastic restoring force $F(x)$ showing exact $-50\%$ tangent stiffness drop at slack onset $|x| = delta_0$ (navy) compared to linear taut (dashed slate) and post-rupture (dotted crimson) laws. (b)~Independent RK4 re-tensioning rebound trajectories from $Delta \/ delta_0 = 3.5$ ($zeta in {0, 0.02, 0.05}$): cable~2 remains slack ($T_2 = 0$) until re-tensioning at $omega_0 t_"imp" = 1.54$ with speed $v_"imp" = 2.85$ (inducing compliant loading-rate jump $dot(T)_2^+ = frac(1,2) v_"imp"$), driving dynamic tension bounded sharply by Lean's exact $1 + Delta \/ delta_0 = 4.50$× ceiling.],
  ) <fig:snapback>
]

#theorem(title: [Re-Tensioning Velocity & Tension DAF Bounds])[
  + *Opposing cable-pair rebound:* For any $zeta >= 0$, $delta_0 > 0$, $Delta >= delta_0$, finite $T >= 0$, and $C^2$ trajectory (continuous $dot(x)$ on $[0, T]$) of the normalized unforced oscillator $dot.double(x) + 2 zeta dot(x) + F(x) = 0$ released from rest ($x(0) = Delta, dot(x)(0) = 0$): whenever $x(T) = delta_0$,
    #eq($ dot(x)(T)^2 <= frac(1, 2)(Delta - delta_0)(Delta + 3 delta_0), $, <eq:vimp>)
    with equality when $zeta = 0$. In this compliant 1-DOF model, crossing $x(T) = delta_0$ produces a finite cable-2 loading-rate jump $dot(T)_2^+ = frac(1, 2)|dot(x)(T)|$ (continuous tension $T_2(T) = 0$). At every $T >= 0$, opposing dynamic tension obeys $T_2(x(T)) \/ T_0 <= 1 + Delta \/ delta_0$, with equality conditioned on reaching $x(T) = -Delta$.
  + *Single-cable slack-gap snap-back DAF:* For a single unilateral stay/tether cable ($m, k, delta_"stat" > 0$, $c, g, T >= 0$, $T_"stat" = k delta_"stat"$) obeying $m dot.double(x) + c dot(x) + k max(0, x) = T_"stat"$ on $[0, T]$ (continuous $dot(x)$) from slack gap $x(0) = -g$ with initial velocity $dot(x)(0) = v_0$, peak dynamic tension satisfies
    #eq($ frac(T_"peak", T_"stat") <= 1 + sqrt(1 + frac(2 g, delta_"stat") + frac(m v_0^2, T_"stat" delta_"stat")), $, <eq:daf>)
    with equality conditioned on $c = 0$, $dot(x)(T) = 0$, and $x(T) >= delta_"stat"$ (giving $2$× at $g = 0$ and $4$× at $g = 4 delta_"stat"$ when $c = v_0 = 0$).
]

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig4_linear_taut_breakdown_and_benchmarks.svg", width: 89%),
    caption: [Part~II RK4 verification. (a)~Linear-to-unilateral $L^2$ lower-bound ratios @eq:ratio across $Delta \/ delta_0 in [1, 6]$: forward RK4 integrations of time-reversed instantons (crimson dots) match Lean's attained unilateral threshold @eq:arias-slack to $< 1.6 times 10^(-5)\%$ across the sweep (with the rupture curve showing the lower-bound formula ratio $cal(E)_"lin" \/ cal(E)^*_"rup"$). (b)~Idealized 1-DOF single-stay/tether snap-back DAF envelopes for the four parameterizations in @tab:eng: damped RK4 peaks (3.32×--4.25×) sit tightly beneath Lean's closed-form bound @eq:daf (3.45×--4.32×).],
  ) <fig:benchmarks>
]

= Reproducible RK4 Audits & Idealized 1-DOF Parameterizations

Independent fourth-order Runge--Kutta (RK4) integrations (`code/verify_tensegrity.py`) verify all Part~II analytical bounds. To ensure 100% reproducibility, we report all numerical settings and step-halving convergence checks:
+ *Instanton & exact-rest splice sweep:* Across eight ratios $Delta \/ delta_0 in {1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0, 6.0}$ ($zeta = 0.05, delta_0 = 1$), unforced relaxation from $(Delta, 0)$ over $T = 180$ with fixed step $Delta t = 0.0025$ is reversed into $u^*(t) = -4 zeta dot(y)(T - t)$ (trapezoidal $L^2$ quadrature) and forward-integrated from $(0, 0)$ using midpoint-averaged $u^*$ in RK4: peak $x(T)$ hits $Delta$ within $5.9 times 10^(-5)\%$ and agrees with @eq:arias-slack to $< 1.6 times 10^(-5)\%$. Halving the step ($Delta t = 0.0025 -> 0.00125$) shifts $E_"RK4"$ by $<= 8.97 times 10^(-7)$ and reduces peak error from $5.4 times 10^(-5)\%$ to $1.5 times 10^(-5)\%$. Explicitly prepending Proposition~1's quintic launch on $[0, 1]$ at $Delta \/ delta_0 = 3.5, zeta = 0.05$ ($T_2 = 180$) from exact rest $(0, 0)$ adds only $1.03 times 10^(-6)$ launch cost ($1.825001$ vs. $1.825000$, $0.00005\%$ gap, $x_"peak" = 3.499998$).
+ *Opposing cable-pair rebound:* Released from $(3.5, 0)$ over $T = 12$ ($Delta t = 0.001$, linear crossing interpolation at $x = delta_0$), undamped RK4 hits $v_"imp" = 2.85044$ (matching $sqrt(2.5 dot 6.5 \/ 2) = 2.85044$ to 5 decimals) and $T_2 \/ T_0 = 4.500$, while damped runs ($zeta = 0.02, 0.05$) decay below the bound ($v_"imp" = 2.779, 2.674$). Step halving ($Delta t = 0.001 -> 0.0005$) shifts $v_"imp"$ by $<= 2.56 times 10^(-7)$ and peak $T_2\/T_0$ by $<= 1.22 times 10^(-7)$.
+ *Four idealized 1-DOF stay/tether parameterizations (@tab:eng):* We instantiate @eq:cable-ode and @eq:daf with representative dimensional inputs for four cable-stay/tether scales (each modeled as a single lumped 1-DOF oscillator with effective single-cable stiffness $k = E A \/ L = k_"taut" \/ 2$, $delta_0 = delta_"stat" = T_0 \/ k$, $omega_0 = sqrt(k_"taut" \/ m)$, $omega_s = sqrt(k \/ m)$, viscous damping $c = 2 zeta sqrt(k m)$). Single-cable RK4 runs initialize at $(-g, 0)$ over $T_"sim" = 2.5 (2 pi \/ omega_s) + sqrt(2 g m \/ T_"stat")$ ($0.456$--$2.356$~s) with $Delta t = 5 times 10^(-4) (2 pi \/ omega_s)$ ($0.08$--$0.40$~ms); pair-rebound speed uses normalized $T = 10, Delta t = 0.001$ scaled by $omega_0 delta_0$. Step halving ($Delta t -> Delta t\/2$) shifts every DAF by $<= 2.84 times 10^(-6)$ and every dimensional $v_"imp"$ by $<= 5.41 times 10^(-7)$~m/s. These rows provide idealized 1-DOF design envelopes rather than full multi-DOF structure-level dynamic validations (which require distributed cable-wave models or experimental tests).

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    {
      set text(size: 6.75pt)
      table(
        columns: 12,
        align: (left, right, right, right, right, center, center, right, right, right, right, right),
        fill: (_, y) => if y == 0 { tint } else { none },
        stroke: (x, y) => if y == 0 { (top: 1.1pt + navy, bottom: 0.6pt + navy) } else if y == 4 { (bottom: 1.1pt + navy) } else { none },
        inset: (x: 1.9pt, y: 2.1pt),
        [*1-DOF Case*], [$T_0$ (kN)], [$k_"taut"$ (kN/m)], [$m$ (t)], [$delta_0$ (m)], [$omega_0$ (rad/s)], [$Delta\/delta_0$, $g\/delta_0$, $zeta$], [*Lin/Slk*], [*Lin/Rup*#super[†]], [*$v_"imp"$ (m/s)*], [*DAF (Bnd/RK4)*], [*$T_"peak"$ (kN)*],
        [Bridge Stay], [4200], [42000], [180], [0.200], [15.28], [3.5, 2.5, 0.015], [1.34×], [1.85×], [8.54 / 8.71], [3.45× / *3.32×*], [13945],
        [Stadium Net], [1800], [24000], [95], [0.150], [15.89], [4.0, 3.0, 0.025], [1.39×], [1.88×], [7.47 / 7.73], [3.65× / *3.41×*], [6139],
        [Guyed Mast], [650], [5200], [42], [0.250], [11.13], [5.0, 4.0, 0.020], [1.47×], [1.92×], [10.80 / 11.13], [4.00× / *3.77×*], [2453],
        [Space Boom], [12], [1200], [0.35], [0.020], [58.55], [6.0, 5.0, 0.005], [1.53×], [1.95×], [5.51 / 5.55], [4.32× / *4.25×*], [51.0],
      )
    },
    caption: [Idealized 1-DOF single-stay/tether parameterizations and RK4 audit ($k = E A \/ L = k_"taut" \/ 2$, $delta_"stat" = delta_0 = T_0 \/ k$, $omega_s = omega_0 \/ sqrt(2)$). `Lin/Slk` = ratio of variable-horizon forcing infima $cal(E)_"lin" \/ cal(E)^*_"slack"$ (Proposition~1); `Lin/Rup`#super[†] = lower-bound formula ratio $cal(E)_"lin" \/ cal(E)^*_"rup"$ (two-sided first-hit sharpness open); $v_"imp"$ = pair re-tensioning speed (`damped RK4 / undamped Lean bound`, computed from exact unrounded $omega_0 = sqrt(k_"taut" \/ m)$); `DAF` = single-cable snap-back amplification (`Lean bound / damped RK4`, $|Delta"DAF"| <= 2.84 times 10^(-6)$ under step halving).],
  ) <tab:eng>
]

= Conclusion and Scope

We have developed two complementary, formally verified Lean~4 modules for prestressed cable-strut mechanics (`TensegrityCables`, 33 core theorems, zero `sorry`, core axioms only) with explicitly disjoint scopes. *Part~I* replaces floating-point eigensolvers with exact-$QQ$ $L D L^T$, affine-kernel ($P C + W V = I_n$), and dual no-conic-at-infinity certificates, enabling standalone native `certchecktensegrity` to certify 8/8 static 2D/3D tensegrity and anchored cable-dome benchmarks in 67--119~ms while rejecting 4/4 tampered inputs (and explaining the coplanar-anchor obstruction under free-node equilibrium). *Part~II* proves analytical 1-DOF unilateral cable slackening $L^2$ lower bounds (completed by a rigorous variable-horizon sharpness proof from exact rest and an explicit analysis of rupture-bound sharpness) and compliant re-tensioning velocity and DAF envelopes verified by step-halving RK4 audits on four idealized 1-DOF stay/tether parameterizations. Because Part~I is purely static and Part~II is purely 1-DOF, establishing a coupled multi-DOF dynamic certification bridge linking stress-matrix superstability to distributed cable-strut snap-back wave propagation—alongside strut-buckling limits and thermal prestress relaxation—remains an open problem for future work.

#show bibliography: set text(size: 7.1pt)
#show bibliography: set par(leading: 0.39em)
#bibliography("refs.bib", title: "References", style: "ieee")
