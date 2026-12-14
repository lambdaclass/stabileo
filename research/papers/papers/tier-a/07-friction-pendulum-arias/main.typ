#let navy = rgb("#1B3A5C")
#let tint = rgb("#F4F7FA")
#let rule-gray = rgb("#CBD5E1")
#let teal = rgb("#117A65")
#let amber = rgb("#B9770E")

#set page(
  paper: "us-letter",
  margin: (x: 0.60in, y: 0.59in),
  columns: 2,
  numbering: "1",
  header: context {
    if counter(page).get().first() > 1 {
      set text(size: 7.7pt, fill: luma(100), style: "italic")
      grid(
        columns: (1fr, auto),
        align: (left, right),
        [Exact Minimum Arias Intensity for a Coulomb Friction-Pendulum Base Isolator],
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
#set text(font: "New Computer Modern", size: 8.85pt, fill: luma(20))
#set par(justify: true, leading: 0.51em, first-line-indent: 0pt)
#set heading(numbering: "1.1")
#set math.equation(numbering: none)
#show heading.where(level: 1): it => block(above: 0.95em, below: 0.42em, sticky: true)[
  #set text(size: 9.9pt, weight: "bold", fill: navy)
  #it
]
#show heading.where(level: 2): it => block(above: 0.72em, below: 0.32em, sticky: true)[
  #set text(size: 9.2pt, weight: "bold", fill: luma(35))
  #it
]
#show figure.caption: it => {
  set text(size: 7.9pt, fill: luma(45))
  set par(justify: true, leading: 0.46em)
  it
}
#show figure: set block(above: 0.75em, below: 0.78em)

#let eq(body, lbl) = {
  set math.equation(numbering: "(1)")
  [#body #lbl]
}

#let thm-counter = counter("theorem")
#let theorem(title: none, breakable: false, body) = {
  thm-counter.step()
  block(
    breakable: breakable,
    above: 0.7em,
    below: 0.7em,
    inset: (left: 0.65em, right: 0.55em, y: 0.45em),
    fill: tint,
    stroke: (left: 2pt + navy),
    radius: (right: 2pt),
    width: 100%,
  )[
    #text(fill: navy, weight: "bold")[Theorem #context thm-counter.display()]#if title != none [#text(fill: navy, weight: "bold")[ (#title). ]] else [#text(fill: navy, weight: "bold")[. ]]#emph(body)
  ]
}
#let lem-counter = counter("lemma")
#let lemma(title: none, breakable: false, body) = {
  lem-counter.step()
  block(
    breakable: breakable,
    above: 0.7em,
    below: 0.7em,
    inset: (left: 0.65em, right: 0.55em, y: 0.45em),
    fill: tint,
    stroke: (left: 2pt + amber),
    radius: (right: 2pt),
    width: 100%,
  )[
    #text(fill: amber, weight: "bold")[Lemma #context lem-counter.display()]#if title != none [#text(fill: amber, weight: "bold")[ (#title). ]] else [#text(fill: amber, weight: "bold")[. ]]#emph(body)
  ]
}
#let prop-counter = counter("proposition")
#let proposition(title: none, breakable: false, body) = {
  prop-counter.step()
  block(
    breakable: breakable,
    above: 0.7em,
    below: 0.7em,
    inset: (left: 0.65em, right: 0.55em, y: 0.45em),
    fill: tint,
    stroke: (left: 2pt + teal),
    radius: (right: 2pt),
    width: 100%,
  )[
    #text(fill: teal, weight: "bold")[Proposition #context prop-counter.display()]#if title != none [#text(fill: teal, weight: "bold")[ (#title). ]] else [#text(fill: teal, weight: "bold")[. ]]#emph(body)
  ]
}
#let app-theorem(label-str, title: none, body) = {
  block(
    breakable: false,
    above: 0.7em,
    below: 0.7em,
    inset: (left: 0.65em, right: 0.55em, y: 0.45em),
    fill: tint,
    stroke: (left: 2pt + navy),
    radius: (right: 2pt),
    width: 100%,
  )[
    #text(fill: navy, weight: "bold")[Theorem #label-str]#if title != none [#text(fill: navy, weight: "bold")[ (#title). ]] else [#text(fill: navy, weight: "bold")[. ]]#emph(body)
  ]
}
#let remark(title: "Remark", body) = block(
  breakable: false,
  above: 0.55em,
  below: 0.6em,
  inset: (left: 0.6em, y: 0.35em),
  stroke: (left: 1.2pt + teal),
)[
  #text(fill: teal, weight: "bold")[#title. ]#body
]
#let proof(title: "Proof", body) = block(breakable: true, above: 0.35em, below: 0.7em)[
  _#title._ #body #h(1fr) $square$
]

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #align(center)[
    #text(size: 14.3pt, weight: "bold", fill: navy)[
      Exact Minimum Arias Intensity for a Coulomb Friction-Pendulum Base Isolator:\
      First-Order Reversal Cascade, Weak-Friction Asymptotics, and the\
      Factor-of-Two Breakdown of Equivalent Linearization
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
    #v(0.48em)
  ]
  #block(
    inset: (x: 1.45em, y: 0.62em),
    fill: tint,
    stroke: (y: 0.7pt + navy),
    width: 100%,
  )[
    #set text(size: 8.55pt)
    #set par(justify: true, leading: 0.51em)
    *Abstract.* We determine the minimum Arias intensity required to drive a Coulomb friction-pendulum base isolator from rest to a prescribed displacement over all square-integrable excitations and free durations, including Filippov trajectories with arbitrary sticking sets and infinitely many sliding intervals. For this idealized one-dimensional, constant-friction, small-angle bearing starting from rest, the free-duration floor serves as a waveform-independent baseline safety certificate: no unidirectional ground motion---of any duration, frequency content, or pulsing sequence---with Arias intensity below $I_A^*(D)$ can drive the modeled isolator to displacement $D$, while the attaining structure identifies whether single-pulse loading or multi-reversal resonant pumping governs moat-wall clearance within this baseline model. Exact $W^(2,2)$ half-cycle costs and a Bellman inequality prove that the unrestricted infimum equals the minimum over a constructed reversal-indexed branch family ${E_K (mu)}_(K >= 0)$ and is attained by a finite-reversal trajectory. As normalized friction decreases, the minimizing branch in this family advances through an infinite sequence of first-order transitions with coexisting adjacent branches and distinct first-reversal amplitudes. Above the first threshold, $mu_c = 0.3731513993546dots$, the monotone ($K = 0$) trajectory attains the global minimum and branch~0 uniquely minimizes within the constructed branch family; at $mu = mu_c$, the zero- and one-reversal branches coexist. In the weak-friction limit, the exact minimum required input intensity is asymptotic to $16 mu\/pi$, twice the required input intensity predicted by Den Hartog equivalent viscous linearization matched at unit amplitude ($A = 1$).
  ]
  #v(0.6em)
]

= Problem Formulation and Literature Context

Consider a spherical friction-pendulum seismic base isolator (FPS) @zayas1990 @constantinou1990 of spherical dish radius $R$, pendulum natural frequency $omega_0 = sqrt(g\/R)$ ($T_"iso" = 2 pi \/ omega_0$), and dry Coulomb friction coefficient $mu_f > 0$ (@fig:fps-system(a)). Under small-angle spherical-dish linearization ($sin theta approx x_"phys" \/ R$), normalizing dimensionless time $tau = omega_0 t$, displacement $x(tau) = x_"phys" (t)\/D$, and ground acceleration $u(tau) = -a_g (t)\/(omega_0^2 D)$ yields the one-parameter Filippov differential inclusion
#eq($ dot.double(x)(tau) + x(tau) + f(tau) = u(tau), quad f(tau) in mu op("Sgn")(dot(x)(tau)) " a.e.", $, <eq:fps>)
governed solely by the dimensionless friction parameter $mu := mu_f R \/ D > 0$, where $op("Sgn")(v) = {+1}$ for $v > 0$, ${-1}$ for $v < 0$, and $[-1, 1]$ for $v = 0$ (modeling static sticking whenever $|u - x| <= mu$, reducing to the zero-input deadband $|x| <= mu$ when $u = 0$). The dimensionless $L^2$ control energy maps directly to physical Arias intensity $I_A = frac(pi, 2g) integral_0^(T_"phys") a_g (t)^2 dif t$:
#eq($ cal(E)[u] := integral_0^T u(tau)^2 dif tau = (2g) / (pi omega_0^3 D^2) I_A. $, <eq:arias>)

We formulate the problem over the *unrestricted* Filippov--Sobolev admissible class $cal(A)(mu)$ consisting of all triples $(T, u, x)$ with free duration $T > 0$, excitation $u in L^2(0, T)$, and trajectory $x in W^(2,2)(0, T)$ solving @eq:fps for some measurable selection $f in mu op("Sgn")(dot(x))$ a.e., starting from rest $(x(0), dot(x)(0)) = (0, 0)$ and satisfying the displacement-only terminal condition $|x(T)| >= 1$ (with no restriction on terminal velocity $dot(x)(T)$ and no finite-reversal assumption). Define the unrestricted variational infimum
#eq($ cal(E)^*(mu) := inf_( (T, u, x) in cal(A)(mu) ) integral_0^T u(tau)^2 dif tau. $, <eq:inf>)
Below we construct a reversal-indexed candidate branch family ${E_K (mu)}_(K >= 0)$ and prove in Theorem~4 that $cal(E)^*(mu) = min_(K >= 0) E_K (mu)$ is attained by a finite-reversal $W^(2,2)$ trajectory from this family.

Classical studies span Den Hartog's steady-state harmonic analysis of Coulomb damping @denhartog1931 (equivalent viscous damping $zeta_"eq" (mu) = 2 mu\/pi$ matched at unit amplitude $A = 1$), Drenick's linear critical-excitation floor @drenick1970 ($cal(E)_"visc"^* = 4 zeta$, giving $cal(E)_"DH" (mu) = 8 mu\/pi$), Westermo's variational critical-excitation analysis of simple dynamic systems @westermo1985, FPS pulse-response and modern double/conical bearing optimization and vertical-coupling studies @makris2000 @jangid2005 @imran2021 @zheng2023 @li2024 @shid2025, and Takewaki--Kojima's impulsive critical-excitation framework @takewaki2013 @kojima2015 @nakamura2021 @takewaki2025 (where Dirac impulses carry infinite $L^2$ energy). Specifically, Drenick's $L^2$ bound @drenick1970 relies on linear superposition and impulse-response duality, whereas Westermo's variational analysis @westermo1985 studies local Euler--Lagrange extremals for simple nonlinear oscillators under fixed-duration or prescribed-energy response maximization without addressing nonsmooth Filippov sticking sets or global optimization over reversal counts; likewise, the Takewaki--Kojima nonlinear critical-excitation framework @takewaki2013 @kojima2015 @nakamura2021 @takewaki2025 restricts admissible inputs to parametric double- or multi-impulse sequences of prescribed impulse count and infinite $L^2$ energy. By contrast, #ref(<eq:fps>)--#ref(<eq:inf>) admits all finite-Arias-intensity inputs $u in L^2(0, T)$ over completely free durations $T > 0$, imposes only the rest start $(x(0), dot(x)(0)) = (0, 0)$ and displacement-only endpoint $|x(T)| >= 1$ (leaving terminal velocity $dot(x)(T)$, reversal count, and sticking sets unconstrained in $W^(2,2)(0, T)$), and solves the global minimization across all reversal branches. Despite a century of nonlinear vibration theory, the exact global solution to this free-duration, unrestricted $L^2$ multi-reversal problem #ref(<eq:fps>)--#ref(<eq:inf>) appears to have remained open.

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig1_fps_system_and_phases.svg", width: 100%),
    caption: [(a)~Spherical friction-pendulum base isolator of radius $R$, friction coefficient $mu_f$, and displacement capacity $D$, governed by the single dimensionless parameter $mu = mu_f R\/D$. (b)~Exact global minimum Arias energy $cal(E)^*(mu)$ (solid navy) compared against the 0-reversal floor $E_0 (mu)$ (dashed), the universal polar bound $4 mu$ (dotted), and Den Hartog equivalent linearization $cal(E)_"DH" = frac(8, pi) mu$ matched at $A = 1$ (crimson). Diamonds indicate the six illustrative FPS scenarios of @tab:fps, which straddle the first-order monotonicity threshold $mu_c = 0.37315$.],
  ) <fig:fps-system>
]

