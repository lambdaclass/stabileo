#import "../../_template/article.typ": *

#show: article.with(
  title: [Sharp Bounds on Seismic Separation under a Common Response-Spectrum Constraint],
  short-title: [Sharp Bounds on Seismic Separation],
  authors: [Federico Carrone#super[1,2,\*], Bautista Chesta#super[1,2], and Diego Kingston#super[1,2]],
  affiliations: (
    [#super[1]Facultad de Ingeniería, Universidad de Buenos Aires, Av. Paseo Colón 850, C1063ACV Buenos Aires, Argentina],
    [#super[2]Stabileo, Buenos Aires, Argentina · #super[\*]Corresponding author: `mail@fcarrone.com`],
  ),
  venue: [Manuscript prepared for submission to the *SIAM Journal on Applied Mathematics*],
  abstract: [
    Motivated by seismic building-separation standards (ASCE/SEI 7-22 §12.12.2 and EN 1998-1:2004 §4.4.2.7), we maximize the relative displacement $|x_(omega_1)(0) - x_(omega_2)(0)|$ of two linear single-degree-of-freedom oscillators driven by a common ground acceleration obeying $|x_omega(t)| <= D(omega)$ on $J times I$. At finite damping $zeta in (0, 1)$, Hahn--Banach and Riesz representation yield an exact weighted minimum-measure dual, an $L^1$-residual dual under peak-acceleration caps, and a strictly proper midpoint transfer-function $L^1$ bound. In the slow-envelope limit $zeta arrow.b 0$ at dimensionless detuning $delta = abs(omega_2 - omega_1)/(2 zeta overline(omega))$, the two-oscillator extremum $M_2(delta; d_+, d_-)$ admits an exact two-regime closed form with AM--GM square-root-of-sum-of-squares (SRSS) crossing $delta_2^"SRSS" = (d_+^2 + d_-^2)/(2 d_+ d_-)$, while equal-radius $M_2(delta) = 2 delta / sqrt(1 + delta^2)$ equals $sqrt(2)$ times the limiting spectral-difference rule and its maximizing tone violates the midpoint constraint by $sqrt(1 + delta^2)$. Imposing the midpoint constraint yields $B_3(delta) = L(delta)(1 + delta / sinh(pi/(2 delta)))$ over the midpoint tone $L(delta) = 2 delta / (1 + delta^2)$ and strict separation $M_3(delta) < M_2(delta)$ for every $delta > 0$. An explicit $C^1$ unimodal bump proves strict full-continuum improvement $M_(infinity)(delta) > L(delta)$ and the exponential contact law $M_(infinity)(delta) - L(delta) = Theta(delta^2 e^(-pi/(2 delta)))$ as $delta arrow.b 0^+$. Physically, third-harmonic peak clipping on $J = [0.9, 1.1]$ beats $B_3(1/4) >= M_(infinity)(1/4)$, whereas half-line coverage $J = [omega_"min", infinity)$ with $D(omega) >= d/(1 + omega^2)$ eliminates higher odd harmonics via two-scale convergence and recovers $M_(infinity)(delta)$. Interval certificates pin $delta_infinity^"SRSS" in (1.20, 1.24)$, alongside Lean 4 proofs and a 149-record strong-motion benchmark.
  ],
  keywords: [seismic pounding, building separation, response spectrum constraint, SRSS combination, critical excitation, Radon measure duality, two-scale convergence, interval arithmetic, Lean 4],
  msc: [49K27, 49N15, 34C15, 70J99, 65G40, 86A15],
)

// =============================================================================
// Section 1: Introduction
// =============================================================================
= 1. Introduction

Structural pounding between insufficiently separated adjacent buildings has caused severe structural and nonstructural damage in major earthquakes, including the 1985 Mexico City and 1989 Loma Prieta events @Anagnostopoulos1988 @MaisonKasai1992 @KasaiMaison1997. Modern seismic standards prescribe minimum seismic-joint separations $G_"code"$ from the individual design displacements $D_1, D_2$ of adjacent structures. Specifically, ASCE/SEI 7-22 §12.12.2 @ASCE7_22 combines Design Earthquake Displacements at adjacent edges on the same property (with distinct property-line requirements) via the square-root-of-sum-of-squares (SRSS) formula
#num-eq("1.1")[$
  G_"SRSS" = sqrt(D_1^2 + D_2^2),
$]
while Eurocode 8 (EN 1998-1:2004 §4.4.2.7) @EN1998_1_2004 uses the same SRSS combination of design displacements at corresponding levels for buildings on the same property and allows reducing the required gap to
#num-eq("1.2")[$
  G_"EC8,0.7" = 0.7 sqrt(D_1^2 + D_2^2)
$]
whenever the floor elevations of the two adjacent buildings coincide.

In random vibration theory, the double difference combination (DDC) or spectral difference method of Jeng, Kasai, and Maison @JengKasaiMaison1992—adapting the complete quadratic combination (CQC) modal correlation coefficient $rho_(12)$ of Der Kiureghian and Wilson @DerKiureghian1980 @DerKiureghian1981 @WilsonDerKiureghianBayo1981 under stationary broadband excitation and equal peak factors—replaces (1.1) with
#num-eq("1.3")[$
  G_"DDC" = sqrt(D_1^2 + D_2^2 - 2 rho_(12) D_1 D_2) <= G_"SRSS",
$]
and subsequent studies examined pounding separation under stochastic, probabilistic, inelastic, asymmetric, and soil--structure-interaction models @FiliatraultCervantes1995 @KasaiJagiasiJeng1996 @Penzien1997 @HaoShen2001 @LinWeng2001 @Jankowski2006 @ChouwHao2008 @LopezGarciaSoong2009 @TubaldiBarbatoGhazizadeh2012 @KhatamiNaderpour2021. In particular, Filiatrault and Cervantes @FiliatraultCervantes1995 found that the Canadian static separation rule then in force substantially overestimated dynamic separation demands, and Lopez-Garcia and Soong @LopezGarciaSoong2009 demonstrated for $5\%$-damped systems that the accuracy and conservatism of DDC depend sensitively on structural periods and ground-motion characteristics. Meanwhile, the critical-excitation literature pioneered by Drenick @Drenick1970, Shinozuka @Shinozuka1970, Abbas and Manohar @AbbasManohar2002, and Takewaki @Takewaki2007 analyzed worst-case seismic responses under energy ($L^2$), Fourier-envelope, or peak-acceleration constraints.

Neither ASCE 7-22 §12.12.2 nor EN 1998-1:2004 §4.4.2.7 posits an all-oscillator upper-envelope constraint, yet a natural deterministic question sits at the foundation of response-spectrum combination theory: *What is the exact maximum relative displacement $|x_(omega_1)(0) - x_(omega_2)(0)|$ achievable by a single common ground acceleration $a(t)$ whose elastic response spectrum obeys the entire design envelope $|x_omega(t)| <= D(omega)$ across all oscillators $omega in J$?* Unlike unconstrained absolute-sum bounds $G <= D_1 + D_2$ (which ignore that the two structures share one input) or two-oscillator critical excitations (which can concentrate energy at an intermediate frequency and violate the design spectrum there), enforcing the *full response spectrum* simultaneously couples every frequency $omega in J$ to the same forcing history.

== 1.1 Main Mathematical and Engineering Findings

This paper resolves the sharp common-spectrum separation problem analytically, computationally, and empirically across six linked theorems:

+ *Exact finite-damping duality and midpoint transfer bound (Theorem 1, Section 2).* On a compact frequency domain $J$ containing ${omega_1, omega_2}$ and finite observation interval $I = [-T, 0]$, the supremum peak separation equals the exact minimum $D$-weighted total variation of a signed Radon measure $mu in cal(M)(J times I)$ solving the adjoint equation $A^* mu = ell$. Adding a peak-acceleration cap $|a(t)| <= R$ adds an $L^1(I)$ residual penalty $R norm(ell - A^* mu)_(L^1(I))$. Moreover, eliminating $a(t)$ through any intermediate oscillator $omega_m in J$ yields the strictly proper transfer function $H_(12|m)(z) = P_m(z)(P_2(z) - P_1(z)) / (P_1(z) P_2(z))$ and explicit bound $G <= D(omega_m) norm(cal(L)^(-1) H_(12|m))_(L^1(0, infinity))$.

+ *Sharp two-oscillator slow-envelope extremum, unequal-ordinate geometry, and DDC identity (Theorem 2, Section 3).* In the lightly damped narrowband scaling $omega = overline(omega)(1 + zeta eta)$ with dimensionless detuning $delta = abs(omega_2 - omega_1) / (2 zeta overline(omega))$, the two-oscillator supremum $M_2(delta; d_+, d_-)$ over unequal spectral radii $d_+, d_- > 0$ admits an exact two-regime closed form: a linear cap-active regime $2 delta min(d_+, d_-)$ for $4 delta^2 min(d_+, d_-)^2 <= |d_+^2 - d_-^2|$ and an interior radical regime where the discriminant collapses identically to a perfect square at SRSS, yielding the exact AM--GM crossing threshold $delta_2^"SRSS"(d_+, d_-) = (d_+^2 + d_-^2)/(2 d_+ d_-) >= 1$. At equal radii ($d_+ = d_- = 1$), $M_2(delta) = 2 delta / sqrt(1 + delta^2) = sqrt(2) G_("DDC")(delta)$ is uniquely attained (up to phase) by the steady midpoint tone $f equiv sqrt(1 + delta^2)$, which violates $|Z_0| <= 1$ by $sqrt(1 + delta^2)$.

+ *Midpoint constraint, closed-form $B_3(delta)$, and compactness strictness (Theorem 3, Section 4.1).* Adding just the single midpoint oscillator $eta = 0$ expresses the terminal separation as the exact convolution $W(0) = -2 i delta integral_0^infinity e^(-tau) cos(delta tau) Z_0(-tau) d tau$, yielding the sharp half-wave upper bound $B_3(delta) = L(delta)(1 + delta / sinh(pi / (2 delta)))$ over the unit midpoint tone $L(delta) = 2 delta / (1 + delta^2)$. Because $B_3(1) approx 1.4345 > sqrt(2)$, $B_3$ alone cannot separate $M_3(1)$ from $M_2(1) = sqrt(2)$; an Arzelà--Ascoli and weak-$*$ compactness argument establishes $M_3(delta) < M_2(delta)$ strictly for *every* $delta > 0$.

+ *All-orders exponential contact $Theta(delta^2 e^(-pi/(2 delta)))$ (Theorem 4, Section 4.2).* Perturbing the midpoint response $p = Z_0 = 1 - (1/16) h$ by a $C^1$ unimodal polynomial bump $phi(s) = 16 s^2 (1 - s)^2$ supported on the first negative half-wave of $cos(delta tau)$ preserves $|Z_eta(t)| <= 1$ uniformly over *all* $(eta, t) in bb(R) times (-infinity, 0]$ and proves strict improvement $M_(infinity)(delta) > L(delta)$ for every $delta > 0$, together with the matching two-sided law
  #num-eq("1.4")[$
    frac(1, 180) delta^2 e^(-pi / (2 delta)) <= M_(infinity)(delta) - frac(2 delta, 1 + delta^2) <= frac(2 delta^2, (1 + delta^2) sinh(pi / (2 delta))) <= 4 delta^2 e^(-pi / (2 delta)) quad (0 < delta <= 1).
  $]
  Thus, as $delta arrow.b 0^+$, the full-continuum optimum agrees with the single midpoint tone to *all polynomial orders*, whereas $M_2(delta) - L(delta) ~ delta^3$.

+ *Physical realization: fixed-band counterexample and global harmonic convergence (Theorem 5, Section 5).* Remarkably, smoothness of $D$ on a fixed bounded band $J = [0.9, 1.1]$ containing $omega_0 = 1$ does *not* imply convergence of the physical problem to $M_(infinity)(delta)$: an off-band third harmonic driving $x_1(t) = A cos t - b cos 3t$ ($A = 1.01, b = 0.02$) clips the limiting band supremum on $J$ to $A - b = 0.99 < 1$ (keeping finite-damping peaks strictly below $1$ on $J$ for small $zeta$) while canceling from $x_(omega_+) - x_(omega_-)$ to leading order, strictly beating $B_3(1/4) >= M_(infinity)(1/4)$ as $zeta arrow.b 0$ (Theorem 5A). Extending spectral coverage to $J = [omega_"min", infinity)$ with $D(omega) >= d / (1 + omega^2)$ eliminates every odd harmonic $n in {3, 5, 7, dots}$ in the weak two-scale limit and restores exact convergence $G_"phys" -> M_(infinity)(delta)$ (Theorem 5B).

+ *SRSS crossing, zero-tolerance interval certificates, Lean 4 formalization, and 149-record strong-motion benchmark (Theorem 6 and Sections 6--7).* Exact dilation monotonicity, $2$-Lipschitz continuity, and an elementary witness $f(t) = (3/2) cos(2t + alpha)$ at $delta = 2$ (attaining $6/sqrt(17) > sqrt(2)$) prove analytically that the first full-spectrum SRSS crossing satisfies $1 < delta_infinity^"SRSS" < 2$. Four standalone zero-tolerance directed-rounding interval certificate packages (`mpmath.iv`, `dps = 30`, safe under `python3 -O`) tighten this to $delta_infinity^"SRSS" in (1.20, 1.24)$, prove $M_(infinity)(1) < 129/100 < 13/10 < M_3(1)$, and certify periodic steady-state $5\%$-damped multi-harmonic witnesses across $T in (0, infinity)$ achieving lower bounds $> 1.30times$ unreduced SRSS ($> 1.87times$ Eurocode 8 $0.7$-SRSS, $> 97.6\%$ of $D_1 + D_2$) at $(1.2, 0.6)" s"$ under both the four-branch EN 1998-1:2004 §3.2.2.2 Type-1 Soil C constant-displacement continuation and the two-period ASCE/SEI 7-22 §11.4.5.2 spectrum (and $> 1.27times$ SRSS at $(1.0, 0.5)" s"$ under EC8). Core slow-envelope and algebraic bounds are formally verified with zero `sorry` in Lean 4 (`SeismicJointSeparation/`), and a benchmark across 149 real strong-motion records from 21 historical earthquakes (45 period pairs) documents the detuning dependence in recorded seismicity.

// =============================================================================
// Section 2: Finite-Damping Formulation and Radon-Measure Duality
// =============================================================================
= 2. Finite-Damping Formulation and Exact Radon-Measure Duality

Fix a damping ratio $zeta in (0, 1)$, a finite observation interval $I = [-T, 0]$ ($T > 0$), a compact frequency set $J subset (0, infinity)$ containing two distinct building circular frequencies $omega_1, omega_2 in J$, and a positive continuous design displacement spectrum $D in C(J)$ ($inf_(omega in J) D(omega) > 0$). Given a real-valued continuous ground acceleration $a in C(I)$, the displacement $x_omega = x_omega[a]$ of a unit-mass linear single-degree-of-freedom (SDOF) oscillator with natural frequency $omega$ starting from rest at $t = -T$ solves
#num-eq("2.1")[$
  dot.double(x)_omega(t) + 2 zeta omega dot(x)_omega(t) + omega^2 x_omega(t) = -a(t), quad x_omega(-T) = dot(x)_omega(-T) = 0,
$]
whose exact Duhamel representation is $(A a)(omega, t) := x_omega[a](t) = -integral_(-T)^0 tilde(h)_omega(t - s) a(s) d s$, where we extend the impulse response by zero for negative arguments,
#num-eq("2.2")[$
  tilde(h)_omega(r) := bold(1)_({r >= 0}) frac(1, omega_d) e^(-zeta omega r) sin(omega_d r), quad omega_d := omega sqrt(1 - zeta^2).
$]
Because $tilde(h)_omega(0) = 0$, the map $(omega, t, s) |-> tilde(h)_omega(t - s)$ is jointly continuous on the compact product $J times I times I$ (including along $t = s$). Defining the terminal separation functional $ell(a) := x_(omega_1)[a](0) - x_(omega_2)[a](0)$, the finite-damping rest-start common-spectrum separation values without and with a peak-acceleration cap $R > 0$ are
#num-eq("2.3")[$
  G_("phys")(J, D, T) := sup { |ell(a)| : a in C(I), thick |(A a)(omega, t)| <= D(omega) forall (omega, t) in J times I },
$]
#num-eq("2.4")[$
  G_("phys")(J, D, T, R) := sup { |ell(a)| : a in C(I), thick |(A a)(omega, t)| <= D(omega) forall (omega, t) in J times I, thick norm(a)_infinity <= R }.
$]
For comparison with periodic multi-harmonic steady-state witnesses (Section 6.2), we also define the $T_"per"$-periodic steady-state extremum over real continuous $T_"per"$-periodic accelerations $a in C_"per"(bb(R) / T_"per" bb(Z))$ with unique periodic steady response $x_omega^"per"[a](t) = -integral_0^infinity tilde(h)_omega(r) a(t - r) d r$:
#num-eq("2.5")[$
  G_("per")(J, D, T_"per") := sup { |x_(omega_1)^"per"[a](0) - x_(omega_2)^"per"[a](0)| : a in C_"per"(bb(R) / T_"per" bb(Z)), thick |x_omega^"per"[a](t)| <= D(omega) forall (omega, t) in J times [0, T_"per"] }.
