#let navy = rgb("#1B3A5C")
#let tint = rgb("#F4F7FA")
#let warm-tint = rgb("#FBF8F3")
#let amber = rgb("#B4690E")
#let rule-gray = rgb("#CBD5E1")

#set page(
  paper: "us-letter",
  margin: (x: 0.59in, y: 0.62in),
  columns: 2,
  numbering: "1",
  header: context {
    if counter(page).get().first() > 1 {
      set text(size: 7.7pt, fill: luma(100), style: "italic")
      grid(
        columns: (1fr, auto),
        align: (left, right),
        [Minimum Arias Intensity for Overturning a Slender Rocking Block],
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
#set text(font: "New Computer Modern", size: 8.8pt, fill: luma(20))
#set par(justify: true, leading: 0.51em)
#set heading(numbering: "1.1")
#set math.equation(numbering: none)
#show heading.where(level: 1): it => block(above: 0.95em, below: 0.4em, sticky: true)[
  #set text(size: 9.8pt, weight: "bold", fill: navy)
  #it
]
#show figure.caption: it => {
  set text(size: 7.85pt, fill: luma(45))
  set par(justify: true, leading: 0.45em)
  it
}
#show figure: set block(above: 0.68em, below: 0.72em)

#let eq(body, lbl) = {
  set math.equation(numbering: "(1)")
  [#body #lbl]
}

#let thm-counter = counter("theorem")
#let theorem(title: none, body) = {
  thm-counter.step()
  block(
    breakable: false,
    above: 0.65em,
    below: 0.65em,
    inset: (left: 0.6em, right: 0.5em, y: 0.44em),
    fill: tint,
    stroke: (left: 2pt + navy),
    radius: (right: 2pt),
    width: 100%,
  )[
    #text(fill: navy, weight: "bold")[Theorem #context thm-counter.display()]#if title != none [#text(fill: navy, weight: "bold")[ (#title). ]] else [#text(fill: navy, weight: "bold")[. ]]#emph(body)
  ]
}
#let prop-counter = counter("proposition")
#let proposition(title: none, body) = {
  prop-counter.step()
  block(
    breakable: false,
    above: 0.65em,
    below: 0.65em,
    inset: (left: 0.6em, right: 0.5em, y: 0.44em),
    fill: tint,
    stroke: (left: 2pt + navy),
    radius: (right: 2pt),
    width: 100%,
  )[
    #text(fill: navy, weight: "bold")[Proposition #context prop-counter.display()]#if title != none [#text(fill: navy, weight: "bold")[ (#title). ]] else [#text(fill: navy, weight: "bold")[. ]]#emph(body)
  ]
}
#let rem-counter = counter("remark")
#let remark(title: none, body) = {
  rem-counter.step()
  block(
    breakable: true,
    above: 0.55em,
    below: 0.6em,
    inset: (left: 0.6em, right: 0.5em, y: 0.4em),
    fill: warm-tint,
    stroke: (left: 1.8pt + amber),
    radius: (right: 2pt),
    width: 100%,
  )[
    #text(fill: amber, weight: "bold")[Remark #context rem-counter.display()]#if title != none [#text(fill: amber, weight: "bold")[ (#title). ]] else [#text(fill: amber, weight: "bold")[. ]]#body
  ]
}
#let proof(title: "Proof", body) = block(above: 0.3em, below: 0.65em)[
  _#title._ #body #h(1fr) $square$
]

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #align(center)[
    #text(size: 14.2pt, weight: "bold", fill: navy)[
      Minimum Arias Intensity for Overturning a Slender Rocking Block:\
      A Restitution Threshold and a Weak-Loss Limit
    ]
    #v(0.4em)
    #text(size: 10.0pt, fill: luma(25))[
      Federico Carrone#super[1,2,\*], Bautista Chesta#super[1,2], and Diego Kingston#super[1,2]
    ]
    #v(0.2em)
    #text(size: 8.15pt, style: "italic", fill: luma(85))[
      #super[1]Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina \
      #super[2]Stabileo #h(0.8em) #super[\*]Corresponding author: `mail@fcarrone.com`
    ]
    #v(0.45em)
  ]
  #block(
    inset: (x: 1.4em, y: 0.6em),
    fill: tint,
    stroke: (y: 0.7pt + navy),
    width: 100%,
  )[
    #set text(size: 8.5pt)
    #set par(justify: true, leading: 0.50em)
    *Abstract.* We determine the infimum Arias intensity required to overturn a slender rigid block in the linearized Housner model, allowing arbitrary square-integrable ground acceleration and free duration. The dimensionless energy infimum depends only on the impact restitution coefficient $r$: it equals $2$ for $0 < r <= 1\/2$ (approached arbitrarily closely by finite-time crossings and realized in the asymptotic separatrix problem by the half-line extremal), whereas a single-impact excitation beats $2$ for every $r > 1\/2$. An exact excursion projection and a backward reduction show that the finite-chain Bellman value also governs histories with countably many excursions. In the weak-loss limit, $cal(E)^*(r)\/(1 - r)$ converges to an explicit integral $C_"lim" approx 5.50302$. Under ideal rectangular restitution, the slender-limit Arias intensity infimum then obeys $I_A^* tilde.op (3 pi C_"lim" \/ 4) g alpha^4 \/ p$. Storage inequalities and finite-chain witnesses bracket the intermediate regime at seven tested restitution values. Lean~4 formalizes 35 mapped excursion, finite-chain, threshold, weak-loss, and storage theorems, and numerical shooting for the nonlinear Housner equations compares selected excitation families.
  ]
  #v(0.55em)
]

= Problem and Principal Results

Consider Housner's slender rigid rocking block @housner1963 with half-width $b$, half-height $h$, radial half-diagonal $R = sqrt(b^2 + h^2)$, slenderness angle $alpha = arctan(b\/h) lt.double 1$, frequency parameter $p = sqrt(3g\/(4R))$ (in $"s"^(-1)$), dimensionless time $tau = p t$, normalized rotation $phi(tau) = theta(t)\/alpha$, and normalized ground acceleration $u(tau) = -a_g (t)\/(g alpha)$ (@fig:rocking-bounds(a), inset). On each connected component of ${phi != 0}$,
#eq($ phi''(tau) - phi(tau) = -op("sgn")(phi(tau)) + u(tau), \
      phi'(tau_k^+) = r phi'(tau_k^-), $, <eq:housner>)
with restitution $r in (0, 1)$ (ideal rectangular block: $r = 1 - frac(3, 2) sin^2 alpha$). On a dimensionless horizon $[0, T]$ (physical duration $T_"phys" = T\/p$), the dimensionless $L^2$ input energy maps directly to physical Arias intensity $I_A = frac(pi, 2g) integral_0^(T\/p) a_g (t)^2 dif t$:
#eq($ cal(E)[u] := integral_0^T u(tau)^2 dif tau = (2 p) / (pi g alpha^2) I_A. $, <eq:arias>)

*Admissibility, contact launch rule, and stopping convention.* On a finite horizon $[0, T]$ with $u in L^2 (0, T)$, an admissible hybrid trajectory $phi$ is continuous with initial rest state $(phi(0), phi'(0)) = (0, 0)$. On each connected component $(a, b)$ of ${phi != 0}$, $phi in W^(2,2)(a, b)$ solves @eq:housner with one-sided velocity traces $phi'(a^+), phi'(b^-)$. At any shared endpoint $tau_k$ of two consecutive excursions, the signed velocity reset $phi'(tau_k^+) = r phi'(tau_k^-)$ holds. *No-impulse contact rule:* any excursion launched from contact without an incoming excursion at that instant starts at zero velocity ($phi'(a^+) = 0$); a zero-speed shared endpoint may separate excursions of either sign.

We stop every crossing history at its first time $T$ where $|phi(T)| = 1$. Orienting each excursion by its sign $sigma in {plus.minus 1}$ and writing $q = sigma phi$, $v = sigma u$ gives $q'' = q - 1 + v$ with $0 < q < 1$ on the interior prior to crossing and unchanged $L^2$ energy. Define the outward separatrix coordinate $w(tau) := 1 - q(tau) - q'(tau)$, which satisfies $w' = w - v$. At first crossing ($q(T) = 1$), outward velocity is nonnegative, so $w(T) <= 0$. Conversely, for a separatrix endpoint strictly below the barrier ($q < 1$), $w <= 0$ implies $q' >= 1 - q > 0$ (a valid outward terminal state); at $w = 0$, appending $eta e^(-t)$ ($eta > 0$) to the unforced continuation yields a finite-time crossing at additional energy at most $eta^2\/2$. Throughout, $x = q'(a^+) >= 0$ and $y = -q'(b^-) >= 0$ denote unsigned launch and pre-impact speeds, and $F(x) := 2(1 - x)_+^2$. For finite projected chains realized below, early termination upon crossing $|phi| = 1$ is explicitly permitted (its energy up to crossing is bounded by the full chain cost).