= Sharp $W^(2,2)$ Half-Cycle Theory and Zero-Reversal Floor

We first derive the exact minimum $L^2$ cost of a single sliding component $(a, b)$ in the Sobolev space $W^(2,2)(a, b)$, requiring neither $C^2$ smoothness nor control continuity.

#theorem(title: [Sharp $W^(2,2)$ Single Half-Cycle Solution])[
  Fix $mu > 0$, an interval $(a, b)$ of length $h := b - a > 0$, $u in L^2(a, b)$, and $x in W^(2,2)(a, b)$ satisfying $dot.double(x) + x + mu = u$ a.e., $dot(x) > 0$ on $(a, b)$, and $dot(x)(a) = dot(x)(b) = 0$. Set $p := x(a) + mu$, $q := x(b) + mu$, $S := p + q = x(a) + x(b) + 2 mu$, and $d := q - p = x(b) - x(a) > 0$.
  + For every $h > 0$ (regardless of the sign of $S$),
    #eq($ integral_a^b u^2 dif t >= C_"fric" (h) := S^2 (1 - cos h) / (h + sin h) + d^2 (1 + cos h) / (h - sin h), $, <eq:cfric>)
    with transversality derivative
    $ C'_"fric" (h) = (4 h sin h) / (h^2 - sin^2 h)^2 (q h - p sin h)(p h - q sin h). $
  + If $h >= pi$ and $S >= 0$, then $integral_a^b u^2 dif t >= frac(2, pi) S^2$.
  + Whenever $S >= 0$, the sharp free-duration lower bound is
    #eq($ C_"half"^* := cases(
      frac(2 q (q - p cos h_*), h_*) & "if" p > 0 " (I),",
      frac(2, pi) S^2 & "if" p <= 0 "and" S >= 0 " (II),",
    ) $, <eq:chalf>)
    written $C_"half"^* (x(a), x(b); mu)$, where in Regime~I $h_* = op("sinc")^(-1)(p\/q) in (0, pi)$, while in Regime~II $S >= 0$ and $d > 0$ force $2q = S + d > 0$ and the optimal duration is $pi$. Both bounds are attained by smooth arcs with strict interior velocity positivity $dot(x)^* > 0$: $u^*(t) = frac(2 q, h_*) sin(h_* - t)$ on $[0, h_*]$ in Regime~I, and $u^*(t) = frac(2 S, pi) sin t$ on $[0, pi]$ in Regime~II.
  + If $S < 0$, then $x(b) + x(a) < -2 mu < 0$ and $x(b)^2 - x(a)^2 = (x(b) - x(a))(x(b) + x(a)) < 0$, so the arc strictly decreases $|x|$. Reflection $(x, u) |-> (-x, -u)$ transfers all statements to downward arcs ($dot(x) < 0$, $dot.double(x) + x - mu = u$ a.e.).
]

#proof[
  Translate $(a, b)$ to $(0, h)$ and write $y = x + mu$, $v = dot(x)$, using the absolutely continuous representatives of $y$ and $v$. Since $v$ is continuous, $y$ is $C^1$ with classical derivative $v$ (including one-sided endpoint derivatives), $v(0) = v(h) = 0$, $d = q - p > 0$, and $v' + y = u$ a.e.

  For every smooth $phi$ satisfying $phi'' + phi = 0$, the product $v phi - y phi'$ is absolutely continuous with a.e. derivative $(v phi - y phi')' = v' phi - y phi'' = u phi$. The fundamental theorem for absolutely continuous functions gives
  $ integral_0^h u phi dif t = [v phi - y phi']_0^h = -q phi'(h) + p phi'(0). $
  For $phi_c (t) = cos(t - h\/2)$ and $phi_s (t) = sin(t - h\/2)$, these moments equal $S sin(h\/2)$ and $-d cos(h\/2)$, respectively. By parity on the centered interval, $phi_c$ and $phi_s$ are orthogonal in $L^2(0, h)$ with positive squared norms $(h + sin h)\/2$ and $(h - sin h)\/2$; orthogonal projection in $L^2(0, h)$ yields @eq:cfric.

  For $h >= pi$ and $S >= 0$, apply the same product rule on $[h - pi, h]$ with $phi(t) = sin(h - t)$. Because $phi$ vanishes at *both* endpoints $h - pi$ and $h$, no rest condition at $h - pi$ is needed; since $phi'(h) = -1$ and $phi'(h - pi) = 1$,
  $ integral_(h - pi)^h u(t) sin(h - t) dif t = q + y(h - pi) >= q + p = S $
  by monotonicity of $y$. Cauchy--Schwarz and $integral_(h - pi)^h sin^2 (h - t) dif t = pi\/2$ give $integral_0^h u^2 dif t >= integral_(h - pi)^h u^2 dif t >= 2 S^2 \/ pi$.

  For $0 < h < pi$ and $S >= 0$, we have $q = (S + d)\/2 > 0$, so $q h - p sin h > 0$ (since $p < q$ and $0 < sin h < h$). If $p <= 0$, then $p h - q sin h < 0$, so $C_"fric"$ decreases strictly to $C_"fric" (pi) = 2 S^2 \/ pi$. If $p > 0$, then $p h - q sin h$ has the sign of $p\/q - op("sinc") h$. Because $(sin h - h cos h)' = h sin h > 0$, $op("sinc")$ strictly decreases from $1$ to $0$ on $(0, pi)$, so $C_"fric"$ decreases up to $h_* = op("sinc")^(-1)(p\/q)$ and increases thereafter to $C_"fric" (pi)$.

  Sharpness is exhibited by smooth arcs: for $p > 0$, solving $y'' + y = (2q\/h_*) sin(h_* - t)$ from $(p, 0)$ gives $y(h_*) = p cos h_* + (q\/h_*)(h_* - sin h_* cos h_*) = q$ and, using $p = q sin h_* \/ h_*$, $v(t) = (q\/h_*) t sin(h_* - t) > 0$ on $(0, h_*)$ with $v(0) = v(h_*) = 0$ and squared $L^2$ norm $2q(q - p cos h_*)\/h_*$. For $p <= 0$ and $S >= 0$, taking $h = pi$ and $u(t) = (2S\/pi) sin t$ gives $y(pi) = -p + S = q$ and $v(t) = (S t\/pi - p) sin t > 0$ on $(0, pi)$ (including when $p = 0 < S$ or $S = 0$ and $p < 0$) with squared norm $2S^2 \/ pi$. The $S < 0$ amplitude decrease and downward reflection follow directly.
]

Physically, when starting inside or ahead of the deadband ($x(a) > -mu$, so $p > 0$ and $S > 0$, Regime~I), the optimal acceleration $u^*(t) = frac(2q, h_*) sin(h_* - t)$ acts over a sub-half-period duration $h_* = op("sinc")^(-1)(p\/q) in (0, pi)$ (initially rising and then tapering to zero when $h_* > pi\/2$, or monotonically decreasing when $h_* <= pi\/2$); whenever the isolator reverses from at or beyond the sticking threshold with non-shrinking sum ($x(a) <= -mu$ and $S = x(a) + x(b) + 2 mu >= 0$, Regime~II), gravity assists the return and locks the optimal duration identically to $pi$ with pure half-sine drive.

#theorem(title: [Zero-Reversal Floor])[
  Setting $x(a) = 0, x(b) = 1$ in @eq:chalf gives $T_0 (mu) := op("sinc")^(-1)(frac(mu, 1 + mu)) in (0, pi)$ and
  $ E_0 (mu) &:= C_"half"^* (0, 1; mu) = (2(1 + mu)(1 + mu - mu cos T_0)) / T_0 \
             &= (2 mu^2 (T_0 - sin T_0 cos T_0)) / (sin^2 T_0), $
  satisfying $lim_(mu arrow.b 0) E_0 (mu) = 2\/pi$ and $E_0 (mu) tilde.op frac(4, 3) sqrt(6) mu^(3\/2)$ as $mu -> infinity$.
]

= Unified $K$-Reversal Family, Bellman Subsolution, and Unrestricted $W^(2,2)$ Optimality

For every $K in NN$ and $T in (0, pi)$, define
#eq($ Phi_K (T) &:= (K pi + T) / (sin T) - (2K + 1), \
      Psi_K (T) &:= (2(K pi + T - sin T cos T)) / (sin^2 T), $, <eq:phi-psi>)
and let $T_"stick" := op("sinc")^(-1)(1\/2) = 1.895494267dots$ ($Phi_0 (T_"stick") = 1$). Write $F_0 (a) := V_0 (mu, a) := C_"half"^* (0, a; mu)$ for $a > 0$ and $F_0 (0) := 0$. For $K >= 1$, define the algebraic $K$-reversal branch candidate at amplitude $a > 0$ by
#eq($ F_K (a) := min_(alpha >= mu) [ F_0 (alpha) + 2 / (pi K) (a - alpha + 2 K mu)^2 ], $, <eq:fk>)
with unit-target value $E_K (mu) := F_K (1)$ ($E_0 (mu) = F_0 (1)$), satisfying the scaling $F_K (a) = a^2 E_K (mu\/a)$. Whenever $a >= mu$ and a minimizer $alpha$ of @eq:fk satisfies $mu <= alpha <= a$ (guaranteed for all $a >= mu$ by Lemma~1(2)), the uniform-increment peak sequence $a_j := alpha + frac(j - 1, K)(a - alpha)$ ($j = 1, dots, K + 1$) obeys $mu <= a_1 <= dots <= a_(K+1) = a$, so every reflected reversal arc satisfies $p_j = mu - a_j <= 0$ and $S_j = (a - alpha)\/K + 2 mu > 0$ (Regime~II) and physically realizes $F_K (a)$; for $0 < a < mu$, Lemma~1(2) gives $alpha = mu > a$ and $F_K (a) > F_0 (a)$, so $F_K (a)$ is retained purely as a non-winning algebraic candidate (for $K >= 2$, the uniform-increment peaks dip into $(a, mu)$ and leave Regime~II). The restriction $alpha >= mu$ in @eq:fk characterizes the constructed branch family ${E_K (mu)}_(K >= 0)$ (excluding deadband-interior first reversals $0 < alpha < mu$, which cannot lower the infimum by Case~3 of Theorem~3(3) below). Define the candidate value function $V(a) := V^*(mu, a) := inf_(K >= 0) F_K (a)$ for $a > 0$ and $V(0) := F_0 (0) := 0$, so $V^*(lambda mu, lambda a) = lambda^2 V^*(mu, a)$ for all $lambda > 0$ and $a >= 0$.