$]
If post-shaking free-vibration ringdown is included in the rest-start spectral constraint, one replaces $I$ in the constraint operator $A$ by $[-T, T_"ring"]$ while keeping $a$ supported on $[-T, 0]$; the duality proof below applies verbatim on $J times [-T, T_"ring"]$.

Let $cal(M)(J times I)$ denote the Banach space of finite signed Radon measures on $J times I$ equipped with total-variation norm $norm(mu)_"TV" = |mu|(J times I)$. The Banach adjoint of $A : C(I) -> C(J times I)$ maps $mu in cal(M)(J times I)$ into $cal(M)(I)$ as an absolutely continuous measure whose continuous density $A^* mu in C(I)$ is
#num-eq("2.6")[$
  (A^* mu)(s) := -integral_(J times I) tilde(h)_omega(t - s) d mu(omega, t) = -integral_(J times [s, 0]) tilde(h)_omega(t - s) d mu(omega, t), quad s in I,
$]
while identifying $ell$ with its continuous kernel $ell(s) := -(tilde(h)_(omega_1)(-s) - tilde(h)_(omega_2)(-s))$ on $I$, so that $ell(a) = integral_I ell(s) a(s) d s$.

#statement-block("Theorem 1 (Finite-Damping Physical Duality and Midpoint Transfer Bound)")[
  Let $zeta in (0, 1)$, $I = [-T, 0]$, $J subset (0, infinity)$ be compact with $omega_1, omega_2 in J$, and $D in C(J)$ be strictly positive.

  + *(Exact weighted minimum-measure dual.)* The unconstrained-acceleration extremum satisfies
    #num-eq("2.6")[$
      G_("phys")(J, D, T) = min { integral_(J times I) D(omega) d |mu|(omega, t) : mu in cal(M)(J times I), thick A^* mu = ell " on " I },
    $]
    where the minimum is attained by a signed Radon measure $mu in cal(M)(J times I)$ even when the primal supremum is not attained in $C(I)$.

  + *(Peak-acceleration-capped dual.)* For every $R > 0$,
    #num-eq("2.7")[$
      G_("phys")(J, D, T, R) = min_(mu in cal(M)(J times I)) ( integral_(J times I) D(omega) d |mu|(omega, t) + R integral_I |ell(s) - (A^* mu)(s)| d s ).
    $]

  + *(Explicit midpoint transfer-function bound.)* For any intermediate frequency $omega_m in J$, let $P_j(z) := z^2 + 2 zeta omega_j z + omega_j^2$ ($j in {1, 2, m}$) and define the strictly proper transfer function
    #num-eq("2.8")[$
      H_(12|m)(z) := frac(P_m(z) (P_2(z) - P_1(z)), P_1(z) P_2(z)),
    $]
    whose inverse Laplace transform is
    #num-eq("2.9")[$
      h_(12|m)(t) = 2 Re ( frac(P_m(p_1), 2 i omega_(d 1)) e^(p_1 t) - frac(P_m(p_2), 2 i omega_(d 2)) e^(p_2 t) ), quad p_j = -zeta omega_j + i omega_(d j).
    $]
    Then $h_(12|m) in L^1(0, infinity)$ and
    #num-eq("2.10")[$
      G_("phys")(J, D, T) <= min ( D(omega_1) + D(omega_2), thick D(omega_m) integral_0^T |h_(12|m)(t)| d t ) <= D(omega_m) norm(h_(12|m))_(L^1(0, infinity)).
    $]
]

*Proof.*
*(1)* Equip $C(J times I)$ with the uniform norm $norm(g)_infinity$, and define the linear subspace $cal(S) := { (A a) / D : a in C(I) } subset C(J times I)$. Define $Lambda : cal(S) -> bb(R)$ by $Lambda((A a) / D) := ell(a)$. Since $omega_1, omega_2 in J$ and $0 in I$, if $(A a) / D equiv 0$ on $J times I$ then $x_(omega_1)[a](0) = x_(omega_2)[a](0) = 0$, so $ell(a) = 0$; hence $Lambda$ is well-defined. Moreover, $|Lambda((A a) / D)| = |x_(omega_1)[a](0) - x_(omega_2)[a](0)| <= (D(omega_1) + D(omega_2)) norm((A a) / D)_infinity$, so $Lambda$ is bounded with operator norm $norm(Lambda) = G_("phys")(J, D, T)$. By the Hahn--Banach theorem, $Lambda$ admits a norm-preserving extension $tilde(Lambda) in C(J times I)^*$ with $norm(tilde(Lambda)) = G_("phys")(J, D, T)$. By the Riesz--Markov--Kakutani representation theorem @Rudin1987, there exists $nu in cal(M)(J times I)$ such that $tilde(Lambda)(g) = integral_(J times I) g d nu$ and $|nu|(J times I) = norm(tilde(Lambda))$. Setting $d mu(omega, t) := D(omega)^(-1) d nu(omega, t)$ gives $integral_(J times I) D d |mu| = |nu|(J times I) = G_("phys")(J, D, T)$, and for every $a in C(I)$,
$
  integral_I ell(s) a(s) d s = ell(a) = integral_(J times I) (A a)(omega, t) d mu(omega, t) = integral_I (A^* mu)(s) a(s) d s
$
by Fubini's theorem (since $(omega, t, s) |-> tilde(h)_omega(t - s) a(s)$ is jointly continuous on the compact product $J times I times I$, so the integral against $d s d |mu|(omega, t)$ is absolutely convergent and $A^* mu in C(I)$ even when $mu$ has atoms). Because both $ell$ and $A^* mu$ are continuous on $I$, $A^* mu = ell$ everywhere on $I$. Weak duality is immediate: for any $mu in cal(M)(J times I)$ with $A^* mu = ell$ and any feasible $a in C(I)$, $|ell(a)| = |integral_(J times I) (A a) d mu| <= integral_(J times I) D d |mu|$.

*(2)* Consider the product Banach space $C(J times I) times C(I)$ equipped with norm $norm((g, u)) := max(norm(g)_infinity, norm(u)_infinity)$, whose dual is $cal(M)(J times I) times cal(M)(I)$ with norm $|nu|(J times I) + |sigma|(I)$. Repeating the Hahn--Banach and Riesz argument on the subspace ${ ((A a)/D, a/R) : a in C(I) }$ yields $(nu, sigma)$ attaining $G_("phys")(J, D, T, R) = |nu|(J times I) + |sigma|(I)$ such that for all $a in C(I)$,
$
  integral_I ell(s) a(s) d s = integral_I (A^* mu)(s) a(s) d s + R^(-1) integral_I a(s) d sigma(s),
$
where $d mu = D^(-1) d nu$. By uniqueness in the Riesz representation on $C(I)$, the measure $sigma$ is absolutely continuous with continuous density $d sigma(s) = R(ell(s) - (A^* mu)(s)) d s$, whence $|sigma|(I) = R integral_I |ell(s) - (A^* mu)(s)| d s$. Weak duality follows directly from $|ell(a)| <= |integral (A a) d mu| + |integral (ell - A^* mu) a d s| <= integral D d |mu| + R norm(ell - A^* mu)_(L^1(I))$.

*(3)* Shifting the origin to $t_0 = -T$, zero initial conditions imply $P_j(z) hat(x)_j(z) = -hat(a)(z)$ for $j in {1, 2, m}$, so $hat(x)_1(z) - hat(x)_2(z) = (P_1(z)^(-1) - P_2(z)^(-1))(-hat(a)(z)) = H_(12|m)(z) hat(x)_m(z)$. Since $P_2(z) - P_1(z) = 2 zeta (omega_2 - omega_1) z + (omega_2^2 - omega_1^2)$ has degree $1$, $deg(P_m(P_2 - P_1)) = 3 < 4 = deg(P_1 P_2)$, so $H_(12|m)$ is strictly proper with possible simple poles $p_1, overline(p)_1, p_2, overline(p)_2$ in the open left half-plane (if $omega_m = omega_j$, the pole pair $p_j, overline(p)_j$ cancels and $P_m(p_j) = 0$). Because $P_1(p_1) = 0$, the residue at $p_1$ simplifies by exact cancellation:
$
  "Res"(H_(12|m), p_1) = frac(P_m(p_1)(P_2(p_1) - P_1(p_1)), P'_1(p_1) P_2(p_1)) = frac(P_m(p_1), 2 i omega_(d 1)),
$
and similarly $"Res"(H_(12|m), p_2) = -P_m(p_2) / (2 i omega_(d 2))$, yielding (2.9). Exponential decay of $e^(p_j t)$ guarantees $h_(12|m) in L^1(0, infinity)$, and $(x_1 - x_2)(0) = integral_0^T h_(12|m)(tau) x_m(-tau) d tau$ gives (2.10). #h(1fr) $square$

Remarkably, for well-separated pairs such as $(T_1, T_2) = (1.2" s", 0.6" s")$ at $zeta = 5\%$ on the EC8 constant-velocity branch ($D(omega) prop 1/omega$, $omega_m = (omega_1 + omega_2)/2$, $D_m = 2/3 D_1$), $norm(h_(12|m))_(L^1) = 16.084$ so the single-midpoint bound $D_m norm(h_(12|m))_(L^1)$ exceeds the trivial sum $D_1 + D_2$, whereas at small dimensionless detuning $delta = abs(omega_2 - omega_1)/(2 zeta overline(omega)) << 1$ (with $zeta << 1$) the midpoint filter dominates sharply—precisely the regime governed by the slow-envelope theory developed next.

// =============================================================================
// Section 3: Slow-Envelope Model and Sharp Two-Oscillator Extremum
// =============================================================================
= 3. Slow-Envelope Model, Sharp Two-Oscillator Extremum, and Unequal-Ordinate Geometry

In the lightly damped narrowband scaling $omega = overline(omega)(1 + zeta eta)$ around a reference frequency $overline(omega) = (omega_1 + omega_2)/2$ with dimensionless detuning
#num-eq("3.1")[$
  delta := frac(|omega_2 - omega_1|, 2 zeta overline(omega)) > 0,
$]
the complex response envelope $Z_eta(t)$ driven by a bounded measurable complex envelope input $f in L^infinity((-infinity, 0]; bb(C))$ is defined by the bounded causal convolution
#num-eq("3.2")[$
  Z_eta[f](t) := (K_eta f)(t) := integral_0^infinity e^(-(1 + i eta) u) f(t - u) d u, quad t <= 0, thick eta in bb(R).
$]
For continuous $f$, $Z_eta$ solves the complex first-order ODE $dot(Z)_eta + (1 + i eta) Z_eta = f$, and $norm(K_eta f)_infinity <= norm(f)_infinity$ for all $eta in bb(R)$. Given any symmetric constraint set $E = -E subset bb(R)$ containing ${-delta, +delta}$ and positive radius function $d : E -> (0, infinity)$, define the steady-history supremum
#num-eq("3.3")[$
  M_E(delta; d) := sup { |Z_(+delta)[f](0) - Z_(-delta)[f](0)| : f in L^infinity((-infinity, 0]; bb(C)), thick sup_(t <= 0) |Z_eta[f](t)| <= d(eta) forall eta in E }.
$]
For equal unit radii $d equiv 1$, we write $M_2(delta) := M_({-delta, +delta})(delta; 1)$, $M_3(delta) := M_({-delta, 0, +delta})(delta; 1)$, and $M_(infinity)(delta) := M_(bb(R))(delta; 1)$.

== 3.1 Rest-Start Equivalence and Phase-Rotated Symmetrization

Because a nonzero constant steady input does not satisfy $lim_(t -> -infinity) Z_eta(t) = 0$, we first verify that steady histories and rest-initialized histories have the *exact same* supremum—uniformly across all $eta in bb(R)$—and that after phase rotation we may restrict to purely imaginary forcing $f = i v$ ($v$ real).

#statement-block("Lemma 3.1 (Smooth Past Cutoff and Phase Symmetrization — Lean 4: Envelope.lean)")[
  + *(Uniform rest-start cutoff.)* Let $chi in C^1(bb(R); [0, 1])$ satisfy $chi(t) = 0$ for $t <= -T$, $chi(0) = 1$, and $norm(chi')_infinity <= L$. For every $f in L^infinity((-infinity, 0]; bb(C))$, every $eta in bb(R)$, and every $t <= 0$,
    #num-eq("3.4")[$
      K_eta(chi f)(t) = chi(t) (K_eta f)(t) - K_eta(chi' K_eta f)(t).
    $]
    Consequently, if $sup_(t <= 0) |K_eta f(t)| <= d(eta)$, then $|K_eta(chi f)(t)| <= (1 + L) d(eta)$ uniformly in $eta$, while $(K_eta(chi f))(0) -> (K_eta f)(0)$ as $L -> 0^+$ along increasing horizons $T -> infinity$. Hence the supremum over all finite-horizon rest-initialized inputs ($sup_(T > 0)$) coincides identically with the steady-history supremum $M_E(delta; d)$.

  + *(Phase-rotated symmetrization.)* Let $E = -E$ and $d(-eta) = d(eta)$. For any feasible $f$, choose $phi in bb(R)$ such that $W(0) = e^(i phi)(Z_(+delta)[f](0) - Z_(-delta)[f](0)) in [0, infinity)$, replace $f$ by $tilde(f) := e^(i phi) f$, and define $f_"sym" := (tilde(f) - overline(tilde(f))) / 2 = i v$ ($v := Im tilde(f)$ real). Then
    #num-eq("3.5")[$
      K_eta f_("sym")(t) = frac(1, 2) ( K_eta tilde(f)(t) - overline(K_(-eta) tilde(f)(t)) ),
    $]
    so $|K_eta f_("sym")(t)| <= d(eta)$ for all $eta in E, t <= 0$, $W[f_"sym"](0) = W[tilde(f)](0) = |Z_(+delta)[f](0) - Z_(-delta)[f](0)|$, and
    #num-eq("3.6")[$
      W[f_"sym"](0) = 2 integral_0^infinity e^(-tau) sin(delta tau) v(-tau) d tau.
    $]
]

*Proof.*
*(1)* For any $f in L^infinity((-infinity, 0]; bb(C))$, $Z_eta = K_eta f$ is locally absolutely continuous with $dot(Z)_eta + (1 + i eta) Z_eta = f$ a.e.; integrating by parts on $(0, infinity)$ (or directly applying Fubini's theorem to $K_eta(chi' K_eta f)$ under the integrable majorant $L norm(f)_infinity e^(-(u + v))$) yields (3.4). Taking norms gives $|K_eta(chi f)(t)| <= chi(t) d(eta) + L d(eta) integral_0^infinity e^(-u) d u <= (1 + L) d(eta)$. Rescaling by $(1 + L)^(-1)$ and sending $L -> 0^+$ ($T -> infinity$) establishes equality of the steady-history supremum and the union-over-$T$ rest-start supremum.
*(2)* Direct conjugation of (3.2) gives $overline(K_(-eta) tilde(f)(t)) = K_eta(overline(tilde(f)))(t)$, proving (3.5). Feasibility follows by the triangle inequality, and at $t = 0$, $K_(+delta) f_("sym")(0) - K_(-delta) f_("sym")(0) = Re(K_(+delta) tilde(f)(0) - K_(-delta) tilde(f)(0)) = |Z_(+delta)[f](0) - Z_(-delta)[f](0)|$, while substituting $f_"sym" = i v$ into (3.2) yields (3.6). #h(1fr) $square$

== 3.2 Sharp Two-Oscillator Extremum, Unequal-Ordinate Law, and DDC Identity

Eliminating the common input $f(t)$ between $Z_(+delta)$ and $Z_(-delta)$ completely determines the two-oscillator problem for arbitrary unequal radii $d_+, d_- > 0$.

#statement-block("Theorem 2 (Sharp Two-Oscillator Extremum, Unequal-Ordinate Law, Rigidity, and DDC Identity — Lean 4: Endpoint.lean)")[
  Let $delta > 0$ and $d_+ >= d_- > 0$.

  + *(Exact unequal-radius closed form.)* The two-oscillator supremum $M_2(delta; d_+, d_-)$ is the unique largest $r >= 0$ satisfying
    #num-eq("3.7")[$
      y := frac(r, 2 delta) <= d_-, quad r <= sqrt(d_+^2 - y^2) + sqrt(d_-^2 - y^2),
    $]
    which evaluates in closed form to
    #num-eq("3.8")[$
      M_2(delta; d_+, d_-) = cases(
        2 delta d_- & "if " 4 delta^2 d_-^2 <= d_+^2 - d_-^2,
        frac(delta, sqrt(1 + delta^2)) sqrt(d_+^2 + d_-^2 + sqrt(4 d_+^2 d_-^2 - frac((d_+^2 - d_-^2)^2, delta^2))) & "if " 4 delta^2 d_-^2 > d_+^2 - d_-^2,
      )
    $]
    and is attained in the steady class by a single displaced complex tone $f(t) = A e^(i nu_* t)$ (with $nu_* = -delta$ in the cap-active regime and $nu_* = -delta (sqrt(d_+^2 - y^2) - sqrt(d_-^2 - y^2)) / r$ in the interior regime).

  + *(Exact AM--GM SRSS crossing.)* $M_2(delta; d_+, d_-) = sqrt(d_+^2 + d_-^2)$ holds if and only if
    #num-eq("3.9")[$
      delta = delta_2^"SRSS"(d_+, d_-) := frac(d_+^2 + d_-^2, 2 d_+ d_-) = frac(1, 2) ( frac(d_+, d_-) + frac(d_-, d_+) ) >= 1,
    $]
    with equality $delta_2^"SRSS" = 1$ if and only if $d_+ = d_-$.

  + *(Equal-radius rigidity and midpoint violation.)* For $d_+ = d_- = 1$,
    #num-eq("3.10")[$
      M_2(delta) = frac(2 delta, sqrt(1 + delta^2)).
    $]
    In the steady class, equality $|Z_(+delta)[f](0) - Z_(-delta)[f](0)| = M_2(delta)$ holds if and only if $f(t) = e^(i phi) sqrt(1 + delta^2)$ almost everywhere on $(-infinity, 0]$ for some constant $phi in bb(R)$, for which $|Z_0[f](t)| equiv sqrt(1 + delta^2) > 1$.

  + *(Exact $sqrt(2)$ limiting DDC/CQC identity.)* For equal damping $zeta > 0$ with $0 < zeta delta < 1$ and frequency ratio $b = (1 - zeta delta) / (1 + zeta delta) in (0, 1)$, the equal-damping CQC/DDC correlation coefficient @DerKiureghian1980 @JengKasaiMaison1992
    #num-eq("3.11")[$
      rho(b, zeta) = frac(8 zeta^2 b^(3/2), (1 + b) [(1 - b)^2 + 4 zeta^2 b])
    $]
    satisfies $lim_(zeta arrow.b 0^+) rho(b, zeta) = 1 / (1 + delta^2)$, and hence the equal-ordinate DDC estimate $G_("DDC")(delta) := lim_(zeta arrow.b 0^+) sqrt(2 (1 - rho(b, zeta)))$ satisfies the exact identity
    #num-eq("3.12")[$
      M_2(delta) = sqrt(2) G_("DDC")(delta) = frac(2 delta, sqrt(1 + delta^2)).
    $]
]