Classical rocking overturning criteria fix a parametric excitation family and evaluate amplitude--frequency thresholds over zero or one impact: Housner @housner1963 treated single rectangular and half-sine pulses, Makris & Roussos @makris2000, Zhang & Makris @zhang2001, and Voyagaki et al. @voyagaki2013 characterized overturning under near-source cycloidal and single-lobe pulses (distinguishing 0-impact and 1-impact modes), and Dimitrakopoulos & DeJong @dimitrakopoulos2012 and Dimitrakopoulos & Fung @dimitrakopoulos2016 established similarity laws and closed-form safety walls for pulse families. For multi-cycle excitations, Hogan @hogan1989 analyzed periodic harmonic orbits, while Lenci & Rega @lenci2005 @lenci2006 optimized fixed-period excitation shapes using Melnikov/heteroclinic criteria; DeJong @dejong2012, Nabeshima et al. @nabeshima2016, and Casapulla & Maione @casapulla2017 studied multi-impact amplification under bounded-PGA square waves or discrete impulses. More recently, Charalampakis et al. @charalampakis2022 derived exact analytical energy-based overturning conditions for prescribed motions, and fragility studies @lachanas2022 @lachanas2023 @chu2025 @nodargi2026 benchmarked empirical intensity measures across recorded earthquakes. Methodologically, our formulation extends Drenick's $L^2$-norm critical-excitation framework @drenick1970 to a hybrid impact system and uses Willems-type storage functions @willems1972 to certify global lower floors. Unlike pulse-family, harmonic, or bounded-PGA analyses, the variational problem @eq:housner and @eq:arias optimizes globally over *all* $u in L^2 (0, T)$, free duration $T > 0$, and arbitrarily many (even countably many) impacts, minimizing Arias intensity $I_A$ directly to first crossing $|phi| = 1$.

*Engineering interpretation.* Within the linearized model, every overturning record satisfies the necessary condition $I_A >= I_A^* >= I_(A,"cert")$; thus only the certified lower floor $I_(A,"cert")$ (and the exact infimum $I_A^*$) provides a necessary threshold and a strict immunity guarantee, ensuring that no ground motion with $I_A < I_(A,"cert")$ can overturn the block regardless of frequency content, phasing, or duration. By contrast, a feasible witness upper bound $I_(A,"feas")$ proves only $I_A^* <= I_(A,"feas")$: it exhibits a concrete finite-time overturning excitation at or below $I_(A,"feas")$—demonstrating that vulnerability exists for _some_ excitation at that level—but it is never a necessary threshold or a record-by-record screen (an individual record may overturn below a given witness value, and exceeding $I_(A,"feas")$ does not determine whether that specific record overturns). Because approaching the unconstrained infimum requires sustained phase-locked multi-cycle forcing, @tab:certs and @tab:structs also report constructive capped feasible witnesses ($N <= 1, 5, 10$) to illustrate energy reductions attainable within a small number of impacts, rather than as screening thresholds for individual records.

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig1_rocking_phase_and_bounds.svg", width: 100%),
    caption: [(a)~Exact global restitution phase transition at $r_c = 1\/2$ ($cal(E)^* equiv 2$ for $r <= 1\/2$) and outward-rounded certified brackets $[L_"quad" (r), U_"feas" (r)]$ ($88.94\%$--$97.75\%$ tight at the seven tested values $r in {0.60, 0.70, 0.75, 0.80, 0.85, 0.90, 0.95}$, joined by piecewise-linear interpolants) vs. Lean linear storage $L_"lin"$ and numerically tuned seeded sub-uplift DeJong bang-bang square waves ($1.34 times$--$1.56 times$ higher at the five tested values $r in {0.60, 0.70, 0.80, 0.90, 0.95}$). Inset: Housner rocking geometry. (b)~Weak-loss ratio $cal(E)\/(1 - r)$ converging to $C_"lim" approx 5.50302$ alongside numerical shooting for the nonlinear Housner equations on sampled vanishing-$A$ chains ($N = 18$--$372$ impacts).],
  ) <fig:rocking-bounds>
]

= Exact Excursion Costs and Positivity

#theorem(title: [Zero-Impact Floor and Exact Amplitude-Capped Frontier])[
  Every positive excursion from $(0, x)$ ($x <= 1$) reaching $w(T) <= 0$ at finite time $T > 0$ obeys $integral_0^T e^(-tau) u(tau) dif tau = 1 - x - e^(-T) w(T)$ and
  $ integral_0^T u(tau)^2 dif tau >= (2(1 - x)^2) / (1 - e^(-2T)) > F(x) := 2(1 - x)_+^2 quad (x < 1). $
  From rest, the half-line extremal $u_0 (tau) = 2 e^(-tau)$ generates $phi_0 (tau) = 1 - (1 + tau) e^(-tau) arrow.t 1$ with energy $2$, while $(2(1 - x) + eta) e^(-tau)$ ($eta > 0$) crosses $|phi| = 1$ in finite time with energy at most $F(x) + 2(1 - x)eta + eta^2\/2$; hence the free-duration 0-impact infimum from $(0, x)$ equals $F(x)$ ($2$ from rest), approached arbitrarily closely by finite-time crossings and realized in the asymptotic separatrix problem on $[0, infinity)$ (since $phi_0 (tau) < 1$ at every finite time). Under an amplitude cap $|u| <= M$, the free-duration 0-impact infimum from rest equals $cal(E)_0 (M) = M^2 (frac(1, 2) + ln frac(M, 2(M - 1)))$ for $M in (1, 2)$ ($+infinity$ for $M <= 1$, and $2$ for $M >= 2$).
]

#theorem(title: [Single-Swing Hilbert Projection and Strict Interior Positivity])[
  Every completed positive excursion on $[-L, L]$ ($L > 0$) from $(0, x)$ to $(0, -y)$ satisfies
  $ integral_(-L)^L u(t)^2 dif t &>= C(x, y; L) \
    &:= A(L)(x + y - 2 tanh L)^2 + B(L)(x - y)^2, $
  where $A(L) = frac(cosh^2 L, sinh L cosh L + L)$ and $B(L) = frac(sinh^2 L, sinh L cosh L - L)$ satisfy $0 < A(L) <= B(L)$ and $B(L) >= 1$. Moreover, for all $x, y >= 0$ and $L > 0$, the unique $L^2$-minimizing control $u^* in op("span"){cosh t, sinh t}$ attains $C(x, y; L)$ and generates a trajectory strictly positive on $(-L, L)$.
]

