#let navy = rgb("#1B3A5C")
#let tint = rgb("#F4F7FA")
#let rule-gray = rgb("#CBD5E1")

#set page(
  paper: "us-letter",
  margin: (x: 0.56in, y: 0.56in),
  columns: 2,
  numbering: "1",
  header: context {
    if counter(page).get().first() > 1 {
      set text(size: 7.5pt, fill: luma(100), style: "italic")
      grid(
        columns: (1fr, auto),
        align: (left, right),
        [Exact-Rational Prager--Synge Error Certification for Unstructured 3D Elasticity],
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
#set text(font: "New Computer Modern", size: 8.6pt, fill: luma(20))
#set par(justify: true, leading: 0.47em, first-line-indent: 0pt)
#set heading(numbering: "1.1")
#set math.equation(numbering: none, supplement: [Eq.])
#show heading.where(level: 1): it => block(above: 0.78em, below: 0.30em, sticky: true)[
  #set text(size: 9.55pt, weight: "bold", fill: navy)
  #it
]
#show heading.where(level: 2): it => block(above: 0.58em, below: 0.22em, sticky: true)[
  #set text(size: 8.95pt, weight: "bold", fill: luma(35))
  #it
]
#show figure.caption: it => {
  set text(size: 7.5pt, fill: luma(45))
  set par(justify: true, leading: 0.42em)
  it
}
#show figure: set block(above: 0.38em, below: 0.42em)

#let eq(body, lbl) = {
  set math.equation(numbering: "(1)")
  [#body #lbl]
}

#let thm-counter = counter("theorem")
#let theorem(title: none, breakable: false, body) = {
  thm-counter.step()
  block(
    above: 0.50em,
    below: 0.50em,
    inset: (left: 0.54em, right: 0.44em, y: 0.34em),
    fill: tint,
    stroke: (left: 2pt + navy),
    radius: (right: 2pt),
    width: 100%,
    breakable: breakable,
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
    #text(size: 11.8pt, weight: "bold", fill: navy)[
      Exact-Rational Prager--Synge Error Certification for Unstructured 3D Linear Elasticity\
      via Alfeld $H("div")$ Stress Reconstruction
    ]
    #v(0.32em)
    #text(size: 9.8pt, fill: luma(25))[
      Federico Carrone#super[1,2,\*], Bautista Chesta#super[1,2], and Diego Kingston#super[1,2]
    ]
    #v(0.16em)
    #text(size: 7.95pt, style: "italic", fill: luma(85))[
      #super[1]Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina \
      #super[2]Stabileo, Buenos Aires, Argentina #h(0.8em) #super[\*]Corresponding author: `mail@fcarrone.com`
    ]
    #v(0.32em)
  ]
  #block(
    inset: (x: 1.15em, y: 0.48em),
    fill: tint,
    stroke: (y: 0.7pt + navy),
    width: 100%,
  )[
    #set text(size: 8.15pt)
    #set par(justify: true, leading: 0.46em)
    *Abstract.* We develop an exact-rational, Lean~4--certified Prager--Synge error-bounding framework for unstructured 3D quadratic ($P_2$) tetrahedral elasticity. Decoupling untrusted floating-point solves from formal soundness, an external generator reconstructs strongly symmetric piecewise-affine $H("div")$ stresses on Alfeld splits via local vertex-patch equilibration and eliminates all equilibrium, jump, and Neumann residuals to exact `0/1` over $QQ$ via exact boundary-reaction balancing, additive BFS routing, and a Double-Piola reference inverse (LCM~$= 8$). A machine-checked hybrid checker binds each certificate to an independent problem instance, audits exact-$QQ$ equilibrium, six-node face continuity, manifold incidence, and $6 times 6$ $L D L^T$ compliance, and sums energy enclosures in outward-rounded dyadic intervals (`FixIv`), certifying continuum error and energy brackets conditional on external polyhedral realization and Sobolev/Korn lifting. On the 3D Fichera corner, adaptive refinement lowers the certified relative primal error bound from approximately `51.39%` (upward-rounded bound `51.39%`, exact endpoint `51.3867%`) to approximately `21.37%` (literal upward-rounded upper bound `21.38%`; midpoint bound $<= 10.69\%$, `1,048` sub-tets); on a clamped cantilever, compiled replay reaches `50,400` sub-tets (`245,889` DOFs) in `33.930`~s (`86.08`~s end-to-end, `842.6`~MB RSS). Against a floating-point global comparator on frozen displacements, smoothed local Alfeld duals stay within $1.007$--$1.025 times$ on principal smoothed cases ($1.073$--$1.088 times$ controls; $1.437$--$1.454 times$ unsmoothed) and eliminate comparator residuals ($10^(-14)$--$2.0 times 10^(-8)$) to exact zero. At `3,072` sub-tets, 16-worker unsmoothed local equilibration takes `1.36`~s (`6.09`~s full local certification excluding the shared primal solve) versus `4.134`~s for single-threaded global sparse LU, while the tested unsplit macro-tet space is algebraically infeasible on shear cantilevers and the sliver and degrades $1.073$--$1.707 times$ on nontrivial feasible cases ($1.000 times$ on the constant-stress pure-Neumann control).
  ]
  #v(0.40em)
]

= Introduction

Finite-element simulations of three-dimensional linear elasticity underpin safety-critical structural engineering @hughes2000 @timoshenko1970, yet floating-point finite-element solvers return nodal displacements $u_h$ and post-processed stresses without a machine-checked bound on the true continuum discretization error $norm(sigma^* - sigma_h)_(C^(-1))$ relative to the exact weak solution $(u^*, sigma^*)$. Guaranteed a posteriori error estimation addresses this gap through the Prager--Synge hypercircle theorem @prager1947 @synge1957, classical 2D equilibrium stress finite-element models @fraeijs1965 @watwood1968 @johnson1978, equilibrated-residual methods @kelly1984, and constitutive relation error @ladeveze1983 @ladeveze2005 @ainsworth2000: pairing any kinematically admissible $u_h$ ($sigma_h = C epsilon(u_h)$) with any strongly symmetric equilibrated stress $hat(sigma) in H("div", Omega; "Sym"_3)$ ($op("div") hat(sigma) + b = 0$ in $Omega$, $hat(sigma) n = overline(t)$ on $Gamma_N$) yields constant-free two-sided energy brackets and guaranteed error bounds even at non-convex corner singularities @williams1952 @ern2015 @ern2020.

In floating-point implementations, however, quadrature errors, iterative solver residuals, and unverified face connectivity can silently violate equilibrium and invalidate the guaranteed upper bound. Building an auditable, formally verified 3D certification pipeline confronts four coupled obstacles: (i)~*exact 3D strong-symmetry equilibrium* without quadrature truncation or floating-point drift; (ii)~*square-root-free polynomial integration and manifold incidence* checking $nu' = -nu$ and six-node face continuity in $O(m dot d_"max")$ algorithmic time; (iii)~*avoiding rational denominator explosion* during global energy summation across $m > 10^4$ elements; and (iv)~*decoupling solver complexity from formal soundness* so sparse KKT and `scikit-fem` @gustafsson2020 solvers remain entirely outside the proof kernel.

*Main Contributions and Headline Findings.* Centered on unstructured 3D conforming quadratic ($P_2$) elasticity, this work delivers four concrete results:
1. *Exact-$QQ$ 3D Alfeld certification at scale:* On the 3D Fichera corner, certified local gap contributions drive 6-level exact-$QQ$ Rivara refinement @rivara1992 from approximately `51.39%` (upward-rounded bound `51.39%`) down to approximately `21.37%` (literal upward-rounded upper bound `21.38%`; midpoint bound $<= 10.69\%$, $168 -> 1,048$ sub-tets, `0.630`~s check); on an unstructured 3D clamped cantilever, compiled replay reaches *50,400 sub-tetrahedra* (`245,889` $P_2$ DOFs) in `33.930`~s (`86.08`~s end-to-end, `842.6`~MB RSS) with near-linear empirical scaling on the tested family (`0.67`--`0.75`~ms/sub-tet).
2. *Head-to-head independent 3D global comparator:* Against an independent floating-point SciPy global compliance-weighted constrained least-squares 3D equilibrator on the exact frozen snapped $u_h$ and instances, our smoothed local Alfeld certified duals sit within numerical ratios $1.007$--$1.025 times$ of the floating-point global reference across the principal smoothed cases (Fichera, cantilever, thin-neck sliver, and cubic Navier; $1.073$--$1.088 times$ on controls; $1.437$--$1.454 times$ unsmoothed) and eliminate floating-point comparator residuals ($10^(-14)$--$2.0 times 10^(-8)$) to exact `0/1` over $QQ$. On the unsmoothed 16-worker cantilever scaling progression at `3,072` sub-tets, 16-worker local equilibration runs in `1.36`~s (`6.09`~s full local certification excluding the shared primal solve) versus `4.134`~s for single-threaded global sparse LU (interpolated equilibration crossover $approx 1,360$ sub-tets using the `0.712`~s single-run timing at `1,296` sub-tets, where single-run variability reaches `1.419`~s). On the tested unsplit parent macro-tetrahedra, the 24-DOF affine symmetric element is algebraically infeasible on all shear-loaded cantilevers and the thin-neck sliver due to single-tet orthogonal-Neumann corner shear-symmetry contradictions ($n_1 dot t_2 != n_2 dot t_1$, corroborated numerically by Farkas vectors) and degrades by $1.073$--$1.707 times$ on nontrivial feasible cases ($1.000 times$ on the constant-stress pure-Neumann control).
3. *Unified machine-checked Acceptance Theorem and exact Lean audit map:* Variational Lax--Milgram discharge @lax1954, 10-node 3D $P_2$ polynomial Green/Divergence identities, $6 times 6$ $L D L^T$ compliance positive definiteness, six-node global midpoint-ID face continuity, vertex-bucketed codimension-1 face incidence, outward-rounded `FixIv` summation @moore1966, and independent problem-instance binding are proved in Lean~4.34.1 @moura2021 under `{Classical.choice, Quot.sound, propext}` only (96 selected core declarations audited via `#print axioms` in `scripts/check-axioms.sh` out of 137 public `theorem`/`lemma` declarations, plus 76 private = 213 total across 10 modules, zero `sorry`, `admit`, `native_decide`, or `@[extern]`).
4. *Explicit scope and appendices:* We state our trust boundary up front—the continuum brackets hold conditionally on external non-overlapping polyhedral geometric realization and standard Sobolev/Korn lifting onto $H^1_D (Omega; RR^3)$ (or $H^1_D \/ "RM"_D$, with an external Dirichlet lift $u^* = g + w$ for inhomogeneous Dirichlet data), while compiled CLI execution trusts the Lean~4 compiler/runtime, GMP, JSON parser, and decimal formatter. Compact Appendices A--C document 2D $P_2$ and 3D $P_1$ baseline controls, the extruded plane-stress negative control and tamper suite, and a conditional static lower-bound limit-analysis reuse of the identical $H("div")$ kernel.

*Relationship to 3D Alfeld and Equilibrated-Flux Literature.* Piecewise-affine strongly symmetric $H("div")$ stress spaces on 3D Alfeld splits are well established mathematically: Christiansen, Gopalakrishnan, Guzmán, and Hu @christiansen2024 constructed the discrete 3D Alfeld elasticity complex, Gopalakrishnan, Guzmán, and Lee @gopalakrishnan2024 generalized the 2D Johnson--Mercier @johnson1978 and 3D Křížek tetrahedral Alfeld stress elements to arbitrary dimensions, Guzmán and Huang @guzman2026 studied hybridizable low-regularity elasticity complexes on tetrahedral Alfeld splits, and Ern, Guzmán, Potu, and Vohralík @ern2026 constructed local $L^2$-bounded commuting projections on Alfeld splits. Methodologically, our local patchwise equilibration also draws on the broader equilibrated-flux reconstruction literature for scalar/$H("div")$ and electromagnetic ($H("curl")$, edge-element, curl--curl, and eddy-current) problems @braess2008 @ern2015 @ern2020 @chaumont2023 @creuse2025, which provide local patch-solve techniques rather than strongly symmetric 3D elasticity elements. On a single macro-tetrahedron $K^"Alfeld"$, the 4-child broken affine symmetric representation carries *96 raw coefficients* (4 sub-tets $times$ 4 vertices $times$ 6 symmetric entries), while enforcing the 54 linearly independent normal-traction continuity equations across the 6 internal Alfeld faces cuts out the classical *42-dimensional internally conforming local Alfeld stress space* (`96 - 54 = 42`). Our contribution is therefore *not* inventing a new 3D stress finite element; rather, it is turning this known 3D strongly symmetric Alfeld stress space into exact-$QQ$, instance-bound, independently machine-checkable Prager--Synge error bounds under explicit continuum hypotheses, together with a deterministic exact-rational repair algorithm and a head-to-head quantitative audit against global and unsplit-macro comparators.

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig1_prager_synge_hypercircle_geometry.svg", width: 98%),
    caption: [(a)~Exact and perturbed Prager--Synge hypercircle in compliance norm $norm(dot)_(C^(-1))$ around the Lax--Milgram weak solution $sigma^* = A u^*$: orthogonal intersection of kinematically admissible stresses $cal(K)$ and statically admissible stresses $cal(S)$ places $sigma^*$ on the sphere centered at $sigma_m = frac(1,2)(sigma_h + hat(sigma))$ of radius $R = frac(1,2) eta$, while approximate fluxes with dual residual $delta$ satisfy $norm(sigma^* - sigma_h) <= eta + delta$. (b)~Square-root-free edge/face normals $nu_1 = -nu_2 in QQ^d$: exact affine normal-traction balance at shared corners proves pointwise $H("div")$ continuity and exact polynomial Green-identity cancellation for 2D $P_2$, 3D $P_1$, and 10-node 3D $P_2$ elements.],
  ) <fig:hypercircle>
]