*Proof.*
Set $W := Z_(+delta) - Z_(-delta)$ and $S := Z_(+delta) + Z_(-delta)$. Subtracting the two state equations eliminates $f(t)$ identically:
#num-eq("3.13")[$
  dot(W) + W = -i delta S.
$]
*(1)* Let $r(t) := |W(t)|$. At any time where $r(t) > 0$, rotate coordinates by $e^(-i arg W(t))$ so $tilde(W) = r in (0, infinity)$; then $tilde(Z)_(+delta) - tilde(Z)_(-delta) = r$ forces $Im tilde(Z)_(+delta) = Im tilde(Z)_(-delta) =: v$, while (3.13) yields
#num-eq("3.14")[$
  dot(r) = Re ( frac(overline(W), r) dot(W) ) = -r + 2 delta v.
$]
Since $|tilde(Z)_(plus.minus delta)| <= d_(plus.minus)$, we must have $|v| <= min(d_+, d_-) = d_-$ and $r = Re tilde(Z)_(+delta) - Re tilde(Z)_(-delta) <= sqrt(d_+^2 - v^2) + sqrt(d_-^2 - v^2)$. Let $r_*$ be the largest $r >= 0$ satisfying (3.7). For any $r_0 > r_*$, the compact set of feasible configurations ${ (tilde(Z)_(+delta), tilde(Z)_(-delta)) : |tilde(Z)_(plus.minus delta)| <= d_(plus.minus), thick tilde(Z)_(+delta) - tilde(Z)_(-delta) = r in [r_0, d_+ + d_-] }$ has strictly negative maximum radial drift $max(-r + 2 delta v) <= -eta_0 < 0$ (since $2 delta v < r$ at every point of this compact set). Hence if a bounded trajectory satisfied $r(0) >= r_0 > r_*$, integrating $dot(r)(t) <= -eta_0$ backwards in time would force $r(t) >= r_0 + eta_0 |t| -> infinity$ as $t -> -infinity$, contradicting $r(t) <= d_+ + d_-$. Thus $r(0) <= r_*$ without assuming attainment of $sup_t r(t)$. In the cap-active regime $2 delta d_- <= sqrt(d_+^2 - d_-^2)$ (i.e., $4 delta^2 d_-^2 <= d_+^2 - d_-^2$), $r_* = 2 delta d_-$ is attained by $f(t) = d_- sqrt(1 + 4 delta^2) e^(-i delta t)$ ($|Z_(-delta)| = d_-$, $|Z_(+delta)| = d_- sqrt(1 + 4 delta^2) <= d_+$). In the interior regime $4 delta^2 d_-^2 > d_+^2 - d_-^2$, $r |-> sqrt(d_+^2 - (r/(2 delta))^2) + sqrt(d_-^2 - (r/(2 delta))^2)$ is strictly decreasing on $[0, 2 delta d_-]$ and crosses $r$ at a unique root $r_* in (sqrt(d_+^2 - d_-^2), 2 delta d_-)$; squaring $r = sqrt(d_+^2 - y^2) + sqrt(d_-^2 - y^2)$ twice with $y = r / (2 delta)$ cancels both $y^4$ and $(d_+^2 + d_-^2) y^2$ identically, leaving the quadratic in $r^2$
#num-eq("3.15")[$
  (1 + delta^(-2)) r^4 - 2 (d_+^2 + d_-^2) r^2 + (d_+^2 - d_-^2)^2 = 0.
$]
When $d_+ > d_-$, between the two positive roots of (3.15), the smaller satisfies $r^2 < d_+^2 - d_-^2$ (corresponding to the extraneous minus-sign square root $sqrt(d_+^2 - y^2) - sqrt(d_-^2 - y^2)$), while the larger root gives the unique solution (3.8) (when $d_+ = d_-$, the smaller root is $0$ and the positive root again yields (3.8)). Holding the maximizing configuration $tilde(Z)_(+delta) = sqrt(d_+^2 - y^2) + i y$, $tilde(Z)_(-delta) = -sqrt(d_-^2 - y^2) + i y$ in a frame rotating at $nu_* = -delta (sqrt(d_+^2 - y^2) - sqrt(d_-^2 - y^2)) / r_*$ solves $(1 + i nu_*) W = -i delta S$ and therefore admits the common single-tone input $f(t) = (1 + i(delta + nu_*)) tilde(Z)_(+delta) e^(i nu_* t)$ attaining $r_*$.

*(2)* In the cap-active regime, $r_*^2 = 4 delta^2 d_-^2 <= d_+^2 - d_-^2 < d_+^2 + d_-^2$, so SRSS equality cannot occur there. In the interior regime, substituting $r_*^2 = d_+^2 + d_-^2$ directly into (3.15) gives $(1 + delta^(-2))(d_+^2 + d_-^2)^2 - 2(d_+^2 + d_-^2)^2 + (d_+^2 - d_-^2)^2 = 0$, i.e., $delta^(-2)(d_+^2 + d_-^2)^2 = 4 d_+^2 d_-^2$, which yields (3.9) directly; moreover, $4 (delta_2^"SRSS")^2 d_-^2 - (d_+^2 - d_-^2) = (3 d_+^2 d_-^2 + d_-^4) / d_+^2 > 0$, confirming that $delta_2^"SRSS"$ lies strictly inside the interior regime and matches the larger root of (3.15).

*(3)* At $d_+ = d_- = 1$, the parallelogram identity $|S|^2 + |W|^2 = 2(|Z_(+delta)|^2 + |Z_(-delta)|^2) <= 4$ sharpens (3.14) to
#num-eq("3.16")[$
  dot(r) <= F(r) := -r + delta sqrt(4 - r^2),
$]
whose unique positive zero is $r_* = 2 delta / sqrt(1 + delta^2)$. Because $F$ is locally Lipschitz at $r_*$ with $F'(r_*) = -(1 + delta^2) < 0$, any trajectory with $r(t_0) < r_*$ stays strictly below $r_*$ for all $t >= t_0$. Hence $r(0) = r_*$ forces $r(t) equiv r_*$ for all $t <= 0$, which forces $dot(r) equiv 0$, $|S| equiv sqrt(4 - r_*^2)$, $S = (i / delta) W$, $dot(W) = -W - i delta S equiv 0$, and therefore $f = dot(Z)_(+delta) + (1 + i delta) Z_(+delta) equiv e^(i phi) sqrt(1 + delta^2)$ a.e. For this tone, $Z_0 equiv e^(i phi) sqrt(1 + delta^2)$ violates $|Z_0| <= 1$ for every $delta > 0$.

*(4)* Substituting $b = (1 - zeta delta)/(1 + zeta delta)$ into (3.11) gives $1 - b = 2 zeta delta / (1 + zeta delta)$, $1 + b = 2 / (1 + zeta delta)$, and $4 zeta^2 b / (1 - b)^2 -> 1 / delta^2$ as $zeta arrow.b 0^+$, whence $rho(b, zeta) -> 1 / (1 + delta^2)$ and $sqrt(2(1 - rho)) -> sqrt(2) delta / sqrt(1 + delta^2) = M_2(delta) / sqrt(2)$. #h(1fr) $square$

Note that (3.12) compares a *deterministic support value* $M_2(delta)$ against the random-vibration DDC rule (which assumes stationary white-noise excitation and equal peak factors across individual and relative responses @JengKasaiMaison1992). Figure 2(a) illustrates the unequal-radius curves (3.8), their cap-to-interior transitions, and the AM--GM SRSS crossings (3.9).

// =============================================================================
// Section 4: Midpoint Constraint and Exponential Contact
// =============================================================================
= 4. Effect of the Midpoint Constraint and All-Orders Exponential Contact

Theorem 2(3) shows that the unique maximizer of the two-oscillator problem saturates no intermediate constraint and violates $|Z_0| <= 1$ by $sqrt(1 + delta^2)$. We now analyze the dramatic geometric collapse caused by enforcing even the *single* midpoint oscillator $eta = 0$, followed by the full continuum $E_infinity = bb(R)$.

== 4.1 Exact Midpoint Filter, Closed-Form $B_3(delta)$, and Strict Separation

#statement-block("Theorem 3 (Midpoint Filter, Closed-Form B3, and Strict Separation M3 < M2 — Lean 4: Midpoint.lean)")[
  Let $delta > 0$, $L(delta) := 2 delta / (1 + delta^2)$, and
  #num-eq("4.1")[$
    B_3(delta) := frac(2 delta, 1 + delta^2) ( 1 + frac(delta, sinh(pi / (2 delta))) ).
  $]
  + *(Exact midpoint-filter identity.)* For every $f in L^infinity((-infinity, 0]; bb(C))$,
    #num-eq("4.2")[$
      Z_(+delta)[f](0) - Z_(-delta)[f](0) = -2 i delta integral_0^infinity e^(-tau) cos(delta tau) Z_0[f](-tau) d tau.
    $]
  + *(Exact $L^1$ norm and upper bound.)* The half-wave integral evaluates in closed form to $2 delta integral_0^infinity e^(-tau) |cos(delta tau)| d tau = B_3(delta)$. Consequently,
    #num-eq("4.3")[$
      L(delta) <= M_(infinity)(delta) <= M_3(delta) <= B_3(delta).
    $]
  + *(Strict separation for every $delta > 0$.)* For *every* $delta > 0$,
    #num-eq("4.4")[$
      M_3(delta) < M_2(delta).
    $]
    In particular, at $delta = 1$ (where $B_3(1) = 1 + 1 / sinh(pi / 2) approx 1.434537 > sqrt(2)$), $M_(infinity)(1) <= M_3(1) < M_2(1) = sqrt(2)$.
]

*Proof.*
*(1)* Setting $Q := Z_(+delta) + Z_(-delta) - 2 Z_0$ and $W := Z_(+delta) - Z_(-delta)$ eliminates $f$ from both equations:
$
  dot(Q) + Q + i delta W = 0, quad dot(W) + W + i delta Q = -2 i delta Z_0.
$
Diagonalizing via $U_(plus.minus) := W plus.minus Q$ yields $dot(U)_(plus.minus) + (1 plus.minus i delta) U_(plus.minus) = -2 i delta Z_0$, so $U_(plus.minus)(0) = -2 i delta integral_0^infinity e^(-(1 plus.minus i delta) tau) Z_0(-tau) d tau$; averaging $W(0) = (U_+(0) + U_-(0))/2$ gives (4.2). (For general $f in L^infinity$, (4.2) follows directly by Fubini's theorem on the double integral.)

*(2)* Partition $(0, infinity)$ into the initial quarter-wave $[0, pi/(2 delta)]$ plus shifted half-waves $I_k := [(2k+1) pi/(2 delta), (2k+3) pi/(2 delta)]$ ($k >= 0$). Using $integral e^(-u) cos(delta u) d u = e^(-u)(delta sin(delta u) - cos(delta u)) / (1 + delta^2)$, the initial quarter-wave contributes $(1 + delta e^(-pi/(2 delta))) / (1 + delta^2)$. On each half-wave $I_k$, $|cos(delta u)| = (-1)^(k+1) cos(delta u)$ and $sin((2k+1) pi/2) = (-1)^k$, so the integral over $I_k$ equals $delta (e^(-(2k+1) pi/(2 delta)) + e^(-(2k+3) pi/(2 delta))) / (1 + delta^2)$. Summing the geometric series over $k >= 0$ yields
$
  integral_0^infinity e^(-tau) |cos(delta tau)| d tau = frac(1, 1 + delta^2) ( 1 + frac(2 delta e^(-pi / (2 delta)), 1 - e^(-pi / delta)) ) = frac(1, 1 + delta^2) ( 1 + frac(delta, sinh(pi / (2 delta))) ).
$
Multiplying by $2 delta$ gives (4.1). Taking norms in (4.2) under $|Z_0| <= 1$ gives $M_3(delta) <= B_3(delta)$, while the unit midpoint tone $f equiv 1$ satisfies $|Z_eta| = (1 + eta^2)^(-1/2) <= 1$ for all $eta in bb(R)$ and attains $|W(0)| = L(delta)$, giving (4.3).

*(3)* Suppose for contradiction that $M_3(delta) = M_2(delta) =: r_*$ for some $delta > 0$. Take a sequence $f_n in L^infinity((-infinity, 0]; bb(C))$ feasible for $E_3 = {-delta, 0, +delta}$ such that $|W_n(0)| -> r_*$, where $Z_(eta, n) = K_eta f_n$, $W_n = Z_(+delta, n) - Z_(-delta, n)$, $S_n = Z_(+delta, n) + Z_(-delta, n)$, and $Q_n = S_n - 2 Z_(0, n)$. Since $|S_n(t)| <= 2$ and $|W_n(t)| <= 2$, the identities $dot(W)_n = -W_n - i delta S_n$ and $dot(Q)_n = -Q_n - i delta W_n$ hold a.e., so ${W_n}$ and ${Q_n}$ are uniformly bounded and uniformly Lipschitz on $(-infinity, 0]$ (with Lipschitz constants $2 + 2 delta$ and $4 + 2 delta$). By Arzelà--Ascoli on compact intervals $[-M, 0]$ ($M in bb(N)$), separability of $L^1((-infinity, 0]; bb(C))$, and a diagonal subsequence extraction, we obtain locally uniform limits $W_n -> W$, $Q_n -> Q$ on $(-infinity, 0]$ and sequential weak-$*$ limits $Z_(eta, n) arrow.r.hook^* Z_eta$ in $L^infinity((-infinity, 0]; bb(C))$ for $eta in {-delta, 0, +delta}$ (with $S := Z_(+delta) + Z_(-delta)$). The closed unit-ball constraints $norm(Z_eta)_infinity <= 1$ survive weak-$*$ convergence, and the linear differential relations $dot(W) + W = -i delta S$ (a.e. for the Lipschitz function $W$) and $dot(Q) + Q = -i delta W$ (classically for $Q in C^1$) follow by testing against $C_c^infinity((-infinity, 0))$. Moreover, the parallelogram inequality $|S(t)|^2 + |W(t)|^2 <= 4$ holds for a.e. $t <= 0$, so $r(t) := |W(t)|$ is locally Lipschitz and satisfies $dot(r) <= -r + delta sqrt(4 - r^2)$ a.e. Since $r(0) = lim |W_n(0)| = r_*$, the barrier comparison of Theorem 2(3) applied a.e. forces $r(t) equiv r_*$ for all $t <= 0$, hence $dot(r) = 0$, $|S(t)| = sqrt(4 - r_*^2)$, $S(t) = (i/delta) W(t)$, and $dot(W)(t) = 0$ for a.e. $t <= 0$. Because $W$ is Lipschitz, $W(t) equiv e^(i phi) r_*$ everywhere and $S(t) = (i/delta) e^(i phi) r_*$ a.e. The unique bounded ancient solution on $(-infinity, 0]$ of $dot(Q) + Q = -i delta W equiv -i delta e^(i phi) r_*$ is $Q(t) equiv -i delta e^(i phi) r_*$. Therefore, for a.e. $t <= 0$,
$
  |Z_0(t)| = frac(1, 2) |S(t) - Q(t)| = frac(1, 2) ( frac(1, delta) + delta ) r_* = sqrt(1 + delta^2) > 1,
$
contradicting $norm(Z_0)_(L^infinity) <= 1$. #h(1fr) $square$

Notice why the compactness step in Theorem 3(3) is indispensable: excluding the unique maximizer $f equiv sqrt(1 + delta^2)$ alone would only prove nonattainment of $M_2(delta)$, whereas Arzelà--Ascoli plus weak-$*$ closure rules out every maximizing sequence and proves strict inequality $M_3(delta) < M_2(delta)$ for every $delta > 0$—including at $delta = 1$ where $B_3(1) > sqrt(2)$ fails to separate $M_3(1)$ from $sqrt(2)$.

== 4.2 Matching Exponential Lower Bound and All-Orders Contact

Since $B_3(delta) - L(delta) = 2 delta^2 / ((1 + delta^2) sinh(pi / (2 delta))) ~ 4 delta^2 e^(-pi / (2 delta))$ as $delta arrow.b 0^+$, the midpoint constraint forces $M_(infinity)(delta)$ to agree with the single midpoint tone $L(delta)$ to *every polynomial order* in $delta$. Does the full continuum $E_infinity = bb(R)$ collapse all the way down to $L(delta)$, or does it still achieve a genuine exponentially small gain? Theorem 4 resolves this completely.

#statement-block("Theorem 4 (Two-Sided Exponential Contact Law — Lean 4: Bump.lean)")[
  For *every* $delta > 0$, $M_(infinity)(delta) > L(delta)$ strictly. Moreover, for all $0 < delta <= 1$,
  #num-eq("4.5")[$
    frac(1, 180) delta^2 e^(-pi / (2 delta)) <= M_(infinity)(delta) - frac(2 delta, 1 + delta^2) <= frac(2 delta^2, (1 + delta^2) sinh(pi / (2 delta))) <= 4 delta^2 e^(-pi / (2 delta)).
  $]
  Consequently, $M_(infinity)(delta) - L(delta) = Theta(delta^2 e^(-pi / (2 delta)))$ as $delta arrow.b 0^+$.
]