#proof(title: [Proof (Theorems 1--2)])[
  For Theorem~1, integrating $frac(dif, dif tau)[-e^(-tau) w(tau)] = e^(-tau) u(tau)$ yields the eigenmode identity, and Cauchy--Schwarz against $e^(-tau)$ gives the strict finite-time inequality. Under $|u| <= M <= 1$ from rest, the finite-horizon weighted moment obeys $integral_0^T e^(-tau) u(tau) dif tau <= M(1 - e^(-T)) < 1$, preventing $w(T) <= 0$ and giving $cal(E)_0 (M) = +infinity$. Under $|u| <= M in (1, 2)$, set $s = ln frac(M, 2(M - 1)) > 0$ and $lambda = M e^s = M^2\/[2(M - 1)] > M$: integrating the nonpositive pointwise Lagrange lower bound for $u^2 - 2 lambda e^(-tau) u$ over $[0, T] subset [0, infinity)$ yields the lower bound $cal(E)_0 (M)$. For exactness of the capped frontier, take $u_lambda (t) = min(M, lambda e^(-t))$ on $[0, infinity)$; its weighted moment is $integral_0^infinity e^(-t) u_lambda (t) dif t = 1$ and its $L^2$ energy equals $cal(E)_0 (M)$. The critical solution satisfies $q'(0) = q'(infinity) = 0$ and $(-D^2 + 1) q' = -(u_lambda)' >= 0$ weakly (nontrivial on $(s, infinity)$). Since the Dirichlet Green function $G(t, s) = frac(1, 2)(e^(-|t - s|) - e^(-(t + s)))$ for $-D^2 + 1$ on $(0, infinity)$ is strictly positive, $q' > 0$ on $(0, infinity)$ and $q arrow.t 1$. Increasing $lambda$ to $lambda + delta$ ($delta > 0$) preserves $|u_(lambda + delta)| <= M$ and adds a nonnegative nontrivial increment $Delta u >= 0$, whose response $integral_0^t sinh(t - s) Delta u(s) dif s$ grows without bound; thus the perturbed trajectory crosses $q = 1$ in finite time with energy converging to $cal(E)_0 (M)$ as $delta arrow.b 0$. Finally, for $M >= 2$ (closing the endpoint $M = 2$, where $(2 + eta) e^(-t)$ would exceed the cap), the clipped recovery $u_eta (t) = min{2, (2 + eta) e^(-t)}$ ($eta > 0$) obeys $|u_eta| <= 2 <= M$ and $u_eta (t) - u_0 (t) > 0$ on $(0, infinity)$, so its response crosses $q = 1$ in finite time with energy at most $integral_0^infinity (2 + eta)^2 e^(-2t) dif t = 2 + 2 eta + eta^2\/2 -> 2$ as $eta arrow.b 0$.

  For Theorem~2, testing @eq:housner against the $L^2$-orthogonal modes $cosh t, sinh t$ yields $integral_(-L)^L u cosh t dif t = 2 sinh L - (x + y) cosh L$ and $integral_(-L)^L u sinh t dif t = (x - y) sinh L$. Decomposing any admissible $u = u^* + h$ with $h perp op("span"){cosh t, sinh t}$ gives $norm(u)_(L^2)^2 = C(x, y; L) + norm(h)_(L^2)^2$, establishing both the lower bound and $L^2$-uniqueness of $u^*$. The projected trajectory solves $(D^2 - 1)^2 phi = 1$ and splits as $phi = phi_0 + x psi_- + y psi_+$, where $phi_0$ (clamped ends $phi_0 (plus.minus L) = phi_0 '(plus.minus L) = 0$) has $phi_0 '(t) prop sinh t (t coth t - L coth L) < 0$ on $(0, L)$ hence $phi_0 > 0$, while each basis mode $psi_(plus.minus) in op("span"){e^(plus.minus t), t e^(plus.minus t)}$ satisfies $e^t psi_(plus.minus) (t) = a + b t + (c + d t) e^(2t)$. Differentiating twice gives $(e^t psi_(plus.minus))''(t) = 4(c + d + d t) e^(2t)$, which has at most one real root; by Rolle's theorem, $e^t psi_(plus.minus)$ (and hence $psi_(plus.minus)$) has at most three real roots counted with multiplicity. Since $psi_-$ has a simple root at $-L$ ($psi_- '(-L) = 1 > 0$) and a double root at $L$, and symmetrically $psi_+$ has a double root at $-L$ and a simple root at $L$ ($psi_+ '(L) = -1 < 0$), all three roots are consumed at the endpoints; therefore $psi_(plus.minus) > 0$ and $phi > 0$ on $(-L, L)$.
]

@fig:rocking-waveforms(a) contrasts the exact 0-impact amplitude-capped frontier against Housner's optimal rectangular pulse ($2.455$, $+22.8\%$) and physical half-sine pulse ($2.529$, $+26.5\%$).

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig2_optimal_rocking_waveforms.svg", width: 100%),
    caption: [(a)~Exact 0-impact amplitude-capped PGA--Arias frontier $cal(E)_0 (M)$ vs. classical rectangular and physical half-sine pulses; inset shows the asymptotic separatrix extremal $u_0 (tau) = 2e^(-tau)$ and heteroclinic orbit $phi_0 (tau) arrow.t 1$. (b)~Archived 16-impact witness trajectory at $r = 0.80$ with $L^2$ energy at most its certified outward-rounded upper bound $U_"feas" = 1.14196$ ($-42.9\%$ below $2$); dotted lines mark velocity resets $phi'(tau_k^+) = r phi'(tau_k^-)$.],
  ) <fig:rocking-waveforms>
]

= Bellman Selection, Countable Excursions, and $r_c = 1\/2$

Define finite-chain value iterates $J_0 = F$, $J_(n+1) (x) = min{F(x), inf_(y >= 0, L > 0)[C(x, y; L) + J_n (r y)]}$, and $J(x) = inf_(n >= 0) J_n (x)$. The unguarded Bellman equation admits the spurious fixed point $V equiv 0$ (on $x in [0, 1)$, free symmetric swings or vanishing swings give $inf_(y, L) C(x, y; L) = 0$, while $F(x) = 0$ on $x >= 1$), so initializing at $J_0 = F$ is essential. We now prove that $J(0)$ equals the exact infimum over *all* admissible histories—including those with countably many excursions and finite-time Zeno accumulation.

#proposition(title: [Backward-Chain Reduction for Countably Many Excursions])[
  Let $cal(E)^*_"countable" (r)$ and $cal(E)^*_"finite" (r)$ denote the free-duration crossing infima over admissible histories with countably many and finitely many excursions, respectively. For every $r in (0, 1)$,
  #eq($ cal(E)^*_"countable" (r) = cal(E)^*_"finite" (r) = J(0). $, <eq:countable>)
]

#proof[
  *Local speed-sum estimate.* On any completed oriented excursion $(a, b)$ with $q(a) = q(b) = 0$, $x = q'(a^+) >= 0$, $y = -q'(b^-) >= 0$, and $0 < q < 1$ on $(a, b)$, absolute continuity gives
  #eq($ x + y = -integral_a^b q''(t) dif t <= (b - a) + sqrt(b - a) norm(u)_(L^2(a, b)). $, <eq:local-speed>)
  In particular, *both* endpoint speeds vanish along any sequence of distinct completed excursions whose durations tend to zero—requiring neither a forward recurrence nor a prior speed bound.

  *Lower bound ($J(0) <= cal(E)^*_"countable" (r)$).* Stop an admissible crossing history at its first time $T$ where $|phi(T)| = 1$. The terminal excursion has initial outward speed $x_"end" >= 0$ and terminal state $w(T) <= 0$ (since outward velocity is nonnegative at first crossing), costing at least $F(x_"end")$ (Theorem~1 for $x_"end" < 1$, and trivially $F = 0$ for $x_"end" >= 1$). Starting at this terminal excursion, trace backward to its unique predecessor whenever a completed excursion ends exactly where the current one starts; across each link $x_"next" = r y$, and each completed excursion costs at least $C(x, y; L)$ by Theorem~2.
  - _Finite backward search:_ the earliest excursion starts at speed $0$ (by initial rest or the no-impulse launch rule at contact), so the extracted finite chain costs at least $J(0)$ and at most $cal(E)[u]$.
  - _Infinite backward search:_ retain the last $m$ completed excursions and the terminal leg, with earliest launch speed $x_m >= 0$. Because these completed excursions are pairwise disjoint inside $[0, T]$, their durations vanish as $m -> infinity$, so @eq:local-speed forces $x_m -> 0$. When $x_m > 0$, prepend one projected seed swing with pre-impact speed and half-duration both equal to $z_m = x_m \/ r$ (whose reset yields $r z_m = x_m$); when $x_m = 0$, omit the seed. As $z arrow.b 0$, $A(z) = frac(1, 2z) + O(z)$, $B(z) = frac(3, 2z) + O(z)$, and $C(0, z; z) = 2z + O(z^3) -> 0$. The resulting finite algebraic chain obeys $J(0) <= C(0, z_m; z_m) + cal(E)[u]$ (seed term zero when omitted); letting $m -> infinity$ yields $J(0) <= cal(E)[u]$.

  Only the energy of the retained excursions and terminal leg is charged; earlier rest intervals, accumulation points, and restarts may have any admissible arrangement.

  *Upper bound ($cal(E)^*_"countable" (r) <= cal(E)^*_"finite" (r) <= J(0)$).* Realize any finite algebraic chain with Theorem~2's strictly positive projected swings, alternating signs across shared endpoints. If any projected swing reaches $|phi| = 1$ early, stop there (its energy up to crossing is bounded by the full chain cost). Otherwise append the terminal leg: for $0 <= x <= 1$, the critical exponential $2(1 - x) e^(-t)$ generates $q_x (t) = 1 - (1 + (1 - x)t) e^(-t) > 0$, and adding $eta e^(-t)$ ($eta > 0$) adds the positive unbounded response $eta integral_0^t sinh(t - s) e^(-s) dif s$, forcing a finite-time crossing at energy at most $F(x) + 2(1 - x)eta + eta^2\/2$; for $x > 1$, the unforced solution crosses in finite time. Taking the infimum over finite chains and sending $eta arrow.b 0$ yields @eq:countable.
]

Notice that Proposition~1 distinguishes finite excursions from nonzero-speed resets and establishes equality of infima with an energy recovery construction (making no assertion of trajectory-norm density).