#theorem(title: [Closed-Form $K$-Reversal Family and Static Endpoint Bellman Subsolution])[
  + For all $K in NN$ and $T in (0, pi)$, $Psi'_K (T) = frac(4, sin T) Phi'_K (T)$.
  + For any $K >= 1$ and $a > 0$, Cauchy--Schwarz bounds every $K$-step Regime~II reversal chain from first peak $alpha >= mu$ to target amplitude $a$ below by the algebraic branch candidate $F_K (a)$ in @eq:fk ($E_K (mu) = F_K (1)$); the minimizer $alpha$ is physically realized by the smooth seed arc $0 -> alpha$ followed by $K$ uniform-increment Regime~II reflected arcs ($Delta a = (a - alpha)\/K >= 0$, $p_j = mu - a_j <= 0$, $S_j >= 2 mu > 0$) whenever $alpha <= a$ (in particular, by Lemma~1(2), whenever $a >= mu$, so at $a = 1$ for all $0 < mu <= 1$, and strictly $mu <= alpha < 1$ for every globally minimizing branch $K >= 1$ by Theorem~4). Since $F'_0 (a) = frac(4 mu, sin theta(a))$ where $op("sinc") theta(a) = mu\/(mu + a)$ and $Phi_K$ is strictly increasing on $[T_"stick", pi)$ (where $cos T < 0$), whenever $1\/mu >= Phi_K (T_"stick")$ (which implies $mu < 1$ and hence Regime-II realizability at $a = 1$) stationarity reduces identically to $Phi_K (T_1) = 1\/mu$ on the inverse branch $T_1 = Phi_K^(-1)(1\/mu) in [T_"stick", pi)$, giving the unique minimizer $a_1^* = mu Phi_0 (T_1) in [mu, 1)$ (strictly interior, $a_1^* > mu$ and $T_1 in (T_"stick", pi)$, if and only if $1\/mu > Phi_K (T_"stick")$, and boundary point $a_1^* = mu$ at equality) and exact closed-form energy $E_K (mu) = mu^2 Psi_K (T_1)$; for $1\/mu < Phi_K (T_"stick")$, the unique minimizer of @eq:fk at $a = 1$ is the boundary point $a_1^* = mu$ (Regime-II realizable when $1 <= 1\/mu < Phi_K (T_"stick")$, and strictly a non-winning algebraic candidate with $a_1^* = mu > 1$ and $E_K (mu) > E_0 (mu)$ when $mu > 1$).
  + *(Static endpoint Bellman inequality):* For every $mu > 0$ and every upward pair $x_a < x_b$ with $S = x_a + x_b + 2 mu >= 0$,
    #eq($ V^*(mu, |x_b|) <= V^*(mu, |x_a|) + C_"half"^* (x_a, x_b; mu). $, <eq:bellman-static>)
]

The Bellman inequality @eq:bellman-static upgrades directly to our main global variational theorem over the full unrestricted $W^(2,2)$ Filippov class $cal(A)(mu)$—allowing nonzero terminal velocity, arbitrary sticking sets of positive measure, and infinitely many sliding intervals with accumulation points.

#theorem(title: [Unrestricted $W^(2,2)$ Filippov Global Optimality])[
  Fix $mu > 0$. For every $(T, u, x) in cal(A)(mu)$—i.e., $T > 0$, $u in L^2(0, T)$, and $x in W^(2,2)(0, T)$ solving @eq:fps from $(x(0), dot(x)(0)) = (0, 0)$ with $|x(T)| >= 1$—we have
  #eq($ integral_0^T u^2 dif t >= V^*(mu, 1) = min_(K >= 0) E_K (mu). $, <eq:global-opt>)
  Equality is attained for some finite duration by a finite-reversal $W^(2,2)$ trajectory from the constructed branch family @eq:fk, so $cal(E)^*(mu) = V^*(mu, 1) = min_(K >= 0) E_K (mu)$.
]

We establish Theorems~3(3) and~4 in three steps: regularity and Lipschitz truncation of $V$ (Lemma~1), the static endpoint Bellman proof, and the countable-component argument for unrestricted $W^(2,2)$ trajectories. Crucially, $V(a)$ is *not* Lipschitz at $a = 0$ because $V(a) tilde.op c sqrt(a)$ as $a arrow.b 0$; truncating at $V(epsilon)$ repairs Lipschitzness across $[0, R]$ while preserving @eq:bellman-static.

#lemma(title: [Value Estimates and Lipschitz Truncations $W_epsilon$])[
  Fix $mu > 0$. Write $V(a) = V^*(mu, a)$ and $theta(a) := op("sinc")^(-1)(mu\/(mu + a)) in (0, pi)$ for $a > 0$.
  + *(Zero-reversal asymptotics and non-Lipschitz behavior at $0$):* For $a > 0$,
    #eq($ F_0 (a) &= 2 mu^2 (theta(a) - sin theta(a) cos theta(a)) / (sin^2 theta(a)), \
          F'_0 (a) &= (4 mu) / (sin theta(a)) >= 4 mu. $, <eq:f0-deriv>)
    As $a arrow.b 0$, $a tilde.op mu theta(a)^2 \/ 6$ and $F_0 (a) tilde.op frac(4, 3) mu^2 theta(a) tilde.op frac(4 sqrt(6), 3) mu^(3\/2) sqrt(a)$. In particular $F_0$ is continuous at $0$ and $F_0 (a)\/a -> +infinity$.
  + *(Deadband identity and finite attainment):* For every $K >= 1$ and $a > 0$, every minimizer $alpha$ of @eq:fk lies in $[mu, max(a, mu)]$ (so $mu <= alpha <= a$ whenever $a >= mu$, ensuring Regime-II realizability of $F_K (a)$, whereas $alpha = mu > a$ for $0 < a < mu$). Consequently, $V = F_0$ on $[0, mu]$ (hence $V$ is not Lipschitz on $[0, R]$ for any $R > 0$), while for $a >= mu$, $F_K (a) >= 8 K mu^2 \/ pi$. Thus at every $a > 0$ the infimum $V(a) = inf_(K >= 0) F_K (a)$ is attained by a finite branch (with $V(0) = F_0 (0) = 0$ at $a = 0$); on $[mu, R]$, any positive-index minimizer obeys $K <= pi F_0 (R)\/(8 mu^2)$.
  + *(Monotonicity and Lipschitz constant on $[epsilon, R]$):* $V$ is nondecreasing on $[0, infinity)$. For $0 < epsilon < R$, $V$ is $L_(epsilon, R)$-Lipschitz on $[epsilon, R]$ with
    #eq($ L_(epsilon, R) := max{ (4 mu) / (m_(epsilon, R)), (4(R + 2 mu)) / pi }, $, <eq:lip-const>)
    where $m_(epsilon, R) := min{sin theta(epsilon), sin theta(R)} > 0$.
  + *(Truncated value $W_epsilon$):* For $0 < epsilon < R$, set $W_epsilon (a) := (V(a) - V(epsilon))_+$. Then $W_epsilon equiv 0$ on $[0, epsilon]$, $W_epsilon$ is $L_(epsilon, R)$-Lipschitz on all of $[0, R]$, $0 <= V(a) - W_epsilon (a) <= V(epsilon) arrow.b 0$ uniformly in $a >= 0$, and whenever $V(B) - V(A) <= c$ with $c >= 0$,
    #eq($ W_epsilon (B) - W_epsilon (A) <= (V(B) - V(A))_+ <= c. $, <eq:weps-bellman>)
]

#proof[
  *(1)* The zero-reversal formula and Theorem~3(1) yield @eq:f0-deriv immediately, so $F_0$ is strictly increasing with $F'_0 >= 4 mu$. Expanding $op("sinc") theta = 1 - theta^2\/6 + O(theta^4) = 1 - a\/mu + O(a^2)$ gives $a tilde.op mu theta^2\/6$, whence $F_0 (a) tilde.op frac(4, 3) mu^2 theta(a) tilde.op frac(4 sqrt(6), 3) mu^(3\/2) sqrt(a)$ as $a arrow.b 0$.

  *(2)* Existence of a minimizer in @eq:fk follows from continuity and coercivity in $alpha$. For $alpha >= max(a, mu)$, the $alpha$-derivative of the objective in @eq:fk is $F'_0 (alpha) - frac(4, pi K)(a - alpha + 2 K mu) >= 4 mu - frac(8 mu, pi) > 0$, so every minimizer satisfies $alpha in [mu, max(a, mu)]$ (hence $mu <= alpha <= a$ whenever $a >= mu$, giving uniform-increment peaks $a_j >= mu$ with $p_j = mu - a_j <= 0$ and $S_j >= 2 mu > 0$). If $0 < a <= mu$, the unique minimizer is $alpha = mu$, giving $F_K (a) = F_0 (mu) + frac(2, pi K)(a - mu + 2 K mu)^2 > F_0 (mu) >= F_0 (a)$, hence $V = F_0$ on $[0, mu]$ (together with $V(0) = F_0 (0) = 0$) and $V(a)\/a -> +infinity$. If $a >= mu$, then $alpha <= a$ implies $a - alpha + 2 K mu >= 2 K mu$, so $F_K (a) >= 8 K mu^2 \/ pi$, forcing any minimizing $K >= 1$ at $a in [mu, R]$ to satisfy $8 K mu^2\/pi <= F_K (a) <= F_0 (a) <= F_0 (R)$.

  *(3)* For $K >= 1$ and $0 < a <= b$ with $b - a <= mu$, let $alpha_b in [mu, max(b, mu)]$ attain $F_K (b)$. Splitting at $b = mu$: if $b <= mu$, then part~(2) gives $alpha_b = mu$, so $a - alpha_b + 2 K mu = a + (2 K - 1) mu > (2 K - 1) mu >= mu > 0$; if $b >= mu$, then $alpha_b <= b$ and $b - a <= mu$ give $a - alpha_b + 2 K mu >= a - b + 2 K mu >= mu > 0$. In either case $s |-> (s - alpha_b + 2 K mu)^2$ is strictly increasing on $[a, b]$, so testing $F_K (a)$ at $alpha_b$ gives $F_K (a) <= F_0 (alpha_b) + frac(2, pi K)(a - alpha_b + 2 K mu)^2 <= F_K (b)$. Subdividing proves monotonicity of $F_K$ on $(0, infinity)$, hence of $V = inf_(K >= 0) F_K$ (and $V(0) = 0 <= V(a)$ extends it to $a = 0$). Next, for $0 < epsilon <= a <= b <= R$ and $K >= 1$, testing $F_K (b)$ at a minimizer $alpha_a in [mu, max(a, mu)]$ of $F_K (a)$ gives
  $ 0 <= F_K (b) - F_K (a) <= frac(2, pi K)(b - a)(a + b - 2 alpha_a + 4 K mu) <= frac(4, pi K)(R - mu + 2 K mu)(b - a) <= frac(4(R + 2 mu), pi)(b - a), $
  since $R - mu + 2 K mu <= K(R + 2 mu)$ for $K >= 1$. On $[theta(epsilon), theta(R)] subset (0, pi)$, $sin theta$ attains its minimum at an endpoint, bounding $F'_0 <= 4 mu \/ min{sin theta(epsilon), sin theta(R)}$. Taking the pointwise infimum preserves the common Lipschitz constant @eq:lip-const.

  *(4)* For any interval $[a, b] subset [0, R]$ straddling $epsilon$, $W_epsilon (b) - W_epsilon (a) = V(b) - V(epsilon) <= L_(epsilon, R)(b - epsilon) <= L_(epsilon, R)(b - a)$, so $W_epsilon$ is $L_(epsilon, R)$-Lipschitz on all of $[0, R]$. Uniform convergence $0 <= V - W_epsilon <= V(epsilon) arrow.b 0$ follows from $V = F_0$ on $[0, mu]$ and continuity of $F_0$ at $0$. Finally, $s |-> (s - V(epsilon))_+$ is nondecreasing and $1$-Lipschitz, giving @eq:weps-bellman.
]