= Methodology: Unified Theorem, Exact Algebra, and 3D Equilibration

== Variational Foundation, Korn Coercivity, and Acceptance Theorem

Over any real vector space $S$ equipped with a symmetric positive-semidefinite compliance bilinear form `ComplianceSpace S` ($a(sigma, tau) = integral_Omega sigma : C^(-1) tau d x$, $norm(sigma)^2 := a(sigma, sigma)$), `PragerSynge.lean` formalizes Cauchy--Schwarz, orthogonality, the hypercircle identity $norm(sigma^* - sigma_m) = frac(1,2) eta$ ($sigma_m := frac(1,2)(sigma_h + hat(sigma))$, $eta := norm(sigma_h - hat(sigma))$), two-sided energy brackets, $2 times$ midpoint sharpening, and dual-adjoint goal-oriented Quantity-of-Interest brackets @prudhomme1999. For 3D continuum elasticity on a Lipschitz domain $Omega$, we first define the physical linear strain-to-stress constitutive map $A : H^1(Omega; RR^3) -> S$ ($u |-> C epsilon(u)$), the symmetric elastic bilinear form $B(u, v) := a(A u, A v)$ on $H^1(Omega; RR^3) times H^1(Omega; RR^3)$, and the continuous external load functional $ell in H^1(Omega; RR^3)^*$ ($ell(v) = integral_Omega b dot v d x + integral_(Gamma_N) overline(t) dot v d A$) on the ambient displacement space $H^1(Omega; RR^3)$ before restricting test functions to $V_0 = H^1_(0, Gamma_D)(Omega; RR^3)$ (or its quotient $V_0 \/ "RM"_D$). Rather than axiomatizing weak solutions, `HilbertLaxMilgram.lean` takes an abstract real Hilbert space $V$, linear constitutive map $A_V : V -> S$, coercive continuous form $B_V(u, v) = a(A_V u, A_V v)$, and load functional $ell_V in V^*$ (`HilbertElasticityProblem`, instantiated by restricting $A, B, ell$ to $V = V_0$ or $V = V_0 \/ "RM"_D$), constructs $(u^*, sigma^* := A_V u^*)$ via Mathlib's Lax--Milgram equivalence (`IsCoercive.continuousLinearEquivOfBilin`) and Riesz representation (`InnerProductSpace.toDual`), and derives Clapeyron's identity $a(sigma^*, sigma^*) = ell_V(u^*)$, a perturbed-equilibrium theorem (`hilbert_elasticity_perturbed_residual_prager_synge`: $|a(hat(sigma), A_V v) - ell_V(v)| <= delta norm(A_V v) => norm(sigma^* - sigma_h) <= eta + delta$), and a concrete 1D $C^1([0,L])$ Bochner integration-by-parts model (`continuum_1d_exact_prager_synge`).

*Korn Coercivity, Rigid-Body Quotients, and Inhomogeneous Dirichlet Lifts.* On 3D Lipschitz domains with essential support $Gamma_D$ preventing all six rigid-body motions, the constrained rigid-motion kernel $"RM"_D := {r in V_0 : epsilon(r) = 0} = {0}$ is trivial, so Korn's inequality makes the restriction of $B$ coercive directly on the homogeneous test space $V_0 = H^1_(0, Gamma_D) (Omega; RR^3)$. On *pure-Neumann* ($Gamma_D = emptyset$, reaction rank~0) or *roller-symmetry* problems (e.g., two orthogonal symmetry planes, reaction rank~5), $"RM"_D$ is non-trivial. Crucially, *Korn coercivity of $B$ on the quotient Hilbert space $V = V_0 \/ "RM"_D$ is a geometric and functional property of $(Omega, Gamma_D)$ independent of the load $ell$*, whereas *rigid-body load compatibility ($ell(r) = 0$ for all $r in "RM"_D$) is the necessary and sufficient condition for $ell|_(V_0)$ to descend uniquely to $V^*$* so that Lax--Milgram applies and $sigma^* = A u^*$ is invariant across rigid-body representatives. Our exact-$QQ$ Boundary-Reaction stage enforces this exact compatibility condition on every face-connected component and emits an explicit rigid-body witness $r in "RM"_D$ with $r^T f_"imb" != 0$ whenever it fails.

For *inhomogeneous Dirichlet data* $u = overline(u)$ on $Gamma_D$ (such as our cubic Navier benchmarks, where $b equiv 0$, $Gamma_N = emptyset$, and $overline(u) != 0$ produces positive strain energy despite $ell equiv 0$ on $V_0$), let $g in H^1 (Omega; RR^3)$ be any Sobolev lift matching $overline(u)$ on $Gamma_D$ and decompose $u^* = g + w$ with $w in V_0$. Using $B$ and $ell$ on the ambient space $H^1(Omega; RR^3)$, the shifted variational problem seeks $w in V_0$ satisfying
#eq($ B(w, v) = ell(v) - B(g, v) quad forall v in V_0. $, <eq:dirichlet-lift>)
When $"RM"_D = {0}$, Lax--Milgram yields a unique $w in V_0$; when $"RM"_D != {0}$, $B(g, r) = 0$ identically for all $r in "RM"_D$, so under load compatibility ($ell(r) = 0$ on $"RM"_D$) @eq:dirichlet-lift has a unique solution $[w] in V_0 \/ "RM"_D$. In both cases the exact stress $sigma^* := A(g + w) = A g + A w$ is uniquely determined and invariant under adding $r in "RM"_D$. Defining the continuum external load work $L^* := ell(u^*)$ and continuum Dirichlet reaction work $D^* := a(sigma^*, A g) - ell(g) = chevron.l sigma^* n, overline(u) chevron.r_(Gamma_D)$ (which may vanish even for $overline(u) != 0$, e.g., under a prescribed rigid translation), any kinematically admissible $u_h = g + w_h$ ($w_h in V_0$) and equilibrated $hat(sigma)$ satisfy the affine virtual-work and Clapeyron identities $a(sigma^*, iota sigma_h) = L_"ext" (u_h) + D^*$, $a(sigma^*, iota hat(sigma)) = L^* + D(hat(sigma), overline(u))$, and $a(sigma^*, sigma^*) = L^* + D^*$ encapsulated in our Lean structure `ContinuumElasticityModel3DP2` (`Tet3DP2.lean`, L823--833).

Let an *independent problem instance* $cal(I) = (C, S, L, d, cal(N)_"spec", cal(T)_"spec")$ (`FEMInstance3DP2`) specify the rational $6 times 6$ compliance factorization, node coordinates, Dirichlet flags/values $(f_i, overline(u)_i)$, tetrahedral corner and midpoint indices, piecewise-constant body loads $b_t in QQ^3$, and boundary roles, and let a *candidate certificate* $cal(C) = (cal(I)', S_"iv", u_h, hat(sigma), L_"dual", U_"primal", overline(eta)^2)$ (`FEMHybridCert3D`) supply nodal displacements $u_h$, piecewise-affine element vertex stresses $hat(sigma)_t$, dyadic shift $S_"iv" in NN$, and claimed rational bounds.

#theorem(title: [Unified End-to-End 3D $P_2$ Acceptance Theorem], breakable: true)[
  Suppose the executable Boolean predicate `checkFEM3DP2WithInstance` (`def`, `HybridVerifier3D.lean`, L622--623) accepts $(cal(I), cal(C))$ (strictly enforcing zero equilibrium, traction-jump, and Neumann tolerances over $QQ$). Then `checkFEM3DP2WithInstance_sound` (`theorem`, `HybridVerifier3D.lean`, L1944--1978, wrapping `checkFEM3DP2Hybrid_sound`, L1697--1936) composed with `mesh3d_p2_prager_synge_continuum_certification` (`theorem`, `Tet3DP2.lean`, L840--888) guarantees inside Lean~4's kernel:
  1. *Instance binding & exact discrete admissibility:* $cal(C)."toInstance" = cal(I)$ propositionally and `meshMatchesInstance` $cal(I)$ $M$ holds; $(S, C, L, d)$ defines a symmetric positive-definite $6 times 6$ compliance tensor with $S = L op("diag")(d) L^T$, $d_k > 0$, $C S = I_6$; every tetrahedron satisfies $V_6 > 0$ and exact midpoint geometry $2 m_e = v_i + v_j$; every interior face pairs via an odd vertex permutation ($nu' = -nu$) with matching global corner *and* midpoint node IDs; strict codimension-1 manifold incidence (`ValidFaceIncidence3DP2`: boundary multiplicity~1, interior multiplicity~2 by corner triple) holds; $u_h$ matches prescribed Dirichlet DOFs identically (`M.KinAdmissible`); and $hat(sigma)$ satisfies exact-$QQ$ element equilibrium $sum_(k=0)^3 hat(sigma)_t^((k)) nu_k = V_6 b_t$, pointwise $H("div")$ normal-traction balance $hat(sigma)_T nu + hat(sigma)_(T') nu' = 0$, and exact Neumann boundary tractions (`Mesh3DP2Equilibrated`).
  2. *Certified discrete energy enclosures:* Letting $Pi_h := frac(1,2) a_"mesh" (sigma_h, sigma_h) - L_"ext" (u_h)$, $Pi_"dual" := D(hat(sigma), overline(u)) - frac(1,2) a_"mesh" (hat(sigma), hat(sigma))$, and $eta^2 := a_"mesh" (sigma_h - hat(sigma), sigma_h - hat(sigma))$, outward-rounded `FixIv` summation at denominator scale $2^(S_"iv")$ certifies
     #eq($ L_"dual" <= Pi_"dual", quad Pi_h <= U_"primal", quad eta^2 <= overline(eta)^2. $, <eq:acc-discrete>)
  3. *Guaranteed continuum brackets (conditional on external realization & Korn coercivity):* Let $(E, a)$ be any continuum compliance space (`ComplianceSpace E`) equipped with a linear stress embedding $iota : "MeshStress3D" m ->_RR E$, an exact continuum stress $sigma^* in E$, and real scalars $L^*, D^* in RR$ satisfying the four realization/identification hypotheses of `ContinuumElasticityModel3DP2`: (a)~isometry $a(iota sigma, iota tau) = a_"mesh" (sigma, tau)$, (b)~primal weak identity $a(sigma^*, iota sigma_h) = L_"ext" (u_h) + D^*$, (c)~dual weak identity $a(sigma^*, iota hat(sigma)) = L^* + D(hat(sigma), overline(u))$, and (d)~Clapeyron's identity $a(sigma^*, sigma^*) = L^* + D^*$. Then the exact potential energy $Pi^* := frac(1,2) norm(sigma^*)^2 - L^*$ and exact stress $sigma^*$ satisfy
     #eq($ L_"dual" <= Pi^* <= U_"primal", \ norm(sigma^* - iota sigma_h)_(C^(-1))^2 <= overline(eta)^2, quad norm(sigma^* - iota hat(sigma))_(C^(-1))^2 <= overline(eta)^2, \ norm(sigma^* - frac(1,2) iota(sigma_h + hat(sigma)))_(C^(-1)) <= frac(1,2) sqrt(overline(eta)^2). $, <eq:acc-continuum>)
     When `checkHomogeneousDirichletHybrid3D` accepts and $D^* = 0$ (including compatible pure-Neumann meshes on $H^1 \/ "RM"$ where $Gamma_D = emptyset$ makes $D(hat(sigma), overline(u)) = D^* = 0$), @eq:acc-continuum yields the two-sided strain-energy bracket $-U_"primal" <= frac(1,2) norm(sigma^*)^2 <= -L_"dual"$; for pure displacement-driven problems ($L_"ext" = L^* = 0$, allowing $D^* != 0$), @eq:acc-continuum directly yields $L_"dual" <= frac(1,2) norm(sigma^*)^2 <= U_"primal"$ (`prager_synge_displacement_energy_bracket`). For homogeneous Dirichlet data (`M.HomogeneousDirichlet`), the `noncomputable def` `ContinuumFEM.hilbert_elasticity_constructs_continuum_model_3d_p2` (`HilbertLaxMilgram.lean`, L313--345) discharges hypotheses (b)--(d) with $D^* = 0$ directly from any Korn-coercive `HilbertElasticityProblem V S` given the isometry $iota$, conforming realization $u_(h,V) in V$ ($A_V u_(h,V) = iota sigma_h$, $ell_V(u_(h,V)) = L_"ext" (u_h)$), and continuum weak equilibrium $a(iota hat(sigma), A_V v) = ell_V(v)$ ($forall v in V$). For inhomogeneous Dirichlet data ($u^* = g + w$ via @eq:dirichlet-lift, $D^* = a(sigma^*, A g) - ell(g)$), both the affine lift and the distributional $H("div")$ realization bridge populating `ContinuumElasticityModel3DP2` remain external to the Lean proof (as does the distributional realization bridge in the homogeneous case).
  4. *Complexity and TCB caveats:* Fixing the dyadic denominator at $2^(S_"iv")$ prevents LCM denominator blowup during energy summation *but does not theoretically bound total bit complexity* (numerator bit-widths and local exact-$QQ$ stress bits remain data-dependent and are audited empirically). Executing the compiled binary further trusts the Lean~4 compiler/runtime, GMP, unverified JSON parser, and CLI decimal formatter.
]