#remark(title: [Forward Zeno Accumulation and Restart from Rest])[
  Finite energy—even zero tail energy—permits forward Zeno accumulation. Starting from contact at outward speed $x_0 in (0, 1)$ (producible by one finite-energy seed from rest), the unforced swing $q(t) = 1 - cosh t + x_0 sinh t$ returns in time $2 op("atanh") x_0$ with inward speed $x_0$; repeating after resets $x_k = r^k x_0$ accumulates in finite time: $sum_(k >= 0) 2 op("atanh")(r^k x_0) <= frac(2 x_0, 1 - x_0^2) sum_(k >= 0) r^k < infinity$. For general shrinking completed excursions, @eq:local-speed and $sup_((a,b)) |q'| <= x + (b - a) + sqrt(b - a) norm(u)_(L^2(a, b))$ force convergence to $(0, 0)$ throughout the shrinking swings, placing the block at rest at the accumulation instant by continuity and the no-impulse rule; any subsequent uplift pays its own input energy, while Proposition~1 yields $cal(E)^*_"countable" (r) = J(0)$ unconditionally without banning Zeno tails or restricting restarts.
]

#theorem(title: [Global Phase Transition at $r_c = 1\/2$])[
  For all $r in (0, 1\/2]$, $cal(E)^*_"countable" (r) = cal(E)^*_"finite" (r) = J(0) = 2$. Conversely, for every $r in (1\/2, 1)$, the 1-impact competitor $(y, L) = (epsilon, epsilon)$ with $epsilon = (2r - 1)\/7$ strictly beats $2$.
]

#proof[
  Set $T = 2L > 0$, $d(T) := 1 - (1 - e^(-T))\/T$, and $n(T) := (2T^2 - 2T + 1 - e^(-2T))\/(4T^2) in (0, 1\/2)$. Direct hyperbolic algebra gives $A(L) + B(L) - 2 > 0$, and completing the square in $x$ yields $C(x, y; L) + 2(1 + y)^2 - 2(1 - x)^2 >= (y + d(T))^2\/n(T)$. Adding $2(1 - y\/2)^2 - 2(1 + y)^2$ and multiplying by $2n(2 - 3n) > 0$ completes the square in $y$:
  $ 2n(2 - 3n) ((y + d)^2 / n + 2(1 - y / 2)^2 - 2(1 + y)^2) \
    = ((2 - 3n)y + 2(d - 3n))^2 + 12 n H_(1\/2)(T), $
  where $H_(1\/2)(T) := 2d - d^2\/2 - 3n$ obeys $4T^2 H_(1\/2)(T) = 2T - 5 + (4T + 4)e^(-T) + e^(-2T)$, which vanishes at $T = 0$ and has derivative $4e^(-T)(sinh T - T) > 0$. This proves $C(x, y; L) + 2(1 - y\/2)^2 >= 2(1 - x)^2$ for all $x, y in RR, L > 0$. Now fix $r in (0, 1\/2]$ and prove by induction that $J_n (x) >= F(x)$ for every launch speed $x >= 0$ and all $n >= 0$. The base case $J_0 = F$ is immediate. For the inductive step, if $x >= 1$ then $F(x) = 0 <= J_(n+1) (x)$ holds trivially since $C, J_n >= 0$. If $x in [0, 1]$ and $y >= 0$, then either $y <= 2$, in which case $r y <= y\/2 <= 1$ so $F(r y) >= 2(1 - y\/2)^2$ and $C + J_n (r y) >= C + F(r y) >= F(x)$; or $y > 2$, in which case $B(L) >= 1$ gives $C >= (y - x)^2 > (2 - x)^2 = F(x) + (2 - x^2) > F(x)$. Taking the infimum over $y >= 0, L > 0$ gives $J_(n+1) (x) >= F(x)$ for every $x >= 0$; specializing to $x = 0$ yields $J(0) = inf_(n >= 0) J_n (0) >= F(0) = 2$, and Proposition~1 extends the floor to $cal(E)^*_"countable" (r) = 2$. Conversely, for $r in (1\/2, 1)$ and $(x, y, L) = (0, epsilon, epsilon)$ with $epsilon = (2r - 1)\/7 in (0, 1\/7)$, the elementary inequalities $sinh epsilon > epsilon$, $cosh epsilon < 2$, and $2 sinh epsilon <= epsilon(cosh epsilon + 1)$ give $0 < 2 sinh epsilon - epsilon cosh epsilon <= epsilon$ and $sinh epsilon cosh epsilon + epsilon > 2 epsilon$, bounding the first term of $C(0, epsilon; epsilon)$ by $epsilon\/2$; similarly, $sinh epsilon <= epsilon + epsilon^2$ (hence $sinh^2 epsilon <= epsilon^2(1 + 3 epsilon)$) and $sinh epsilon cosh epsilon - epsilon = frac(1, 2)(sinh 2 epsilon - 2 epsilon) > frac(2, 3) epsilon^3$ bound the second term strictly below $frac(3, 2) epsilon + frac(9, 2) epsilon^2$. Combining with $F(r epsilon) = 2(1 - r epsilon)^2$ and $2 r^2 < 2$ gives
  $ C(0, epsilon; epsilon) + F(r epsilon) < 2 - 2(2r - 1)epsilon + frac(13, 2) epsilon^2 = 2 - frac(15, 14)(2r - 1)epsilon < 2. $
]

= Small Swings and Exact Weak-Loss Limit

#theorem(title: [Small-Amplitude Optimal Pumping])[
  For all $r in (1\/2, 1)$ and $x, y in RR$, $k^*(r)(r y - x) <= C_"small" (x, y) := 4 sqrt(x^2 - x y + y^2) - 2(x + y)$ with $k^*(r) = frac(6(1 - r), 1 - r + r^2)$; for every $x > 0$, exact equality holds in the physical pumping direction ($x < r y$) at $y\/x = frac(r(2 - r), 2r - 1)$. The optimal local peak acceleration $u_"peak" (r) = frac(3(1 - r), 1 - r + r^2)$ is strictly sub-uplift ($< 1$) iff $r > sqrt(3) - 1 approx 0.73205$ (whereas constant-amplitude bang-bang amplifies sub-uplift for every $r in (0, 1)$ whenever $U in (frac(1 - r^2, 1 + r^2), 1)$).
]

Rescaling $(x, y, L) mapsto (lambda x, lambda y, lambda ell)$ as $lambda arrow.b 0^+$ in Theorem~2 gives $C(lambda x, lambda y; lambda ell)\/lambda = 2(x^2 - x y + y^2)\/ell - 2(x + y) + 2 ell + O(lambda^2)$, whose unique minimum over $ell > 0$ for $(x, y) != (0, 0)$ occurs at $ell^* = sqrt(x^2 - x y + y^2) > 0$ and yields $C_"small" (x, y)$ (while at $x = y = 0$ the leading cost $2 ell$ has infimum $0 = C_"small" (0, 0)$ as $ell arrow.b 0$). Simultaneously, $u^*(lambda s) = 1 - (x + y)\/(2 ell) + 3(x - y) s\/(2 ell^2) + O(lambda^2)$ on $s in [-ell, ell]$ reaches endpoint values $1 - (2x - y)\/ell$ and $1 + (x - 2y)\/ell$; at $y\/x = r(2 - r)\/(2r - 1)$ and $ell^* = (1 - r + r^2)x\/(2r - 1)$, these approach $+u_"peak" (r)$ and $-r u_"peak" (r)$, yielding $u_"peak" (r)$.

#theorem(title: [Exact Weak-Loss Limit and Non-Asymptotic Upper Bound])[
  With $f_*(x) := 4 x B(op("atanh") x)$ and $delta = 1 - r$, every $r in (1\/2, 1)$ satisfies $cal(E)^*(r)\/(1 - r) <= C_"lim"\/r + 16(1 - r)\/r$, and
  #eq($ lim_(r arrow.t 1) (cal(E)^*(r)) / (1 - r) = C_"lim" &:= 4 integral_0^infinity (tanh^3 L) / (sinh L cosh L - L) dif L \
       &= 5.503022588721dots $, <eq:clim>)
  In the $alpha arrow.b 0$ slender limit of the linearized model @eq:housner with ideal rectangular restitution $1 - r = frac(3, 2) sin^2 alpha$, $I_A^* tilde.op frac(3 pi C_"lim", 4) frac(g alpha^4, p) approx 12.96619 g alpha^4 \/ p$.
]