#proof(title: "Proof of Theorem 3(3) (Static Endpoint Bellman Subsolution; verified in GlobalOptimality.lean)")[
  If $|x_b| <= |x_a|$, monotonicity of $V$ (Lemma~1(3)) gives $V^*(mu, |x_b|) <= V^*(mu, |x_a|)$ directly. Assume $|x_a| < |x_b|$; with $x_a < x_b$, this forces $b := x_b > 0$. If $x_a = 0$, then $V^*(mu, b) <= F_0 (b) = C_"half"^* (0, b; mu)$. Three remaining cases exhaust all geometries (following the three-case decomposition of `FrictionIsolator/GlobalOptimality.lean`, with a shortened calculus bound in Case~(3b)):

  *Case 1 (Same-sign continuation, $0 < a < b$).* By the shift identity $C_"half"^* (a, b; mu) = V_0 (a + mu, b - a)$, define $h(s) := V_0 (mu, a) + V_0 (a + mu, s - a) - V_0 (mu, s)$ for $s > a$. From $op("sinc") T = nu\/(c + nu)$ we have $partial_c V_0 (nu, c) = 4 nu \/ sin T = 4(c + nu)\/T$, so $h'(s) = 4(s + mu)(T_(a s)^(-1) - T_(0 s)^(-1)) > 0$ since $(a + mu)\/(s + mu) > mu\/(s + mu)$ implies $T_(a s) < T_(0 s)$. As $h(a^+) = 0$, $V_0 (mu, b) <= V_0 (mu, a) + C_"half"^* (a, b; mu)$, settling $K = 0$ and all $a <= mu$ (where $V^* = V_0$ by Lemma~1(2)). For $a > mu$ and $K >= 1$, let $a_1 in [mu, a]$ attain $F_K (a)$. Exact algebra gives
  $ &2 / pi (b - a)(a + b + 2 mu) - 2 / (pi K) [(b - a_1 + 2 K mu)^2 - (a - a_1 + 2 K mu)^2] \
    &= (2(b - a)) / (pi K) [(K - 1)(a + b) + 2 a_1 - 2 K mu] >= 0 $
  because $a + b >= 2 a_1 >= 2 mu$. Hence $F_K (b) - F_K (a) <= frac(2, pi)(b - a)(a + b + 2 mu) = frac(2, pi)[(b + mu)^2 - (a + mu)^2]$. Setting $T := op("sinc")^(-1)(frac(a + mu, b + mu)) in (0, pi)$ gives $C_"half"^* (a, b; mu) = frac(2(b + mu)^2, T^2)(T - sin T cos T)$ and $frac(2, pi)[(b + mu)^2 - (a + mu)^2] = frac(2(b + mu)^2, pi T^2)(T^2 - sin^2 T)$, reducing the bound to $N(T) := pi(T - sin T cos T) - (T^2 - sin^2 T) >= 0$ on $(0, pi]$. Indeed $N(0) = N(pi) = N'(0) = 0$ and $N''(T) = 4 sin T(pi cos T - sin T)$ is positive on $(0, arctan pi)$ and negative on $(arctan pi, pi)$; hence $N > 0$ on $(0, arctan pi]$ and $N$ is strictly concave on $[arctan pi, pi]$ with $N(arctan pi) > 0 = N(pi)$, proving $N >= 0$. Taking the infimum over $K >= 0$ yields @eq:bellman-static.

  *Case 2 (Regime~II reversal, $x_a = -a <= -mu$, $a < b$).* Here $C_"half"^* (-a, b; mu) = frac(2, pi) d^2$ with $d := b - a + 2 mu$. For $K = 0$, taking $alpha = a >= mu$ in $F_1 (b)$ gives $V^*(mu, b) <= F_1 (b) <= V_0 (mu, a) + frac(2, pi) d^2$. For $K >= 1$ with $a_1 >= mu$ attaining $F_K (a)$ and $S_K := a - a_1 + 2 K mu$,
  $ &2 / (pi K) S_K^2 + 2 / pi d^2 - 2 / (pi (K + 1)) (S_K + d)^2 \
    &= 2 / (pi K(K + 1)) (S_K - K d)^2 >= 0, $
  so $V^*(mu, b) <= F_(K+1) (b) <= F_K (a) + frac(2, pi) d^2$. Infimizing over $K >= 0$ completes Case~2.

  *Case 3 (Deadband reversal, $x_a = -a$, $0 < a < mu$, $a < b$).* By Lemma~1(2), $V^*(mu, a) = V_0 (mu, a)$; rescaling by $mu^2$ sets $mu = 1$ with $0 < a < 1$ and $a < b$. Define $g(a) := V_0 (1, a) + C_"half"^* (-a, b; 1)$ on $[0, 1]$, noting $g$ is continuous on $[0, 1]$ with $g(0) = V_0 (1, b) >= V^*(1, b)$ and $g(1) = V_0 (1, 1) + frac(2, pi)(b + 1)^2 >= F_1 (b) >= V^*(1, b)$. For $a in (0, 1)$, let $T_1 (a) = op("sinc")^(-1)(frac(1, a + 1))$ and $T_2 (a) = op("sinc")^(-1)(frac(1 - a, b + 1)) in (0, pi)$. Implicitly differentiating $1 - (b + 1) op("sinc") T_2 = a$ yields $T'_2 (a) = frac(T_2^2, (b + 1)(sin T_2 - T_2 cos T_2))$ and $frac(dif, dif a) C_"half"^* (-a, b; 1) = 4(b + 1) frac(cos T_2, T_2)$, while $V'_0 (1, a) = frac(4, sin T_1)$ and $T'_1 (a) = frac(sin^2 T_1, sin T_1 - T_1 cos T_1)$. Because $g$ is *not* globally quasiconcave for $b in (2.0, 2.315)$, we split at $b = 5\/2$:

  _(3a) $0 < b <= 5\/2$:_ Setting $r(s) := V_0 (1, s)\/s$ gives $s^2 r'(s) = frac(4 s, sin T_1) - V_0 (1, s) = frac(2, sin^2 T_1) w(T_1)$, where $w(T) := T - 2 sin T + sin T cos T$ satisfies $w(0) = 0$, $w'(T) = 2 cos T(cos T - 1)$ (negative on $(0, pi\/2)$, positive on $(pi\/2, T_"stick")$), and $w(T_"stick") = sin T_"stick" cos T_"stick" < 0$ (since $2 sin T_"stick" = T_"stick"$ and $T_"stick" > pi\/2$). Thus $w < 0$ on $(0, T_"stick"]$, $r$ decreases strictly on $(0, 1]$, and $V_0 (1, a) >= V_0 (1, 1) a = Psi_0 (T_"stick") a > frac(488, 100) a$ (as $cos T_"stick" < -0.318$). Meanwhile $q(T) := cos T + frac(17, 50) T$ is positive on $(0, pi\/2]$ and minimizes on $(pi\/2, pi]$ at $T_* = pi - arcsin(frac(17, 50))$ with $q(T_*) > 0$, giving $frac(cos T, T) >= -frac(17, 50)$ on $(0, pi]$. By the mean value theorem, $C_"half"^* (-a, b; 1) - V_0 (1, b) >= -frac(34, 25)(b + 1) a >= -frac(476, 100) a$, so $g(a) >= V_0 (1, b) + (frac(488, 100) - frac(476, 100)) a > V^*(1, b)$.

  _(3b) $b > 5\/2$:_ Set $tilde(T)_1 := arcsin(frac(pi, b + 1)) in (0, 1.15)$ (since $frac(pi, b + 1) < frac(2 pi, 7) < 0.90 < sin 1.15$) and $tilde(a) := Phi_0 (tilde(T)_1) = frac(tilde(T)_1, sin tilde(T)_1) - 1 in (0, 1)$. Substituting $b + 1 = pi\/sin tilde(T)_1$ gives
  $ (1 - tilde(a)) / (b + 1) = (2 sin tilde(T)_1 - tilde(T)_1) / pi <= (sqrt(3) - pi\/3) / pi < 0.218 < 0.235 < op("sinc")(2.51), $
  because $t |-> 2 sin t - t$ has derivative $2 cos t - 1$ and attains its unique maximum on $(0, pi\/2)$ at $t = pi\/3$. Consequently, $frac(1 - s, b + 1) <= frac(1 - tilde(a), b + 1) < op("sinc")(2.51)$ and hence $T_2 (s) > 2.51$ for all $s in [tilde(a), 1)$.
  On $[tilde(a), 1)$, $tilde(T)_1 <= T_1 (s) < T_"stick"$ and $sin T_"stick" = T_"stick"\/2 > pi\/(b + 1) = sin tilde(T)_1$ imply $sin T_1 (s) >= frac(pi, b + 1)$. Since $q_2 (T) := cos T + T\/pi$ is strictly convex on $[2.51, pi]$ with $q_2 (2.51) < 0 = q_2 (pi)$, $frac(cos T_2, T_2) <= -frac(1, pi)$, whence $g'(s) <= frac(4(b + 1), pi) - frac(4(b + 1), pi) = 0$ and $g(a) >= g(1) >= V^*(1, b)$.
  On $(0, tilde(a))$, differentiating $g'$ cancels $sin^2 T_1$, $(b + 1)$, and $T_2^2$ identically:
  $ g''(s) = -4 [ (cos T_1) / (sin T_1 - T_1 cos T_1) + (T_2 sin T_2 + cos T_2) / (sin T_2 - T_2 cos T_2) ]. $
  Since $T_1 < 1.15$, $cos T_1 > 0.408$ and $sin T_1 - T_1 cos T_1 < 0.45$, so the first ratio exceeds $1\/2$. For every $T_2 in (0, pi)$, $frac(T_2 sin T_2 + cos T_2, sin T_2 - T_2 cos T_2) > -frac(1, 2)$ (immediate on $(0, pi\/2]$; on $(pi\/2, 2.51]$ since numerator $> 1.57 dot 0.5903 - 1 > -0.075$ and denominator $>= 1$; on $(2.51, pi)$ since numerator $> -1$ and denominator $> 2$). Thus $g''(s) < 0$, making $g$ strictly concave on $[0, tilde(a)]$, so $g(a) >= min{g(0), g(tilde(a))} >= V^*(1, b)$.
]