*Exact Typed Dependency Chain in Lean~4.* Tracing acceptance from executable Boolean decision to conditional continuum bounds requires four typed links (repository commit `4c4cb68`, with Lean/artifact digests identical to `0a0bf179b7dd`): (1)~`def ContinuumFEM.checkFEM3DP2WithInstance` (`HybridVerifier3D.lean`, L622) verifies `cert.toInstance == inst` and delegates to `checkFEM3DP2Hybrid` (L618), which executes `checkCompliance3DRat` (`IntervalVerifier.lean`, L1711), local geometry/kinematic/equilibrium/half-face/incidence checks, and `compEnergiesHybrid3D` (not `checkHomogeneousDirichletHybrid3D`, so nonzero-Dirichlet cubic Navier certificates are accepted); (2)~`theorem ContinuumFEM.checkFEM3DP2WithInstance_sound` (`HybridVerifier3D.lean`, L1944, wrapping `theorem checkFEM3DP2Hybrid_sound`, L1697, and combining `checkCompliance3DRat_sound` in `IntervalVerifier.lean` L1728, `checkValidFaceIncidenceHybrid3D_sound` L958, `compEnergiesHybrid3D_sound` L1124, and `lemma checkHomogeneousDirichletHybrid3D_sound` L1664) returns propositional instance equality (`cert.toInstance = inst`), `meshMatchesInstance`, `M.KinAdmissible`, `Mesh3DP2Equilibrated`, `ValidFaceIncidence3DP2`, the implication `checkHomogeneousDirichletHybrid3D cert.nodes = true -> M.HomogeneousDirichlet`, the discrete enclosures @eq:acc-discrete, and—for any `ContinuumElasticityModel3DP2`—the *first two displayed lines* of @eq:acc-continuum (potential-energy bracket $L_"dual" <= Pi^* <= U_"primal"$ and primal/dual error bounds $norm(sigma^* - iota sigma_h)^2 <= overline(eta)^2$, $norm(sigma^* - iota hat(sigma))^2 <= overline(eta)^2$); (3)~internally at L1934 those verified hypotheses discharge `theorem ContinuumFEM.mesh3d_p2_prager_synge_continuum_certification` (`Tet3DP2.lean`, L840), while applying that theorem externally (via `prager_synge_hypercircle_identity` / `prager_synge_hypercircle_radius` in `PragerSynge.lean`, L183--205, combined with $eta^2 <= overline(eta)^2$) yields the third displayed line of @eq:acc-continuum (the $2 times$-sharpened midpoint bound), and supplying `checkHomogeneousDirichletHybrid3D` plus $D^* = 0$ yields the homogeneous strain-energy bracket; and (4)~for homogeneous Dirichlet BCs, `noncomputable def ContinuumFEM.hilbert_elasticity_constructs_continuum_model_3d_p2` (`HilbertLaxMilgram.lean`, L313) constructs the `ContinuumElasticityModel3DP2` term from Mathlib's Lax--Milgram theorem (`theorem hilbert_elasticity_lax_milgram_existence_uniqueness`, L75). Because @eq:acc-continuum requires only kinematic admissibility of $u_h$ and static admissibility of $hat(sigma)$, snapping untrusted floating-point `scikit-fem` displacements to exact dyadic rationals ($2^(-28)$) while keeping fixed Dirichlet DOFs exact preserves Theorem~1 without trusting stiffness assembly, linear solvers, or quadrature.

== Exact 10-Node 3D $P_2$ Algebra and Lean Checker-to-Lemma Map

On a positively oriented tetrahedron $T = (v_0, v_1, v_2, v_3)$ with six-volume $V_6 = det[v_1 - v_0, v_2 - v_0, v_3 - v_0] > 0$, exact edge midpoints $2 m_e = v_i + v_j$, and Voigt order $(x x, y y, z z, y z, x z, x y)$, the *area-scaled outward face normals* $nu_f := (v_b - v_a) times (v_c - v_a) = 2 |f| n_f in QQ^3$ (where $n_f$ is the unit outward normal and $|f|$ is the face area) avoid square roots in exact rational arithmetic and give $nabla lambda_k = -nu_k \/ V_6$. Because a conforming quadratic displacement $v in cal(P)_2(T; RR^3)$ has affine engineering strain $epsilon(v)$ and $hat(sigma)_T in cal(P)_1(T; "Sym"_3)$ is affine, all volume and surface integrals evaluate exactly as rational polynomials:
1. *Compliance inner product:* $integral_T sigma^T S tau d V = frac(V_6, 120)(sum_(k=0)^3 (sigma^((k)))^T S tau^((k)) + (sum_k sigma^((k)))^T S (sum_k tau^((k))))$.
2. *Element equilibrium:* $sum_(k=0)^3 sigma^((k)) nu_k = V_6 b_T$ (equivalent to $op("div") hat(sigma)_T + b_T = 0$).
3. *Six-node bilinear face traction work:* On a triangular face $f$ with vertices $(v_0, v_1, v_2)$ and area-scaled outward normal $nu_f = 2 |f| n_f$, define the area-scaled nodal tractions $t_i := hat(sigma)_T (v_i) nu_f = 2 |f| hat(sigma)_T (v_i) n_f in RR^3$ ($i in {0, 1, 2}$), let $u_i := v(v_i)$ be the corner displacements, and let $m_i in RR^3$ denote the displacement at the edge midpoint *opposite* vertex $v_i$. Then (`faceCompWork3DP2`, `Tet3DP2.lean`, L130--153)
   #eq($ integral_f (hat(sigma)_T n_f) dot v d A = frac(1, 120) [ 2 sum_(i=0)^2 t_i dot u_i - sum_(i != j) t_i dot u_j \ + 8 sum_(i != j) t_i dot m_j + 4 sum_(i=0)^2 t_i dot m_i ], $, <eq:face-p2>)
   where the sums over $i != j$ run over all six ordered pairs $(i, j) in {0, 1, 2}^2$. In particular, for constant physical traction $hat(sigma)_T n_f equiv tau$ ($t_i = 2 |f| tau$) and constant displacement $v equiv u$, @eq:face-p2 reduces identically to $frac(1, 120)(6 - 6 + 48 + 12)(2 |f| tau dot u) = |f| tau dot u$.

#theorem(title: [Exact 10-Node 3D $P_2$ Divergence, Cancellation, and Global Virtual Work], breakable: true)[
  Let $M$ be a positively oriented 10-node 3D $P_2$ tetrahedral mesh (`TetMesh3DP2`) with exact edge midpoints $2 m_e = v_i + v_j$.
  1. *Element Green identity:* On every non-degenerate tetrahedron ($V_6 != 0$), every $v in cal(P)_2(T; RR^3)$ and $sigma in cal(P)_1(T; "Sym"_3)$ satisfy $integral_T sigma : epsilon(v) d V + integral_T (op("div") sigma) dot v d V = sum_(f=0)^3 integral_f (sigma n_f) dot v d A$ identically over $RR$ (`tet_p2_divergence_identity`, `Tet3DP2.lean`, L203, reducing to 3D $P_1$ via `tet_p2_p1_special_case`, L292).
  2. *Interior-face cancellation:* If every matched interior face pairs via an odd vertex permutation ($nu' = -nu$) with identical global corner and opposite-edge midpoint IDs (`M.interior_symm`) and $hat(sigma)$ satisfies vertex normal-traction balance $hat(sigma)_T nu_f + hat(sigma)_(T') nu_(f') = 0$ (`heq.interior_traction`), then the sum of all interior face work terms vanishes identically for every conforming nodal 10-node $P_2$ displacement $u$ (`mesh3d_p2_interelement_traction_cancellation`, L510).
  3. *Loaded global virtual work:* If in addition $hat(sigma)$ satisfies (i)~elementwise equilibrium $op("div") hat(sigma)_T + b_T = 0$ (equivalently $sum_(k=0)^3 hat(sigma)_T^((k)) nu_k = V_6 b_T$, discharged per element by `tet_p2_equilibrium_virtual_work_identity`, L332) and (ii)~prescribed Neumann tractions on every Neumann boundary face component (`heq.neumann_bc`, completing `Mesh3DP2Equilibrated`), then every conforming $P_2$ displacement $u$ satisfies $sum_T integral_T hat(sigma) : epsilon(u) d V = L_"ext" (u) + D(hat(sigma), u)$ (`mesh3d_p2_equilibrated_virtual_work`, L607). Finally, if $u_h$ is kinematically admissible on $Gamma_D$ (`M.KinAdmissible`), then $D(hat(sigma), u_h) = D(hat(sigma), overline(u))$ (`mesh3DP2DirichletWork_eq_uBar`, L762) and the compliance identity (`mesh3DP2CompInner_primal_eq_virtualWork`, L731) yield $a_"mesh" (sigma_h, hat(sigma)) = L_"ext" (u_h) + D(hat(sigma), overline(u))$.
]

Combining that mesh cross-term identity with the four continuum identities (a)--(d) in Theorem~1(3) cancels all external and Dirichlet work in the error cross product: $a(iota sigma_h - sigma^*, iota hat(sigma) - sigma^*) = [L_"ext"(u_h) + D(hat(sigma), overline(u))] - [L_"ext"(u_h) + D^*] - [L^* + D(hat(sigma), overline(u))] + [L^* + D^*] = 0$. Pythagoras then splits $norm(iota sigma_h - iota hat(sigma))^2 = norm(iota sigma_h - sigma^*)^2 + norm(iota hat(sigma) - sigma^*)^2$ and gives $Pi_h - Pi^* = frac(1,2) norm(iota sigma_h - sigma^*)^2 >= 0$ and $Pi^* - Pi_"dual" = frac(1,2) norm(iota hat(sigma) - sigma^*)^2 >= 0$, directly establishing the hypercircle and two-sided brackets in @eq:acc-continuum.