*Proof.*
Fix the explicit $C^1$ unimodal polynomial bump $phi(s) := 16 s^2 (1 - s)^2 bold(1)_([0, 1])(s)$, which satisfies $0 <= phi(s) <= 1$, $phi(1/2) = 1$, $phi(0) = phi(1) = phi'(0) = phi'(1) = 0$, and total variation $"TV"(phi) = integral_bb(R) |phi'(s)| d s = 2$. Given $delta > 0$, set $a := pi / (2 delta)$, $w := min(1, pi / (2 delta))$, $epsilon := 1 / 16$, and define the perturbed midpoint response
#num-eq("4.6")[$
  h(t) := phi ( frac(-t - a, w) ), quad p(t) := 1 - epsilon h(t), quad f(t) := p'(t) + p(t).
$]
Notice that $h$ is supported in $[-a - w, -a] subset (-infinity, 0)$ with $0 <= h <= 1$ and $"TV"(h) = 2$, independent of $a$ and $w$. Since $K_eta(1) = b_eta := (1 + i eta)^(-1)$ and $K_eta(h' + h) = h - i eta K_eta h =: V_eta$ (by integration by parts, since $h$ is compactly supported and $C^1$), the full-spectrum response is
#num-eq("4.7")[$
  Z_eta[f](t) = b_eta - epsilon V_eta(t), quad V_eta(t) = h(t) - i eta (K_eta h)(t) = K_eta(h + h')(t).
$]
We verify $|Z_eta[f](t)| <= 1$ for *every* $(eta, t) in bb(R)^2$, uniformly in $a$ and $w$:

- *Case 1 ($|eta| >= 1$).* Here $|b_eta| = (1 + eta^2)^(-1/2) <= 1 / sqrt(2)$, while from $V_eta = K_eta h + K_eta h'$ and $|e^(-(1+i eta) u)| = e^(-u) <= 1$ we obtain
  $
    |V_eta(t)| <= |K_eta h(t)| + |K_eta h'(t)| <= norm(h)_infinity integral_0^infinity e^(-u) d u + integral_0^infinity |h'(t - u)| d u <= 1 + "TV"(h) = 3.
  $
  Hence $|Z_eta[f](t)| <= 1 / sqrt(2) + 3 / 16 < 0.895 < 1$.

- *Case 2 ($|eta| <= 1$).* Writing $A := Re(K_eta h(t))$ and $B := Im(K_eta h(t)) = -integral_0^infinity e^(-u) sin(eta u) h(t - u) d u$, we have $|A| <= 1$ and $|B| <= |eta| integral_0^infinity u e^(-u) d u = |eta|$. Expanding
  $
    Re(overline(b)_eta V_eta) = frac(1, 1 + eta^2) Re ( (1 + i eta)(h - i eta (A + i B)) ) = frac(h + eta B + eta^2 A, 1 + eta^2) >= frac(h, 2) - 2 eta^2,
  $
  together with $|V_eta|^2 = |h - i eta K_eta h|^2 <= 2 h^2 + 2 eta^2 |K_eta h|^2 <= 2 h^2 + 2 eta^2$ and $1 - |b_eta|^2 = eta^2 / (1 + eta^2) >= eta^2 / 2$, we obtain
  $
    1 - |b_eta - epsilon V_eta|^2 &= (1 - |b_eta|^2) + 2 epsilon Re(overline(b)_eta V_eta) - epsilon^2 |V_eta|^2 \
    &>= epsilon h (1 - 2 epsilon h) + eta^2 ( frac(1, 2) - 4 epsilon - 2 epsilon^2 ) >= 0,
  $
  since $1 - 2/16 = 7/8 > 0$ and $1/2 - 4/16 - 2/256 = 31/128 > 0$.

Thus $f$ is feasible for $E_infinity = bb(R)$. Applying the exact midpoint representation (4.2) to $Z_0 = p = 1 - epsilon h$ (noting $cos(delta(a + u)) = -sin(delta u)$) yields
#num-eq("4.8")[$
  |W[f](0)| - L(delta) = 2 epsilon delta e^(-a) integral_0^w e^(-u) sin(delta u) phi(u / w) d u > 0
$]
for every $delta > 0$, since $sin(delta u) > 0$ and $phi(u / w) > 0$ on $(0, w) subset (0, pi / (2 delta))$. For $0 < delta <= 1$, $w = 1$, $sin(delta u) >= (2 / pi) delta u$, and $e^(-u) >= e^(-1)$ on $[0, 1]$, while direct polynomial integration gives $integral_0^1 u phi(u) d u = 16 integral_0^1 u^3 (1 - u)^2 d u = 16 (1/4 - 2/5 + 1/6) = 4/15$. Hence
$
  M_(infinity)(delta) - L(delta) >= frac(4 epsilon, pi e) ( integral_0^1 u phi(u) d u ) delta^2 e^(-pi / (2 delta)) = frac(1, 15 pi e) delta^2 e^(-pi / (2 delta)) >= frac(1, 180) delta^2 e^(-pi / (2 delta)),
$
since $15 pi e approx 128.10 < 180$ (matching the explicit rational constant `c_bump := 1/180` verified in `Bump.lean`; the exact integral $integral_0^1 u e^(-u) phi(u) d u = 16 (78 - 212 e^(-1)) approx 0.15294$ yields the tighter coefficient $approx 0.01217$). For the upper bound in (4.5), Theorem 3(2) gives
$
  M_(infinity)(delta) - L(delta) <= frac(2 delta^2, (1 + delta^2) sinh(pi / (2 delta))) = frac(4 delta^2 e^(-pi / (2 delta)), (1 + delta^2)(1 - e^(-pi / delta))) <= 4 delta^2 e^(-pi / (2 delta)),
$
because $e^(pi / delta) >= 1 + pi / delta + pi^2 / (2 delta^2) > 1 + delta^(-2)$ implies $(1 + delta^2)(1 - e^(-pi / delta)) > 1$ for all $delta > 0$. #h(1fr) $square$

Figure 1(b) displays this two-sided exponential contact across six decades of excess $M_(infinity)(delta) - L(delta)$, contrasting it with the polynomial gap $M_2(delta) - L(delta) ~ delta^3$.

// =============================================================================
// Section 5: Physical Realization and Its Limits
// =============================================================================
= 5. Physical Realization and Its Limits: Fixed-Band Counterexample and Global Harmonic Convergence

Does the physical real-valued finite-damping separation problem (2.3)--(2.4) converge to $M_(infinity)(delta)$ as $zeta arrow.b 0$ whenever $D$ is smooth and positive on a neighborhood of $overline(omega) = 1$? Surprisingly, the answer is *no*—and understanding why uncovers an unexpected real-spectrum peak-clipping mechanism.

== 5.1 Fixed-Band Third-Harmonic Counterexample

#statement-block("Theorem 5A (Failure of Slow-Envelope Convergence on a Fixed Bounded Band — Lean 4: Threshold.lean)")[
  Normalize $overline(omega) = 1$ and fix the smooth design band $J = [0.9, 1.1]$ with flat target $D(omega) equiv 1$ on $J$, $delta = 1/4$, and any peak-acceleration cap $R > 0.17$. There exists a family of rest-initialized real continuous ground accelerations $a_zeta$ on $[-T_zeta, 0]$ (with $zeta T_zeta -> infinity$ and $norm(a_zeta)_infinity <= R$) satisfying $|x_omega[a_zeta](t)| <= 1$ for all $(omega, t) in J times [-T_zeta, 0]$ and all sufficiently small $zeta > 0$, such that
  #num-eq("5.1")[$
    liminf_(zeta arrow.b 0^+) |x_(1 + zeta/4)[a_zeta](0) - x_(1 - zeta/4)[a_zeta](0)| >= 1.01 dot L(1/4) = 0.475294 dots > 0.471028 dots = B_3(1/4) >= M_(infinity)(1/4).
  $]
  In particular, smoothness and positivity of $D$ on an interior band $J$, long duration $zeta T_zeta -> infinity$, and a fixed peak-acceleration cap do *not* imply $limsup_(zeta arrow.b 0) G_"phys" <= M_(infinity)(delta)$.
]

*Proof.*
Fix $A = 101/100$ and $b = 2/100$. Consider the two-harmonic steady ground acceleration $a_zeta^"st"(t) := Re(a_1 e^(i t) + a_3 e^(i 3 t))$ with $a_1 := -2 i zeta A$ and $a_3 := (-8 + 6 i zeta) b$, chosen so that $L_1 x_1^"st" = -a_zeta^"st"$ has the exact steady solution
#num-eq("5.2")[$
  x_1^"st"(t) = A cos t - b cos 3t.
$]
Notice that $|a_1| = O(zeta)$ while $|a_3| -> 8 b = 0.16 < R$ as $zeta arrow.b 0$, so $norm(a_zeta^"st")_infinity <= 0.165 < R$ for all small $zeta > 0$.

For any $omega = 1 + zeta eta in J$, the fundamental transfer coefficient $-a_1 / (omega^2 - 1 + 2 i zeta omega)$ equals $A(1 - i eta)^(-1) + O_eta(zeta) = (A/2)(1 + e^(i psi)) + O_eta(zeta)$ where $e^(i psi) := (1 + i eta)/(1 - i eta)$ traces the unit circle as $eta$ varies over $bb(R)$. Meanwhile, the third-harmonic response satisfies $-a_3 / (omega^2 - 9 + 6 i zeta omega) -> -b$ locally uniformly in $eta$ (and is uniformly bounded by $0.17 / (9 - 1.1^2) < 0.022$ across all $omega in J$). Inside any compact detuning window $|eta| <= K$, the limiting steady response has envelope
#num-eq("5.3")[$
  sup_(eta in bb(R), thick t in bb(R)) | Re ( frac(A, 1 - i eta) e^(i t) - b e^(i 3 t) ) |
  = max_(theta in bb(R)) ( frac(A, 2) + | frac(A, 2) cos theta - b cos 3 theta | ) = A - b = frac(99, 100) < 1.
$]
To prove the equality in (5.3) (verified formally in `Threshold.lean`), put $y := cos theta in [-1, 1]$ and write $g(y) := (A/2) y - b(4 y^3 - 3 y) = (A/2 + 3 b) y - 4 b y^3$. Since $g'(y) = A/2 + 3 b - 12 b y^2 >= A/2 - 9 b = 0.325 > 0$ on $[-1, 1]$, $|g(y)|$ attains its maximum at $y = plus.minus 1$, giving $A/2 + |g(1)| = A/2 + (A/2 - b) = A - b = 0.99$. Outside $|omega - 1| <= K zeta$ on $J = [0.9, 1.1]$, the fundamental response is bounded by $O(1/K)$ and the third harmonic by $0.022$, so choosing $K$ large and $zeta$ small yields $sup_(omega in J, t in bb(R)) |x_omega^"st"(t)| <= 0.995 < 1$.

To obtain rest-initialized signals on $[-T_zeta, 0]$, fix a smooth ramp $chi in C^infinity(bb(R); [0, 1])$ with $chi = 0$ on $(-infinity, -1]$ and $chi = 1$ on $[-1/2, infinity)$, and set $chi_zeta(t) := chi(t / L_zeta)$ with $L_zeta := min(T_zeta, zeta^(-3/2))$ (so $zeta L_zeta -> infinity$ as $zeta arrow.b 0$). Applying $L_omega$ to the ramped steady response $chi_zeta x_omega^"st"$ gives the exact residual identity
$
  L_omega(chi_zeta x_omega^"st" - x_omega[chi_zeta a_zeta^"st"]) = 2 chi'_zeta dot(x)_omega^"st" + (chi''_zeta + 2 zeta omega chi'_zeta) x_omega^"st"
$
with zero initial data at $-T_zeta$. Since $x_omega^"st"$ and $dot(x)_omega^"st"$ are uniformly bounded on $J times bb(R)$, $norm(chi'_zeta)_infinity = O(1/L_zeta)$, $norm(chi''_zeta)_infinity = O(1/L_zeta^2)$, and $norm(tilde(h)_omega)_(L^1(0, infinity)) = O(1/zeta)$ uniformly on $J = [0.9, 1.1]$, Duhamel's formula yields $sup_(omega in J, t in [-T_zeta, 0]) |x_omega[chi_zeta a_zeta^"st"](t) - chi_zeta(t) x_omega^"st"(t)| = O(1/(zeta L_zeta)) -> 0$, preserving $|x_omega| <= 1$ for all sufficiently small $zeta > 0$. Applying a common time shift $t |-> t + theta_0$ to both steady harmonics before applying the ramp $chi_zeta$ preserves feasibility on $J$ and realizes the terminal fundamental difference $|x_(1 + zeta delta)(0) - x_(1 - zeta delta)(0)| -> A L(delta)$ (while the third-harmonic difference is $O(zeta delta) -> 0$). At $delta = 1/4$, $1 + (1/4)/sinh(2 pi) < 1.001 < 1.01$ (`third_harmonic_beats_B3` in `Threshold.lean`), establishing (5.1). #h(1fr) $square$

The physical mechanism is illustrated in Figure 3: an odd harmonic clips both antipodal peaks of $A cos t$ simultaneously (unlike a DC offset, which shifts one peak up while pulling the other down), permitting an order-one relative boost in the fundamental amplitude while canceling out of the close-frequency relative displacement. Crucially, the price of this clipping is an off-band resonance peak $|x_3(t)| = O(1/zeta) >> 1$ at $omega = 3$ outside $J$ (Figure 3(a)).

== 5.2 Sufficient Global Spectral Coverage and Two-Scale Convergence

Imposing the response-spectrum constraint over a half-line containing all odd carrier harmonics completely defeats this cancellation mechanism and restores exact convergence to $M_(infinity)(delta)$.

#statement-block("Theorem 5B (Physical Convergence under Global Harmonic Coverage)")[
  Normalize $overline(omega) = 1$, fix $delta > 0$, $0 < omega_"min" < 1$, and $J = [omega_"min", infinity)$. Let $D in C(J)$ be strictly positive with $D(1) = 1$ and high-frequency lower bound
  #num-eq("5.4")[$
    D(omega) >= frac(d, 1 + omega^2) quad forall omega in J
  $]
  for some $d > 0$. For any fixed peak-acceleration cap $R > 0$ and horizons $T_zeta > 0$ satisfying $zeta T_zeta -> infinity$ as $zeta arrow.b 0^+$,
  #num-eq("5.5")[$
    lim_(zeta arrow.b 0^+) G_("phys")(zeta, delta; J, D, T_zeta, R) = M_(infinity)(delta),
  $]
  where $G_("phys")(zeta, delta; J, D, T_zeta, R)$ denotes (2.4) evaluated at $omega_1 = 1 + zeta delta$ and $omega_2 = 1 - zeta delta$.
]

*Proof.*
*(Upper bound: $limsup_(zeta arrow.b 0^+) G_"phys" <= M_(infinity)(delta)$.)* Take any sequence $zeta_k arrow.b 0^+$ and feasible rest-initialized accelerations $a_k in C([-T_(zeta_k), 0])$ with $|a_k| <= R$ and $|x_omega[a_k](t)| <= D(omega)$ on $J times [-T_(zeta_k), 0]$ achieving the limit superior; replacing $a_k$ by $-a_k$ if necessary, assume $x_(1 + zeta_k delta)[a_k](0) - x_(1 - zeta_k delta)[a_k](0) >= 0$. Extend $x_omega[a_k](t) := 0$ for $t < -T_(zeta_k)$ and introduce slow time $s := zeta_k t in (-infinity, 0]$ and fast phase $theta in bb(T) := bb(R)/(2 pi bb(Z))$.