#proof(title: "Proof of Theorem 4")[
  *(a) Arc inequality on $W^(2,2)$ components.* Consider an upward $W^(2,2)$ sliding component $(a_n, b_n)$ with $dot(x) > 0$ on $(a_n, b_n)$ and $dot(x)(a_n) = dot(x)(b_n) = 0$. If $S = x(a_n) + x(b_n) + 2 mu >= 0$, applying Theorem~3(3) (equivalently `bellman_subsolution_upward` on the sharp smooth arc with endpoints $x(a_n), x(b_n)$ from Theorem~1) together with the Sobolev bound $C_"half"^* (x(a_n), x(b_n); mu) <= integral_(a_n)^(b_n) u^2 dif t$ from Theorem~1 yields
  $ V^*(mu, |x(b_n)|) - V^*(mu, |x(a_n)|) <= integral_(a_n)^(b_n) u^2 dif t. $
  If $S < 0$, Theorem~1(4) gives $|x(b_n)| < |x(a_n)|$, so monotonicity of $V^*$ (Lemma~1(3)) implies the same inequality trivially. Reflection $(x, u) |-> (-x, -u)$ covers downward components. No approximation of controls, endpoints, or reversals is required.

  *(b) Reduction to a rest endpoint.* By continuity, the first hitting time $t_* := min{t in [0, T] : |x(t)| >= 1}$ exists, is positive, and satisfies $|x(t_*)| = 1$. Put $s := x(t_*) in {-1, 1}$. For $0 < h < t_*$, $s x(t_* - h) < 1 = s x(t_*)$, so left difference quotients of $s x$ at $t_*$ are positive and $w := s dot(x)(t_*) >= 0$ (including when $t_* = T$). Discard the excitation after $t_*$. If $w = 0$, set $T' := t_*$. If $w > 0$, append $u equiv 0$ and define $z := s x$ on $[t_*, T']$ with $T' := t_* + arctan(w\/(1 + mu))$ by
  $ z(t_* + tau) + mu = (1 + mu) cos tau + w sin tau $
  for $0 <= tau <= arctan(w\/(1 + mu))$.
  Its velocity is strictly positive on $[0, T' - t_*)$ and vanishes at $T'$; it satisfies $dot.double(z) + z + mu = 0$ a.e. and ends at $z(T') = sqrt((1 + mu)^2 + w^2) - mu > 1$. Because position and velocity traces match at $t_*$, the absolutely continuous representatives glue and the piecewise second derivative lies in $L^2(0, T')$, giving an extended $W^(2,2)$ Filippov trajectory (the inclusion is an a.e. condition and the join is a single time). In either case, the resulting trajectory starts and ends at rest, satisfies $|x(T')| >= 1$, and has $L^2$ energy at most $integral_0^T u^2 dif t$.

  *(c) Countable moving components.* Denote the reduced rest-to-rest trajectory and control again by $x, u$. Continuity of $dot(x)$ makes $U := {t in (0, T') : dot(x)(t) != 0}$ open, hence an at most countable disjoint union $U = union.sq_n (a_n, b_n)$ of open intervals (each containing a distinct rational). On each $(a_n, b_n)$, $dot(x)$ has constant strict sign, and $dot(x)(a_n) = dot(x)(b_n) = 0$ (by continuity and maximality at interior endpoints, and by the rest conditions at $0$ and $T'$). Part~(a) and Lemma~1(4) (@eq:weps-bellman) therefore give, for every $0 < epsilon < 1$ and every $n$,
  #eq($ W_epsilon (|x(b_n)|) - W_epsilon (|x(a_n)|) <= integral_(a_n)^(b_n) u^2 dif t. $, <eq:comp-ineq>)

  *(d) Lipschitz chain rule and countable summation.* Set $R := norm(x)_oo >= 1$ and fix $0 < epsilon < 1$. Because $z |-> |z|$ is $1$-Lipschitz, $H_epsilon (z) := W_epsilon (|z|)$ is $L_(epsilon, R)$-Lipschitz on $[-R, R]$ by Lemma~1(4). Consequently $g := H_epsilon compose x$ obeys $|g(t) - g(r)| <= L_(epsilon, R) integral_r^t |dot(x)| dif s$ for $0 <= r <= t <= T'$, which implies $g$ is absolutely continuous on $[0, T']$. At every interior point where $g'$ exists, the difference-quotient bound and differentiability of $x$ give $|g'| <= L_(epsilon, R) |dot(x)|$. In particular $g' = 0$ a.e. on $U^c$, regardless of the geometry or Lebesgue measure of $U^c$ and without differentiating $H_epsilon$ at $x = 0$ or at any branch transition. By the fundamental theorem for absolutely continuous functions and countable additivity of the Lebesgue integral of $g' in L^1(0, T')$,
  $ W_epsilon (|x(T')|) - W_epsilon (0) &= integral_0^(T') g'(t) dif t = sum_n integral_(a_n)^(b_n) g'(t) dif t \
    &= sum_n [ W_epsilon (|x(b_n)|) - W_epsilon (|x(a_n)|) ]. $
  The sum converges absolutely because $sum_n |W_epsilon (|x(b_n)|) - W_epsilon (|x(a_n)|)| <= integral_0^(T') |g'| dif t < infinity$, so negative increments cause no difficulty and no chronological ordering of $(a_n, b_n)$ is needed. Summing @eq:comp-ineq over the disjoint intervals $(a_n, b_n)$ bounds the right-hand side by $integral_0^(T') u^2 dif t$. Since $W_epsilon (0) = 0$, letting $epsilon arrow.b 0$ yields $V^*(mu, |x(T')|) <= integral_0^(T') u^2 dif t$ by Lemma~1(4). Monotonicity gives $V^*(mu, 1) <= V^*(mu, |x(T')|) <= integral_0^T u^2 dif t$.

  *(e) Attainment in $W^(2,2)$.* By Lemma~1(2), some finite branch $K >= 0$ attains $V^*(mu, 1) = E_K (mu)$. If $K = 0$, the smooth Regime~I seed arc of Theorem~1 attains $E_0 (mu)$. If $K >= 1$, then $1 > mu$ (since $K = 0$ strictly wins on $0 < a <= mu$), and any minimizing first peak $alpha$ in @eq:fk at $a = 1$ lies in $[mu, 1)$ (the strict upper bound holds because the $alpha$-derivative at $alpha = 1 > mu$ is at least $4 mu - 8 mu\/pi > 0$). Thus every globally minimizing positive-index branch at $a = 1$ satisfies the Regime-II realizability condition $mu <= alpha < 1$ of Theorem~3(2): concatenating the smooth seed arc $0 -> alpha$ with $K$ alternating smooth Regime~II arcs of uniform increment $(1 - alpha)\/K > 0$ yields strictly increasing peaks $mu <= alpha = a_1 < a_2 < dots < a_(K+1) = 1$, so each reflected Regime~II arc starts at shifted coordinate $p_j = mu - a_j <= 0$ with $S_j = (1 - alpha)\/K + 2 mu > 0$, attains cost $frac(2, pi)((1 - alpha)\/K + 2 mu)^2$, and matches position and zero velocity at every join. The concatenation belongs to $W^(2,2)$ with piecewise-smooth $L^2$ input, obeys @eq:fps a.e., reaches $|x(T)| = 1$, and achieves energy $E_K (mu) = V^*(mu, 1)$.
]

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig3_optimal_waveforms.svg", width: 100%),
    caption: [Independent RK4-integrated optimal trajectories $x(tau)$ (top) and optimal ground-acceleration controls $u^*(tau)$ (bottom) across three regimes: (a)~monotonic $K^* = 0$ above $mu_c$ ($mu = 0.40$); (b)~first resonant branch $K^* = 1$ ($mu = 0.25$, saving $12.3\%$ over $E_0$); and (c)~4-reversal uniform-increment cascade $K^* = 4$ ($mu = 0.10$, saving $45.0\%$ over $E_0$). Amber dots mark reversal rest instants ($dot(x) = 0$); every half-cycle maintains strictly nonzero interior velocity $dot(x)^*(tau) != 0$ (strictly positive on upward arcs and strictly negative on downward arcs).],
  ) <fig:waveforms>
]

@fig:waveforms displays the attaining waveforms across $K^* = 0, 1, 4$. In every globally minimizing multi-reversal branch ($K^* >= 1$) of the constructed family @eq:fk, a short Regime~I seed pulse lifts the isolator strictly past the sticking deadband ($mu < a_1^* < 1$), followed by $K^*$ synchronized half-period Regime~II sine bursts of identical amplitude that pump displacement in uniform increments $Delta a = (1 - a_1^*)\/K^*$ to the rim $|x| = 1$.

= First-Order Phase Transition Cascade and Branch Coexistence

#theorem(title: [Critical Monotonicity Threshold])[
  There exists a unique critical friction threshold $mu_c in (frac(7, 20), frac(2, 5))$ (certified $mu_c = 0.3731513993546dots$) such that, within the constructed branch family ${E_K (mu)}_(K >= 0)$:
  + for $mu > mu_c$, the zero-reversal branch is uniquely minimizing ($cal(E)^*(mu) = E_0 (mu) < E_K (mu)$ for all $K >= 1$), so the monotone $K = 0$ trajectory attains $cal(E)^*(mu)$;
  + at $mu = mu_c$, the zero- and one-reversal branches coexist ($E_0 (mu_c) = E_1 (mu_c) = cal(E)^*(mu_c) < E_K (mu_c)$ for all $K >= 2$) with distinct first-reversal amplitudes $a_1^(*,-) = 0.453002dots > mu_c$ (branch~1) and $a_1^(*,+) = 0$ (branch~0); and
  + for all $0 < mu < mu_c$, $cal(E)^*(mu) <= E_1 (mu) < E_0 (mu)$.
]

#proof[
  For $mu >= 1$, Lemma~1(2) gives $E_K (mu) > E_0 (mu)$ for all $K >= 1$. For $1\/3 <= mu < 1$, every minimizer $a_1$ of $F_K (1)$ lies in $[mu, 1]$ by Lemma~1(2), and for all $K >= 2$,
  $ 2 / (pi K) (1 - a_1 + 2 K mu)^2 - 2 / pi (1 - a_1 + 2 mu)^2 = (2(K - 1)) / (pi K) (4 K mu^2 - (1 - a_1)^2) > 0, $
  since $4 K mu^2 >= 8\/9 > 4\/9 >= (1 - a_1)^2$, strictly eliminating $K >= 2$ on $[1\/3, 1)$. Next, set $u := 1\/mu > 0$, $tilde(E)_j (u) := u^2 E_j (1\/u)$, and $hat(T)_0 (u) := T_0 (1\/u) = Phi_0^(-1)(u) in (0, pi)$ (so $u + 1 = hat(T)_0 (u)\/sin hat(T)_0 (u)$ and $tilde(E)_0 (u) = Psi_0 (hat(T)_0 (u))$), along with $hat(T)_1 (u) := Phi_1^(-1)(u) in [T_"stick", pi)$ for $u >= Phi_1 (T_"stick")$. Then $tilde(E)_1 (u) - tilde(E)_0 (u)$ is strictly decreasing on all of $(0, infinity)$: on the boundary region $0 < u <= Phi_1 (T_"stick") approx 2.3148$ (where $tilde(E)_1 (u) = V_0 (1, 1) + frac(2, pi)(u + 1)^2$),
  $ (dif) / (dif u) [tilde(E)_1 (u) - tilde(E)_0 (u)] = 4 / pi (u + 1) - 4 / (sin hat(T)_0 (u)) = 4 / (sin hat(T)_0 (u)) (hat(T)_0 (u) / pi - 1) < 0, $
  while on the interior region $u > Phi_1 (T_"stick")$, $Phi_1 > Phi_0$ gives $pi\/2 < T_"stick" < hat(T)_1 (u) < hat(T)_0 (u) < pi$ and Theorem~3(1) yields
  $ (dif) / (dif u) [Psi_1 (hat(T)_1 (u)) - Psi_0 (hat(T)_0 (u))] = 4 (1 / (sin hat(T)_1 (u)) - 1 / (sin hat(T)_0 (u))) < 0. $
  Because $u^2 (E_1 - E_0) approx +0.28821 > 0$ at $mu = 2\/5$ ($u = 5\/2 > Phi_1 (T_"stick")$) and $approx -0.30507 < 0$ at $mu = 7\/20$ ($u = 20\/7$), there is a unique root $mu_c in (7\/20, 2\/5)$ with the stated optimality, coexistence, and first-reversal amplitude separation.
]

Here uniqueness is classified within the constructed branch family @eq:fk (where $alpha >= mu$ for $K >= 1$, up to the odd symmetry $(x, u) |-> (-x, -u)$ and arbitrary zero-cost waiting at the origin), rather than over all unrestricted $W^(2,2)$ trajectories: for instance, when $mu > mu_c$, a deadband-interior one-reversal trajectory $0 -> eta -> -1$ ($0 < eta < mu$) costs $F_0 (eta) + C_"half"^* (-eta, 1; mu) -> E_0 (mu)$ as $eta arrow.b 0$, so the infimum over unrestricted one-reversal paths equals $E_0 (mu)$ even though $E_1 (mu) > E_0 (mu)$. The threshold $mu_c = mu_c^((1))$ is the first member of an infinite staircase of *first-order* transitions $mu_c^((1)) > mu_c^((2)) > dots.c arrow.b 0$ (@fig:cascade-dh(b) and @tab:cascade). Using superscripts $-$ and $+$ for one-sided limits in *increasing $mu$*, at each threshold $mu_K := mu_c^((K))$ branch $K$ supplies the left limit and branch $K - 1$ supplies the right limit: with $T_j = Phi_j^(-1)(1\/mu_K) in (T_"stick", pi)$,
#eq($ a_1^(*,-) = mu_K Phi_0 (T_K), quad a_1^(*,+) = cases(0 & "if" K = 1, mu_K Phi_0 (T_(K-1)) & "if" K >= 2), $, <eq:coex-amp>)
where $0$ denotes the absence of a reversal on branch~0.