*Exact Lean Checker-to-Lemma Map and Six-Node Midpoint Continuity.* @tab:leanmap maps the verified core Boolean predicates executed by `certcheckfem3d_p2` to their formal soundness theorems across `IntervalVerifier.lean`, `Tet3D.lean`, `Tet3DP2.lean`, and `HybridVerifier3D.lean`. A subtle soundness point for quadratic $P_2$ meshes is *six-node face continuity*: verifying only coordinate midpoints $2 m_e = v_i + v_j$ (`checkTetValidHybrid3D`, L220--233) would NOT prevent a forged mesh from assigning two *distinct* global midpoint node IDs with identical coordinates—and different displacements $u_h$—on opposite sides of an interior face. In our Lean checker, `checkHalfFaceHybrid3D` (L289--294) explicitly requires *both* global corner ID equality (`tetVIdxH3`) *and* global edge-midpoint ID equality under the induced face-edge permutation (`tetMIdxH3 tet (tetFaceEdge f k) = tetMIdxH3 tet' (tetFaceEdge f' qk)` for $k in {0, 1, 2}$). That global ID identity directly discharges the midpoint-trace substitution in `mesh3d_p2_interelement_traction_cancellation` (`Tet3DP2.lean`, L510--601) and transitively locks every interior edge across its face-connected star; non-manifold edge-only contact without shared faces remains explicitly inside the external geometric-realization hypothesis of `ContinuumElasticityModel3DP2`. In Section~3.3, a live regression test confirms that cloning a single interior midpoint with identical coordinates and rewiring one adjacent tet (in both certificate and instance) is rejected by `certcheckfem3d_p2` with exit code~1.

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    {
      set text(size: 6.55pt)
      set par(justify: false)
      table(
        columns: (auto, 1fr, auto),
        align: (left, left, left),
        fill: (_, y) => if y == 0 { tint } else { none },
        stroke: (x, y) => if y == 0 { (top: 1.0pt + navy, bottom: 0.6pt + navy) } else if y == 9 { (bottom: 1.0pt + navy) } else { (bottom: 0.3pt + rule-gray) },
        inset: (x: 2.8pt, y: 1.75pt),
        [*Core Checker Predicate*], [*Exact Audit Condition*], [*Soundness Theorem / Discharged Property*],
        [`checkCompliance3DRat` (`IntervalVerifier.lean`, L1711)], [$S = L op("diag")(d) L^T$, $d_k > 0$, $C S = I_6$], [`checkCompliance3DRat_sound` (L1728) + `compliance3d_ldlt_pd` (`Tet3D.lean`)],
        [`checkTetValidHybrid3D` (L220--233)], [Node bounds, $V_6 > 0$, exact midpoints $2 m_e = v_i + v_j$], [`vol_pos`, `mid_geom` in `TetMesh3DP2`],
        [`checkKinAdmissibleHybrid3D` (L235--240)], [$u_(h,i,c) = overline(u)_(i,c)$ on all fixed DOFs], [`M.KinAdmissible` in `checkFEM3DP2Hybrid_sound`],
        [`checkHomogeneousDirichletHybrid3D` (L242--247; optional)], [$overline(u)_(i,c) = 0$ on all fixed DOFs (used only for hom. strain-energy corollary, not acceptance)], [`checkHomogeneousDirichletHybrid3D_sound` (L1664) $->$ `M.HomogeneousDirichlet`],
        [`checkTetEquilHybrid3D` (L250--258)], [$sum_k hat(sigma)_t^((k)) nu_k = V_6 b_t$ over $QQ$], [`elem_div` $->$ `tet_p2_equilibrium_virtual_work_identity`],
        [`checkHalfFaceHybrid3D` (L262--320)], [Odd perm, *6-node corner+mid ID eq.* (L289--294), $t + t' = 0$, exact BCs], [`cross3D_odd_perm_neg`, `mesh3d_p2_interelement_traction_cancellation`],
        [`checkValidFaceIncidenceHybrid3D` (L354--375)], [Vertex-bucketed mult.~1 (bnd) / 2 (int) by corner triple ($O(m dot d_"max")$ alg.)], [`checkValidFaceIncidenceHybrid3D_sound` (L958) $->$ `ValidFaceIncidence3DP2`],
        [`compEnergiesHybrid3D` (L589--595)], [Local exact-$QQ$ $sigma_h - hat(sigma)$, outward-rounded `FixIv` (benchmark $S_"iv" = 44$)], [`compEnergiesHybrid3D_sound` (L1124) (@eq:acc-discrete)],
        [`checkFEM3DP2Hybrid` / `WithInstance` (L618--623)], [Core predicates above (excl. optional hom. check); wrapper adds `cert.toInstance == inst`], [`checkFEM3DP2Hybrid_sound` (L1697), `WithInstance_sound` (L1944): lines 1--2 of @eq:acc-continuum (midpoint via `PragerSynge.lean`)],
      )
    },
    caption: [Lean~4 checker-to-lemma traceability map for the verified core predicates of `certcheckfem3d_p2`. Line numbers refer to `ContinuumFEM/HybridVerifier3D.lean` unless another module is noted; virtual work and Prager--Synge lift reside in `Tet3DP2.lean`, `PragerSynge.lean`, and `HilbertLaxMilgram.lean`. The $O(m dot d_"max")$ bound on face-incidence checking is an algorithmic cost bound (not a mechanized runtime theorem).],
  ) <tab:leanmap>
]

== Alfeld Reconstruction, Exact-$QQ$ Repair, and Global 3D Comparators

*Local Alfeld Reconstruction & Exact-$QQ$ Repair (`unstructured_3d_alfeld_solver.py`).* Subdividing each macro-tetrahedron $K$ into its 4-subtetrahedron Alfeld barycentric split $K^"Alfeld"$ @alfeld1984 @christiansen2024 @gopalakrishnan2024 gives 96 broken piecewise-affine symmetric coefficients whose 54 linearly independent internal-face continuity equations define the 42-dimensional internally conforming local space; combining those 54 rows with the 36 exterior-face traction and 12 sub-tet divergence rows gives a 102-row system of exact rank~96 (its 6 dependent rows are precisely the 6 rigid-body moments on $partial K$). Our untrusted generator executes three decoupled stages:
1. *Primal $P_2$ solve & vertex-patch equilibration:* Solves 3D elasticity with `scikit-fem` `ElementTetP2` (sparse direct solve, switching to Jacobi-CG above 12,000 free DOFs), partitions element body loads into rigid-body-compatible $cal(P)_0(K^"Alfeld")$ loads $g_a$ weighted by vertex hat functions $psi_a$, and solves independent sparse-KKT problems on each vertex star $omega_a$ @braess2008: minimize $frac(1,2) integral_(omega_a) (tau_a - psi_a sigma_h) : C^(-1) (tau_a - psi_a sigma_h) d V$ over $tau_a in cal(P)_1(omega_a^"Alfeld"; "Sym"_3) inter H("div", omega_a)$ subject to $op("div") tau_a = -g_a$, zero normal traction on $partial omega_a without partial Omega$, $L^2$-projected hat-weighted Neumann tractions on $partial omega_a inter Gamma_N$ incident to $a$, and free traction on Dirichlet components, then sum $hat(sigma) = sum_a tau_a$ (parallelized across 16 Python worker processes via `multiprocessing.Pool` for unsmoothed $n_"sm" = 0$ scaling runs). When $n_"sm" > 0$ (single-process), each divergence-free Schwarz smoothing pass reuses the factored patch KKT LU with zero divergence/boundary-traction RHS to solve $min_(delta tau_a) frac(1,2) norm(hat(sigma) + delta tau_a - sigma_h)_(C^(-1), omega_a)^2$ subject to $op("div") delta tau_a = 0$ and homogeneous patch-boundary tractions ($hat(sigma) <- hat(sigma) + delta tau_a$).
2. *Exact-$QQ$ Boundary-Reaction solve:* After snapping stresses to $2^(-32)$ and assigning one oriented exact-$QQ$ target traction per interior macro-face (splitting any initial traction jump $-j \/ 2$ symmetrically across the two adjacent macro-tets), we assemble the per-component 6-row global reaction matrix $R$ over permissible Dirichlet/roller boundary DOFs about origin $O = (0, 0, 0)$ and solve $R q = -r$ in exact $QQ$ (uniformly handling rank-6 clamped, rank-5/3 roller, and rank-0 balanced pure-Neumann domains, or emitting a rigid-body witness $w in "RM"_D$ with $w^T R = 0$, $w^T r != 0$ if incompatible).
3. *Additive BFS routing & Double-Piola reference inverse (LCM~$= 8$):* On the reference unit tetrahedron $hat(K)$ with vertices $hat(v)_0 = (0,0,0)$, $hat(v)_1 = (1,0,0)$, $hat(v)_2 = (0,1,0)$, $hat(v)_3 = (0,0,1)$ and barycenter $hat(v)_4 = (frac(1,4), frac(1,4), frac(1,4))$, the four Alfeld children $hat(T)_s$ replace corner $s in {0,1,2,3}$ with $hat(v)_4$. Ordering the 96 unknowns as $4 "children" times 4 "vertices" times 6 "Voigt entries"$ and the 102 physical rows with area-scaled normals $hat(nu) = 2 |hat(f)| hat(n)$ as 54 internal-face continuity rows (`0--53`), 36 exterior-face traction rows (`54--89`), and 12 sub-tet divergence rows (`90--101`), exact-$QQ$ Gaussian elimination selects 96 independent pivot rows (dropping 6 divergence rows `{95, 96, 98, 99, 100, 101}`), yielding a sparse $96 times 96$ inverse with 1,620 nonzeros, distinct denominators `{1, 2, 4, 8}` (exact LCM~$= 8$), and $max_(i,j) |8 M_(96, i j)^(-1)| = 32$. The 6 dropped divergence rows hold automatically whenever each macro-tet $K$ satisfies the 6 rigid-body force and moment compatibility relations about $O$, $sum_(f=0)^3 F_("ext", f) + sum_(e=1)^6 F_("int", e) + sum_(s=0)^3 frac(1,6) Delta d_s = 0$ and $sum_(f=0)^3 M_("ext", f) + sum_(e=1)^6 M_("int", e) + sum_(s=0)^3 frac(1,6)(overline(x)_s times Delta d_s) = 0$, where each affine area-scaled face traction residual $(w_0, w_1, w_2)$ on triangle $(x_0, x_1, x_2)$ contributes $F = frac(1,6)(w_0 + w_1 + w_2)$ and $M = frac(1,24) sum_(k=0)^2 (x_k + x_0 + x_1 + x_2) times w_k$, and $Delta d_s = V_(6,s) b_K - sum_(ell=0)^3 hat(sigma)_(s,"init")^((ell)) nu_(s, ell)$ is child $s$'s volume-load/divergence residual at centroid $overline(x)_s$. During a bottom-up BFS sweep over each balanced component, for every non-root cell $u$ with parent $p$ across shared face $F = (x_0, x_1, x_2)$, a closed-form zero-pivot solver computes $(w_0, w_1, w_2)$ on $F$ (denominator $norm(e_1 times e_2)^2$) with net force $-F_"sub" (u)$ and torque $-M_"sub" (u)$ and applies the sign-preserving update $c_(u,k) <- c_(u,k) + w_k$, $c_(p, pi(k)) <- c_(p, pi(k)) - w_k$ (adding $+w_k$ to child $u$'s exterior correction on $F$ and subtracting $w_k$ from parent $p$'s correction at the matched global vertex $pi(k)$), leaving their sum unchanged at each matched vertex and preserving exact zero jump across $F$ while transferring $(+F_"sub" (u), +M_"sub" (u))$ to $p$ until the root closes identically to zero. Using the reference-to-physical Double-Piola map $sigma = (det B)^(-1) B hat(sigma) B^T$ and its physical-to-reference pullback inverse $hat(sigma) = (det B) B^(-1) sigma B^(-T)$ (with area-scaled traction pullback $hat(t) = B^(-1) t$), pulling each macro-tet's residuals back to $hat(K)$, multiplying by the exact $96 times 96$ reference inverse, and pushing the correction forward eliminates all divergence, jump, and Neumann residuals to exact `0/1` over $QQ$.