*Step 1 (Two-scale extraction on the half-line via periodic averaging).* Let $cal(Q) := bb(Q) union {-delta, 0, +delta}$ and let $cal(O) := {3, 5, 7, dots}$ be the odd integers $>= 3$. For each fixed $eta in cal(Q)$, discard the finitely many initial indices $k$ with $1 + zeta_k eta in.not J$ so that $u_(eta, k)(s) := x_(1 + zeta_k eta)[a_k](s / zeta_k)$ satisfies $norm(u_(eta, k))_(L^infinity(-infinity, 0]) <= D(1 + zeta_k eta) -> D(1) = 1$; for each $n in cal(O)$, $v_(n, k)(s) := x_n[a_k](s / zeta_k)$ satisfies $norm(v_(n, k))_(L^infinity(-infinity, 0]) <= D(n)$. Following Allaire's two-scale compactness framework @Allaire1992, view each $u_(eta, k)$ as a bounded linear functional $F_(eta, k)(psi) := integral_(-infinity)^0 u_(eta, k)(s) psi(s, s / zeta_k) d s$ on the separable Banach space $cal(B) := L^1((-infinity, 0]; C(bb(T)))$ ($norm(psi)_cal(B) = integral_(-infinity)^0 max_theta |psi(s, theta)| d s$). For any finite sum of compactly supported tensor tests $psi(s, theta) = sum_(j=1)^m phi_j(s) chi_j(theta)$ ($phi_j in C_c((-infinity, 0])$, $chi_j in C(bb(T))$), Riemann-sum periodic averaging gives
$
  lim_(k -> infinity) integral_(-infinity)^0 |psi(s, s / zeta_k)| d s = integral_(-infinity)^0 ( frac(1, 2 pi) integral_0^(2 pi) |psi(s, theta)| d theta ) d s = norm(psi)_(L^1((-infinity, 0] times bb(T))),
$
and by density of such tensor sums in $cal(B)$ this identity holds for every $psi in cal(B)$ (with $bb(T)$ carrying normalized Haar measure $d theta / (2 pi)$). Because $cal(B)$ is separable and $norm(F_(eta, k))_(cal(B)^*) <= D(1 + zeta_k eta)$, Banach--Alaoglu and diagonal extraction across the countable family $cal(Q) union cal(O)$ yield a subsequence along which $F_(eta, k)(psi) -> F_eta(psi)$ for all $psi in cal(B)$ and $eta in cal(Q)$ (and similarly for $v_(n, k)$). Passing to the limit in $|F_(eta, k)(psi)| <= D(1 + zeta_k eta) integral_(-infinity)^0 |psi(s, s / zeta_k)| d s$ yields $|F_eta(psi)| <= norm(psi)_(L^1((-infinity, 0] times bb(T)))$ for all $psi in cal(B)$. Since $cal(B)$ is dense in $L^1((-infinity, 0] times bb(T))$, $F_eta$ extends uniquely to a bounded functional on $L^1((-infinity, 0] times bb(T))$ of norm $<= 1$, hence is represented by a measurable density $X_eta in L^infinity((-infinity, 0] times bb(T))$ with $norm(X_eta)_(L^infinity) <= 1$ satisfying
#num-eq("5.6")[$
  integral_(-infinity)^0 x_(1 + zeta_k eta)[a_k](s / zeta_k) psi(s, s / zeta_k) d s -> integral_(-infinity)^0 ( frac(1, 2 pi) integral_0^(2 pi) X_eta(s, theta) psi(s, theta) d theta ) d s
$]
for every $psi in L^1((-infinity, 0]; C(bb(T)))$ and $eta in cal(Q)$, and analogously $v_(n, k) -> Y_n in L^infinity((-infinity, 0] times bb(T))$ with $norm(Y_n)_(L^infinity) <= D(n)$ for every $n in cal(O)$.

*Step 2 (Elimination of higher odd harmonics).* Let $L_omega := partial_t^2 + 2 zeta_k omega partial_t + omega^2$ with formal adjoint $L_omega^* := partial_t^2 - 2 zeta_k omega partial_t + omega^2$. Fix $eta in cal(Q)$, $n in cal(O)$, and any $phi.alt in C_c^infinity((-infinity, 0))$. For $k$ large enough that $-zeta_k T_(zeta_k) < inf "supp" phi.alt$ and $1 + zeta_k eta in J$, multiplying $L_n x_n = -a_k = L_(1 + zeta_k eta) x_(1 + zeta_k eta)$ by $phi.alt(zeta_k t) e^(i n t)$, integrating by parts twice (all boundary terms vanish), and changing variables to $s = zeta_k t$ (where $partial_t = zeta_k partial_s$) yields
$
  integral_(-infinity)^0 x_n(s / zeta_k) L_n^*(phi.alt(s) e^(i n s / zeta_k)) d s = integral_(-infinity)^0 x_(1 + zeta_k eta)(s / zeta_k) L_(1 + zeta_k eta)^*(phi.alt(s) e^(i n s / zeta_k)) d s.
$
Direct differentiation gives $L_n^*(phi.alt(s) e^(i n s / zeta_k)) = e^(i n s / zeta_k) [(-n^2 + n^2) phi.alt(s) + 2 i n zeta_k (phi.alt'(s) - n phi.alt(s)) + O(zeta_k^2)] = O(zeta_k)$, so the left-hand side is bounded by $O(zeta_k D(n)) -> 0$. Meanwhile $L_(1 + zeta_k eta)^*(phi.alt(s) e^(i n s / zeta_k)) = e^(i n s / zeta_k) [(1 - n^2) phi.alt(s) + O(zeta_k)]$. Passing to the limit via (5.6) yields
$
  (1 - n^2) integral_(-infinity)^0 phi.alt(s) ( frac(1, 2 pi) integral_0^(2 pi) X_eta(s, theta) e^(i n theta) d theta ) d s = 0.
$
Because $1 - n^2 != 0$ for every $n in cal(O)$ and $phi.alt in C_c^infinity((-infinity, 0))$ is arbitrary, the Fourier coefficient $hat(X)_eta(s, n) := (1 / (2 pi)) integral_0^(2 pi) X_eta(s, theta) e^(i n theta) d theta$ vanishes for a.e. $s <= 0$ and every odd $n >= 3$ (and by reality of $X_eta$, for all odd $n <= -3$). Consequently, the odd part $X_eta^"odd"(s, theta) := (X_eta(s, theta) - X_eta(s, theta + pi)) / 2$ consists solely of the fundamental mode:
#num-eq("5.7")[$
  X_eta^"odd"(s, theta) = Re(e^(-i theta) P_eta(s)), quad P_eta(s) := 2 hat(X)_eta(s, 1) = frac(1, pi) integral_0^(2 pi) X_eta(s, theta) e^(i theta) d theta.
$]
Since $norm(X_eta)_(L^infinity) <= 1$, we have $norm(X_eta^"odd")_(L^infinity) <= 1$, and maximizing over $theta in bb(T)$ gives $|P_eta(s)| <= 1$ for a.e. $s <= 0$ and every $eta in cal(Q)$. (Arbitrary DC and even harmonics are permitted in $X_eta$ and drop out of $X_eta^"odd"$.)

*Step 3 (Exact difference-kernel identity and terminal objective).* From $L_omega(x_omega - x_1) = (L_1 - L_omega) x_1 = (1 - omega^2) x_1 + 2 zeta_k (1 - omega) dot(x)_1$ with zero initial data at $-T_(zeta_k)$, integrating the $dot(x)_1$ term by parts in Duhamel's integral (boundary terms vanish since $tilde(h)_omega(0) = 0$ and $x_1(-T_(zeta_k)) = 0$, giving positive sign on $tilde(h)'_omega$) gives
#num-eq("5.8")[$
  (x_omega - x_1)(t) = integral_0^(t + T_(zeta_k)) [ (1 - omega^2) tilde(h)_omega(r) + 2 zeta_k (1 - omega) tilde(h)'_omega(r) ] x_1(t - r) d r.
$]
Setting $omega = 1 + zeta_k eta$ and changing to slow lag $u = zeta_k r$, the phase discrepancy $omega_d r - (u / zeta_k + eta u) = O_eta(zeta_k u)$ and exponential factor $e^(-zeta_k omega r) = e^(-(1 + zeta_k eta) u)$ show that the kernel in $d u$ equals $-2 eta e^(-u) sin(u / zeta_k + eta u) + E_(k, eta)(u)$ with $|E_(k, eta)(u)| <= C_eta zeta_k (1 + u) e^(-u / 2)$ for large $k$, hence $norm(E_(k, eta))_(L^1(0, infinity)) -> 0$. Testing $(x_(1 + zeta_k eta) - x_1)(s / zeta_k)$ against $2 phi.alt(s) e^(i s / zeta_k)$ ($phi.alt in C_c^infinity((-infinity, 0))$, extended by $0$ on $[0, infinity)$), expanding
$
  -2 eta sin(u / zeta_k + eta u) e^(i s / zeta_k) = -i eta e^(i(s - u) / zeta_k) e^(-i eta u) + i eta e^(i(s + u) / zeta_k) e^(i eta u),
$
substituting $v = s - u$ (so $s = v + u$ and $s + u = v + 2 u$), and applying Fubini's theorem (justified by the integrable majorant $C e^(-u) |phi.alt(v + u)|$) yields two terms. The first term equals $integral_(-infinity)^0 x_1(v / zeta_k) e^(i v / zeta_k) (-2 i eta integral_0^infinity e^(-(1 + i eta) u) phi.alt(v + u) d u) d v$, which converges by (5.6) and Fubini's theorem to $integral_(-infinity)^0 phi.alt(s)(-i eta (K_eta P_0)(s)) d s$ (since $2 hat(X)_0(v, 1) = P_0(v)$). In the second term, the inner $u$-integral $I_k(v) := integral_0^infinity e^(-(1 - i eta) u) phi.alt(v + u) e^(2 i u / zeta_k) d u$ satisfies, upon one integration by parts against $e^(2 i u / zeta_k)$ (with $phi.alt(v + u) = 0$ for large $u$),
$
  I_k(v) = -frac(zeta_k, 2 i) phi.alt(v) - frac(zeta_k, 2 i) integral_0^infinity e^(2 i u / zeta_k) e^(-(1 - i eta) u) (phi.alt'(v + u) - (1 - i eta) phi.alt(v + u)) d u.
$
Integrating $|I_k(v)|$ over $v in (-infinity, 0]$ via Fubini's theorem yields $integral_(-infinity)^0 |I_k(v)| d v <= C_eta zeta_k (norm(phi.alt)_(L^1) + norm(phi.alt')_(L^1)) -> 0$, so multiplying by the bounded factor $x_1(v / zeta_k) e^(i v / zeta_k)$ ($|x_1| <= D(1) = 1$) forces the second term to vanish. Thus
#num-eq("5.9")[$
  P_eta(s) = P_0(s) - i eta (K_eta P_0)(s) quad "for a.e. " s <= 0, thick forall eta in cal(Q).
$]
At $t = 0$, subtracting (5.8) for $omega = 1 - zeta_k delta$ from $omega = 1 + zeta_k delta$ *cancels $x_1(0)$ identically*, leaving
#num-eq("5.10")[$
  x_(1 + zeta_k delta)(0) - x_(1 - zeta_k delta)(0) = integral_0^(zeta_k T_(zeta_k)) (-4 delta e^(-u) cos(delta u) sin(u / zeta_k)) x_1(-u / zeta_k) d u + o(1).
$]
Because $(s, theta) |-> 4 delta e^s cos(delta s) sin theta in L^1((-infinity, 0]; C(bb(T)))$ and $zeta_k T_(zeta_k) -> infinity$, (5.6) passes (5.10) directly to the limit without requiring pointwise trace convergence at $t = 0$:
#num-eq("5.11")[$
  lim_(k -> infinity) ( x_(1 + zeta_k delta)(0) - x_(1 - zeta_k delta)(0) ) = Re ( -2 i delta integral_0^infinity e^(-u) cos(delta u) P_0(-u) d u ).
$]

*Step 4 (Resolvent extension, mollification, and lower-bound recovery).* Since $eta |-> (I - i eta K_eta) P_0$ is continuous from $bb(R)$ into $L^infinity((-infinity, 0]; bb(C))$, density of $cal(Q) subset bb(R)$ extends $norm((I - i eta K_eta) P_0)_infinity <= 1$ to *every* $eta in bb(R)$. Convolving $P_0$ with a smooth one-sided mollifier $rho_epsilon >= 0$ supported in $[0, epsilon]$ ($integral rho_epsilon = 1$) defines smooth $p_epsilon := P_0 * rho_epsilon$ and bounded $f_epsilon := p'_epsilon + p_epsilon$ satisfying $K_eta f_epsilon = ((I - i eta K_eta) P_0) * rho_epsilon$, so $norm(K_eta f_epsilon)_infinity <= 1$ for all $eta in bb(R)$ while $Re(W[f_epsilon](0))$ converges to the right-hand side of (5.11) as $epsilon arrow.b 0$ (Theorem 3(1)). Hence $limsup G_"phys" <= M_(infinity)(delta)$.

Conversely, given $epsilon in (0, 1/4)$, start from a feasible $f_0 in L^infinity((-infinity, 0]; bb(C))$ attaining $Re(W[f_0](0)) >= (1 - epsilon/2) M_(infinity)(delta)$. Applying the normalized smooth past cutoff $chi f_0 / (1 + L)$ of Lemma 3.1(1) (with small slope $L > 0$, preserving $sup_(eta, s) |K_eta(chi f_0 / (1 + L))(s)| <= 1$), convolving from the past with a nonnegative mollifier $rho_sigma in C_c^infinity((0, sigma))$ (which preserves $|K_eta(g * rho_sigma)| = |(K_eta g) * rho_sigma| <= 1$ by convexity and translation invariance while preserving terminal convergence), and rescaling by $(1 - epsilon)$ produces a smooth compactly supported envelope $f in C_c^infinity((-infinity, 0]; bb(C))$ satisfying $sup_(eta in bb(R), s <= 0) |K_eta f(s)| <= 1 - epsilon$ and $Re(K_(+delta) f(0) - K_(-delta) f(0)) >= (1 - 2 epsilon) M_(infinity)(delta)$. Define the real carrier-modulated acceleration with conjugate envelope
#num-eq("5.12")[$
  a_zeta(t) := -2 zeta Re(i overline(f(zeta t)) e^(i t)) = 2 zeta Re(i f(zeta t) e^(-i t)),
$]
which is supported in $[-T_zeta, 0]$ once $zeta T_zeta > sup |"supp" f|$ and obeys $norm(a_zeta)_infinity <= 2 zeta norm(f)_infinity <= R$ for all small $zeta > 0$. Setting $s := zeta t$, $lambda_(plus.minus) := zeta omega - i(1 plus.minus omega_d)$, and $I_(plus.minus)(t) := integral_0^infinity e^(-lambda_(plus.minus) r) f(s - zeta r) d r$, substituting $tilde(h)_omega(r) = (1/(2 i omega_d))(e^((-zeta omega + i omega_d) r) - e^((-zeta omega - i omega_d) r))$ into Duhamel's integral and integrating $I_(plus.minus)$ once by parts in $r$ (using compact support of $f$ at $r -> infinity$) yields the exact identities
#num-eq("5.13")[$
  x_omega[a_zeta](t) = frac(zeta, omega_d) Re [ e^(-i t) (I_-(t) - I_+(t)) ], quad I_(plus.minus)(t) = frac(f(s), lambda_(plus.minus)) - frac(zeta, lambda_(plus.minus)) integral_0^infinity e^(-lambda_(plus.minus) r) f'(s - zeta r) d r.