#proof[
  Setting $x = tanh L$ transforms $integral_0^1 f_*(x) dif x$ into @eq:clim ($f_*(0^+) = 6$, $f_*(1^-) = 4$). Crucially, $f_*$ is strictly decreasing on $(0, 1)$, since its $L$-derivative has numerator $frac(1, 2) sinh^2 L [3 sinh(2L) - 2L(cosh(2L) + 2)] < 0$. *Upper bound:* seed $x_0 = delta^2$ from rest using $y = delta^2\/r$ and $L = op("atanh")(y\/2)$ (which zeros the term multiplied by $A(L)$ and costs $frac(y, 2) f_*(y\/2) < 3 y = 3 delta^2\/r$; Lean uses the elementary seed $L = y = delta^2\/r$ costing $< 7 delta^2\/r$). Iterate the vanishing-$A$ geometric chain $x_(k+1) = z_(k+1) := (2 - r)x_k = (1 + delta)x_k$, $y_k = z_(k+1)\/r$, $L_k = op("atanh")(x_k\/r)$ until the first index $N$ with $x_N in (r\/(2 - r), r]$ (so $x_k\/r < 1$ on every step $0 <= k < N$, $x_N > 1 - 2 delta$, and $N tilde.op 2 ln(1\/delta)\/delta$ as $delta arrow.b 0$). Each step zeros the term multiplied by $A(L_k)$ identically and, since $s <= x_(k+1) < x_k\/r$ on $[x_k, x_(k+1)]$ and $f_*$ strictly decreases, obeys the one-sided monotone-integral inequality $C(x_k, y_k; L_k) = frac(delta, r) f_*(x_k\/r)(x_(k+1) - x_k) <= frac(delta, r) integral_(x_k)^(x_(k+1)) f_*(s) dif s$. Telescoping and adding the seed ($< 7 delta^2\/r$) plus terminal cost $F(x_N) <= 8 delta^2\/r$ yields $cal(E)^*(r)\/delta <= C_"lim"\/r + 16 delta\/r$.

  *Matching lower bound:* restrict to chains of cost $< 12 delta$ ($C_"lim" <= 12$), and fix any compact $[a, b] subset (0, 1)$. Put $h := 6 sqrt(delta)$ and take $delta$ small enough that $h < min(a, 1 - b)$ (so $a - 4 sqrt(delta) > 0$ and $b + h < 1$). Using $A >= 1\/2$ and $B >= 1$ gives $|y - x| < 4 sqrt(delta)$ and $tanh L < x + h$ on every swing, while $F(x_N) < 12 delta$ forces $x_N > b$. Define the clamped antiderivative $G(t) := integral_a^(op("clamp")_[a,b](t)) f_*(s + h) dif s$ and set $z := r y$. On any step with $G(z) > G(x)$, we have $x < b$ and $z > a$, so $z - x <= y - x < 4 sqrt(delta)$ forces $x > a - 4 sqrt(delta)$. Since $tanh L < x + h < 1$ and both $B$ and $f_*$ decrease,
  $ 4 x B(L) >= (x) / (x + h) f_*(x + h), quad G(z) - G(x) <= (z - x) f_*(x + h). $
  Because $x mapsto x\/(x + h)$ is increasing on $(0, infinity)$ and $x > a - 4 sqrt(delta) > 0$, AM--GM ($C >= B(L)(y - x)^2 >= frac(4 delta, r^2) x(z - x) B(L) >= 4 delta x(z - x) B(L)$) yields $c_delta [G(z) - G(x)] <= C(x, y; L)\/delta$ with $c_delta := (a - 4 sqrt(delta))\/(a + 2 sqrt(delta)) -> 1$; steps with $G(z) <= G(x)$ follow immediately from $C >= 0$. Telescoping gives $liminf_(r arrow.t 1) cal(E)^*(r)\/delta >= integral_a^b f_*(u) dif u$; letting $a arrow.b 0, b arrow.t 1$ closes @eq:clim. (In 60-digit `mpmath` quadrature in $L$ and $x$ coordinates, the two quadratures agree after rounding to 15 decimal places at $C_"lim" approx 5.503022588721188$, bracketed rigorously by the monotone $N = 2000$ Riemann enclosure $[5.50252189, 5.50352190]$.)
]

= Certified Storage Bounds and Engineering Estimates

#theorem(title: [Sharp Linear and Certified Quadratic Storage])[
  On physical speeds $x, y >= 0$, the sharp linear storage slope $k(r y - x) <= C(x, y; L)$ is $k_"phys" (r) = frac(4(sqrt(2) - 1), r)$ for $r <= sqrt(2) - 1$ and $k_infinity (r) = frac(8(1 - r), 1 + r^2)$ for $r >= sqrt(2) - 1$, certifying $cal(E)^*(r) >= L_"lin" (r) := 2 - frac((4 - k_"phys" (r))_+^2, 8)$ with limiting tightness $4\/C_"lim" approx 72.6873\%$ ($4 < C_"lim"$ proved in Lean~4). Moreover, any concave quadratic potential $W(x) = a x - b x^2$ ($b < 2$) satisfying $W(r y) - W(x) <= C(x, y; L)$ on $x in [0, 1]$, $0 <= y <= 1\/r$, $L > 0$ certifies $cal(E)^*(r) >= L_"quad" (a, b) := 2 - frac((4 - a)^2, 4(2 - b))$.
]

#proof[
  *Sharpness of $k_"phys" (r)$:* as $L -> infinity$, $A, B, tanh L -> 1$ and $C_infinity (x, y) := lim_(L -> infinity) C(x, y; L) = 2(x - 1)^2 + 2(y - 1)^2$. Completing squares in $C_infinity (x, y) - k(r y - x)$ gives $2(x - 1 + k\/4)^2 + 2(y - 1 - k r\/4)^2 + k(1 - r) - frac(k^2, 8)(1 + r^2)$. For $r >= sqrt(2) - 1$, $x^* = 1 - k_infinity (r)\/4 >= 0$ and $y^* > 1 > 0$, forcing $k <= k_infinity (r)$; for $0 < r <= sqrt(2) - 1$, setting $x = 0$ gives $2 y^2 - (4 + k r)y + 4 >= 0$ iff $k <= 4(sqrt(2) - 1)\/r$. Matching global sufficiency is proved in Lean~4 (`linear_storage_physical_all`, `linear_certificate_global_floor`).

  *Quadratic overshoot truncation:* if a finite chain first reaches post-impact speed $r y >= 1$ from $x in [0, 1]$, truncate the chain there (discarding later nonnegative-cost legs) and replace that final $y$ by $1\/r >= 1$. Whenever $x <= 1$ and $y >= 1$, $A(L) <= B(L)$ gives
  $ partial_y C(x, y; L) &= 2A(L)(x + y - 2 tanh L) + 2B(L)(y - x) \
    &>= 4A(L)(y - tanh L) > 0, $
  so this replacement cannot raise the cost (Lean: `C_swing_mono_ge_one`) and lands at terminal speed $1 in [0, 1]$ with $F(1) = 0$. Now every retained speed lies in $[0, 1]$, where telescoping $W(r y) - W(x) <= C$ and completing the square in $W(x) + F(x) >= L_"quad" (a, b)$ yield the floor (`quad_cert_chain_lower_bound`).
]

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    {
      set text(size: 7.7pt)
      table(
        columns: 10,
        align: (right, right, right, right, right, right, right, right, right, left),
        fill: (_, y) => if y == 0 { tint } else { none },
        stroke: (x, y) => if y == 0 { (top: 1.1pt + navy, bottom: 0.6pt + navy) } else if y == 10 { (bottom: 1.1pt + navy) } else { none },
        inset: (x: 2.6pt, y: 2.4pt),
        [*$r$*], [*$L_"lin"$*], [*$L_"cert"$*], [*$U_"feas"$*], [*$U_(N=1)$*], [*$U_(N=5)$*], [*$U_(N=10)$*], [*$L\/U$*], [*Boxes*], [*Exact Witness $(a, b) in QQ^2$ ($N_w$)*],
        [0.30], [2.00000], [*2.00000*], [2.00000], [2.00000], [2.00000], [2.00000], [*100.00%*], [---], [Lean Thm. 3, exact $cal(E)^* = 2$ (0)],
        [0.40], [2.00000], [*2.00000*], [2.00000], [2.00000], [2.00000], [2.00000], [*100.00%*], [---], [Lean Thm. 3, exact $cal(E)^* = 2$ (0)],
        [0.50], [1.92000], [*2.00000*], [2.00000], [2.00000], [2.00000], [2.00000], [*100.00%*], [---], [Lean Thm. 3, exact $cal(E)^* = 2$ (0)],
        [0.60], [1.66089], [*1.86472*], [1.90764], [1.94116], [1.90764], [1.90764], [*97.75%*], [42,696], [$(1263\/400, 3441\/5000)$ (4)],
        [0.70], [1.28642], [*1.52008*], [1.60813], [1.82601], [1.63335], [1.60847], [*94.52%*], [35,712], [$(22781\/10000, 911\/2000)$ (9)],
        [0.75], [1.07520], [*1.29439*], [1.39123], [1.76397], [1.46268], [1.39695], [*93.03%*], [11,194], [$(2307\/1250, 711\/2000)$ (12)],
        [0.80], [0.85663], [*1.04629*], [1.14196], [1.70268], [1.29034], [1.17279], [*91.62%*], [11,418], [$(7141\/5000, 1331\/5000)$ (16)],
        [0.85], [0.63599], [*0.78497*], [0.87242], [1.64333], [1.12650], [0.95345], [*89.97%*], [10,250], [$(1289\/1250, 373\/2000)$ (21)],
        [0.90], [0.41756], [*0.51896*], [0.58343], [1.58652], [0.97661], [0.75458], [*88.94%*], [8,004], [$(659\/1000, 579\/5000)$ (55)],
        [0.95], [0.20472], [*0.25499*], [0.28416], [1.53248], [0.84280], [0.58347], [*89.73%*], [1,684], [$(157\/500, 107\/2000)$ (137)],
      )
    },
    caption: [Outward-rounded dimensionless energy brackets (certification protocol below). Lower bounds $L_"lin"$, $L_"cert"$ and tightness ratios $L_"cert"\/U_"feas"$ are rounded *downward*. For $r <= 0.50$, $U = 2.00000$ records the exact analytic 0-impact infimum (Theorem~3, approached by finite-time crossings); for $r > 0.50$, $U_"feas"$ (count $N_w$) and $U_(N=1,5,10)$ are attained finite-time feasible witness upper bounds (not certified cap optima or necessary thresholds) rounded *upward*.],
  ) <tab:certs>
]