*Independent Global 3D Strongly-Symmetric Comparators (`benchmark_3d_global_equil.py`).* To measure both the optimality gap of local Alfeld patch reconstruction and the structural necessity of the Alfeld split, we built a completely standalone NumPy/SciPy global 3D equilibrator that reads the *exact frozen snapped displacement $u_h$ and serialized instance connectivity/loads* (verified via canonical `inst_sha256` and `uh_sha256`, with zero dependency on `unstructured_3d_alfeld_solver.py` or `scikit-fem` on all archived certificates) and solves the global compliance-weighted constrained least-squares problem:
#eq($ min_x frac(1,2) (x - x_h)^T H (x - x_h) quad "s.t." quad A x = d, $, <eq:global-qp>)
with 24 scalar unknowns per tetrahedron (4 vertex symmetric tensors $times$ 6 Voigt entries), exact block-diagonal mass $H_T = frac(V_T, 20)(I_4 + bold(1) bold(1)^T) times.o S$, element divergence rows ($3$ per tet), interior face continuity rows ($9$ per unique interior face), and prescribed Neumann traction rows (Dirichlet components free). Factoring $H = R_H^T R_H$ in closed form via $M_4^(1\/2) = I_4 + frac(sqrt(5)-1, 4) bold(1) bold(1)^T$ and Cholesky $S = L_S L_S^T$ reduces @eq:global-qp to minimum-2-norm $tilde(A) z = tilde(b)$ ($tilde(A) = A R_H^(-1)$, $z = R_H (x - x_h)$), which we row-equilibrate and solve to machine precision via single-threaded proximal-point sparse normal equations $(hat(A) hat(A)^T + epsilon I)$ (`scipy.sparse.linalg.splu`) with iterative refinement ($z = hat(A)^T lambda$ yields normalized KKT stationarity $norm(H(x - x_h) - A^T mu)_2 \/ max(1, norm(H(x - x_h))_2) <= 6.2 times 10^(-13)$ across all 22 benchmarks, while primal feasibility is audited separately in physical units via $max_T norm(op("div") hat(sigma)_T + b_T)_2$ and unit-normal traction residuals $max norm((hat(sigma)_T + hat(sigma)_(T')) n_f)_2$, $max |hat(sigma)_T n_f - overline(t)|$). We evaluate two spaces on the *identical* frozen childwise primal stress $x_h$:
- *Space 1 (Global Alfeld floating-point comparator):* All $m$ Alfeld sub-tetrahedra ($24 m$ stress DOFs, $H = H_"child"$), supplying a high-accuracy numerical reference $eta_"global"$ for the achievable energy gap in the verifier space (normalized KKT stationarity $<= 6.2 times 10^(-13)$, separate primal physical divergence residual up to $2.0 times 10^(-8)$ and unit-normal jump up to $7.3 times 10^(-10)$ on the 8:1 sliver; we treat $eta_"Af" \/ eta_"gl"$ strictly as a numerical comparator ratio rather than a certified dual lower bound).
- *Space 2 (Unsplit parent macro-tetrahedra):* The $M = m \/ 4$ unsplit parent macro-tets before Alfeld splitting ($24 M$ stress DOFs). Letting $E := op("blockdiag")(E_"bary" times.o I_6)$ denote the exact restriction operator mapping each parent's 4 vertex stresses onto its 4 Alfeld children (shared corners copy identically; the barycenter receives the average $frac(1,4) sum_(k=0)^3 sigma^((k))$), the parent comparator minimizes the childwise compliance objective
  #eq($ min_(x_"macro") frac(1,2) (E x_"macro" - x_h)^T H_"child" (E x_"macro" - x_h) quad "s.t." quad A_"macro" x_"macro" = d_"macro", $, <eq:macro-qp>)
  whose expanded objective $frac(1,2) x_"macro"^T H_"macro" x_"macro" - b^T x_"macro" + "const"$ has parent Hessian $H_"macro" = E^T H_"child" E$ and normal-equation right-hand side $b := E^T H_"child" x_h$ (linear objective term $-b^T x_"macro"$, assembled equivalently via the exact $H_"child"$-orthogonal projection $overline(x)_h := H_"macro"^(-1) b$, rather than sampling only the four parent corners), and reports $eta_"macro" = norm(sigma_h - E x_"macro"^*)_(C^(-1))$ on the identical $u_h$. On shear-loaded cantilevers and the thin-neck sliver, direct algebraic inspection of orthogonal Neumann corner edges proves infeasibility (corroborated numerically by unit-norm Farkas vectors $norm(A_"macro"^T y)_2 <= 2.53 times 10^(-13)$ with $y^T d_"macro" > 0$).

= Main 3D Results: Head-to-Head Comparison, Adaptivity, and Scaling

All 3D benchmarks were executed on an AMD Ryzen~9 9950X3D (16-core, Linux 6.8, Lean~4.34.1; core/scaling generators on Python~3.12.3, `scikit-fem`~12.0.2; standalone global comparator on Python~3.14.10, NumPy~2.5.4, SciPy~1.18.1) and archived in `code/v4_3d_global_comparison.json` (all 22 cases), `code/v4_3d_verified_results.json`, and `code/v4_3d_scaling_results.json`. All reported runtimes are single-run wall-clock measurements (without multi-run error bars); unsmoothed ($n_"sm" = 0$) local equilibration uses 16 worker processes (`multiprocessing.Pool`), whereas smoothed ($n_"sm" > 0$) local equilibration and SciPy `splu` run single-process.

== Head-to-Head 3D Comparison: Global vs. Local Alfeld vs. Unsplit Macro

@tab:global3d and @fig:global3d present the centerpiece head-to-head comparison across 12 representative unstructured 3D $P_2$ benchmarks (out of 22 archived in `v4_3d_global_comparison.json`) on the exact same frozen snapped $u_h$ and instances (shared primal FEM time reported separately), contrasting the standalone floating-point global numerical comparator, our local Alfeld exact-$QQ$ Lean-certified pipeline, and the tested unsplit macro-tet strongly symmetric space.

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    {
      set text(size: 6.15pt)
      table(
        columns: 12,
        align: (left, right, right, right, right, right, right, right, right, right, right, left),
        fill: (_, y) => if y == 0 { tint } else if y in (3, 7, 10) { rgb("#F8FAFC") } else { none },
        stroke: (x, y) => if y == 0 { (top: 1.1pt + navy, bottom: 0.6pt + navy) } else if y in (2, 6, 9) { (bottom: 0.45pt + rule-gray) } else if y == 13 { (bottom: 1.1pt + navy) } else { none },
        inset: (x: 1.55pt, y: 1.75pt),
        [*3D Benchmark*], [*$m$ (sub)*], [*$T_"FEM"$*], [*$eta_"global"$*], [*$T_"gl,fp"$*], [*FP Res (div/jmp)*], [*$eta_"Alfeld"$*], [*Ratio $eta_"Af"/eta_"gl"$*], [*$T_"Af,fp"$*], [*$T_"proj"+T_"Ln"$*], [*$T_"cert"$*], [*Unsplit Macro ($M = m/4$)*],
        [`fichera_adapt_L0`], [168], [0.02 s], [1.3205], [0.046 s], [1e-13 / 3e-14], [1.3293], [*1.0067x*], [0.40 s], [0.11+0.12], [0.63 s], [$eta=1.5720$ (`1.190x`, 0.03 s)],
        [`fichera_adapt_L5`], [1,048], [0.06 s], [0.5645], [0.581 s], [3e-13 / 3e-14], [0.5738], [*1.0165x*], [2.52 s], [0.72+0.63], [3.88 s], [$eta=0.6074$ (`1.076x`, 0.19 s)],
        [`cubic_navier_192`], [192], [0.02 s], [0.3946], [0.070 s], [5e-14 / 8e-15], [0.3982], [*1.0092x*], [0.55 s], [0.14+0.15], [0.84 s], [$eta=0.4769$ (`1.209x`, 0.04 s)],
        [`cubic_navier_1536`], [1,536], [0.10 s], [0.1186], [2.042 s], [8e-14 / 4e-15], [0.1215], [*1.0249x*], [4.52 s], [1.22+1.06], [6.82 s], [$eta=0.2024$ (*`1.707x`*, 1.76 s)],
        [`cantilever_1296` ($n_"sm"=2$)], [1,296], [0.07 s], [2.7653], [1.419 s], [1e-11 / 8e-13], [2.8027], [*1.0135x*], [3.34 s], [1.09+0.96], [5.41 s], [*INFEAS* (`2.7e-15`, 6 crn)],
        [`thin_neck_sliver`], [768], [0.04 s], [47.871], [1.037 s], [*2e-8 / 7e-10*], [48.301], [*1.0090x*], [1.81 s], [0.53+0.52], [2.87 s], [*INFEAS* (`2.5e-13`, 4 crn)],
        [`negctrl_L1_384`], [384], [0.03 s], [0.6254], [0.207 s], [4e-12 / 3e-13], [0.6712], [1.0732x], [0.99 s], [0.26+0.26], [1.51 s], [$eta=0.6733$ (`1.077x`); Ext `1.307x`],
        [`negctrl_L2_3072`], [3,072], [0.21 s], [0.3877], [*8.339 s*], [2e-11 / 8e-13], [0.4216], [1.0876x], [*8.28 s*], [2.18+1.80], [12.28 s], [$eta=0.4158$ (`1.073x`); Ext `1.783x`],
        [`cant_scale_384` ($n_"sm"=0$)], [384], [0.03 s], [4.0553], [0.118 s], [1e-11 / 1e-12], [5.8267], [1.4368x], [0.50 s], [0.28+0.29], [1.07 s], [*INFEAS* (`4.2e-15`, 4 crn)],
        [`cant_scale_1296` ($n_"sm"=0$)], [1,296], [0.07 s], [2.7653], [0.712 s], [1e-11 / 8e-13], [4.0193], [1.4535x], [0.76 s], [1.05+0.95], [2.77 s], [*INFEAS* (`2.7e-15`, 6 crn)],
        [`cant_scale_3072` ($n_"sm"=0$)], [3,072], [0.22 s], [2.2033], [*4.134 s*], [2e-11 / 8e-13], [3.1726], [1.4399x], [*1.36 s*], [2.52+2.17], [6.09 s], [*INFEAS* (`3.0e-15`, 8 crn)],
        [`pure_neumann_rank0`], [24], [0.01 s], [3.45e-8], [0.010 s], [5e-16 / 2e-16], [3.45e-8], [*1.0000x*], [0.06 s], [0.01+0.04], [0.11 s], [$eta=3.45"e"-8$ (`1.000x`, 0.01 s)],
      )
    },
    caption: [Head-to-head comparison on the *exact frozen snapped $u_h$ and serialized instances* (`code/v4_3d_global_comparison.json`, 12 representative rows out of 22 archived benchmarks). Shared primal FEM solve time $T_"FEM"$ is listed separately; $T_"cert"$ sums local equilibration $T_"Af,fp"$ (single-process for $n_"sm" > 0$, 16 workers for $n_"sm" = 0$; `cubic_navier_1536` uses $n_"sm" = 4$), exact-$QQ$ projection $T_"proj"$, JSON serialization ($<= 0.03$~s here), and compiled Lean check $T_"Ln"$. Global FP residuals report primal feasibility separately from normalized KKT stationarity ($<= 6.2 times 10^(-13)$): physical max element divergence $max_T norm(op("div") hat(sigma)_T + b_T)_2$ (force density) and unit-normal interior traction jump $max norm((hat(sigma)_T + hat(sigma)_(T')) n_f)_2$ (stress units), contrasted with exact `0/1` residuals in Lean-certified Alfeld duals. Nominal 1,296-sub-tet global timings (`1.419`~s vs. `0.712`~s) share identical LU sparsity (`12.47`M nonzeros, 3 prox iters, $eta_"global" = 2.7653$) and reflect single-run wall-clock variability. On infeasible unsplit macro-tet cases, parenthetical values report corroborating Farkas norm $norm(A^T y)_2$ ($y^T d in [0.131, 3.211] > 0$) and the exact count of single-tet boundary shear-symmetry corner conflicts (`crn`).],
  ) <tab:global3d>
]

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig5_3d_global_comparison_and_scaling.svg", width: 99%),
    caption: [(a)~Normalized energy-bracket width $W \/ W_"global"$ ($W = U_"primal" - L_"dual"$) versus wall-clock time (excluding shared primal FEM) across five 3D benchmarks, contrasting floating-point global Alfeld reference (hollow), local Alfeld FP (gray), full exact-$QQ$ + Lean certification (solid), unsplit macro-tets ($times$; infeasible on cantilevers), and extruded plane-stress ($star$). (b)~3D Fichera adaptive convergence (`L0..L5`, $168 -> 1,048$ sub-tets) and cubic Navier convergence ($24 -> 1,536$ sub-tets), showing smoothed local Alfeld certification tracking the floating-point global reference within $1.007$--$1.025 times$ while unsplit macro-tets exhibit an observed three-level slope of `1.24`. (c)~Unsmoothed ($n_"sm" = 0$) 16-worker cantilever scaling ($384 -> 50,400$ sub-tets): at `3,072` sub-tets, 16-worker local equilibration takes `1.36`~s (`6.09`~s full certification excluding primal FEM) vs. `4.134`~s for single-threaded global sparse LU (`48.8`M nonzeros, 3-level slope $approx 1.70$; interpolated crossover $approx 1,360$ sub-tets from the `0.712`~s single-run 1,296 timing), while full exact-$QQ$ certification reaches `50,400` sub-tets (`33.930`~s Lean check, midpoint bound $<= 6.05\%$).],
  ) <fig:global3d>
]

Four scientific conclusions emerge directly from @tab:global3d and @fig:global3d:
1. *Smoothing quality of local Alfeld reconstruction:* With $n_"sm" = 2$ local divergence-free Schwarz smoothing passes reusing the local patch LU factors (single-process), our certified Alfeld dual lies within *0.67%--1.77%* of the floating-point global numerical reference across all six Fichera levels ($1.0067 times -> 1.0165 times$, peak $1.0177 times$ at `L4`), within *1.35%* on `cantilever_1296` ($1.0135 times$, bracket width `3.928` vs. `3.823`), within *0.90%* on the 8:1 pinched `thin_neck_sliver` ($1.0090 times$), and within *2.49%* on `cubic_navier_1536` ($1.0249 times$, $n_"sm" = 4$, taking `4.52`~s local vs. `2.042`~s global). Control meshes sit at $1.0732$--$1.0876 times$ (`negctrl_L1/L2`), while setting $n_"sm" = 0$ on the three large-scale cantilever runs (`cant_scale_*`) trades a nearly constant $1.437$--$1.454 times$ factor in $eta$ for a $approx 3 times$ faster local equilibration phase.
2. *Timing comparison (unsmoothed 16-worker local vs. single-threaded global LU):* Direct global normal-equations factorization is faster on small meshes (`0.046`--`0.581`~s up to `1,048` sub-tets) and on smoothed single-process meshes up to `1,536` sub-tets (`2.042`~s vs. `4.52`~s on `cubic_navier_1536`; near-parity at `8.339`~s vs. `8.28`~s on `negctrl_L2_3072`). However, 3D LU fill-in grows rapidly: across `cant_scale` $384 -> 1,296 -> 3,072$, LU nonzeros grow from `2.30`M to `12.47`M to `48.77`M (`75.24`M nonzeros on `negctrl_L2_3072`), with an observed 3-level runtime slope of `1.70` ($0.118 -> 0.712 -> 4.134$~s; visual guide `1.71` in @fig:global3d\(c)). On the measured `3,072`-sub-tet unsmoothed ($n_"sm" = 0$) cantilever, 16-worker local equilibration takes `1.36`~s (`6.09`~s full local certification excluding the shared primal solve) versus `4.134`~s for single-threaded global sparse LU. Log-log interpolation using the `0.712`~s single-run 1,296-sub-tet timing (`0.76`~s local) places the equilibration crossover near $approx 1,360$ sub-tets, though the nominal `cantilever_1296` single-run global timing (`1.419`~s) reflects wall-clock variability (repeated timings would be required to pin down a precise crossover); local certification then scales smoothly to `50,400` sub-tets.
3. *Why the Alfeld split is essential on the tested space and boundary configurations:* On a single unsplit parent tetrahedron carrying an affine symmetric stress $sigma in cal(P)_1(K; "Sym"_3)$, continuity of $sigma$ to the common edge of two Neumann faces with normals $n_1, n_2$ and prescribed tractions $t_1 = sigma n_1$, $t_2 = sigma n_2$ forces the algebraic symmetry identity $n_1 dot t_2 = n_1^T sigma n_2 = n_2^T sigma n_1 = n_2 dot t_1$. On *every* tested cantilever mesh (`48`--`3,072` sub-tets, $[0,2] times [0,1] times [0,1]$), the loaded end face $x = 2$ ($n_1 = (1,0,0)^T$, $t_1 = (0,-1,0)^T$) meets the traction-free side $y = 0$ ($n_2 = (0,-1,0)^T$, $t_2 = 0$) along `2`--`8` corner edges (e.g., vertex $(2,0,0)$ in macro-tets `9, 70, 231, 540` across $m = 48, 384, 1296, 3072$), violating $n_1 dot t_2 = 0 != 1 = n_2 dot t_1$; identically, on `thin_neck_sliver`, end face $x = 3$ ($t_1 = (1, -frac(1,2), 0)^T$) meets $y = 0$ ($t_2 = 0$) along `4` edges (e.g., macro-tet `142` at $(3,0,0)$), violating $0 != frac(1,2)$. Thus the tested unsplit $cal(P)_1(cal(T)_"macro"; "Sym"_3)$ space is *algebraically infeasible* on all seven shear-loaded benchmarks, corroborated numerically by unit-norm Farkas vectors $norm(A_"macro"^T y)_2 in [2.16 times 10^(-15), 2.53 times 10^(-13)]$ and $y^T d_"macro" in [0.131, 3.211] > 0$. The Alfeld split resolves these contradictions by inserting oblique interior faces so adjacent sub-tets can carry distinct tangential shear components while maintaining exact normal-traction continuity and strong symmetry. Even on the nontrivial feasible tested configurations (no corner shear discontinuity), unsplit macro-tets degrade by $1.073$--$1.707 times$ (matching at $1.000 times$ only on the constant-stress `pure_neumann_rank0` control): on `cubic_navier_1536`, $eta_"macro" = 0.2024$ is *$1.707 times$ worse* than global Alfeld ($2.91 times$ wider bracket) with an observed three-level slope of `1.236` on the interpolated-boundary problem (vs. Alfeld's `1.712`); on Fichera `L0..L5`, unsplit macro is `7.6%`--`19.9%` worse than global Alfeld and strictly worse than local Alfeld at every level. (On `negctrl_L2_3072`, unsplit macro is feasible only because its extruded criss-cross base splits each corner square diagonally, yet still loses `7.3%` to global Alfeld while the extruded plane-stress dual loses `78.3%` / $3.18 times$ bracket width.)
4. *Zero-residual certification vs. floating-point comparator drift:* Even with normalized KKT stationarity $<= 6.2 times 10^(-13)$, the independent global floating-point comparator retains nonzero primal physical residuals up to $"div" = 2.0 times 10^(-8)$ (force density) and unit-normal $"jmp" = 7.3 times 10^(-10)$ (stress units) on the ill-conditioned 8:1 `thin_neck_sliver` (and $approx 10^(-11)$ on cantilevers). Acting on our local Alfeld reconstruction, exact-$QQ$ repair plus compiled Lean replay eliminates all equilibrium, jump, and Neumann residuals to exact `0/1` over $QQ$ at a transparent factor of $approx 2$--$4 times$ over local floating-point equilibration (roughly an order of magnitude over the bare primal FEM solve at 50k scale).

== Adaptive 3D Fichera Convergence and 50,400-Sub-Tet Scaling

@tab:scaling3d completes the unstructured 3D $P_2$ audit across the full 6-level adaptive Fichera sequence, the 50,400-sub-tet cantilever scaling progression, and exactness/boundary-rank controls.

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    {
      set text(size: 6.4pt)
      table(
        columns: 11,
        align: (left, right, right, right, right, right, right, right, right, right, right),
        fill: (_, y) => if y == 0 { tint } else if y in (5, 11) { rgb("#F8FAFC") } else { none },
        stroke: (x, y) => if y == 0 { (top: 1.1pt + navy, bottom: 0.6pt + navy) } else if y in (4, 10) { (bottom: 0.45pt + rule-gray) } else if y == 16 { (bottom: 1.1pt + navy) } else { none },
        inset: (x: 1.65pt, y: 1.7pt),
        [*3D $P_2$ Benchmark*], [*Sub-Tets*], [*$P_2$ DOFs*], [*Bits (N/D)*], [*Primal $eta$*], [*Mid $eta_m$*], [*FEM*], [*Equil*], [*Proj*], [*Check*], [*RSS*],
        [`quad_analytic_exact`], [48], [315], [6 / 3], [*0.00%*], [*0.00%*], [0.00 s], [0.00 s], [0.00 s], [0.052 s], [82 MB],
        [`quad_solved_48`], [48], [315], [41 / 38], [0.41%], [*0.20%*], [0.01 s], [0.12 s], [0.06 s], [0.057 s], [82 MB],
        [`pure_neumann_rank0`], [24], [171], [1 / 1], [0.0002%], [*0.0001%*], [0.01 s], [0.06 s], [0.01 s], [0.039 s], [82 MB],
        [`roller_sym_rank5`], [192], [1,095], [2 / 1], [*0.0000%*], [*0.0000%*], [0.02 s], [0.46 s], [0.10 s], [0.105 s], [86 MB],
        [`fichera_adapt_L0`], [168], [981], [38 / 38], [51.39%], [25.69%], [0.02 s], [0.40 s], [0.11 s], [0.124 s], [86 MB],
        [`fichera_adapt_L1`], [240], [1,323], [39 / 39], [41.94%], [20.97%], [0.02 s], [0.57 s], [0.16 s], [0.166 s], [86 MB],
        [`fichera_adapt_L2`], [320], [1,752], [40 / 41], [34.34%], [17.17%], [0.02 s], [0.73 s], [0.21 s], [0.210 s], [89 MB],
        [`fichera_adapt_L3`], [432], [2,316], [40 / 41], [30.76%], [15.38%], [0.03 s], [1.01 s], [0.29 s], [0.275 s], [86 MB],
        [`fichera_adapt_L4`], [752], [3,930], [41 / 42], [25.39%], [12.69%], [0.04 s], [1.80 s], [0.50 s], [0.463 s], [92 MB],
        [`fichera_adapt_L5`], [*1,048*], [5,484], [*43 / 44*], [21.37%], [*10.69%*], [0.06 s], [2.52 s], [0.72 s], [*0.630 s*], [95 MB],
        [`cant_scale_384`], [384], [2,115], [95 / 91], [45.42%], [22.71%], [0.03 s], [0.50 s], [0.28 s], [0.288 s], [86 MB],
        [`cant_scale_1296`], [1,296], [6,771], [121 / 119], [30.99%], [15.50%], [0.07 s], [0.76 s], [1.05 s], [0.950 s], [101 MB],
        [`cant_scale_3072`], [3,072], [15,651], [114 / 115], [24.37%], [12.19%], [0.22 s], [1.36 s], [2.52 s], [2.174 s], [137 MB],
        [`cant_scale_10368`], [*10,368*], [51,555], [*104 / 100*], [17.97%], [*8.99%*], [0.73 s], [3.82 s], [8.66 s], [*7.181 s*], [257 MB],
        [`cant_scale_50400`], [*50,400*], [*245,889*], [*101 / 98*], [12.10%], [*6.05%*], [6.09 s], [17.45 s], [28.12 s], [*33.930 s*], [843 MB],
      )
    },
    caption: [Exactness/boundary-rank controls, 6-level adaptive 3D Fichera corner (`L0..L5`, Dörfler $theta = 0.45$, $[-1,1]^3 without [0,1]^3$, $lambda = 2, mu = 1$ [$E = 8\/3, nu = 1\/3$], clamped $x, y, z = -1$, $b_z = -2$, top traction $overline(t)_z = -1$ on $z = 1$), and 50,400-sub-tet cantilever scaling progression (`v4_3d_verified_results.json`, `v4_3d_scaling_results.json`, $S_"iv" = 44$, zero equilibrium/jump/BC tolerances). JSON serialization adds `0.0004--0.481`~s (`0.481`~s at 50,400 sub-tets, `86.08`~s end-to-end). Letting $E_"low" := -"uIv.hi" \/ 2^(S_"iv") > 0$ denote the certified strain-energy lower bound under homogeneous Dirichlet BCs, "Primal $eta$" and "Mid $eta_m$" report nearest-rounded two-decimal percentage diagnostics of the certified exact endpoint inequalities $norm(sigma^* - iota sigma_h) \/ norm(sigma^*) <= sqrt(("eIv.hi" \/ 2^(S_"iv")) \/ (2 E_"low"))$ and $norm(sigma^* - sigma_m) \/ norm(sigma^*) <= frac(1,2) sqrt(("eIv.hi" \/ 2^(S_"iv")) \/ (2 E_"low"))$ (where literal two-decimal upper bounds require upward rounding, e.g. `21.3717% <= 21.38%` at `fichera_adapt_L5` and `51.3867% <= 51.39%` at `L0`).],
  ) <tab:scaling3d>
]

On the non-convex 3D Fichera corner ($[-1,1]^3 without [0,1]^3$, isotropic $E = 8\/3$, $nu = 1\/3$ [$lambda = 2$, $mu = 1$], clamped on $x = -1$, $y = -1$, and $z = -1$, body load $b = (0,0,-2)^T$, downward top traction $overline(t) = (0,0,-1)^T$ on $z = 1$, traction-free elsewhere), Dörfler marking ($theta = 0.45$) on elementwise indicators $eta_K^2 = integral_K (sigma_h - hat(sigma))^T S (sigma_h - hat(sigma)) d V$—which are certified local contributions to the global hypercircle gap ($sum_K eta_K^2 = eta^2$), not guaranteed bounds on individual element errors—drives exact-$QQ$ Rivara bisection to cut the certified relative primal error *bound* from approximately `51.39%` (exact endpoint `51.3867%`, outward-rounded upper bound `51.39%`; midpoint $approx 25.69\%$, outward `25.70%`) to approximately `21.37%` (exact endpoint `21.3717%`, literal upward-rounded upper bound `21.38%`; midpoint bound $<= 10.69\%$, outward strain-energy bracket `[3.603900, 3.768509]`) using only `1,048` sub-tets, `43/44`-bit stresses, and `0.630`~s verification. Across the $131.25 times$ refinement of the unstructured jittered cantilever ($384 -> 50,400$ sub-tets, `12,600` macro-tets, `245,889` $P_2$ DOFs, $b_z = -4$, $overline(t)_y = -1$), exact-$QQ$ bit-widths stay bounded in `95`--`121` (num) / `91`--`119` (den) up to BFS depth~72 with projection energy drift $4.67 times 10^(-10)$. On this scaling family, compiled Lean replay exhibits *near-linear* empirical timing at `0.673`--`0.751`~ms/sub-tet (`33.930`~s and `842.6`~MB peak RSS for a 71.8~MB certificate and 25.5~MB instance); total end-to-end wall time at 50,400 sub-tets is `86.08`~s: `6.09`~s primal FEM (7%), `17.45`~s local equilibration (20%), `28.12`~s exact-$QQ$ projection (33%), `0.48`~s JSON I/O (1%), and `33.93`~s Lean verification (39%).

== Exactness, Analytic Fidelity, Boundary-Rank, and Midpoint-Tamper Validation

Four targeted validation audits confirm algebraic tightness and adversarial soundness:
1. *Manufactured quadratic zero-gap exactness:* On the jittered box $[0,2] times [0,1] times [0,1]$ ($lambda = 2, mu = 1$), we manufacture the exact quadratic displacement $u^*(x,y,z) = (x(x+y+z), x(x+y+2z), x(y+3z))$ (clamped $u = 0$ on $x = 0$) together with its exact constant body load $b = -op("div")(C epsilon(u^*)) = (-20, -5, -3)^T$ and affine Neumann tractions $overline(t) = (C epsilon(u^*)) n$ on the remaining faces. On `quad_analytic_exact`, local exact-$QQ$ subtraction yields exact integer `eIv = [0, 0]` (`0.00%` bound); on `quad_solved_48`, local Alfeld reaches approximately `0.41%` primal / `0.20%` midpoint (upward-rounded `0.41%` / `0.21%`) after 2 Schwarz sweeps, while the standalone floating-point global comparator recovers $eta_"global" = 0.0$ to machine precision (virtual-work consistency $2.0 times 10^(-13)$) because the globally affine stress $sigma^* = C epsilon(u^*)$ simultaneously satisfies element equilibrium, zero interior traction jumps, and the manufactured Neumann tractions, placing $sigma_h = sigma^*$ directly in the equilibrated affine constraint set.
2. *Cubic Navier $P_2$-interpolated boundary fidelity:* Auditing `manufactured_cubic_navier_24/192/1536` confirms that the body load $b equiv 0$ matches the harmonic divergence-free cubic Navier PDE identically and that every boundary corner and midpoint matches $u^*(x) = (x^3 - 3 x y^2, y^3 - 3 y z^2, z^3 - 3 z x^2)$ with zero nodal discrepancy. Because `FEMInstance3DP2` encodes boundary traces in piecewise-quadratic $P_2$, the serialized Dirichlet datum is the exact rational nodal $P_2$ interpolant $cal(I)_h u^*$ (whose face-centroid discrepancy relative to the analytic $P_3$ trace decays at $O(h^3)$: $9.26 times 10^(-2) -> 1.16 times 10^(-2) -> 1.45 times 10^(-3)$). Thus Theorem~1 certifies exact zero-residual admissibility and energy enclosures for the continuum elasticity problem whose Dirichlet trace is that serialized $P_2$ datum $cal(I)_h u^*$.
3. *Boundary-rank generality & incompatibility witnesses:* Rank-0 pure-Neumann (`pure_neumann_rank0`, $eta = 3.45 times 10^(-8)$ from $2^(-28)$ displacement snapping, exact `FixIv` endpoints `eIv.hi = 24` and `-uIv.hi = 3298534883274` at $S_"iv" = 44$ certifying $sqrt(24 \/ (2 dot 3298534883274)) <= 1.91 times 10^(-4)\% < 2 times 10^(-4)\%$) and rank-5 two-plane roller symmetry (`roller_sym_rank5`, exact `eIv = [0, 0]`, `0.0000%`) certify with 1--2 bit stresses, while unbalanced rank-5 nonzero-$F_z$ and rank-0 pure-couple loads trigger explicit exact-$QQ$ rigid-body incompatibility witnesses in `unstructured_3d_alfeld_solver.py`.
4. *Live six-node duplicate-midpoint-ID regression test:* Cloning interior midpoint node `29` (exact coords `(1/2, 1, 1)`) of `cantilever_3d_p2_48` into node `105` with *identical coordinates* and rewiring only tet~`0` face~`1` (opposite mate tet~`1` face~`0`, `perm = [0, 2, 1]`) consistently in *both* the certificate and companion instance passes the instance-equality check (`cert.toInstance == inst`), midpoint geometry (`checkTetValidHybrid3D`), corner-triple incidence (`checkValidFaceIncidenceHybrid3D`), and element equilibrium (`checkTetEquilHybrid3D`)—yet `.lake/build/bin/certcheckfem3d_p2 --instance` immediately rejects both the identical-$u_h$ and perturbed-$u_h$ variants with exit code~`1`. Because the compiled CLI emits a single boolean failure message rather than per-predicate diagnostics, exit code~`1` establishes end-to-end rejection while the displayed midpoint-ID mismatch in `checkHalfFaceHybrid3D` (L292--294) provides an explicit sufficient reason for rejection (without claiming it is the sole failing predicate, particularly on the perturbed-$u_h$ variant where energy checks can also fail), complementing the 36/36 automated tamper rejections in Appendix~B.

= Formal Architecture, Reproducibility, and Limitations

*Kernel Architecture, Audit Denominator, & Reproducibility.* Across 10 Lean~4.34.1 modules totaling `13,699` lines (`autoImplicit = false`, zero warnings), `ContinuumFEM` contains *137 public* and *76 private* `theorem`/`lemma` declarations (*213 total*, zero `sorry`, `admit`, `native_decide`, custom `axiom`, `@[extern]`, or `@[implemented_by]`). A dedicated audit script (`scripts/check-axioms.sh`) runs a static source scan over all 10 library modules, `ContinuumFEM.lean`, and all 5 CLI entrypoints, and audits *96 selected core public declarations* via `#print axioms` to confirm dependence solely on `{Classical.choice, Quot.sound, propext}`: `PragerSynge.lean` (14/27), `HilbertLaxMilgram.lean` (5/5), `MeshEquilibrium.lean` (14/19), `Tet3D.lean` (15/20), `Tet3DP2.lean` (6/9), `RatVerifier.lean` (7/7), `IntervalVerifier.lean` (12/19), `HybridVerifier3D.lean` (4/5), `ContinuumLimitAnalysis.lean` (13/16), and `LimitVerifier.lean` (6/10). All committed certificates and tamper suites replay via `lake build ContinuumFEM certcheckfem certcheckfem_fast certcheckfem3d certcheckfem3d_p2 certchecklimit`, `scripts/check-axioms.sh`, and `scripts/verify-certs-fem.sh`. Large scaling/adaptive JSONs (up to 71.8~MB) regenerate via `code/generate_v4_3d_benchmarks.py core|scaling`, while all 22 global vs. local Alfeld vs. unsplit-macro comparisons, the cubic Navier audit, and the live duplicate-midpoint-ID regression test reproduce directly via `code/benchmark_3d_global_equil.py`. All code, Lean proofs, and archived logs are publicly available at `https://github.com/unbalancedparentheses/research-structural-engineering` (commit `4c4cb68`, with Lean/artifact digests identical to `0a0bf179b7dd`, and companion Zenodo release archive); primary artifact SHA-256 prefixes (full digests in `cmame/README.md`) are: `HybridVerifier3D.lean` (`72239056e530`), `Tet3DP2.lean` (`9eed24776f06`), `HilbertLaxMilgram.lean` (`57b0e26b0f04`), `check-axioms.sh` (`9bdea792c3af`), `verify-certs-fem.sh` (`83dd7d1a2620`), `unstructured_3d_alfeld_solver.py` (`2056ec2282a5`), `benchmark_3d_global_equil.py` (`2f1e8a6862df`), `v4_3d_global_comparison.json` (`a279b6e9c06b`), `v4_3d_verified_results.json` (`348bec67392e`), and `v4_3d_scaling_results.json` (`a1ad4e896898`).

*Remaining Limitations.* Four gaps remain for future work: (i)~formalizing non-overlapping polyhedral geometric realization, the inhomogeneous Dirichlet lift @eq:dirichlet-lift, and the distributional $H("div")$ Green-identity bridge in Mathlib to close the external Sobolev interface; (ii)~extending our independent 3D comparator to higher-order ($p >= 2$) equilibrated-flux reconstructions @ern2020 @ern2026 and compiled C++/FEniCSx parallel implementations beyond `50,400` sub-tets on overkill references; (iii)~connecting our proved perturbed-equilibrium bound (`hilbert_elasticity_perturbed_residual_prager_synge`) to a computable nonzero-tolerance checker where exact-$QQ$ repair is unnecessary; and (iv)~adding formally verified kinematic upper bounds ($lambda_"kin"$) for two-sided continuum plastic limit brackets.

#counter(heading).update(0)
#set heading(numbering: (..nums) => {
  let n = nums.pos()
  if n.len() == 1 { "Appendix " + numbering("A", n.at(0)) + ":" } else { numbering("A.1", ..n) }
})

= 2D $P_2$ and 3D $P_1$ Baseline Elasticity Controls

To cross-check the algebraic kernel across dimensions and stress constructions, @tab:baseline, @fig:meshes, and @fig:convergence summarize three simpler specializations on classic 2D/3D benchmarks (`code/verified_results.json`, `code/industrial_verified_results.json`): (i)~exact-$QQ$ 2D $P_2$ triangles (`RatVerifier.lean`) recovering `0.00%` on the distorted Irons patch test @irons1972 and pure bending, tightening Cook's membrane @cook1974 to an `8.25%` midpoint bound, and certifying the $270 degree$ L-bracket, notched plate, and strip footing in `36.6--67.3`~ms; (ii)~dyadic Fraeijs de Veubeke--Sander (FVS) $C^1$ cubic Airy 2D $P_2$ (`IntervalVerifier.lean`, $S_"iv" = 32$, denominator LCM~$= 4$, `36--38` bit ints) scaling to *16,384 triangles* (`66,178` $P_2$ DOFs, cantilever midpoint bound *0.42%* in `52.25`~s, L-bracket `12,288` tris *2.90%* in `35.16`~s); and (iii)~extruded 3D $P_1$ (`IntervalVerifier.lean`, $S_"iv" = 28$) up to `6,144` tets (`187.49`~s, $approx 30.5$~ms/tet—~$45 times$ slower per element than our strict-evaluated 3D $P_2$ hybrid verifier).

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    {
      set text(size: 6.6pt)
      table(
        columns: 10,
        align: (left, left, right, right, right, right, right, right, right, right),
        fill: (_, y) => if y == 0 { tint } else if y in (5, 9) { rgb("#F8FAFC") } else { none },
        stroke: (x, y) => if y == 0 { (top: 1.1pt + navy, bottom: 0.6pt + navy) } else if y in (4, 8) { (bottom: 0.45pt + rule-gray) } else if y == 12 { (bottom: 1.1pt + navy) } else { none },
        inset: (x: 1.85pt, y: 1.65pt),
        [*Baseline Benchmark*], [*Formulation*], [*Elements*], [*Bits/Den*], [*$E_"low"$*], [*$E_"high"$*], [*Primal $eta$*], [*Mid $eta_m$*], [*Gen Time*], [*Check Time*],
        [`patch_tension_exact`], [2D $P_2$ exact-$QQ$], [8 tris], [1d den], [0.400000], [0.400000], [*0.00%*], [*0.00%*], [3.7 ms], [36.6 ms],
        [`cooks_membrane_refined`], [2D $P_2$ exact-$QQ$], [64 tris], [43d den], [11.951198], [12.276857], [16.51%], [*8.25%*], [71.3 ms], [67.3 ms],
        [`l_shaped_bracket`], [2D $P_2$ exact-$QQ$], [48 tris], [10d den], [2.348336], [2.530727], [27.87%], [13.93%], [35.9 ms], [53.0 ms],
        [`strip_footing_continuum`], [2D $P_2$ exact-$QQ$], [48 tris], [10d den], [0.246532], [0.249551], [11.07%], [*5.53%*], [36.1 ms], [52.7 ms],
        [`cantilever_skfem_1024`], [2D $P_2$ FVS ($S_"iv"=32$)], [1,024 tris], [37 bits], [0.534153], [0.534429], [2.27%], [*1.13%*], [0.048 s], [3.26 s],
        [`cantilever_skfem_4096`], [2D $P_2$ FVS ($S_"iv"=32$)], [4,096 tris], [38 bits], [0.534222], [0.534325], [1.37%], [*0.68%*], [0.211 s], [13.09 s],
        [`cantilever_skfem_16384`], [2D $P_2$ FVS ($S_"iv"=32$)], [*16,384 tris*], [*38 bits*], [0.534236], [0.534288], [0.83%], [*0.42%*], [1.328 s], [*52.25 s*],
        [`l_bracket_skfem_12288`], [2D $P_2$ FVS ($S_"iv"=32$)], [*12,288 tris*], [*38 bits*], [0.024207], [0.024295], [5.79%], [*2.90%*], [0.774 s], [*35.16 s*],
        [`patch3d_triaxial_exact`], [3D $P_1$ ($S_"iv"=28$)], [24 tets], [32 bits], [0.085999], [0.086001], [*0.07%*], [*0.04%*], [0.005 s], [0.57 s],
        [`gravity_column_3d_192`], [3D $P_1$ ($b_z=-4$)], [192 tets], [32 bits], [0.020814], [0.021334], [15.78%], [*7.89%*], [0.008 s], [5.40 s],
        [`cantilever_3d_6144`], [3D $P_1$ extruded], [*6,144 tets*], [*33 bits*], [0.128263], [0.133632], [20.31%], [*10.16%*], [0.147 s], [*187.49 s*],
        [`l_bracket_3d_2304`], [3D $P_1$ extruded], [*2,304 tets*], [*32 bits*], [0.021278], [0.024714], [40.10%], [*20.05%*], [0.046 s], [*66.00 s*],
      )
    },
    caption: [Representative 2D $P_2$ (exact-$QQ$ and FVS Airy @fraeijs1965 @sander1964) and 3D $P_1$ baseline controls. `Gen Time` sums untrusted primal solve and equilibration; `Check Time` is compiled Lean replay alone. Direct-gap relative bound diagnostics `sqrt((eIv.hi / 2^S_iv) / (2 E_low))` tighten `0.99% -> 0.83%` at 16,384 tris.],
  ) <tab:baseline>
]

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig2_continuum_meshes_and_stresses.svg", width: 70%),
    caption: [Certified 2D exact-$QQ$ Fraeijs de Veubeke criss-cross $P_2$ baselines colored by the computed midpoint von Mises stress field $sigma_"vM" (sigma_m)$ (whose underlying stress $sigma_m$ carries a global compliance-norm error guarantee, not a pointwise von Mises enclosure) with verified strain-energy brackets $[E_"low", E_"high"]$: (a)~Cook's membrane (64 tris), (b)~$270 degree$ L-bracket ($r^(-0.4555)$ Williams singularity), (c)~4:1 Timoshenko cantilever (32 tris), (d)~notched tension plate (60 tris).],
  ) <fig:meshes>
]

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig3_mesh_convergence_guaranteed_brackets.svg", width: 88%),
    caption: [2D FVS Airy and 3D $P_1$ baseline scaling from `scikit-fem`~12.0.2 (`divTol = jmpTol = 0`): (a)~2D error-bound decay up to 16,384 tris (midpoint bound `0.42%`) and 12,288 tris (`2.90%`); (b)~3D $P_1$ bracket tightening up to 6,144 tets; (c)~near-linear empirical verification runtime on the tested baseline families ($approx 3.0$~ms/tri in 2D, 36--38 bit ints; $approx 29$~ms/tet in 3D $P_1$, 32--33 bit ints).],
  ) <fig:convergence>
]