$]
Since $Re(lambda_(plus.minus)) = zeta omega > 0$ and $zeta integral_0^infinity |f'(s - zeta r)| d r <= norm(f')_(L^1)$, (5.13) gives the uniform bound $|I_(plus.minus)(t)| <= (norm(f)_infinity + norm(f')_(L^1)) / |lambda_(plus.minus)|$ (including boundary terms) for all $t <= 0$, $omega > 0$, and $zeta in (0, 1)$. Evaluating $|x_omega[a_zeta](t)| <= D(omega)$ across three frequency zones uniformly in $t in [-T_zeta, 0]$:
(a) on the resonant core $|omega - 1| <= K zeta$ ($omega = 1 + zeta eta$), $omega_d - 1 = eta zeta + O_K(zeta^2)$ gives $lambda_- / zeta = 1 + i eta + O_K(zeta)$ while $|lambda_+| >= 1 + omega_d >= 1$; changing to $u = zeta r$ in $(zeta/omega_d) I_-(t)$ and applying the uniform bound to $I_+(t)$ yields $x_(1 + zeta eta)[a_zeta](t) = Re(e^(-i t) K_eta f(zeta t)) + O_K(zeta)$, which stays $< 1 - epsilon/2 <= D(omega)$ for small $zeta$ (by continuity $D(1) = 1$) and satisfies $x_(1 + zeta delta)[a_zeta](0) - x_(1 - zeta delta)[a_zeta](0) -> Re(K_(+delta) f(0) - K_(-delta) f(0))$;
(b) on the bounded off-resonant band ${ omega in [omega_"min", omega_"hi"] : |omega - 1| > K zeta }$, for $zeta <= min(1/2, K/(2 omega_"hi"))$ we have $omega_d >= (1/2) omega_"min"$, $|lambda_+| >= 1$, and $|lambda_-| >= |omega_d - 1| >= |omega - 1| - omega_"hi" zeta^2 >= (1/2) K zeta$, so (5.13) gives $|x_omega[a_zeta](t)| <= (2 / omega_"min") (norm(f)_infinity + norm(f')_(L^1)) (2/K + zeta) < min_([omega_"min", omega_"hi"]) D$ for $K$ sufficiently large and $zeta$ sufficiently small;
(c) on the high-frequency tail $omega > omega_"hi" := max(2, 2/omega_"min")$, for $zeta <= 1/2$ we have $omega_d >= (sqrt(3)/2) omega$ and $|lambda_(plus.minus)| >= |omega_d plus.minus 1| > (1/3) omega$, so (5.13) gives $|x_omega[a_zeta](t)| <= 4 sqrt(3) zeta (norm(f)_infinity + norm(f')_(L^1)) / omega^2 <= d / (1 + omega^2) <= D(omega)$ for all small $zeta > 0$, using (5.4).
Thus $a_zeta$ is feasible for all sufficiently small $zeta$, yielding $liminf G_"phys" >= (1 - 2 epsilon) M_(infinity)(delta)$. Letting $epsilon arrow.b 0$ proves (5.5). #h(1fr) $square$

Notice the clean division of roles in (5.4): odd harmonic points $n in {3, 5, 7, dots} subset J$ are what enter the upper bound (Step 2), whereas the tail floor $D(omega) >= d / (1 + omega^2)$ is what absorbs the $O(zeta / omega^2)$ nonresonant response of the smooth recovery signal (Step 4)—a condition automatically satisfied by both Eurocode 8 and ASCE 7-22 elastic displacement spectra since $S_(D e)(omega) ~ S_a(0) / omega^2$ as $omega -> infinity$.

// =============================================================================
// Section 6: Monotonicity, SRSS Threshold, Certificates, and Lean 4
// =============================================================================
= 6. Monotonicity, SRSS Threshold, Interval Certificates, and Lean 4 Formalization

== 6.1 Analytic Structure and First SRSS Crossing Bracket

#statement-block("Theorem 6 (Dilation Monotonicity, Continuity, and Analytic SRSS Bracket — Lean 4: Envelope.lean, Threshold.lean)")[
  + *(Dilation monotonicity.)* For every symmetric set family $E_K$ ($K in {2, 3, infinity}$), $delta |-> M_K(delta)$ is nondecreasing on $(0, infinity)$.
  + *(Continuity.)* The full-spectrum curve $M_infinity$ is globally $2$-Lipschitz on $[0, infinity)$ with $M_(infinity)(0) = 0$: $|M_(infinity)(delta_1) - M_(infinity)(delta_2)| <= 2 |delta_1 - delta_2|$. Moreover, the three-oscillator curve $M_3$ is continuous on $(0, infinity)$.
  + *(Analytic first SRSS crossing bracket and EC8 $0.7$-SRSS violation.)* At $delta = 2$, $M_(infinity)(2) >= 6 / sqrt(17) > sqrt(2)$. Consequently, the first full-spectrum SRSS crossing $delta_infinity^"SRSS" := inf { delta > 0 : M_(infinity)(delta) >= sqrt(2) }$ and the first three-oscillator crossing $delta_3^"SRSS" := inf { delta > 0 : M_3(delta) >= sqrt(2) }$ satisfy strictly
    #num-eq("6.1")[$
      1 < delta_3^"SRSS" <= delta_infinity^"SRSS" < 2.
    $]
    Moreover, at $delta = 1$, even the unit midpoint tone $f equiv 1$ strictly violates Eurocode 8's $0.7$-SRSS rule: $M_(infinity)(1) >= L(1) = 1 > 0.7 sqrt(2) approx 0.98995$.
]

*Proof.*
*(1)* Given $c >= 1$ and any feasible $f$ at detuning $delta$, set $g(t) := c e^((c - 1) t) f(c t)$ for $t <= 0$. Substituting $v = c u$ in (3.2) yields the exact scaling identity
#num-eq("6.2")[$
  K_(c eta) g(t) = e^((c - 1) t) K_eta f(c t) quad forall t <= 0, thick eta in bb(R).
$]
Because $e^((c - 1) t) <= 1$ for $t <= 0$ and $e^0 = 1$ at $t = 0$, $g$ remains feasible at detuning $c delta$ while preserving $|W[g](0)| = |W[f](0)|$. Hence $M_K(c delta) >= M_K(delta)$.

*(2)* For any $f in L^infinity((-infinity, 0]; bb(C))$ and any $eta, nu in bb(R)$, subtracting the ODEs (or applying Fubini's theorem to (3.2)) yields the resolvent identity $K_eta f - K_nu f = -i(eta - nu) K_eta(K_nu f)$. Since $norm(K_eta)_(L^infinity -> L^infinity) <= 1$, $norm(K_eta f - K_nu f)_infinity <= |eta - nu| norm(K_nu f)_infinity$. For $f$ feasible on $E_infinity = bb(R)$, $norm(K_nu f)_infinity <= 1$, so applying this at $plus.minus delta_1$ and $plus.minus delta_2$ yields $||W_(delta_1)[f](0)| - |W_(delta_2)[f](0)|| <= 2 |delta_1 - delta_2|$; taking suprema proves $M_infinity$ is $2$-Lipschitz (with $M_(infinity)(0) = 0$). For $M_3$ at distinct $delta, delta' > 0$ with $h := |delta' - delta|$, any $E_3(delta)$-feasible $f$ satisfies $norm(K_(plus.minus delta') f - K_(plus.minus delta) f)_infinity <= h norm(K_(plus.minus delta) f)_infinity <= h$, hence $norm(K_(plus.minus delta') f)_infinity <= 1 + h$ and $norm(K_0 f)_infinity <= 1 <= 1 + h$. Rescaling $tilde(f) := f / (1 + h)$ yields an $E_3(delta')$-feasible input with $|W_(delta')[tilde(f)](0)| >= (|W_delta[f](0)| - 2 h)/(1 + h)$, so $M_3(delta') >= (M_3(delta) - 2 h)/(1 + h)$. Interchanging $delta$ and $delta'$ proves continuity of $M_3$ on $(0, infinity)$.

*(3)* At $delta = 2$, consider the real cosine input $f(t) = (3/2) cos(2t + alpha) = (3/4)(e^(i(2t + alpha)) + e^(-i(2t + alpha)))$. By (3.2),
$
  |K_eta f(t)| <= frac(3, 4) ( frac(1, sqrt(1 + (eta - 2)^2)) + frac(1, sqrt(1 + (eta + 2)^2)) ) < 1 quad forall eta in bb(R),
$
since the parenthesized sum is at most $1/sqrt(2) + 1/sqrt(5) < 1.155 < 4/3$ for $|eta| <= 1$, and at most $1 + 1/sqrt(10) < 1.317 < 4/3$ for $|eta| >= 1$. Because $f$ is real, $K_(-2) f = overline(K_2 f)$, so writing $C := 1 - (1 + 4i)^(-1) = 4i/(1 + 4i)$ gives
$
  K_2 f(0) - K_(-2) f(0) = frac(3, 4) ( -C e^(i alpha) + overline(C e^(i alpha)) ) = -frac(3, 2) i Im(C e^(i alpha)).
$
Choosing $alpha = arg(1 + 4i)$ yields $C e^(i alpha) = 4i / sqrt(17)$, hence $K_2 f(0) - K_(-2) f(0) = -6i / sqrt(17)$ and $|K_2 f(0) - K_(-2) f(0)| = 6 / sqrt(17) approx 1.45521 > sqrt(2) approx 1.41421$. Combining $M_(infinity)(1) <= M_3(1) < sqrt(2)$ (Theorem 3(3)), continuity of both $M_3$ and $M_infinity$ (Part 2), and $M_3(2) >= M_(infinity)(2) > sqrt(2)$ yields (6.1). Finally, $1^2 = 100/100 > 98/100 = (0.7 sqrt(2))^2$. #h(1fr) $square$

== 6.2 Four Zero-Tolerance Computer-Assisted Interval Certificate Packages

To pin the slow-envelope curve $M_(infinity)(delta)$ at benchmark detunings, establish strict separation $M_(infinity)(1) < M_3(1)$, narrow the first SRSS crossings (6.1), and quantify finite-damping ($zeta = 5\%$) periodic steady-state lower bounds on $G_("per")((0, infinity), D, T_"per")$ (2.5) under code-shaped spectra over $T in (0, infinity)$, we construct exact rational witnesses and dual measures in `code/compute_certificates.py` (`code/certificates.json`, SHA-256 `ecb42c54d94a2177b23786c204e4b03a2d9ea99f162c2f52bbcd8817623fa3d5`) and verify every inequality independently in the standalone script `code/verify_seismic_joint.py`. The verifier imports nothing from the generator, hardcodes all theorem specifications independently of the JSON payload (checking exact rational detunings, modes, damping, periods, spectrum IDs, harmonic counts, and targets via Python `Fraction`, with `--check-release` enforcing the frozen digest and `mpmath` version), uses explicit `RuntimeError` checks safe under `python3 -O`, and performs outward-rounded interval arithmetic via `mpmath.iv` (`iv.dps = 30`; tested under `mpmath 1.4.1`, whose interval context forms part of the trusted computational base).

- *Primal slow-envelope verification (continuous piecewise-linear $p(t)$).* Representing $q(tau) := p(-tau)$ as continuous piecewise-linear with exact rational nodes $q_0, dots, q_(N-1)$ on $[0, T]$ ($q equiv 0$ on $[T, infinity)$) gives $Z_eta(-tau) = i q(tau) + eta K_eta p(-tau) = i q(tau) + eta integral_0^infinity e^(-(1+i eta) u) q(tau + u) d u$ in closed form with zero jump discontinuities. Integration by parts twice proves the exact high-frequency tail $|Z_eta(t)| <= (M_0 + M_1 + V_1) / sqrt(1 + eta^2)$ ($M_0 = norm(p)_infinity$, $M_1 = norm(p')_infinity$, $V_1 = "TV"(p')$), certifying all $eta >= eta_"max"$ analytically. On $[0, eta_"max"] times [0, T]$, the verifier uses de-rotated cumulative sums (eliminating interval rotation wrapping), exact second-order Taylor enclosures of $|Z_eta|^2$ in $eta$, exact flat-segment ODE monotonicity ($d / (d t) |Z_eta| <= M_0 - |Z_eta| < 0$ whenever $|Z_eta| > M_0$ and exact rational nodes satisfy $q_k = q_(k+1)$), and the $eta$-independent ODE radial barrier $|d / (d t) |Z_eta|| <= |p'_k| + M_0 + 1$ whenever $|Z_eta| <= 1$.

- *Dual slow-envelope verification (continuous piecewise-linear hat densities).* Writing $W(0) = 2 delta integral_0^infinity e^(-tau) cos(delta tau) q(tau) d tau$ and integrating $Re(e^(-i theta) Z_eta(-s)) <= 1$ against continuous piecewise-linear hat weights $psi_i(s)$ on strictly increasing rational nodes starting at exact $0$ yields the unconditional upper bound
  #num-eq("6.3")[$
    M_(infinity)(delta) <= sum_p sqrt(alpha_p^2 + beta_p^2) A_p + integral_0^(T_"eval") |R(tau)| d tau + C_"tail" e^(-T_"eval"),
  $]
  where $A_p = integral psi_(i_p)(s) d s$ and the adjoint residual $R(tau)$ is integrated rigorously over all of $[0, T_"eval"]$ via the exact mean-value bound $integral_(a_m)^(b_m) |R(tau)| d tau <= |R(tau_m)| h_m + (1/4) sup_([a_m, b_m]) |R'| h_m^2$ plus the analytical tail $C_"tail" e^(-T_"eval")$ ($T_"eval" = 14$).

- *Finite-damping periodic steady-state multi-harmonic verification.* For $T_"per"$-periodic $a(t) = sum_(m=1)^(12) (c_m cos(m Omega_"per" t) + s_m sin(m Omega_"per" t))$ ($Omega_"per" = 2 pi / T_"per"$, $T_"per" > 0.24" s"$) with exact rational coefficients, we certify periodic steady-state feasibility $|x_omega^"per"(t)| < S_d(2 pi / omega)$ for (2.5) across *all* $T in (0, infinity)$ on: (i) the short-period tail $T in (0, 0.02" s"]$ via $omega^2 |x_omega^"per"(t)| <= norm(a)_infinity + sum_m A_m sqrt(r_m^4 + 4 zeta^2 r_m^2) / (1 - r_m^2) < S_a(0)$ ($r_m = Omega_m / omega_"hi"$), (ii) the long-period tail $T in [T_"max", infinity)$ via $sum_m A_m / (Omega_m^2 - omega_"lo"^2) < S_d^"plat"$, and (iii) $[0.02" s", T_"max"] times [0, T_"per"]$ via adaptive 2D mean-value branch-and-bound split at exact spectrum corners. Two standard piecewise-smooth target shapes are certified: (a) the four-branch EN 1998-1:2004 §3.2.2.2 Type-1 Soil C spectrum continued at constant spectral displacement $S_d^"plat" = 2.5 T_C T_D / (4 pi^2) approx 0.07599$ for $T >= T_D = 2" s"$ (note that EN 1998-1:2004 §3.2.2.2 defines its fourth branch through $4" s"$ while informative Annex A introduces a long-period reduction over $T_E = 6" s"$ to $T_F = 10" s"$ down to $d_g = 0.025 a_g S T_C T_D = 0.0300$, which is *not* enforced in Package 4); and (b) the two-period ASCE/SEI 7-22 §11.4.5.2 design spectrum ($S_"DS" = 1, S_"D1" = 0.6, T_0 = 0.12" s", T_S = 0.60" s", T_L = 8" s"$, where §11.4.5 takes the multi-period spectrum as default).

#captioned-table(breakable: false)[
  *Table 1.* Directed-rounded interval-certified slow-envelope bounds (`verify_seismic_joint.py`, `mpmath.iv`, `dps = 30`, exact rational inputs) establishing Packages 1--3. Lower bounds are rounded downward and upper bounds upward; all squared comparisons against $sqrt(2)$ are tested strictly against exact integer $2$.
][
  #table(
    columns: 5,
    align: (left, center, right, right, left),
    table.header(
      [*Package / Quantity*], [*$delta$*], [*Cert. LB ($<=$)*], [*Cert. UB ($>=$)*], [*Established Mathematical Claim*],
    ),
    [Pkg 1: $M_(infinity)(1/2)$], [$1/2$], [$0.821918 > 41/50$], [$0.828741 < 829/1000$], [Strictly beats $L(1/2) = 0.8000$; $< B_3(1/2) = 0.8346$],
    [Pkg 1: $M_(infinity)(2)$], [$2$], [$1.663189 > 33/20$], [$1.706406 < 171/100$], [$> 1.176times$ SRSS ($> 1.680times$ EC8 $0.7$-SRSS)],
    [Pkg 2: $M_(infinity)(1)$ vs. $M_3(1)$], [$1$], [$1.273432$ ($M_infinity$)], [$1.286780 < 129/100$], [$1 < M_(infinity)(1) < 129/100 < 13/10 < 1.301730 <= M_3(1) < sqrt(2)$],
    [Pkg 3: $M_(infinity)(6/5)$], [$6/5$], [---], [$1.405978$ (sq $<= 1.977$)], [Proves $delta_infinity^"SRSS" > 6/5 = 1.20$ strictly],
    [Pkg 3: $M_(infinity)(31/25)$], [$31/25$], [$1.416773$ (sq $>= 2.007$)], [---], [Proves $delta_infinity^"SRSS" < 31/25 = 1.24$ strictly],
    [Pkg 3: $M_3(59/50)$], [$59/50$], [$1.420164$ (sq $>= 2.016$)], [---], [Proves $delta_2^"SRSS" = 1 < delta_3^"SRSS" < 1.18 < 1.20 < delta_infinity^"SRSS"$],
  )
]

#captioned-table(breakable: false)[
  *Table 2.* Package 4: Directed-rounded periodic steady-state $T in (0, infinity)$ certified $zeta = 5\%$ 12-harmonic witness lower bounds on $G_("per")((0, infinity), D, T_"per")$ (2.5) (with witness forcing period $T_"per" > 0.24" s"$) for the four-branch EN 1998-1:2004 §3.2.2.2 Type-1 Soil C constant-displacement continuation ($T_B = 0.20" s", T_C = 0.60" s", T_D = 2.00" s"$, $a_g S = 1$) and the two-period ASCE 7-22 §11.4.5.2 spectrum ($S_"DS" = 1, S_"D1" = 0.6, T_0 = 0.12" s", T_S = 0.60" s", T_L = 8.0" s"$). Optimality of these witnesses is not claimed.
][
  #table(
    columns: 7,
    align: (left, center, center, right, right, right, right),
    table.header(
      [*Target Spectrum Shape*], [*$(T_1, T_2)$*], [*$T_"per"$*], [*$G / "SRSS"$*], [*$G / (0.7 "SRSS")$*], [*$G / "ABS"$*], [*Cert. LB*],
    ),
    [EC8 §3.2.2.2 Soil C (const. $S_d$)], [$(1.2, 0.6)$], [$4.8" s"$], [$1.310546$], [$1.87220$], [$97.68\%$], [$> 13/10$],
    [EC8 §3.2.2.2 Soil C (const. $S_d$)], [$(1.0, 0.5)$], [$4.0" s"$], [$1.271445$], [$1.81635$], [$97.22\%$], [$> 127/100$],
    [ASCE 7-22 §11.4.5.2], [$(1.2, 0.6)$], [$4.8" s"$], [$1.309893$], [$1.87127$], [$97.63\%$], [$> 13/10$],
  )
]