#proposition(title: [Analytical Infinite First-Order Staircase and Branch Coexistence])[
  + *Unique crossing:* For every $K >= 1$, $E_(K-1) (mu)$ and $E_K (mu)$ intersect at a unique threshold $mu_K = mu_c^((K)) in (0, 1\/Phi_K (T_"stick"))$ with $mu_K arrow.b 0$ as $K -> infinity$. For $K >= 2$, both branches $K - 1$ and $K$ are strictly interior with $a_1^(*,+) > a_1^(*,-) > mu_K$; at $K = 1$, only the reversing branch $K = 1$ has a first reversal amplitude above the deadband ($a_1^(*,-) > mu_1$), coexisting with the zero-reversal branch ($a_1^(*,+) = 0$).
  + *Strict ordering (no skipped branches) and two-branch coexistence:* The thresholds satisfy $mu_1 > mu_2 > dots.c arrow.b 0$. For every $mu in (mu_(K+1), mu_K)$ (with $mu_0 := +infinity$), branch $K$ is uniquely minimizing among the constructed branches ${E_j (mu)}_(j >= 0)$; at each $mu = mu_K$, exactly the two adjacent branches $K - 1$ and $K$ coexist ($E_(K-1) = E_K < E_j$ for all $j in.not {K - 1, K}$).
  + *First-order slope and amplitude jumps:* At every $mu_K$ ($K >= 1$), $frac(dif E_K, dif mu) - frac(dif E_(K-1), dif mu) = frac(4, sin T_(K-1)) - frac(4, sin T_K) > 0$ (concave kink in $cal(E)^*$), and the coexisting first-reversal amplitudes @eq:coex-amp are strictly distinct.
]

#proof[
  Set $u := 1\/mu > 0$, $tilde(E)_K (u) := u^2 E_K (1\/u) = min_(alpha >= 1) F(K, alpha)$ for $K >= 1$, where $F(K, alpha) := V_0 (1, alpha) + frac(2, pi K)(u - alpha + 2K)^2$, $tilde(E)_0 (u) := V_0 (1, u)$, and $hat(T)_j (u) := Phi_j^(-1)(u)$ (so $hat(T)_0 (u) = T_0 (1\/u)$).
  *(1)* $K = 1$ is Theorem~5 ($u_1 = 1\/mu_1 approx 2.6799 > Phi_1 (T_"stick") approx 2.3148$). For $K >= 2$, write $c_"stick" := Phi_1 (T_"stick") - 1 = frac(2 pi, T_"stick") - 2 approx 1.31480 < sqrt(2)$, so $Phi_K (T_"stick") = 1 + K c_"stick"$. On $0 < u <= Phi_K (T_"stick")$, $alpha = 1$ minimizes $F(K, dot.c)$ while $alpha = 1$ is admissible for $F(K - 1, dot.c)$ (and is its boundary minimizer for $0 < u <= 1$, where $(u - 1)^2 < 1 < 4 K(K - 1)$), so
  $ tilde(E)_K (u) - tilde(E)_(K-1) (u) >= F(K, 1) - F(K - 1, 1) = frac(2, pi K(K - 1))[4 K(K - 1) - (u - 1)^2] > 0 $
  for all $0 < u <= Phi_K (T_"stick")$ (on $1 < u <= Phi_K (T_"stick")$, $(u - 1)^2 <= c_"stick"^2 K^2 < 2 K^2 <= 4 K(K - 1)$). On $u > Phi_K (T_"stick") > Phi_(K-1) (T_"stick")$, both branches are strictly interior with $frac(pi, 2) < T_"stick" < hat(T)_K (u) < hat(T)_(K-1) (u) < pi$ (as $Phi_K > Phi_(K-1)$), so $a_1^(*,+) = mu Phi_0 (hat(T)_(K-1)) > mu Phi_0 (hat(T)_K) = a_1^(*,-) > mu$. By Theorem~3(1), $frac(dif, dif u)[tilde(E)_K - tilde(E)_(K-1)] = frac(4, sin hat(T)_K) - frac(4, sin hat(T)_(K-1)) < 0$, while as $u -> infinity$ ($hat(T)_j arrow.t pi$), $pi - hat(T)_j tilde.op (j + 1) pi \/ u$ yields $tilde(E)_j (u) tilde.op frac(2 u^2, (j + 1) pi)$ and $tilde(E)_K - tilde(E)_(K-1) tilde.op -frac(2 u^2, pi K(K + 1)) -> -infinity$, giving a unique root $u_K > Phi_K (T_"stick") -> infinity$ ($mu_K = 1\/u_K arrow.b 0$).
  *(2)* For $0 < u <= 1$ ($mu >= 1$), Lemma~1(2) directly gives $E_0 (mu) < E_K (mu)$ for all $K >= 1$. Now fix $u > 1$. Since $partial_alpha V_0 (1, alpha) = frac(4, sin T_1)$ with $T_1 in [T_"stick", pi)$, $partial_(alpha alpha) V_0 (1, alpha) = frac(-4 cos T_1, sin T_1 - T_1 cos T_1) > 0$. On $(0, infinity) times [1, infinity)$, $nabla^2 (frac(2, pi K)(u - alpha + 2K)^2) succ.eq 0$ and $det nabla^2 F(K, alpha) = frac(4(u - alpha)^2, pi K^3) V''_0 (1, alpha) > 0$ for $alpha != u$. At $alpha = u$, $partial_alpha F(K, u) >= 4 - frac(8, pi) > 0$, so the unique minimizer satisfies $1 <= alpha^*(K, u) < u$ inside the strictly convex region; hence $K |-> tilde(E)_K (u)$ is strictly convex on $(0, infinity)$. At $u = u_K$ ($K >= 2$), strict convexity gives $tilde(E)_(K+1) - tilde(E)_K > tilde(E)_K - tilde(E)_(K-1) = 0$, forcing $u_(K+1) > u_K$; at $K = 1$, $mu_1 > 7\/20 > 1\/3$ gives $E_2 (mu_1) > E_1 (mu_1) = E_0 (mu_1)$, forcing $u_2 > u_1$. Strict ordering $u_1 < u_2 < dots.c$ together with part~(1) and strict convexity on $K >= 1$ yields unique branch optimality among ${E_j (mu)}_(j >= 0)$ on every $(mu_(K+1), mu_K)$ (including $(mu_1, infinity)$) and exact two-branch coexistence at each $mu_K$.
  *(3)* Differentiating $E_j (mu) = mu^2 Psi_j (hat(T)_j (1\/mu))$ via Theorem~3(1) gives $frac(dif E_j, dif mu) = 2 mu Psi_j (hat(T)_j) - frac(4, sin hat(T)_j)$; at $mu_K$ (where $T_j = hat(T)_j (1\/mu_K)$), $Psi_K (T_K) = Psi_(K-1) (T_(K-1))$ leaves $frac(dif E_K, dif mu) - frac(dif E_(K-1), dif mu) = frac(4, sin T_(K-1)) - frac(4, sin T_K) > 0$, and $T_K < T_(K-1)$ separates @eq:coex-amp.
]

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    {
      set text(size: 8.2pt)
      set par(justify: false)
      table(
        columns: (1.00fr, 1.50fr, 1.75fr, 1.02fr, 1.02fr),
        align: (center, right, right, right, right),
        fill: (_, y) => if y == 0 { tint } else { none },
        stroke: (x, y) => if y == 0 { (top: 1.1pt + navy, bottom: 0.6pt + navy) } else if y == 10 { (bottom: 1.1pt + navy) } else { none },
        inset: (x: 8pt, y: 2.9pt),
        [*Branch pair*], [*$mu_K$*], [*Common energy $cal(E)^*(mu_K)$*], [*$a_1^(*,-)$*], [*$a_1^(*,+)$*],
        [$0 <-> 1$], [0.3731513993546], [1.874792], [0.453002], [0.000000],
        [$1 <-> 2$], [0.2105576619508], [1.057187], [0.304671], [0.488253],
        [$2 <-> 3$], [0.1475305022322], [0.742422], [0.229308], [0.321405],
        [$3 <-> 4$], [0.1137108926358], [0.573312], [0.183795], [0.239164],
        [$4 <-> 5$], [0.0925551757119], [0.467317], [0.153346], [0.190307],
        [$5 <-> 6$], [0.0780556563533], [0.394540], [0.131547], [0.157973],
        [$6 <-> 7$], [0.0674923028171], [0.341439], [0.115173], [0.135006],
        [$7 <-> 8$], [0.0594515202529], [0.300968], [0.102422], [0.117857],
        [$8 <-> 9$], [0.0531250147372], [0.269091], [0.092213], [0.104567],
        [$9 <-> 10$], [0.0480168319495], [0.243331], [0.083854], [0.093965],
      )
    },
    caption: [Interval-certified branch coexistence for the first ten transitions ($K = 1, dots, 10$), giving each threshold $mu_K$, common minimum energy $cal(E)^*(mu_K)$, and coexisting one-sided dimensionless first-reversal amplitudes $(a_1^(*,-), a_1^(*,+))$ from @eq:coex-amp ($a_1^(*,+) > a_1^(*,-) > mu_K$ for $K >= 2$; $0$ vs. $0.453002 > mu_1$ at $K = 1$). Every displayed digit agrees at both endpoints of directed-rounding interval enclosures of width $<= 2.1 times 10^(-43)$ (Section~6); certified slope jumps decrease from $1.66230$ ($K = 1$) to $0.24013$ ($K = 10$).],
  ) <tab:cascade>
]

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig2_phase_cascade_and_den_hartog.svg", width: 100%),
    caption: [(a)~Normalized Arias ratio $cal(E)^*(mu)\/mu$ converging inside the exact Theorem~6 sandwich (teal band) to $16\/pi = 5.0930$, proving an *exact factor-of-2 gap* in required input intensity above Den Hartog equivalent linearization $8\/pi = 2.5465$ matched at $A = 1$ (crimson). (b)~First-order order parameter $a_1^* (mu)$ showing branch coexistence at each transition $mu_K$: both one-sided first-reversal amplitudes $a_1^(*,-)$ (crimson dots, branch~$K$) and $a_1^(*,+)$ (amber diamonds, branch~$K - 1$) are marked explicitly; every minimizing reversing branch satisfies $a_1^* > mu$ strictly outside the deadband, while at the first crossing ($K = 1$) the non-reversing branch-0 convention $a_1^(*,+) = 0$ lies at $(mu_1, 0)$ on the horizontal axis.],
  ) <fig:cascade-dh>
]

= Weak-Friction Asymptotics, Factor-of-Two Breakdown, and Engineering Scope