= Extruded 3D Plane-Stress Control and Tamper Audit

*Shared-Instance Extruded Negative Control (`negctrl_L1`, `negctrl_L2`).* Replaying an extruded 2D plane-stress FVS dual ($hat(sigma)_(z z) = hat(sigma)_(y z) = hat(sigma)_(x z) = 0$) and our 3D Alfeld dual against the *exact same* on-disk instance file (`inst_sha256`, byte-identical primal $u_h$) on the clamped 3D plate $[0,1] times [0,1] times [0,2]$ ($nu = 0.4$, clamped $x = 0$, shear $overline(t)_y = -1$ at $x = 1$) isolates the value of genuinely 3D stress spaces. At `384` sub-tets ($E_"low" = 2.302911$), extruded plane-stress stalls at $E_"high" = 2.636938$ (`38.08%` bound, width `0.3340`) vs. 3D Alfeld $E_"high" = 2.528146$ (`31.27%` bound, width `0.2252`, `1.48x` narrower). At `3,072` sub-tets ($E_"low" = 2.358127$), extruded plane-stress stalls at $E_"high" = 2.596927$ (`31.82%` bound, width `0.2388`) while 3D Alfeld tightens to $E_"high" = 2.447013$ (`19.41%` bound, midpoint bound `9.71%`, width `0.0889`)—a *$2.69 times$ bracket-width reduction* (floating-point global Alfeld numerical reference: `0.0751`, `17.85%`, @tab:global3d).