*Outward-rounded witness certification.* Every displayed bound in @tab:certs and @tab:structs is reproduced deterministically by `code/certify_outward_bounds.py` (SHA-256 `bbba873b...`) and archived in full machine-readable form in `code/certified_witnesses.json` (SHA-256 `aecf6f0a...`). Here "60-digit" and "80-digit" refer to evaluator working precision in `mpmath.iv`; @tab:certs and @tab:structs print outward-rounded summaries of those archived certificates. At $r <= 0.50$ in @tab:certs, $U = 2.00000$ records the exact analytic 0-impact infimum approached arbitrarily closely by finite-time perturbations $u_0 + eta e^(-tau)$ (and $I_(A,0)$ in @tab:structs is its physical counterpart), while all $r > 0.50$ upper bounds in @tab:certs and all $I_(A,N=5), I_(A,N=10), I_(A,"feas")$ entries in @tab:structs come from explicit finite-chain tokens. An $N$-impact cap denotes *at most* $N$ impacts, and the cap columns report constructive feasible witness upper bounds rather than global cap optima $J_N (0)$ or necessary thresholds (at $r = 0.70$, the 9-impact witness $1.60813$ already satisfies the 10-impact cap and improves $U_(N=10) = 1.60847$). For each upper bound, finite decimal tokens $(y_k, L_k)$ and exact rational $r$ are treated as exact numbers; post-impact speeds $x_0 = 0, x_(k+1) = r y_k$ are derived directly from those tokens so reset matching is exact. At 80-digit `mpmath.iv` working precision, the verifier encloses $S = sum_(k=0)^(N-1) C(x_k, y_k; L_k) + F(x_N)$ via directed-rounding interval exponentials and interval squares, certifying $sinh L_k cosh L_k - L_k > 0$ rigorously (with positive-term Taylor fallback) and rounding $sup[S]$ *upward*. Every archived dimensionless upper bound with $U_"pub" < 2$ (all $r > 0.50$ rows in @tab:certs, excluding the exact analytic $U = 2$ rows at $r <= 0.50$) additionally accommodates an explicit finite-time terminal perturbation $eta = 10^(-10)$, verifying the dimensionless inequality $sup[S] + 2(1 - x_N)_+ eta + eta^2\/2 <= U_"pub"$; likewise, for every physical witness upper bound $I_(A,"pub") in {I_(A,N=5), I_(A,N=10), I_(A,"feas")}$ in @tab:structs (m/s), multiplying the full dimensionless left-hand side by the interval-enclosed conversion factor $pi g alpha^2\/(2p)$ verifies $sup[frac(pi g alpha^2, 2p)([S] + 2(1 - x_N)_+ eta + eta^2\/2)] <= I_(A,"pub")$, certifying an attained concrete finite-time overturning waveform. For lower bounds, each rational $(a, b) in QQ^2$ is certified over $(0, L_"min"]$, bisected $[L_"min", L_"max"]$, and $[L_"max", infinity)$ at 60-digit `mpmath.iv` working precision (Theorem~6; Lean~4 Theorem~3 for $r <= 0.50$); $L_"lin"$ and $L_"cert"$ are rounded *downward*, and the tightness ratio $L_"cert"\/U_"feas"$ is rounded *downward* from the two published endpoints ($88.94\%$--$97.75\%$ across the seven tested values $r in {0.60, 0.70, 0.75, 0.80, 0.85, 0.90, 0.95}$). While Theorem~2 proves continuous strict interior positivity $q > 0$ on $(-L_k, L_k)$ for every linearized projected swing, independent RK4 integration (200 substeps/swing) cross-checks all @tab:certs witness tokens to boundary residual $<= 5.11 times 10^(-9)$, energy discrepancy $<= 3.77 times 10^(-11)$, and minimum sampled interior oriented displacement $min_j q(t_j) >= 8.61 times 10^(-11) > 0$ across interior RK4 nodes. For the square-wave benchmark (@fig:rocking-bounds(a)), because sub-uplift bang-bang $|u| equiv U < 1$ cannot initiate rocking from static rest, `code/verify_rocking.py` initializes at $x_0 = 10^(-4)$ with a nominal initiation charge $2 x_0 = 2 times 10^(-4)$ (conservatively below the realizable one-swing projected seed cost $C(0, x_0\/r; x_0\/r) = 2 x_0\/r + O((x_0\/r)^3)$, differing by $< 1.4 times 10^(-4)$ across $r in [0.60, 0.95]$). In the oriented coordinate $q = sigma phi$, the control $v = sigma u$ switches from $+U$ (ascent) to $-U$ (descent) at each excursion peak and resets to $+U$ for the next excursion (so, since $sigma$ flips across each nonzero-speed impact, the ground-fixed input $u = sigma v$ reverses sign only at excursion peaks and preserves its sign across nonzero-speed impacts). A numerical 800-point grid search over $U in ((1 - r^2)\/(1 + r^2), 1)$ stops upon reaching the strict separatrix-crossing condition $x > 1 - U$, adding $U^2 ln(U\/(U - (1 - x)))$ for $1 - U < x < 1$ (or $0$ once $x >= 1$; slightly extending the terminal $+U$ pulse gives a finite-time crossing at arbitrarily small extra energy). Across the five tested values $r in {0.60, 0.70, 0.80, 0.90, 0.95}$, these numerically tuned seeded square waves require $1.34 times$--$1.56 times$ more Arias energy than $U_"feas" (r)$.