Table 2 establishes certified deterministic lower bounds on the periodic steady-state optimum (2.5): at $(T_1, T_2) = (1.2, 0.6)" s"$ ($zeta = 5\%$) under *either* the four-branch EN 1998-1:2004 §3.2.2.2 Type-1 Soil C constant-displacement continuation or the two-period ASCE 7-22 §11.4.5.2 design spectrum enforced across *all* periods $T in (0, infinity)$ (including the zero-period PGA anchor and infinite-period PGD plateau), the exhibited $T_"per" = 4.8" s"$ witnesses achieve $97.63\%$--$97.68\%$ of $D_1 + D_2$ ($1.309893times$--$1.310546times$ unreduced SRSS, $1.87127times$--$1.87220times$ Eurocode 8 $0.7$-SRSS; Figure 2(b)), while the $T_"per" = 4.0" s"$ witness at $(1.0, 0.5)" s"$ achieves $97.22\%$ of $D_1 + D_2$ ($1.271445times$ SRSS, $1.81635times$ $0.7$-SRSS). Thus at $(1.2, 0.6)" s"$ the common full-spectrum constraint reduces $G_"per"$ by at most $2.4\%$ below $D_1 + D_2$. (Realizing the same full-line witnesses under finite-horizon rest-start initial conditions (2.3) without violating the arbitrarily slow long-period tail remains open.)

#figure(
  image("figures/fig1_slow_envelope_hierarchy.svg", width: 100%),
  caption: [Universal slow-envelope hierarchy and exponential contact. (a) Analytic curves $M_2(delta) = sqrt(2) G_("DDC")(delta)$, $B_3(delta)$, $L(delta)$, and $G_("DDC")(delta)$, together with sampled primal--dual envelopes for $M_3(delta)$ and $M_(infinity)(delta)$ across a 14-point detuning grid; standalone zero-tolerance interval certification (Table 1) is established at the discrete detunings $delta in {1/2, 1, 6/5, 31/25, 2}$ (plus $M_3$ at $59/50$), pinning $delta_infinity^"SRSS" in (1.20, 1.24)$. (b) Semilogarithmic comparison of Theorem 4's analytic bounds $M_(infinity)(delta) - L(delta) = Theta(delta^2 e^(-pi/(2 delta)))$ against sampled primal--dual excess values and the polynomial gap $M_2(delta) - L(delta) ~ delta^3$.],
) <fig:hierarchy>

#figure(
  image("figures/fig2_unequal_and_witnesses.svg", width: 100%),
  caption: [Unequal-ordinate geometry and finite-damping periodic steady-state witnesses. (a) Exact two-oscillator ratio $M_2(delta; d_+, d_-) / sqrt(d_+^2 + d_-^2)$ from Theorem 2 across radius ratios $rho = d_- / d_+ in {1.0, 0.7, 0.5, 0.3}$, marking both the cap-to-interior regime transition $delta = sqrt(1 - rho^2)/(2 rho)$ (hollow diamonds) and the exact AM--GM SRSS crossing $delta_2^"SRSS" = (1 + rho^2)/(2 rho)$ (filled circles). (b) Certified periodic steady-state $T in (0, infinity)$ 12-harmonic witness (Package 4) riding strictly beneath the four-branch EN 1998-1:2004 §3.2.2.2 Type-1 Soil C constant-displacement continuation ($zeta = 5\%$) while attaining $1.311times$ SRSS ($1.872times$ EC8 $0.7$-SRSS, $97.7\%$ of $D_1 + D_2$) at $(1.2" s", 0.6" s")$.],
) <fig:witnesses>

#figure(
  image("figures/fig3_physical_counterexample.svg", width: 100%),
  caption: [Fixed-band third-harmonic peak clipping (Theorem 5A). (a) Steady peak displacement $max_t |x_omega(t)|$ at $zeta = 0.005$ for $x_1(t) = 1.01 cos t - 0.02 cos 3t$: the response equals the limiting ceiling $0.99$ at $omega = 1, t = 0$ and remains strictly below $1$ across the design band $J = [0.9, 1.1]$ (finite-damping peak $approx 0.99002 < 1$ near $omega approx 0.99997$), at the cost of an off-band resonance peak $|x_3| approx 1.78 > 1$ at $omega = 3$ (which global coverage $J = [omega_"min", infinity)$ eliminates). (b) Convergence as $zeta arrow.b 0$ of the feasible and rescaled physical relative peaks at $delta = 1/4$ strictly above $B_3(1/4) >= M_(infinity)(1/4)$.],
) <fig:counterexample>

== 6.3 Machine-Checked Lean 4 Formalization Scope

Our Lean 4 library `SeismicJointSeparation/` (`leanprover/lean4:v4.34.1`, Mathlib `v4.34.1`, `autoImplicit = false`; 3,926 lines across five submodules plus a 5-line root import `SeismicJointSeparation.lean`, totaling 3,931 lines) contains *50 `theorem` declarations* and *67 supporting `lemma` declarations* (117 proved propositions total) with *zero `sorry`*, *zero warnings*, and live `#print axioms` across all 50 theorems depending strictly on `{propext, Classical.choice, Quot.sound}`:

- `Envelope.lean` (920 lines, 15 `theorem`s): causal operator $K_eta$, $L^infinity$-input contraction bound from the kernel's unit $L^1$ norm (`norm_K_le`), $C^1$ ODE, phase-rotated symmetrization (Lemma 3.1(2)), resolvent identity and $2$-Lipschitz operator/difference bounds (Theorem 6(2) for $M_infinity$), and smooth past-cutoff identity and uniform bound (Lemma 3.1(1)).
- `Endpoint.lean` (943 lines, 15 `theorem`s): parallelogram radial inequality, Lyapunov barrier comparison, equal-radius upper bound for continuous bounded inputs (`M2_upper_bound_K`), pointwise rigidity implication under a derivative hypothesis (`M2_rigidity`), midpoint-tone attainment and violation, single-tone feasible realization of the unequal-radius closed form (`M2_unequal_closed`, `M2_unequal_geom_case1/2`), forward equality at $delta_2^"SRSS"$ (`delta2_srss_exact`), and the limiting $sqrt(2)$ DDC/CQC identity (`rho_cqc_tendsto`, `ddc_limit_identity`).
- `Midpoint.lean` (512 lines, 6 `theorem`s): exact midpoint-filter convolution identity, exact closed-form half-wave Laplace integral giving $B_3(delta)$, uniform $4 delta^2 e^(-pi/(2 delta))$ upper contact bound, and strict separation $B_3(1/2) < M_2(1/2)$ (Theorem 3(1)--(2)).
- `Bump.lean` (1,118 lines, 6 `theorem`s): explicit $C^1$ bump $phi(s) = 16 s^2 (1 - s)^2$, total variation $"TV"(phi) = 2$, uniform full-continuum feasibility $|K_eta f(t)| <= 1$ for all $(eta, t) in bb(R)^2$, strict improvement of the bump witness over $L(delta)$ for every $delta > 0$, and the explicit lower bound `c_bump := 1/180` multiplying $delta^2 e^(-pi/(2 delta))$ for $0 < delta <= 1$ (Theorem 4).
- `Threshold.lean` (433 lines, 8 `theorem`s): exact dilation scaling, norm nonincrease on $(-infinity, 0]$, and terminal value preservation at $t = 0$ (`dilation_identity`, `dilation_norm_le`, `dilation_at_zero`), feasible analytic full-spectrum witness attaining $6/sqrt(17) > sqrt(2)$ at $delta = 2$, single-tone EC8 $0.7$-SRSS violation at $delta = 1$, and the algebraic third-harmonic clipping bound $A/2 + |(A/2) cos theta - b cos 3 theta| <= 99/100$ and scalar overshoot $B_3(1/4) < 1.01 L(1/4)$ (`third_harmonic_sup_eq`, `third_harmonic_beats_B3`).

We keep the formal verification boundary strictly transparent: the following analytical steps are proved on paper in Sections 2--6 and are *not* formalized in Lean 4: Hahn--Banach/Riesz duality (Theorem 1); the measurable $L^infinity$ extension of `M2_upper_bound_K`, the unequal-radius global upper bound (backward barrier) and converse of $delta_2^"SRSS"$, and the full past a.e. rigidity conclusion of Theorem 2; Arzelà--Ascoli compactness for $M_3 < M_2$ (Theorem 3(3)); physical ramp recovery and the $liminf$ conclusion in Theorem 5A; weak two-scale convergence (Theorem 5B); optimization-level monotonicity/continuity statements derived from the formalized operator identities in Theorem 6; and the four `mpmath.iv` interval certificate packages (Tables 1--2).

// =============================================================================
// Section 7: Empirical Validation on 149 Real Historical Earthquakes
// =============================================================================
= 7. Empirical Benchmark on 149 Real Historical Strong-Motion Accelerograms

To evaluate how deterministic relative-displacement exceedances behave across recorded seismicity, we analyze a frozen catalog of *149 genuinely recorded horizontal strong-motion accelerograms* from *21 major historical earthquakes* (`earthquake-benchmark/data/real_catalog_waveforms.npz`, with per-record station/network provenance, resampling/processing metadata, pulse labels, and SHA-256 digests archived in `catalog_manifest.json`; zero synthetics), assembled from the Engineering Strong-Motion (ESM) database @Luzi2016 @ESMv3, GeoNet New Zealand, EarthScope/IRIS, SCEDC, and NCEDC, including *52 paired two-component horizontal stations* (88 near-fault pulse records, 61 non-pulse records; resampled uniformly to $Delta t = 0.01" s"$).

*Numerical integration, peak refinement, and classification sensitivity.* Each linear SDOF trajectory is marched on the piecewise-linear acceleration samples via the exact Nigam--Jennings discrete transition operator @NigamJennings1969 (verified to $< 10^(-13)$ against direct scalar recurrence). Between samples, every sign change in the discrete relative or individual velocity is refined by 18 steps of vectorized bisection, followed by free-decay ringdown marching after shaking stops until the remaining envelope falls below $10^(-6)$ of the peak. Because endpoint-sign bisection alone does not formally exclude multiple extrema inside a single $Delta t = 0.01" s"$ step, we independently verified classification stability across all 11 Table 3 pairs $times$ 149 records ($1,639$ cases, a subset of the 45 Figure 4(a) pairs) by (i) $4times$ exact piecewise-linear sub-stepping at refined step $h_"ref" = Delta t / 4 = 0.0025" s"$, yielding zero flips for $> "SRSS"$, $> 0.7 "SRSS"$, and both one-sided thresholds ($max |Delta(G/"SRSS")| = 1.64 times 10^(-11)$), and (ii) combining the refined-grid second-derivative interpolation bound $B h_"ref"^2 / 8 = B (Delta t / 4)^2 / 8$ (using oscillator-ODE acceleration bounds $B_j$ on $|dot.double(x)_j|$ and $B_1 + B_2$ on $|dot.double(x)_1 - dot.double(x)_2|$) with the sum of individual free-decay envelopes after ringdown truncation, confirming $0/1,639$ ambiguous $> "SRSS"$ or $> 0.7 "SRSS"$ classifications on the Table 3 pairs. Because a physical seismic joint closes in one direction for a fixed building ordering, we report two-sided $G_k = max_t |x_1(t) - x_2(t)|$ as well as both signed one-sided gaps $G_k^+ = max_t (x_1(t) - x_2(t))$ and $G_k^- = max_t (x_2(t) - x_1(t))$ pooled across recorded component polarities.

*Three distinct empirical comparisons.* Because each protocol tests a different aspect of the problem, we separate them cleanly:
(A) *Record-own-spectrum ratios* $G_k / "SRSS"_k$, $G_k^(plus.minus) / "SRSS"_k$, $G_k / G_("DDC", k)$, and $G_k / (D_(k 1) + D_(k 2))$ (invariant under positive amplitude scaling) across a frozen 10-period ($45$-pair) grid $T in {0.3, 0.5, 0.6, 0.8, 1.0, 1.2, 1.5, 2.0, 2.5, 3.0}" s"$—explicitly marking the four pairs $(0.5, 1.0)$, $(0.6, 1.2)$, $(1.0, 2.0)$, and $(1.0, 1.2)" s"$ inspected during initial exploration—with record-weighted and 21-event-clustered summaries, leave-one-event-out (LOO) ranges, and 2,000-replicate event-cluster bootstrap $95\%$ intervals (measuring sensitivity to the 21 sampled events rather than site-hazard probabilities). Note that at $zeta = 5\%$, the 45 pairs span $delta in [20/11, 180/11] approx [1.82, 16.36]$ (minimum at $(0.5, 0.6)$, $(1.0, 1.2)$, and $(2.5, 3.0)" s"$; maximum at $(0.3, 3.0)" s"$), and individual records have unequal ordinates $D_(k 1) != D_(k 2)$; thus Comparison A measures the empirical *detuning association* across $delta in [1.82, 16.36]$ rather than directly bracketing the equal-ordinate continuum crossing $delta_infinity^"SRSS" in (1.20, 1.24)$.
(B) *Sampled-grid amplitude-scaled recorded motions*: scaling each record by $c_k := min(S_a^"tar"(0)/"PGA"_k, thick min_(T in cal(G)) D_("tar")(T)/D_k(T))$ over the 105-period discrete grid $cal(G)$ formed by the union of the 10-period evaluation grid and a 95-point geometric grid on $[0.05, 4.0]" s"$ (so $cal(G)$ contains every evaluation period and $c_k a_k$ satisfies the target envelope on $cal(G)$ and at PGA, with equality at either PGA or an active period in $cal(G)$, providing sampled-grid empirical witnesses rather than continuum-certified bounds); and
(C) *Code-inspired hazard-suite scaling*: 200 event-stratified 7-record suites enforcing the Eurocode 8 §3.2.3.1.2(4) $90\%$ mean-spectrum floor over $[0.2 T_s, 2.0 T_l]$ (and mean $"PGA" >= a_g S$) and 200 event-stratified 11-pair RotD100 suites enforcing the ASCE 7-22 Ch. 16 $90\%$ mean-spectrum floor over $[0.2 T_s, 2.0 T_l]$, reported alongside achieved mean individual ordinates $overline(D)_1 / D_("tar", 1)$ and $overline(D)_2 / D_("tar", 2)$. Full regulatory compliance under EC8 §3.2.3.1.3 / §4.3.3.4.3 or ASCE 7-22 §§16.2.1--16.2.3 additionally requires tectonic, magnitude--distance, site-class, and hazard-level qualification not imposed here; note also that a $90\%$ suite-mean floor imposes no upper cap on individual spectral ordinates, so part of any target-SRSS exceedance reflects achieved mean ordinates $overline(D)_j > D_("tar", j)$.

#captioned-table(breakable: false)[
  *Table 3.* Comparison A (record-own-spectrum ratios, $zeta = 5\%$, 149 real records from 21 earthquakes, including all five $2:1$ period pairs on the 10-period grid). Pairs marked $dagger$ were inspected during initial exploration; all 45 pairs appear in Figure 4(a). Brackets show 2,000-replicate event-cluster bootstrap 95% CIs for the record-weighted rate; event-weighted rates appear after the slash. The final column lists the SRSS maximizer and the pair-wide maximum $G_k/(D_(k 1)+D_(k 2))$ (marked $*$ where attained by a distinct record).
][
  #table(
    columns: 7,
    align: (center, right, left, right, center, right, left),
    table.header(
      [*$(T_s, T_l)$ (s)*], [*$delta$*], [*2-sided $>$ SRSS (Rec [CI] / Ev)*], [*$>0.7$*], [*1s+/1s$-$*], [*Max*], [*Max SRSS Record (Max/ABS)*],
    ),
    [$(1.0, 1.2)^dagger$], [$1.82$], [5/149 (3.4% [1.2, 6.0] / 2.9%)], [117], [3 / 4], [$1.043$], [`anchorage2018_AK_GLI_HNE` (0.738)],
    [$(2.5, 3.0)$], [$1.82$], [4/149 (2.7% [0.0, 5.9] / 2.1%)], [98], [3 / 4], [$1.054$], [`christchurch2011_NZ_SHLC_HN1` (0.759)],
    [$(1.2, 1.5)$], [$2.22$], [26/149 (17.4% [10.8, 23.7] / 16.4%)], [132], [22 / 21], [$1.123$], [`duzce1999_A_487_HNN` (0.800\*)],
    [$(0.8, 1.0)$], [$2.22$], [37/149 (24.8% [14.1, 34.8] / 21.0%)], [136], [29 / 28], [$1.169$], [`illapel2015_C_GO04_HNN` (0.833\*)],
    [$(1.5, 2.0)$], [$2.86$], [45/149 (30.2% [23.7, 38.0] / 33.5%)], [139], [39 / 37], [$1.224$], [`southnapa2014_NC_N016_HNN` (0.877)],
    [$(0.3, 0.6)$], [$6.67$], [91/149 (61.1% [51.9, 70.7] / 67.9%)], [149], [52 / 52], [$1.308$], [`southnapa2014_BK_VALB_HN2` (0.961\*)],
    [$(0.5, 1.0)^dagger$], [$6.67$], [108/149 (72.5% [63.1, 79.7] / 66.9%)], [149], [58 / 74], [$1.342$], [`norcia2016_3A_MZ24_HNE` (0.974\*)],
    [$(0.6, 1.2)^dagger$], [$6.67$], [103/149 (69.1% [59.0, 78.4] / 64.5%)], [148], [57 / 74], [$1.333$], [`kaikoura2016_NZ_WTMC_HN1` (0.983\*)],
    [$(1.0, 2.0)^dagger$], [$6.67$], [101/149 (67.8% [61.7, 73.7] / 70.1%)], [148], [60 / 71], [$1.354$], [`christchurch2011_NZ_CCCC_HN2` (0.994)],
    [$(1.5, 3.0)$], [$6.67$], [93/149 (62.4% [53.8, 69.3] / 54.5%)], [148], [56 / 58], [$1.380$], [`southnapa2014_NC_N016_HNN` (1.000\*)],
    [$(1.0, 3.0)$], [$10.00$], [102/149 (68.5% [58.7, 76.8] / 64.0%)], [149], [67 / 67], [$1.347$], [`laquila2009_IT_AQA_HNN` (0.991\*)],
  )
]