*Adversarial Tamper-Rejection Suite.* `scripts/verify-certs-fem.sh` replays all 36 committed certificates across all five compiled verifiers (including exact SHA-256 and byte-for-byte stdout regression on the limit suite), verifies *36/36* targeted tamper attacks exit with code~1 (17 baseline 2D/3D-$P_1$ tampers in @fig:audit, 10 3D-$P_2$ Alfeld and `--instance` tampers, and 9 limit-analysis tampers covering broken divergence, traction jumps, bad Neumann/roller BCs, non-PSD compliance pivots, forged bounds, warped $P_2$ midpoints, hidden interior edges/faces, non-manifold multiplicity-3 faces, even face permutations, mismatched instances, opposite-sheet negative yield RHS, and unphysical cone parameters), verifies *2/2* opposite-sheet compression positive controls exit with code~0, and is complemented by the live six-node duplicate-midpoint-ID tamper rejection in `code/benchmark_3d_global_equil.py`.

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig4_certcheckfem_runtime_and_tamper_audit.svg", width: 82%),
    caption: [(a)~Primal direct-gap and midpoint ($eta_m$) relative error bounds across exact-$QQ$ 2D, 16,384-triangle 2D FVS, and 3D $P_1$ baselines. (b)~Compiled Lean verification latency (log scale). (c)~Adversarial tamper-rejection matrix for the baseline verifiers (extended to 36/36 rejections in `scripts/verify-certs-fem.sh` plus the duplicate-midpoint-ID regression test in `code/benchmark_3d_global_equil.py`).],
  ) <fig:audit>
]