#theorem(title: [Polar Bound, Two-Term Sandwich, and Den Hartog Breakdown])[
  + *(Unconditional $W^(2,2)$ Filippov polar bound):* For every $mu > 0$, $T > 0$, and $W^(2,2)(0, T)$ solution of @eq:fps from rest reaching $x(T)^2 + dot(x)(T)^2 >= 1$, $integral_0^T u^2 dif t >= 4 mu$.
  + *(Non-asymptotic two-term sandwich):* Let $C_2 := frac(32, pi^2)(arccos frac(pi, 4) - frac(pi, 4) sqrt(1 - frac(pi^2, 16))) approx 0.587834401 > 0$. Then $E_K (mu) >= frac(16, pi) mu - C_2 mu^2$ for every $K >= 1$ and $mu > 0$, and for all $0 < mu < 1\/8$:
    #eq($ 16 / pi mu - C_2 mu^2 <= cal(E)^*(mu) <= 16 / pi mu - C_2 mu^2 + 64 / pi mu^3. $, <eq:sandwich>)
  + *(Exact Den Hartog breakdown):* Consequently, $lim_(mu arrow.b 0) cal(E)^*(mu)\/mu = 16\/pi = 5.092958dots$, and relative to the required input intensity under Den Hartog equivalent viscous linearization matched at unit amplitude $A = 1$, $cal(E)_"DH" (mu) = 4 zeta_"eq" (mu) = 8 mu\/pi$,
    #eq($ lim_(mu arrow.b 0) (cal(E)^*(mu)) / (cal(E)_"DH" (mu)) = bold(2) quad ("exact"). $, <eq:factor2>)
]

#proof[
  *(1)* For any $epsilon > 0$, $A_epsilon := sqrt(x^2 + dot(x)^2 + epsilon^2) >= epsilon$ is absolutely continuous on $[0, T]$ (as a smooth composition of $W^(1,2)$ components). Writing $s := |dot(x)|\/A_epsilon in [0, 1]$ and using $mu |dot(x)| <= dot(x) f$ a.e. (from $f in mu op("Sgn")(dot(x))$ a.e.),
  $ dot(A)_epsilon &= (dot(x)(u - f)) / A_epsilon <= s|u| - mu s \
    &= u^2 / (4 mu) - ((|u| - 2 mu s)^2 + 4 mu^2 s(1 - s)) / (4 mu) <= u^2 / (4 mu) " a.e." $
  Integrating over $[0, T]$ gives $1 - epsilon <= A_epsilon (T) - A_epsilon (0) <= frac(1, 4 mu) integral_0^T u^2 dif t$; letting $epsilon arrow.b 0$ yields $4 mu$.
  *(2)--(3)* Using the identity $frac(2, pi K)(1 - a_1 + 2K mu)^2 = frac(16, pi) mu(1 - a_1) + frac(2, pi K)(1 - a_1 - 2K mu)^2 >= frac(16, pi) mu(1 - a_1)$ in @eq:fk decouples $K$ and reduces the lower bound to minimizing $h(s) := V_0 (1, s) - frac(16, pi) s$ over $s = a_1\/mu >= 1$ (indeed over $s > 0$). Parameterizing $s = Phi_0 (T)$ gives $h'(s) = frac(4, sin T) - frac(16, pi)$, which vanishes at two angles in $(0, pi)$: $T_- := arcsin(pi\/4)$ (a local maximum, where $h'$ changes from $+$ to $-$) and the larger angle $T_1^oo := pi - arcsin(pi\/4) > T_"stick"$ (a strict minimum, where $h'$ changes from $-$ to $+$). Because $h(0^+) = 0$, $h(s) -> +infinity$ as $s -> infinity$, and $h(Phi_0 (T_1^oo)) = -C_2 < 0$, the larger angle $T_1^oo$ uniquely attains the global minimum $min_(s > 0) h(s) = -C_2$. For $0 < mu < 1\/8$, $E_0 (mu) > 2\/pi > frac(16, pi) mu$ covers $K = 0$, while taking $a_1 = mu Phi_0 (T_1^oo)$ and $K = floor((1 - a_1)\/(2 mu))$ bounds the excess square by $4 mu^2$ with $K > 1\/(8 mu)$, yielding @eq:sandwich and @eq:factor2; moreover, @eq:sandwich forces $-C_2 <= h(a_1^*\/mu) <= -C_2 + frac(64, pi) mu$, which by continuity, coercivity, and uniqueness of the global minimizer of $h$ implies $a_1^*\/mu -> Phi_0 (T_1^oo) approx 1.849833$ as $mu arrow.b 0$.
]

#remark(title: "Physical Origin of the Factor of Two")[
  In a weak-friction resonant cycle of amplitude $A$, Coulomb friction exerts a constant opposing force $mu$ (dissipating $4 mu A$ per cycle), whereas a matched viscous damper ($zeta_"eq" = 2 mu\/pi$) dissipates $2 pi zeta_"eq" A^2$, matching steady-state loss at $A = 1$. Along an optimal transient ramp from $A = 0$ to $A = 1$, however, the marginal $L^2$ excitation cost per unit amplitude gain is linear in $A$ for viscous damping ($8 zeta_"eq" A$, integrating via $integral_0^1 A dif A = 1\/2$ to $4 zeta_"eq" = 8 mu\/pi$), whereas across the Regime~II resonant ramp Coulomb friction exacts a constant marginal $L^2$ cost $16 mu\/pi$ per unit amplitude gain ($integral_0^1 1 dif A = 1$, with the initial seeding excursion entering only at $O(mu^2)$ via $-C_2 mu^2$)---doubling the exact minimum Arias intensity as $mu arrow.b 0$.
]

Substituting $cal(E)^*(mu) tilde.op frac(16, pi) mu$ into @eq:arias shows that physical minimum Arias intensity scales *linearly* in target displacement $D$ rather than quadratically:
$ I_A^* (D) tilde.op 8 mu_f sqrt(g / R) D = (16 pi mu_f) / T_"iso" D. $
Across six illustrative single-surface FPS parameter sets (@tab:fps and @fig:fps-system(b), with multi-surface tall-building isolation represented by an effective single-surface pendulum radius $R_"eff"$), Den Hartog equivalent viscous linearization matched at unit amplitude $A = 1$ underpredicts the required minimum input intensity $I_A^*$ by 1.90$times$--1.97$times$. The illustrative hospital and long-period seismic bridge cases sit near $mu_c approx 0.3732$, whereas the illustrative tall-building and LNG storage-tank cases fall cleanly inside the resonant multi-reversal regime ($K^* = 1, 2$). Appendix~A contrasts this positive FPS floor against an undamped elastoplastic oscillator whose Arias infimum collapses to zero beyond yield.

#figure(
  {
    set text(size: 7.7pt)
    table(
      columns: 7,
      align: (left, right, right, right, right, right, right),
      fill: (_, y) => if y == 0 { tint } else { none },
      stroke: (x, y) => if y == 0 { (top: 1.1pt + navy, bottom: 0.6pt + navy) } else if y == 6 { (bottom: 1.1pt + navy) } else { none },
      inset: (x: 2.4pt, y: 2.6pt),
      [*Scenario ($R, mu_f, D$)*], [*$mu$*], [*$K^*$*], [*$I_A^*$*], [*$I_(A,0)$*], [*$I_(A,"DH")$*], [*Ratio*],
      [Nuclear (2.0, 0.10, 0.20)], [1.000], [0], [0.340], [0.340], [0.177], [*1.922$times$*],
      [Stiff bridge (1.5, 0.08, 0.25)], [0.480], [0], [0.388], [0.388], [0.205], [*1.895$times$*],
      [Long bridge (3.5, 0.05, 0.45)], [0.389], [0], [0.295], [0.295], [0.151], [*1.957$times$*],
      [Hospital (2.2, 0.06, 0.35)], [0.377], [0], [0.349], [0.349], [0.177], [*1.969$times$*],
      [Tall bldg (4.0, 0.04, 0.60)], [0.267], [1], [0.291], [0.325], [0.150], [*1.939$times$*],
      [LNG tank (3.0, 0.03, 0.50)], [0.180], [2], [0.213], [0.277], [0.108], [*1.960$times$*],
    )
  },
  caption: [Illustrative single-surface FPS engineering parameter sets straddling $mu_c approx 0.3732$ and comparing required minimum input intensities $I_A^*\/I_(A,"DH")$ (1.90$times$--1.97$times$) against Den Hartog equivalent viscous linearization matched at unit amplitude $A = 1$ ($g = 9.81" m/s"^2$; $R, D$ in m; $I_A$ in m/s; tall-building entry uses an effective single-surface surrogate radius $R_"eff" = 4.0" m"$). Ratios $I_A^*\/I_(A,"DH")$ are computed from unrounded values before rounding table entries to three decimal places (nearest-thousandth).],
) <tab:fps>

= Proof Boundary, Formal Verification, and Modeling Scope