*Key empirical findings.*
+ *Strong detuning association across the 45-pair grid (Comparison A).* Across Figure 4(a) and Table 3, record-own SRSS exceedances rise sharply with dimensionless detuning $delta = abs(omega_2 - omega_1) / (2 zeta overline(omega))$. Across all *five* $2:1$ period pairs on the grid—$(0.3, 0.6)$, $(0.5, 1.0)^dagger$, $(0.6, 1.2)^dagger$, $(1.0, 2.0)^dagger$, and $(1.5, 3.0)" s"$ ($delta = 6.67$)—*91--108 of 149* records (*61.1%--72.5%*, event-weighted *54.5%--70.1%*; on the three initially explored pairs marked $dagger$, *101--108/149* or *67.8%--72.5%*, LOO *66.7%--74.5%*) exceed their own SRSS, reaching up to $1.380times$ SRSS at $(1.5, 3.0)" s"$ (`southnapa2014_NC_N016_HNN`; note that for an individual record's own spectrum $D_(k 1)/D_(k 2)$ varies and need not equal $2$, so $G_k/"SRSS"_k$ can exceed the $2:1$ ordinate-ratio ABS reference $3/sqrt(5) approx 1.342$ up to $sqrt(2)$), while *148--149 of 149* (*99.3%--100%*) exceed $0.7$-SRSS. Under pooled signed one-sided gaps ($G_k^+$ / $G_k^-$), *52--60/149* ($G_k^+$) and *52--74/149* ($G_k^-$) exceed SRSS across the five $2:1$ pairs (*143--146/149* exceed $0.7$-SRSS). By contrast, at the close pairs $(1.0, 1.2)^dagger$ and $(2.5, 3.0)" s"$ ($delta = 1.82$), only *4--5 of 149* (*2.7%--3.4%*) exceed SRSS (while 98--117/149 still exceed $0.7$-SRSS and 40/149 exceed DDC at $(1.0, 1.2)" s"$). Varying damping on $(1.0, 1.2)" s"$ produces an analogous shift: $zeta = 2\%$ ($delta = 4.55$) gives *83/149* ($55.7\%$, max $1.199times$), whereas $zeta = 10\%$ ($delta = 0.91$) gives *0/149* (max $0.824times$)—consistent with the theoretical trend, though changing $zeta$ simultaneously modifies each record's individual spectral ordinates and normalization. Near-fault pulse and non-pulse subsets show comparable sample exceedance rates ($68.2\%$ vs. $70.5\%$ at `(0.6, 1.2) s`), indicating that SRSS exceedances in this catalog are not confined to pulse-like motions.

+ *Sampled-grid amplitude-scaled recorded motions (Comparison B).* Scaled using the 105-period grid $cal(G) subset [0.05, 4.0]" s"$ (plus PGA) and evaluated at $(T_s, T_l)$, individual amplitude-scaled historical records still exceed target SRSS: `chichi1999_A_C080_HNN` (controlled at $T approx 0.988" s" in cal(G)$, not PGA) reaches $1.0112times "SRSS"_"tar"$ ($1.445times$ EC8 $0.7$-SRSS) at $(0.5, 1.0)" s"$ under both target spectra, and `pazarcik2023_TK_3138_HNE` (controlled at $T = 1.500" s" in cal(G)$) reaches $1.0497times "SRSS"_"tar"$ ($1.500times$ EC8 $0.7$-SRSS) at $(1.0, 2.0)" s"$ under ASCE 7-22 (while `anchorage2018_AK_GLI_HNE` at $(0.6, 1.2)" s"$ under EC8 is controlled at $T approx 0.184" s" in cal(G)$; 20--32 scaled records exceed $0.7$-SRSS at $2:1$ pairs; Table 4). Because these margins are modest ($1.1\%$ and $5.0\%$) and $c_k$ is evaluated on the discrete 105-period grid $cal(G)$ rather than interval-certified over a continuum, Comparison B is reported as sampled-grid empirical evidence rather than a certified continuum witness.

+ *Code-inspired hazard-suite scaling (Comparison C).* Across 200 event-stratified 7-record EC8-floor suites, the across-suite mean of the 200 suite-mean separations is $1.264times "SRSS"_"tar"$ (5th--95th percentiles $[1.04, 1.60]$) at $(0.6, 1.2)" s"$ ($97.5\%$ of suites $> "SRSS"_"tar"$, $100\%$ $> 0.7 "SRSS"_"tar"$; achieved mean ordinates $overline(D)_1 = 1.18 D_("tar", 1)$, $overline(D)_2 = 1.13 D_("tar", 2)$) and $1.309times$ ($[1.07, 1.68]$) at $(0.5, 1.0)" s"$. Across 200 event-stratified 11-pair RotD100-floor suites, the across-suite mean of the stronger-component suite-mean separations is $1.110times "SRSS"_"tar"$ ($0.942times$ component-averaged) at $(0.6, 1.2)" s"$ ($85.0\%$ of suites $> "SRSS"_"tar"$ on the stronger component; component-average achieved $overline(D)_1 = 0.89 D_("tar", 1)$, $overline(D)_2 = 0.84 D_("tar", 2)$ because RotD100 exceeds individual components).

#captioned-table(breakable: false)[
  *Table 4.* Comparisons B and C ($zeta = 5\%$): recorded motions scaled using the 105-period grid $cal(G) subset [0.05, 4.0]" s"$ (plus PGA) and evaluated at $(T_s, T_l)$ (Comparison B), and 200 event-stratified code-inspired hazard suites (Comparison C). In Comparison C, main values are across-suite means of the 200 suite-mean $G / "SRSS"_"tar"$ ratios, brackets give the 5th--95th percentile range across the 200 suites, and for ASCE 11-pair suites the slash reports stronger-component / component-average across-suite means.
][
  #table(
    columns: 6,
    align: (left, center, right, right, right, left),
    table.header(
      [*Comparison / Target*], [*$(T_s, T_l)$ (s)*], [*$G / "SRSS"_"tar"$*], [*$> "SRSS"_"tar"$*], [*Ach. $(overline(D)_1, overline(D)_2)$*], [*Detail / Best Witness*],
    ),
    [Comp B: EC8 Soil C], [$(0.5, 1.0)$], [$1.0112$ (best)], [2/149 (24 $>$ 0.7)], [$<= 1$ on $cal(G)$], [`chichi1999_A_C080_HNN` (1.445$times$ 0.7)],
    [Comp B: EC8 Soil C], [$(0.6, 1.2)$], [$0.9178$ (best)], [0/149 (20 $>$ 0.7)], [$<= 1$ on $cal(G)$], [`anchorage2018_AK_GLI_HNE` (1.311$times$ 0.7)],
    [Comp B: ASCE 7-22], [$(1.0, 2.0)$], [$1.0497$ (best)], [3/149 (32 $>$ 0.7)], [$<= 1$ on $cal(G)$], [`pazarcik2023_TK_3138_HNE` (1.500$times$ 0.7)],
    [Comp C: EC8 7-rec], [$(0.6, 1.2)$], [$1.264$ [1.04, 1.60]], [97.5% (100% $>$ 0.7)], [$(1.18, 1.13)$], [1-sided+ mean $1.165times$; floor $>= 0.90$],
    [Comp C: EC8 7-rec], [$(0.5, 1.0)$], [$1.309$ [1.07, 1.68]], [98.0% (100% $>$ 0.7)], [$(1.18, 1.32)$], [1-sided+ mean $1.192times$; floor $>= 0.90$],
    [Comp C: EC8 7-rec], [$(1.0, 1.2)$], [$0.961$ [0.75, 1.26]], [33.0% (98.5% $>$ 0.7)], [$(1.15, 1.17)$], [1-sided+ mean $0.941times$; floor $>= 0.90$],
    [Comp C: ASCE 11-pair], [$(0.6, 1.2)$], [$1.110$ / $0.942$], [85.0% (maxc)], [$(0.89, 0.84)$], [RotD100 floor $>= 0.90$; 1-sided+ $0.983times$],
    [Comp C: ASCE 11-pair], [$(0.5, 1.0)$], [$1.102$ / $0.960$], [82.5% (maxc)], [$(0.88, 0.88)$], [RotD100 floor $>= 0.90$; 1-sided+ $0.928times$],
    [Comp C: ASCE 11-pair], [$(1.0, 1.2)$], [$0.889$ / $0.738$], [10.5% (maxc)], [$(0.89, 0.89)$], [RotD100 floor $>= 0.90$; 1-sided+ $0.805times$],
  )
]

#figure(
  image("figures/fig4_earthquake_benchmark.svg", width: 100%),
  caption: [Empirical benchmark across 149 recorded strong-motion accelerograms from 21 historical earthquakes ($zeta = 5\%$). (a) Full frozen 45-pair grid: upper triangle shows the percentage of records with two-sided $G_k > "SRSS"_k$; lower triangle shows the maximum recorded ratio $max_k G_k / "SRSS"_k$. (b) Medians (circles) and maxima or 95th percentiles (arrows) across selected close, moderate, and $2:1$ period pairs (two-sided and pooled one-sided $G_k^+$), EC8-floor 7-record suites, and the certified $1.311times$ EC8 periodic witness against the EC8 $0.7$-SRSS, unreduced SRSS, and $2:1$ ordinate-ratio ABS ($3/sqrt(5) approx 1.342$) reference lines.],
) <fig:benchmark>

*Benchmark scope.* All figures in Tables 3--4 are linear elastic SDOF benchmark exceedances on a single 21-event catalog. Translating them to building-level pounding risk or code calibration additionally involves inelastic period elongation and phase shifting @KasaiJagiasiJeng1996, higher-mode roof-versus-floor displacements, aligned-versus-misaligned slab impact mechanics, site-specific hazard curves, and code performance objectives.

// =============================================================================
// Section 8: Discussion, Engineering Interpretation, and Open Problems
// =============================================================================
= 8. Discussion, Engineering Interpretation, and Open Problems

== 8.1 Scope of Deterministic Bounds for Seismic Separation Rules

Our analytical theorems, zero-tolerance certificates, and 149-record benchmark establish sharp deterministic counterexamples to treating SRSS or $0.7$-SRSS as universal response-spectrum-enforced upper bounds in linear SDOF models, while also clarifying the limits of what linear deterministic bounds alone can prescribe for code design:

+ *Eurocode 8 §4.4.2.7 aligned-floor $0.7$-SRSS reduction.* Even for closely spaced equal-ordinate oscillators at $delta = 1$ (where $M_(infinity)(1) < sqrt(2)$, so unreduced SRSS still bounds the slow-envelope extremum), the *single steady midpoint tone* already attains $L(1) = 1.000 > 0.7 sqrt(2) approx 0.990$. At $zeta = 5\%$ under the four-branch EN 1998-1:2004 §3.2.2.2 constant-displacement continuation, periodic steady-state witnesses achieve $1.872times$ the $0.7$-SRSS gap at $(1.2, 0.6)" s"$ ($1.816times$ at $(1.0, 0.5)" s"$), and 148--149 of 149 recorded motions exceed $0.7$-SRSS on their own spectra across all five $2:1$ pairs. Consequently, the $0.7$ reduction cannot be interpreted as a universal linear displacement-combination bound preventing elastic contact under common-spectrum constraints.

+ *ASCE/SEI 7-22 §12.12.2 and Eurocode 8 unreduced SRSS above $delta_infinity^"SRSS"$.* In the equal-ordinate slow-envelope limit, $M_(infinity)(delta) < sqrt(2)$ for $delta < delta_infinity^"SRSS"$, equals $sqrt(2)$ at the first crossing $delta_infinity^"SRSS" in (1.20, 1.24)$, and *strictly exceeds* $sqrt(2)$ for every $delta >= 31/25 = 1.24$ by Package 3 and Theorem 6(1) (at $zeta = 5\%$, the exact arithmetic-mean period identity $abs(T_2 - T_1)/overline(T) = 2 zeta delta$ maps $(1.20, 1.24)$ to $12.0\%$--$12.4\%$ as a parameter conversion rather than a finite-damping design threshold; in the two-oscillator relaxation with unequal ordinates $d_+ > d_-$, the crossing shifts rightward to $delta_2^"SRSS" = (d_+^2 + d_-^2)/(2 d_+ d_-)$). At $(1.2, 0.6)" s"$ ($delta = 6.67$ at $zeta = 5\%$), periodic witnesses obeying the full-line constant-displacement code spectra achieve $97.63\%$--$97.68\%$ of $D_1 + D_2$ ($1.310times$--$1.311times$ SRSS; and $97.22\%$ or $1.271times$ SRSS at $(1.0, 0.5)" s"$), and 61.1%--72.5% of the 149 recorded motions exceed their own SRSS across all five $2:1$ pairs. Thus, while SRSS remains a probabilistic/code benchmark (not a deterministic upper bound), the common response-spectrum constraint does not bound elastic relative displacements by SRSS in well-separated regimes; paired response-history analysis tests the selected ground-motion suite (rather than certifying every admissible spectrum-compatible input), whereas the absolute-sum envelope $D_1 + D_2$ always supplies a universal deterministic upper bound.

+ *Role of spectral bandwidth in narrowband vs. broadband bounding (Theorems 5A and 5B).* Theorem 5A exhibits a narrow band ($J = [0.9, 1.1]$) excluding the third carrier harmonic on which peak-clipping excitations strictly beat the full-continuum slow-envelope limit $M_infinity$, whereas Theorem 5B gives a sufficient half-line coverage condition eliminating all higher odd harmonics. Although this sufficient condition does not imply that practical ground-motion selection must enforce upper caps at every odd harmonic, the exhibited narrowband counterexample shows that off-band high-frequency energy can materially increase peak relative displacements when spectral constraints are restricted to a narrow period window around $(T_1, T_2)$.

== 8.2 Open Mathematical Problems

Four sharp analytical questions remain open:
+ *Exact exponential contact constant:* Theorem 4 proves $1/180 <= liminf_(delta arrow.b 0^+) (M_(infinity)(delta) - L(delta)) / (delta^2 e^(-pi / (2 delta))) <= limsup <= 4$. Determining the exact limiting constant $C_* := lim_(delta arrow.b 0^+) (M_(infinity)(delta) - L(delta)) / (delta^2 e^(-pi / (2 delta)))$ (and whether $M_3$ and $M_infinity$ share the same leading constant) is open.
+ *Strict monotonicity and uniqueness of the SRSS crossing:* Theorem 6 proves $M_infinity$ is nondecreasing and $2$-Lipschitz, and Package 3 pins its *first* crossing in $(1.20, 1.24)$. Proving that $M_infinity$ is *strictly* increasing on $(0, infinity)$ (ruling out any plateau at $sqrt(2)$) remains open.
+ *Weakest spectral hypothesis in Theorem 5B and full-line rest-start realization:* Characterizing the minimal subset of odd harmonics and tail decay needed to prevent finite-band peak-clipping counterexamples, as well as proving uniform rest-start realization of periodic full-line witnesses (2.5) under finite-horizon (2.3) including EN 1998-1:2004 Annex A long-period tails, remains open.
+ *Inelastic and MDOF common-spectrum separation:* Extending the exact Radon-measure duality (Theorem 1) and slow-envelope hierarchy to yielding bilinear oscillators (where inelastic phase-synchronization effects @KasaiJagiasiJeng1996 interact with spectral constraints) and multi-story frames remains a major open direction.

== Reproducibility and Data Availability

All code, exact rational certificates (`code/certificates.json`, SHA-256 `ecb42c54d94a2177b23786c204e4b03a2d9ea99f162c2f52bbcd8817623fa3d5`), empirical benchmark data, and machine-checked Lean 4 proofs are publicly archived in `papers/tier-a/17-sharp-seismic-joint-separation/` and `SeismicJointSeparation/` of `https://github.com/unbalancedparentheses/research-structural-engineering`:
- `code/compute_certificates.py` generates `code/certificates.json` and `code/curve_data.json`;
- `code/verify_seismic_joint.py` independently verifies all four certificate packages against hardcoded exact rational specifications (`python3 -O`, `mpmath.iv`, `dps = 30`, logging installed `mpmath` version and input SHA-256; pass `--check-release` to enforce the frozen digest and `mpmath 1.4.1`);
- `code/run_earthquake_study.py` reproduces all 149-record / 21-event / 45-pair statistics (`code/verified_earthquake_study.json`) from the frozen waveform archive `earthquake-benchmark/data/real_catalog_waveforms.npz` and `catalog_manifest.json`;
- `code/generate_figures.py` regenerates Figures 1--4;
- `lake build SeismicJointSeparation` builds all five Lean 4 modules with zero warnings, and `SeismicJointSeparation/check_axioms.sh` prints `c_bump := 1/180` and `#print axioms` for all 50 `theorem` declarations confirming dependence solely on `propext`, `Classical.choice`, and `Quot.sound`.

#bibliography("refs.bib", style: "ieee")