= Conditional Extension to Mesh Static Limit Analysis

Because strong $H("div")$ equilibrium (`MeshEquilibrated`, `Mesh3DEquilibrated`) is factored cleanly away from elastic compliance, the identical divergence and interelement traction-cancellation theorems directly certify statically admissible piecewise-affine stresses for plastic limit analysis and foundation bearing capacity @christiansen1996 @lyamin2002 @salgado2004 (`ContinuumLimitAnalysis.lean`, `LimitVerifier.lean`). Under dead plus proportional live loads ($b(lambda) = b_0 + lambda b_1$, $overline(t)(lambda) = overline(t)_0 + lambda overline(t)_1$) with homogeneous Dirichlet supports ($v = 0$ on $Gamma_D$), we define the extended-real mesh static supremum $lambda_"stat" in "EReal"$ and prove:

#theorem(title: [Conditional Mesh Static Lower-Bound Theorem], breakable: true)[
  1. *Weak duality & square-root-free yield convexity:* Any statically admissible $(lambda, sigma)$ certifies $(lambda : "EReal") <= lambda_"stat"$; for any kinematic velocity $v$ with $L_1(v) > 0$ and dissipation bound $D_v >= sup_(tau in K) chevron.l tau, v chevron.r$, $lambda <= (D_v - L_0(v)) \/ L_1(v)$. Algebraic discriminant Cauchy--Schwarz (zero `Real.sqrt`) proves convexity over $RR$ of 2D plane-strain von Mises/Tresca, 2D Mohr--Coulomb ($0 <= 2 c cos phi - (sigma_(x x) + sigma_(y y)) sin phi$ and quadratic cone), 3D von Mises ($6 J_2 <= 2 Y^2$), and 3D Drucker--Prager ($0 <= kappa - alpha I_1$ and $6 J_2 <= 6 (kappa - alpha I_1)^2$), so vertex yield checks certify *pointwise* yield admissibility on every simplex.
  2. *Instance-bound acceptance & scope:* Accepting `(inst, cert)` certifies propositional instance equality, $m > 0$, physical cone parameters ($0 <= sin phi < 1$, $alpha >= 0$), nonzero live load, codimension-1 incidence, exact-$QQ$ equilibrium, and vertex yield (with non-negative cone-RHS guards blocking opposite-sheet acceptance), establishing a *mesh static lower bound* $lambda <= lambda_"stat"$. Lifting $lambda$ to continuum collapse is *conditional* on external geometric realization and the classical static limit theorem under *associated normality*: yield-set monotonicity (`nonassociated_comparison_bound`) does *not* certify safety for non-associated ($psi < phi$) materials @drescher1993, nor are bounded-box lower bounds certified lower bounds on semi-infinite half-spaces.
]

Solving SOCPs in `Clarabel`~0.11.1 (`rho = 0.9995` in 2D, `0.999` in 3D) and post-projecting to exact zero residual via 2D Clough--Tocher ($27 times 27$, LCM~$= 3$) or our 3D Alfeld projector (LCM~$= 8$) certifies five 2D/3D footing benchmarks and a unit-cube control in @tab:limit (`code/v41_limit_verified_results.json`, all `blend_theta = 1`, outward-floored `Int.ediv` 6-decimal outputs).

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    {
      set text(size: 6.45pt)
      set par(justify: false)
      table(
        columns: 9,
        align: (left, left, right, right, right, right, right, right, left),
        fill: (_, y) => if y == 0 { tint } else { none },
        stroke: (x, y) => if y == 0 { (top: 1.1pt + navy, bottom: 0.6pt + navy) } else if y == 6 { (bottom: 1.1pt + navy) } else { none },
        inset: (x: 1.85pt, y: 1.75pt),
        [*Limit Benchmark*], [*Yield / Domain*], [*Elems*], [*Bits*], [*$lambda_"LB"$ (6-dec. floor)*], [*SOCP*], [*Proj*], [*Check*], [*Scope Note*],
        [`unit_cube_3d_vm`], [3D vM, $[0,1]^3$], [6 tets], [1/1], [*1.000000* (`1/1`)], [0.00 s], [0.00 s], [0.054 s], [Static LB (no UB)],
        [`strip_2d_vm_box`], [2D vM, $[0,5] times [-5,0]$], [846 tris], [44/44], [*5.084157*], [0.39 s], [0.26 s], [0.170 s], [98.9% Prandtl 5.142 (box)],
        [`strip_2d_mc_box`], [2D MC, $sin phi = 5\/13$], [846 tris], [46/44], [*16.939779*], [0.26 s], [0.25 s], [0.147 s], [96.3% Prandtl 17.593 (box)],
        [`strip_2d_mc_grav`], [2D MC + $gamma = 1$], [846 tris], [47/44], [*17.510131*], [0.24 s], [0.24 s], [0.150 s], [Gravity dead load],
        [`square_3d_vm_768`], [3D vM, $[0,4]^2 times [-4,0]$], [*768 tets*], [54/56], [*4.027329*], [1.41 s], [0.99 s], [0.382 s], [Smooth uniform pressure],
        [`square_3d_dp_768`], [3D DP, $alpha = 1\/8$], [*768 tets*], [55/55], [*9.278875* (`74231/8000`)], [1.80 s], [0.98 s], [0.379 s], [Assoc. DP box LB],
      )
    },
    caption: [Conditional exact-$QQ$ 2D & 3D mesh static limit benchmarks (`certchecklimit --instance`, static lower bounds only) separating `Clarabel` SOCP solve, exact-$QQ$ projection, and compiled Lean check. Displayed $lambda_"LB"$ values are downward-rounded 6-decimal lower bounds (`Int.ediv`) of the exact certified rationals (shown in parentheses where compact). Finite-box lower bounds are distinguished explicitly from semi-infinite Prandtl @prandtl1920 half-space values ($2 + pi approx 5.141593$, $N_c approx 17.593274$); on DP, $alpha = 1\/8$ approximates inscribed MC slope $0.125157$ at $sin phi = 5\/13$ (hydrostatic apex $8\/3$ vs. $12\/5$).],
  ) <tab:limit>
]

#show bibliography: set text(size: 6.75pt)
#show bibliography: set par(leading: 0.34em)
#bibliography("refs.bib", title: "References", style: "ieee")