#figure(
  placement: auto,
  image("figures/fig3_real_structures_arias.svg", width: 98%),
  caption: [Slender-model overturning Arias intensity brackets across six illustrative rigid rectangular surrogates ($I_(A,"lin") <= I_A^* <= I_(A,"feas")$): exact 0-impact floor $I_(A,0)$, Lean-certified linear lower bound $I_(A,"lin")$, and outward-rounded feasible upper bound $I_(A,"feas")$ (guaranteed model reduction quotient $I_(A,0)\/I_(A,"feas") >= 7.24 times$ for the illustrative Parthenon-proportioned rectangular surrogate). Daggers ($dagger$) mark slender-model extrapolations outside the small-angle regime.],
) <fig:real-structs>

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    {
      set text(size: 7.5pt)
      table(
        columns: 10,
        align: (left, right, right, right, right, right, right, right, right, right),
        fill: (_, y) => if y == 0 { tint } else { none },
        stroke: (x, y) => if y == 0 { (top: 1.1pt + navy, bottom: 0.6pt + navy) } else if y == 6 { (bottom: 1.1pt + navy) } else { none },
        inset: (x: 2.3pt, y: 2.3pt),
        [*Surrogate ($b times h$, m)*], [*$alpha$* \ (rad)], [*$p$* \ ($"s"^(-1)$)], [*$r$*], [*$I_(A,0)$* \ (0-imp)], [*$I_(A,"lin")$* \ (LB dn)], [*$I_(A,N=5)$* \ (UB up)], [*$I_(A,N=10)$* \ (UB up)], [*$I_(A,"feas")$ ($N_w$)* \ (UB up)], [*$I_(A,0)\/I_(A,"feas")$* \ (dn)],
        [Dry nuclear cask$dagger$ ($1.50 times 2.50$)], [0.540], [1.59], [0.6029], [5.6659], [4.6778], [5.3887], [5.3887], [5.3887 (4)], [1.05×],
        [Data-center rack$dagger$ ($0.40 times 1.00$)], [0.381], [2.61], [0.7931], [1.7072], [0.7571], [1.1215], [1.0278], [1.0086 (14)], [1.69×],
        [Balanced rock ($0.45 times 1.50$)], [0.291], [2.17], [0.8761], [1.2078], [0.3147], [0.6319], [0.5111], [0.4409 (41)], [2.73×],
        [Masonry parapet ($0.15 times 0.60$)], [0.245], [3.45], [0.9118], [0.5363], [0.0983], [0.2531], [0.1908], [0.1372 (57)], [3.90×],
        [Tall bridge pier ($1.50 times 6.00$)], [0.245], [1.09], [0.9118], [1.6958], [0.3110], [0.8001], [0.6032], [0.4336 (57)], [3.91×],
        [Parthenon surrogate$dagger.double$ ($0.95 times 5.20$)], [0.181], [1.18], [0.9516], [0.8530], [0.0845], [0.3578], [0.2470], [0.1178 (124)], [7.24×],
      )
    },
    caption: [Slender-model Arias intensity estimates $I_A$ (m/s) for six illustrative rigid rectangular surrogates ($b, h$, $R = sqrt(b^2 + h^2)$, $p = sqrt(3g\/(4R))$ in $"s"^(-1)$, $g = 9.81" m/s"^2$, ideal rectangular restitution $r = 1 - frac(3 b^2, 2(b^2 + h^2))$). Exact analytic 0-impact infima $I_(A,0)$ correspond to $U = 2$ (approached by finite-time crossings); lower bounds $I_(A,"lin")$ and guaranteed reduction quotients $I_(A,0)\/I_(A,"feas")$ are rounded *downward*, while attained finite-time feasible witness upper bounds $I_(A,N=5), I_(A,N=10), I_(A,"feas")$ (count $N_w$, not certified cap optima or necessary thresholds) are rounded *upward*. $dagger$Slender-model extrapolations ($alpha = 0.540, 0.381$ rad lie outside the small-angle regime). $dagger.double$Monolithic rectangular surrogate matching overall Parthenon Doric proportions; column geometry alone does not validate ideal restitution for multi-drum stone columns.],
  ) <tab:structs>
]

@tab:structs translates the outward-rounded witness bounds into physical Arias intensities via 80-digit `mpmath.iv` enclosures of $alpha = arctan(b\/h)$, $R = sqrt(b^2 + h^2)$, $p = sqrt(3g\/(4R))$, exact rational $r = 1 - frac(3 b^2, 2(b^2 + h^2))$, and $pi g alpha^2\/(2p)$. For the illustrative Parthenon-proportioned monolithic rectangular surrogate ($b = 0.95$ m, $h = 5.20$ m, $alpha = 0.181$ rad), ideal rectangular restitution yields $I_(A,0)\/I_(A,"feas") >= 7.24 times$ at witness count $N_w = 124$ (though column proportions alone do not validate ideal monolithic restitution for multi-drum stone columns), whereas the stockier cask ($alpha = 0.540$) and rack ($alpha = 0.381$) are explicitly flagged as slender-model extrapolations.

*Numerical shooting for the nonlinear Housner equations.* Beyond the linearized model, `code/verify_nonlinear_multi.py` computes numerical stationary candidates via Pontryagin shooting on the exact nonlinear Housner ODE $theta'' = -sin(alpha - theta) + u_g cos(alpha - theta)$ in dimensionless time $tau = p t$, where $u_g (tau) := -a_g (tau\/p)\/g = alpha u(tau)$ is ground acceleration in units of $g$. Minimizing $frac(1, 2) integral u_g^2 dif tau$ with Hamiltonian $H = p_1 theta' + p_2 (-sin(alpha - theta) + u_g cos(alpha - theta)) - frac(1, 2) u_g^2$ yields velocity costate $p_2$ and stationary control $u_g^* = p_2 cos(alpha - theta)$. On each completed swing $[-L, L]$, 2D Newton shooting enforces $theta(-L) = 0, theta'(-L) = alpha x, theta(L) = 0, theta'(L) = -alpha y$ (boundary residuals $< 10^(-11)$, with positive sampled interior rotation $theta(t_j) > 0$ checked across interior RK4 nodes on every swing), while the terminal leg shoots from $(0, alpha x)$ to the nonlinear saddle $(alpha, 0)$ (critical speed $v_"crit" = sqrt(2(1 - cos alpha))$; zero energy when $alpha x >= v_"crit" - 10^(-12)$): enforcing the free-time condition $H(0) = 0$ leaves one initial costate found by 44-step bisection on $T_"max" = 12$ ($Delta tau = 0.004$, bracketing overshoot $theta > alpha + 10^(-4)$ vs. undershoot $theta' < -10^(-4)$; 52 steps on $T_"max" = 12$ and evaluation on $T_"max" = 16, Delta tau = 0.001$ in the 0-impact check), with terminal energy integrated by RK4 to $T_"max" = 14$ ($Delta tau = 0.002$). For the multi-impact benchmark at each $alpha in {0.10, dots, 0.35}$ rad with $r(alpha) = 1 - frac(3, 2) sin^2 alpha$, $delta = 1 - r$, and $x_"crit" = v_"crit"\/alpha$, the sampled vanishing-$A$ chain seeds from rest to $x_1 = min(0.08, max(0.004, 1.5 delta^2))$ with $y_0 = x_1\/r$ and $L_0 = min(1.0, max(0.004, 0.9 y_0))$ (60 RK4 substeps), then iterates $z = min(x_"stop", (1 + delta)x)$, $y = z\/r$, and $L = op("atanh")(min(0.995, (x + y)\/(2 x_"crit")))$ (50 substeps/swing) until reaching $x_"stop" = x_"crit" (1 - 1.5 delta)$. Let $E_"NL" := integral u_g^2 dif tau$ and $E_"lin" := alpha^2 (sum_(k=0)^(N-1) C(x_k, y_k; L_k) + F(x_N))$ denote total nonlinear and linearized energies along the same prescribed chain. Across three benchmark families (@fig:rocking-bounds(b) and @tab:nl-shoot): (i)~0-impact shooting on $alpha in [0.05, 0.40]$ rad agrees with $2 tan^2 alpha$ to $-0.010\%$ through $-0.733\%$ ($+0.16\%$ to $+10.90\%$ vs. $2 alpha^2$); (ii)~a *fixed-seed 1-impact crossover* at $epsilon = 0.015$ (linear crossover $0.50188$) shifts by $+2.8 times 10^(-6)$ ($alpha = 0.05$) to $+5.5 times 10^(-4)$ ($alpha = 0.40$ rad); and (iii)~evaluating the prescribed vanishing-$A$ multi-impact chains across $alpha in [0.10, 0.35]$ rad yields $+0.90\%$ discrepancy in $E_"NL"\/alpha^2$ vs. $E_"lin"\/alpha^2$ (or $+0.22\%$ under static-uplift $tan^2 alpha$ normalization, comparing $E_"NL"\/tan^2 alpha$ against $E_"lin"\/alpha^2$) at $alpha = 0.10$ rad ($N = 372$), widening to $+10.59\%$ ($+1.67\%$ under $tan^2 alpha$) at $alpha = 0.35$ rad ($N = 18$). These sampled numerical results are consistent with a relative $O(alpha^2)$ discrepancy over the tested chains; a nonlinear global threshold, weak-loss limit, or uniform error bound remains open.