*Proof boundary by theorem.* The companion Lean~4 development (`FrictionIsolator/`, toolchain `leanprover/lean4:v4.34.1`, Mathlib `v4.34.1`) comprises 118 public and 17 private theorem/lemma declarations across five modules, with zero `sorry` in code (the five textual occurrences of the substring `sorry` appear exclusively in module-header docstring remarks stating ``zero `sorry` ``). Direct `#print axioms` verification via `lake env lean --stdin` on all 41 selected public theorems corresponding to this manuscript confirms that every theorem depends solely on `propext`, `Classical.choice`, and `Quot.sound` (zero `sorryAx`). The Lean modules certify the smooth/finite-chain core: `HalfCycle` (11 selected of 31 public, 3 private: smooth Regime~I/II half-cycle bounds, attainment, and Theorem~2), `MultiReversal` (10 of 38 public, 4 private: Theorem~3(1)--(2) and Theorem~5 via `exists_unique_mu_c`, `monotonic_optimal_above_mu_c`, `reversal_beats_monotonic_below_mu_c`, `first_order_amplitude_jump`), `GlobalOptimality` (8 of 30 public, 10 private: the static Bellman inequalities `bellman_subsolution_same_sign`, `bellman_subsolution_reversal_ge_mu`, `deadband_no_advantage`, `bellman_subsolution_upward`, `bellman_subsolution_downward`, and `global_optimality_all_chains`, which proves $E^*(mu) <= sum_(j=0)^(N-1) integral_0^(T_j) u_j^2 dif t$ for every finite $N$-arc rest-to-rest chain from $x_0 = 0$ to $|x_N| >= 1$ with continuous arc controls $u_j$, classical derivatives $x'_j, x''_j$ obeying the sliding ODE on each moving arc, and fixed velocity sign on each moving arc), `WeakFriction` (7 of 14 public, 0 private: `polar_universal_lower_bound_4mu` for $C^2$ trajectories with continuous $u, dot(x), f$, plus `E_star_two_term_sandwich` and `den_hartog_factor_of_two`), and `ElastoplasticContrast` (5 of 5 public, 0 private: the smooth core of Theorem~A.1 in Appendix~A, where `epp_damped_lower_bound` formalizes the damped lower bound on the smooth subclass with continuous $u, dot(x), dot(x)_p$, alongside the explicit undamped ratcheting sequence).

Beyond the Lean~4 kernel, four results are established analytically or via directed-rounding interval arithmetic in this paper: (i)~Theorem~1 upgrades the single half-cycle bound to $W^(2,2)$, and Lemma~1 + Theorem~4 extend global optimality to unrestricted $L^2$ inputs and $W^(2,2)$ Filippov trajectories via Lipschitz truncation and countable summation; (ii)~Theorem~6(1) extends the polar $4 mu$ bound to $W^(2,2)$ Filippov solutions via absolute continuity of $A_epsilon$, and Theorem~A.1(1) similarly extends Lean's smooth damped EPP lower bound (`epp_damped_lower_bound`) to Sobolev trajectories $x in W^(2,2)(0, T)$, $x_p in W^(1,2)(0, T)$ via absolute continuity of $V_"EPP"$; (iii)~Proposition~1 establishes the entire $K >= 1$ infinite staircase and two-branch coexistence analytically beyond Lean's first crossing (`exists_unique_mu_c`); and (iv)~`code/certify_coexistence.py` (`mpmath.iv`, 65-digit working precision, output archived in `code/certified_coexistence.json`) propagates threshold enclosures $[mu_(K,"lo"), mu_(K,"hi")]$ through the monotone inverse of $Phi_j$ on $[T_"stick", pi)$ to certify strict opposite endpoint signs of $Delta_K (mu) = Psi_K (T_K) - Psi_(K-1) (T_(K-1))$, identical lower/upper decimal rounding, and enclosure widths $<= 2.1 times 10^(-43)$ for every cell of @tab:cascade. Independent classical 4th-order RK4 integration (`code/verify_isolator.py`, archived in `code/verified_results.json`) across 11 values of $mu in [0.01, 1.00]$ ($K^* = 0 dots 49$) integrates each half-cycle on its analytical duration with $1200$ uniform substeps ($Delta tau = h_j\/1200$), switches the friction sign explicitly at the analytical rest-reversal instants ($dot(x) = 0$), and evaluates $cal(E)_"RK4" = integral u^2 dif tau$ by composite Simpson quadrature, matching Theorem~3 with maximum absolute total-energy discrepancy $|cal(E)_"RK4" - cal(E)^*(mu)| <= 3.4 times 10^(-14)$ and maximum half-cycle endpoint error $max(|x(h_j) - x_b|, |dot(x)(h_j)|) <= 1.22 times 10^(-12}$; dense Bellman grid checks across 6 values of $mu in [0.05, 1.0]$ on a 40-point amplitude grid yield max residual $8.88 times 10^(-16)$. SHA-256 digests of the audited companion artifacts: `certify_coexistence.py` (`2a58b841e82a16f94d482af794aeb47a8574c0d6374320716f526d70b54ad3d7`), `certified_coexistence.json` (`26ff0a752fac66218dcbc0228ea2c17bcdf40c2af1ca281a1d7065984dcc903e`), `verify_isolator.py` (`e8f67fdba1b9241973872118511e3d0e7119f7486c527d442fb7fedb7c3a1cd1`), and `verified_results.json` (`b98ab3eb63f0d5aecf1cff7eb9332192a4e77710c23f7fe459a2aee2ec053e55`). All Lean~4 modules, `#print axioms` verification commands, Python scripts, and JSON interval enclosures are publicly hosted at `https://github.com/unbalancedparentheses/research-structural-engineering` (commit `d13f23b723b8a846827a245b89c10fc7d3f11612`; a versioned Zenodo companion archive will be deposited upon acceptance).

*Physical limitations.* Our exact results apply to a bearing starting from rest with constant dry Coulomb friction (neglecting velocity-, pressure-, and heating-dependent PTFE variations), small-angle spherical-dish linearization ($D\/R <= 0.17$ across @tab:fps), unidirectional horizontal shaking without vertical normal-force coupling, and unconstrained excitation duration. They provide sharp baseline floors against which realistic multi-component numerical models and code-based equivalent-linearization procedures can be audited.

#counter(heading).update(0)
#set heading(numbering: (..nums) => "Appendix " + numbering("A.1", ..nums))

= Elastoplastic Contrast and Undamped Ratcheting

To contrast the strictly positive FPS barrier against a standard yielding-frame model lacking post-yield restoring stiffness, we analyze a normalized elastic-perfectly-plastic (EPP) oscillator starting from rest at $(x(0), dot(x)(0), x_p (0)) = (0, 0, 0)$:
$ dot.double(x) + 2 zeta dot(x) + (x - x_p) = u(tau), quad |x - x_p| <= 1, quad (x - x_p) dot(x)_p = |dot(x)_p| " a.e.", $
where $x in W^(2,2)(0, T)$, the permanent plastic drift $x_p in W^(1,2)(0, T)$ is absolutely continuous, $u in L^2(0, T)$, and target displacement $x(T) >= Delta >= 1$ represents ductility demand $Delta$ (Lean's `epp_damped_lower_bound` formalizes the smooth subclass with continuous $u, dot(x), dot(x)_p$). The associative flow rule $(x - x_p) dot(x)_p = |dot(x)_p|$ immediately implies the unilateral dissipation inequality $(x - x_p) dot(x)_p >= dot(x)_p$ a.e.

#app-theorem("A.1", title: [Elastoplastic Contrast and Undamped Ratcheting])[
  For trajectories starting from $(x(0), dot(x)(0), x_p (0)) = (0, 0, 0)$ and reaching ductility $x(T) >= Delta >= 1$:
  + For every $zeta > 0$ and every admissible trajectory ($x in W^(2,2)(0, T)$, $x_p in W^(1,2)(0, T)$), $integral_0^T u^2 dif tau >= 8 zeta (Delta - 1\/2)$ (recovering Drenick's $4 zeta$ at $Delta = 1$).
  + For $zeta = 0$, $inf cal(E)_"EPP" (Delta; 0) = 0$ for every $Delta > 1$: for every $epsilon > 0$, an explicit finite-duration piecewise-smooth trajectory reaches $x(T) >= Delta$ with $integral_0^T u^2 dif tau < epsilon$.
]

#proof[
  *(1)* Define the absolutely continuous modified energy $V_"EPP" := frac(1, 2) dot(x)^2 + frac(1, 2)(x - x_p)^2 + x_p$, which satisfies $V_"EPP" (0) = 0$ and the exact identity
  $ V_"EPP" = frac(1, 2) dot(x)^2 + frac(1, 2)(x - x_p - 1)^2 + x - frac(1, 2) >= x - frac(1, 2). $
  Differentiating a.e. and invoking $(x - x_p) dot(x)_p >= dot(x)_p$ gives
  $ dot(V)_"EPP" = u dot(x) - 2 zeta dot(x)^2 - [(x - x_p) dot(x)_p - dot(x)_p] <= u dot(x) - 2 zeta dot(x)^2 = u^2 / (8 zeta) - 2 zeta (dot(x) - u / (4 zeta))^2 <= u^2 / (8 zeta). $
  Integrating over $[0, T]$ yields $Delta - frac(1, 2) <= V_"EPP" (T) - V_"EPP" (0) <= frac(1, 8 zeta) integral_0^T u^2 dif tau$, proving part~(1).

  *(2)* Fix $Delta > 1$ and $epsilon > 0$.

  _Elastic seed phase:_ Choose an odd integer $M > frac(6, pi epsilon)$ so $E_"seed" := frac(2, M pi) < frac(epsilon, 3)$. Apply $u_"seed" (t) = -frac(2, M pi) sin t$ on $[0, M pi]$ with $x_p equiv 0$. The exact solution $x(t) = -frac(1, M pi)(sin t - t cos t)$, $dot(x)(t) = -frac(1, M pi) t sin t$ is monotone on each $[j pi, (j + 1) pi]$ with endpoint values $(-1)^j j\/M$, so $|x(t)| <= 1$ throughout (zero plastic flow), reaching $(x, dot(x), x_p) = (-1, 0, 0)$ at $t = M pi$ with energy $integral_0^(M pi) u_"seed"^2 dif t = frac(2, M pi) < frac(epsilon, 3)$.

  _Single ratcheting cycle:_ Given $a in (0, 1]$ and any translated rest state $(x, dot(x), x_p) = (x_(p,0) - 1, 0, x_(p,0))$, set $z(t) := x(t) - x_(p,0)$ and perform three sub-stages: (i)~_Elastic push:_ apply $u(t) = a sin t$ with $x_p equiv x_(p,0)$, giving $z(t) = -cos t + frac(a, 2)(sin t - t cos t)$ and $dot(z)(t) = (1 + frac(a, 2) t) sin t > 0$ on $(0, pi)$. Since $z(0) = -1$ and $z(pi) = 1 + frac(a pi, 2) > 1$, $z$ increases strictly across $[-1, 1]$ and hits yield $z(t_1) = +1$ at a unique $t_1 in (0, pi)$ with velocity $v_1 := dot(z)(t_1) = (1 + frac(a, 2) t_1) sin t_1 > 0$. Integrating $frac(dif, dif t)[frac(1, 2) dot(z)^2 + frac(1, 2) z^2] = a sin t dot(z)(t)$ over $[0, t_1]$ yields
  $ delta := v_1^2 / 2 = integral_0^(t_1) a (1 + a / 2 t) sin^2 t dif t >= 1 / a integral_0^(t_1) (a sin t)^2 dif t = E_"cyc" / a, $
  so $delta > 0$ and $E_"cyc" <= a delta$; moreover, for $a <= 1$, $v_1 <= 1 + pi\/2$ implies the uniform bound $delta <= frac(1, 2)(1 + pi\/2)^2 < 4$ (and indeed $delta tilde.op frac(pi, 2) a arrow.b 0$ as $a arrow.b 0$). (ii)~_Free plastic coast:_ set $u equiv 0$ on $[t_1, t_1 + v_1]$; the oscillator yields positively with $x - x_p equiv +1$, $dot.double(x) = -1$, and $dot(x)_p = dot(x) = v_1 - s > 0$, coming to rest at $(x, dot(x), x_p) = (x_(p,0) + 1 + delta, 0, x_(p,0) + delta)$ at zero $L^2$ cost. (iii)~_Free elastic unload:_ set $u equiv 0$ for duration $pi$ with $x_p equiv x_(p,0) + delta$, so $x - x_p = cos s$ swings freely from $+1$ to $-1$ at zero $L^2$ cost, returning to rest at the exact translated starting state $(x_(p,0) + delta - 1, 0, x_(p,0) + delta)$.

  _Cycle repetition:_ Choose $a := min{1, frac(epsilon, 2(Delta + 3))} > 0$ and $N := ceil((Delta - 1)\/delta) >= 1$. Repeating the cycle $N$ times (terminating at the end of the $N$-th plastic coast) produces an admissible piecewise-smooth trajectory ($x in W^(2,2)$, $x_p in W^(1,2)$) reaching $x = N delta + 1 >= Delta$. Since $(N - 1) delta < Delta - 1$ and $delta < 4$, we obtain $N E_"cyc" <= a N delta < a(Delta - 1 + delta) < a(Delta + 3) <= epsilon\/2$, whence $E_"seed" + N E_"cyc" < frac(epsilon, 3) + frac(epsilon, 2) < epsilon$.
]

#figure(
  image("figures/fig4_epp_ratcheting.svg", width: 88%),
  caption: [(a)~Independent RK4 trajectory of the undamped EPP ratcheting sequence at $Delta = 3.0$, $a = 0.08$, accumulating plastic drift $x_p (tau)$ with total energy $cal(E) = 0.183$. (b)~Log-log decay of $cal(E)_"EPP" -> 0$ as $a -> 0$, contrasted against the unbreakable FPS positive floor $cal(E)^*(mu) >= 4 mu > 0$.],
) <fig:epp>

Independent RK4 integration at $Delta = 3.0$ (@fig:epp) confirms $cal(E)_"total" = 0.516 -> 0.183 -> 0.058 -> 0.0185$ as $a$ shrinks from $0.25$ to $0.008$. This comparison establishes a sharp model contrast in Arias floors: whereas the friction-pendulum isolator retains a strictly positive barrier $cal(E)^*(mu) >= 4 mu > 0$ without viscous damping, the undamped EPP oscillator's Arias infimum collapses to zero beyond yield unless supplemented by viscous damping $zeta > 0$. Because replacing @eq:fps by the EPP oscillator changes both the post-yield restoring law (spherical-dish recentering vs. zero post-yield stiffness) and the dissipation law (always-active Coulomb sliding friction vs. yield-surface plasticity), this contrast reflects the combined effect of both mechanisms rather than isolating recentering at fixed dissipation.

#{
  set text(size: 7.7pt)
  set par(leading: 0.45em)
  bibliography("refs.bib", title: "References", style: "ieee")
}