#figure(
  placement: auto,
  {
    set text(size: 7.3pt)
    table(
      columns: 7,
      align: (right, right, right, right, right, right, right),
      fill: (_, y) => if y == 0 { tint } else { none },
      stroke: (x, y) => if y == 0 { (top: 1.0pt + navy, bottom: 0.55pt + navy) } else if y == 6 { (bottom: 1.0pt + navy) } else { none },
      inset: (x: 2.3pt, y: 2.2pt),
      [*$alpha$*], [*$r(alpha)$*], [*$N$*], [*$E_"NL"\/alpha^2$* \ $\/(1-r)$], [*$E_"lin"\/alpha^2$* \ $\/(1-r)$], [*NL vs. Lin* \ ($alpha^2$ / $tan^2$)], [*Max BC*],
      [0.10], [0.9850], [372], [6.1264], [6.0720], [+0.90% / +0.22%], [$9.7 times 10^(-12)$],
      [0.15], [0.9665], [167], [5.9347], [5.8227], [+1.92% / +0.40%], [$9.8 times 10^(-12)$],
      [0.20], [0.9408], [91], [6.0306], [5.8335], [+3.38% / +0.63%], [$9.9 times 10^(-12)$],
      [0.25], [0.9082], [50], [6.3739], [6.0550], [+5.27% / +0.91%], [$8.1 times 10^(-12)$],
      [0.30], [0.8690], [29], [6.5515], [6.0838], [+7.69% / +1.29%], [$5.0 times 10^(-12)$],
      [0.35], [0.8236], [18], [6.8233], [6.1701], [+10.59% / +1.67%], [$3.5 times 10^(-12)$],
    )
  },
  caption: [Numerical shooting for the nonlinear Housner equations along prescribed vanishing-$A$ chains ($r(alpha) = 1 - frac(3, 2) sin^2 alpha$, positive sampled interior rotation $theta(t_j) > 0$ checked across interior RK4 nodes on every swing, `code/verify_nonlinear_multi.py`). Here $E_"NL" = integral u_g^2 dif tau$ ($u_g = -a_g\/g$), $E_"lin" = alpha^2 (sum C + F)$, and relative differences report $100(E_"NL" - E_"lin")\/E_"lin"$ ($alpha^2$) alongside $100(E_"NL"\/tan^2 alpha - E_"lin"\/alpha^2)\/(E_"lin"\/alpha^2)$ ($tan^2$).],
) <tab:nl-shoot>

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    {
      set text(size: 7.25pt)
      set par(justify: false, leading: 0.44em)
      table(
        columns: (20%, 46%, 34%),
        align: (left, left, left),
        fill: (_, y) => if y == 0 { tint } else { none },
        stroke: (x, y) => if y == 0 { (top: 1.1pt + navy, bottom: 0.6pt + navy) } else if y == 7 { (bottom: 1.1pt + navy) } else { (bottom: 0.3pt + rule-gray) },
        inset: (x: 3.0pt, y: 2.3pt),
        [*Manuscript Claim*], [*Pinned Lean~4 Declarations (`RockingOverturning/`)*], [*Formal Scope & Manuscript / Numeric Bridge*],
        [Thm.~1: 0-impact floor & capped bound], [`Core.lean`: `zero_impact_moment_identity`, `zero_impact_finite_time_floor`, `zero_impact_strict_floor`, `zero_impact_extremal_properties`, `zero_impact_pga_arias_bound`], [Lean proves moment identity, strict floor, extremal ODE, & capped lower bound; paper proves finite-time & capped recovery.],
        [Thm.~2: swing cost & interior positivity], [`Core.lean`: `single_swing_moment_identities`, `single_swing_energy_lower_bound`; `ExcursionPositivity.lean`: `projected_swing_ode_and_energy`, `projected_swing_strictly_positive`], [Lean proves lower bound, attainment, & strict interior $phi > 0$ on $(-L, L)$; paper gives $L^2$ uniqueness via orthogonal projection.],
        [Prop.~1 & Bellman selection], [`Core.lean`: `unguarded_bellman_admits_zero` (on $x in [0, 1)$), `telescoping_chain_lower_bound`], [Lean proves zero-cost degeneracy & finite-chain telescoping; Prop.~1 backward-chain reduction & Rem.~1 Zeno proof are paper proofs.],
        [Thm.~3: $r_c = 1\/2$ transition], [`PhaseTransition.lean`: `completed_square_swing_lower`, `Q_half_nonneg`, `bellman_step_below_half`, `phase_transition_below_half_general`, `phase_transition_below_half`, `phase_transition_above_half_strict`], [Lean proves global finite-chain bound ($r <= 1\/2$) & strict 1-impact beating ($r > 1\/2$); Prop.~1 lifts to countable excursions.],
        [Thm.~4: local pumping & $sqrt(3) - 1$], [`Certificates.lean`: `small_amp_local_pump_lower`, `small_amp_local_pump_sharp`, `sub_uplift_optimal_pump_threshold`, `sub_uplift_bang_bang_amplifies`], [Lean proves global lower bound, equality for $r in (1\/2, 1), x > 0$ in pumping direction ($x < r y$), and both sub-uplift criteria.],
        [Thm.~5: weak-loss limit & quartic law], [`WeakLossLimit.lean`: `C_lim_integrable`, `four_lt_C_lim`, `weak_loss_step_lower`, `weak_loss_step_localization`, `weak_loss_step_upper`, `quartic_slenderness_scaling`; `WeakLossAsymptotics.lean`: `weak_loss_nonasymptotic_upper`, `weak_loss_tendsto_C_lim`], [Lean proves `infChainEnergy r / (1 - r) -> C_lim` & algebraic quartic identity; 60-digit quadrature & monotone enclosure evaluate $C_"lim"$.],
        [Thm.~6: linear & quadratic storage], [`Certificates.lean`: `linear_storage_all_real`, `linear_storage_physical_branch`, `linear_storage_physical_all`, `linear_certificate_global_floor`, `quad_cert_chain_lower_bound`; `Core.lean`: `C_swing_mono_ge_one`], [Lean proves both branches, overshoot clipping, & chain bounds; paper proves $k_"phys"$ sharpness; 60/80-digit `mpmath.iv` certifies witnesses.],
      )
    },
    caption: [Manuscript-to-Lean declaration map for the pinned `RockingOverturning/` codebase (35 mapped declarations across six modules; toolchain, repository locator, and 35/35 `#print axioms` audit below), separating kernel-checked theorems from manuscript proofs and `mpmath.iv` certificates.],
  ) <tab:lean-map>
]

= Formalization Map, Scope, and Limitations

@tab:lean-map separates the three verification layers cleanly: (1)~the pinned Lean~4 formalization (`leanprover/lean4:v4.34.1`, commit `4c4cb68`; 115 public and 1 private theorem/lemma declarations across six modules with zero `sorry` in code), where all 35 mapped declarations in @tab:lean-map depend solely on `{propext, Classical.choice, Quot.sound}` under `#print axioms` (verified from the repository root in one command via #raw("./papers/tier-a/06-rocking-overturning/scripts/check-axioms.sh && printf 'import RockingOverturning\\n#print axioms RockingOverturning.\u{200b}phase_transition_below_half_general\u{200b}\\n#print axioms RockingOverturning.\u{200b}linear_storage_physical_all\u{200b}\\n' | lake env lean --stdin")), covering excursion identities, strict interior positivity, finite-chain Bellman bounds, $r_c = 1\/2$ transition, local pumping, finite-chain weak-loss limit `weak_loss_tendsto_C_lim`, and linear/quadratic storage; (2)~manuscript-level proofs establishing the countable-excursion backward reduction (Proposition~1), Zeno restart remark, finite-time and amplitude-capped recovery, $L^2$ uniqueness of $u^*$, and sharpness of $k_"phys"$; and (3)~outward-rounded `mpmath.iv` certificates at 60/80-digit working precision (`code/certify_outward_bounds.py`, `code/certified_witnesses.json`, SHA-256 `aecf6f0a...`), RK4 cross-checks, and numerical shooting (`code/verify_nonlinear_multi.py`). All Lean~4 sources, audit scripts, and witness archives are publicly available at #link("https://github.com/unbalancedparentheses/research-structural-engineering")[`https://github.com/unbalancedparentheses/research-structural-engineering`] (commit `4c4cb68` and companion Zenodo release archive). All global theorems govern the linearized pure-rocking model @eq:housner without sliding, bouncing, or vertical excitation; under ideal rectangular restitution $r = 1 - frac(3, 2) sin^2 alpha$, $r = 1\/2$ occurs at $alpha approx 0.6155$ rad outside the slender regime (making Theorem~3 primarily a theorem for independently variable impact loss, while Theorem~5 governs slender blocks). Because the geometric weak-loss recurrence scales as $O(log(1\/delta)\/delta)$ impacts (121 geometric swings, or 122 impacts including the seed, at $r = 0.95$—distinct from the parameter-tuned 137-impact witness archived in @tab:certs), @tab:certs and @tab:structs include constructive capped feasible witnesses ($N <= 1, 5, 10$) alongside global lower floors to illustrate energy reductions attainable in few impacts. Extending Theorem~5 rigorously to the nonlinear multi-impact ODE and coupled rocking--sliding remains open.

#{
  set text(size: 8.3pt)
  set par(leading: 0.52em)
  bibliography("refs.bib", title: "References", style: "ieee")
}
