# Minimum Arias Intensity for Overturning a Slender Rocking Block: A Restitution Threshold and a Weak-Loss Limit

**Federico Carrone¹˒², Bautista Chesta¹˒², and Diego Kingston¹˒²**

*¹ Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina*  
*² Stabileo*

## Abstract

We determine the minimum Arias intensity required to overturn a slender rigid block in the linearized Housner model, allowing arbitrary square-integrable ground acceleration and free duration. The dimensionless energy infimum depends only on the impact restitution coefficient $r$. It equals $2$ for $0 < r \le 1/2$, while a single-impact excitation beats $2$ for every $r > 1/2$. An exact excursion projection and a backward reduction show that the finite-chain Bellman value also applies to histories with countably many excursions. In the weak-loss limit, $\mathcal{E}^*(r)/(1 - r)$ converges to an explicit integral $C_{\lim} \approx 5.50302$. Rectangular-block restitution then gives $I_A^* \sim (3\pi C_{\lim}/4)g\alpha^4/p$ in the slender limit of the linearized model. Storage inequalities and finite-chain witnesses bound the intermediate regime. Lean 4 formalizes the excursion and finite-chain results, and numerical shooting for the nonlinear Housner equations compares selected excitation families.

---

## 1. Problem Formulation and Principal Results

### 1.1 Mechanical Model, Admissibility, Contact Launch Rule, and Stopping Convention

Consider a uniform slender rigid rocking block of half-width $b$, half-height $h$, radial semi-diagonal $R = \sqrt{b^2 + h^2}$, slenderness angle $\alpha = \arctan(b/h) \ll 1$, and Housner frequency parameter $p = \sqrt{3g/(4R)}$ (or general $p = \sqrt{WR/I_O}$) resting on a rigid base without sliding [1]. Introducing dimensionless time $\tau = p t$, normalized rotation $\phi(\tau) = \theta(t)/\alpha$, and normalized ground acceleration $u(\tau) = -a_g(t)/(g\alpha)$ (up to horizontal sign convention), the linearized slender Housner equation on each connected component of $\{\phi \neq 0\}$ is
$$\phi''(\tau) - \phi(\tau) = -\operatorname{sgn}(\phi(\tau)) + u(\tau), \qquad \phi(\tau) \neq 0, \tag{1.1}$$
coupled with the instantaneous signed impact restitution law at every shared endpoint $\tau_k$ of two consecutive excursions:
$$\phi'(\tau_k^+) = r\,\phi'(\tau_k^-), \qquad r \in (0, 1). \tag{1.2}$$
For an ideal rectangular block without bouncing or sliding, angular-momentum conservation about the new pivot yields $r = 1 - \frac{3}{2}\sin^2\alpha = 1 - \frac{3 b^2}{2(b^2 + h^2)}$ [1], though throughout Sections 2–4 we treat $r \in (0, 1)$ as an independent impact-loss parameter (accommodating base compliance, dampers, or non-rectangular geometry).

The dimensionless $L^2$ input energy is directly proportional to the physical Arias intensity $I_A = \frac{\pi}{2g}\int_0^T a_g(t)^2\,dt$:
$$\mathcal{E}[u] := \int_0^T u(\tau)^2\,d\tau = \frac{2p}{\pi g \alpha^2}\,I_A. \tag{1.3}$$

To pose the arbitrary-$L^2$, free-duration hybrid variational problem unambiguously—including histories with countably many excursions—we state the admissibility, contact-launch, and stopping conventions up front:
- **Admissible hybrid trajectories and no-impulse contact launch rule:** On a finite horizon $[0, T]$ with $u \in L^2(0, T)$, require $\phi$ continuous on $[0, T]$ with initial rest state $(\phi(0), \phi'(0)) = (0, 0)$. On each connected component $(a, b)$ of $\{\phi \neq 0\}$, require $\phi \in W^{2,2}(a, b)$ solving (1.1) with one-sided velocity traces $\phi'(a^+), \phi'(b^-)$. At any shared endpoint $\tau_k$ of consecutive excursions, require the signed velocity reset (1.2). **No-impulse contact rule:** any excursion launched from contact without an incoming excursion at that instant starts at zero velocity ($\phi'(a^+) = 0$). A zero-speed shared endpoint may separate two excursions of either sign.
- **Stopping convention and separatrix recovery:** We stop every crossing history at its first time $T$ where $|\phi(T)| = 1$. Orienting each excursion by its sign $\sigma \in \{\pm 1\}$ and writing $q = \sigma\phi$ and $v = \sigma u$ gives $q'' = q - 1 + v$ with $0 < q < 1$ on the interior prior to crossing and unchanged $L^2$ energy. Define the outward separatrix coordinate $w(\tau) := 1 - q(\tau) - q'(\tau)$, which obeys $w'(\tau) = w(\tau) - v(\tau)$. At first crossing ($q(T) = 1$), outward velocity is nonnegative ($q'(T) \ge 0$), hence $w(T) \le 0$. Conversely, for a separatrix endpoint strictly below the barrier ($q < 1$), $w \le 0$ implies outward velocity $q' \ge 1 - q > 0$, making it a valid terminal state; at $w = 0$, appending $\eta e^{-t}$ ($\eta > 0$) to the unforced continuation yields a finite-time crossing at additional energy at most $\eta^2/2$. For finite projected chains realized below, early termination upon crossing $|\phi| = 1$ is explicitly permitted (its energy up to crossing is bounded by the full chain cost).
- **Dimensionless infimum:** Let $\mathcal{E}^*_{\mathrm{countable}}(r)$ (resp. $\mathcal{E}^*_{\mathrm{finite}}(r)$) denote the free-duration infimum of $\mathcal{E}[u]$ over all admissible crossing histories with countably many (resp. finitely many) excursions:
  $$\mathcal{E}^*_{\mathrm{countable}}(r) := \inf\Big\{\int_0^T u(\tau)^2\,d\tau \;:\; T > 0,\; u \in L^2(0, T) \text{ drives an admissible crossing from } (0, 0)\Big\}. \tag{1.4}$$
  Proposition 1 (Section 3.1) proves $\mathcal{E}^*_{\mathrm{countable}}(r) = \mathcal{E}^*_{\mathrm{finite}}(r) = J(0)$, so we write $\mathcal{E}^*(r)$ for their common value once equality is established.

Throughout, $x = q'(a^+) \ge 0$ and $y = -q'(b^-) \ge 0$ denote **unsigned** post-impact launch and pre-impact outgoing speeds on each oriented excursion, and $F(x) := 2(1 - x)_+^2$.

### 1.2 Literature Context and Novelty

Following Housner's seminal analysis of rocking blocks under rectangular and half-sine pulses [1], Hogan [2] characterized periodic and subharmonic responses under harmonic excitation. Makris & Roussos [3], Zhang & Makris [4], and Voyagaki et al. [5] mapped exact 0-impact and 1-impact overturning boundaries for cycloidal and pulse-type ground motions, including the distinction between during-pulse and post-pulse overturning. Lenci & Rega [6–8] introduced systematic **waveform optimization** for rocking blocks, optimizing periodic excitation shapes to raise or lower heteroclinic and immediate-overturning thresholds. DeJong [9] analyzed resonant amplification under bounded-PGA input sequences; Dimitrakopoulos & DeJong [10] established dimensionless rocking similarity laws; and Dimitrakopoulos & Fung [11] mapped pulse-family overturning "safety walls" in *Proc. R. Soc. A*. Impulsive multi-impact pumping was studied via critical double impulses by Nabeshima, Taniguchi, Kojima & Takewaki [12] and via finite impulse sequences by Casapulla & Maione [13] (note that ideal Dirac impulses have infinite $L^2$ norm and zero direct Arias-intensity meaning). More recently, Charalampakis et al. [14] derived exact nonlinear mechanical-energy overturning criteria, while Lachanas & Vamvatsikos [15], Lachanas et al. [16], Chu et al. [19], and Nodargi & Bisegna [20] evaluated ground-motion intensity measures, causal IM–response linkages, and overturning fragility efficiency for rocking rigid blocks.

In earthquake engineering and control theory, matched-filter worst-case $L^2$ excitations trace back to Drenick [17], minimum-energy linear state transfer to classical controllability Gramians, and dissipative storage inequalities to Willems [18]. **What remains open in the 1963–2026 literature**, to our knowledge, is the exact global solution of the **arbitrary-$L^2$, free-duration, multi-impact** overturning problem (1.1)–(1.4) across countable-excursion histories—specifically how unilateral swing geometry and dissipative velocity restitution govern $\mathcal{E}^*(r)$.

### 1.3 Principal Results

Our central results for the linearized Housner pure-rocking model are:
- **Countable-Excursion Backward Reduction (Proposition 1):** $\mathcal{E}^*_{\mathrm{countable}}(r) = \mathcal{E}^*_{\mathrm{finite}}(r) = J(0)$ for all $r \in (0, 1)$, even though finite-time forward Zeno accumulation occurs at finite (even zero tail) energy (Remark 1).
- **Global Restitution Phase Transition (Theorem 3):**
  $$\mathcal{E}^*(r) = 2 \quad \forall r \in \left(0, \tfrac{1}{2}\right], \qquad\text{and}\qquad \mathcal{E}^*(r) < 2 \quad \forall r \in \left(\tfrac{1}{2}, 1\right).$$
  Moreover, whenever $r > 1/2$, an explicit **single-impact** excitation already strictly beats $2$.
- **Exact Weak-Loss Limit (Theorem 5):**
  $$\lim_{r \uparrow 1} \frac{\mathcal{E}^*(r)}{1 - r} = C_{\lim} = 4\int_0^\infty \frac{\tanh^3 L}{\sinh L \cosh L - L}\,dL = 5.503022588721\ldots, \qquad \frac{\mathcal{E}^*(r)}{1 - r} \le \frac{C_{\lim}}{r} + \frac{16(1 - r)}{r} \quad \forall r \in \left(\tfrac{1}{2}, 1\right).$$
  In the slender limit ($\alpha \downarrow 0$) of the linearized model with ideal rectangular-block restitution ($1 - r = \frac{3}{2}\sin^2\alpha$), the minimum overturning Arias intensity switches from the quadratic 0-impact law $I_{A,0}^* = \pi g\alpha^2/p$ to the **quartic** slenderness asymptotic $I_A^* \sim (3\pi C_{\lim}/4)g\alpha^4/p \approx 12.96619\,g\alpha^4/p$.

---

## 2. Exact Excursion Costs, Interior Positivity, and the 0-Impact PGA–Arias Frontier

### 2.1 Theorem 1: Exact 0-Impact Floor and Exact Amplitude-Capped PGA–Arias Frontier

**Theorem 1 (Zero-Impact Floor and Exact Amplitude-Capped Frontier).** *Every positive excursion from $(0, x)$ ($x \le 1$) reaching $w(T) := 1 - \phi(T) - \phi'(T) \le 0$ at finite time $T > 0$ obeys the exact eigenmode moment identity*
$$\int_0^T e^{-\tau} u(\tau)\,d\tau = (1 - x) - e^{-T} w(T), \tag{2.1}$$
*and the strict finite-time energy floor*
$$\int_0^T u(\tau)^2\,d\tau \;\ge\; \frac{2(1 - x)^2}{1 - e^{-2T}} \;>\; F(x) := 2(1 - x)_+^2 \qquad (x < 1). \tag{2.2}$$
*From rest, the half-line extremal $u_0(\tau) = 2e^{-\tau}$ generates the heteroclinic trajectory $\phi_0(\tau) = 1 - (1 + \tau)e^{-\tau} \uparrow 1$ with energy $2$, while $(2(1 - x) + \eta)e^{-\tau}$ ($\eta > 0$) crosses $|\phi| = 1$ in finite time with energy at most $F(x) + 2(1 - x)\eta + \eta^2/2$. Under an amplitude cap $|u(\tau)| \le M$ (dimensionless PGA cap $a_{\max}/(g\alpha) \le M$), the free-duration 0-impact infimum from rest equals*
$$\mathcal{E}_0(M) = \begin{cases} +\infty, & 0 < M \le 1, \\ M^2\left(\dfrac{1}{2} + \ln\dfrac{M}{2(M - 1)}\right), & 1 < M < 2, \\ 2, & M \ge 2. \end{cases} \tag{2.3}$$

*Proof:* Integrating $\frac{d}{d\tau}\big[-e^{-\tau} w(\tau)\big] = e^{-\tau} u(\tau)$ on $[0, T]$ gives (2.1); Cauchy–Schwarz against $e^{-\tau}$ yields (2.2). For the terminal recovery from $0 \le x \le 1$, the critical exponential $2(1 - x)e^{-t}$ generates $q_x(t) = 1 - (1 + (1 - x)t)e^{-t} > 0$, and adding $\eta e^{-t}$ ($\eta > 0$) adds the positive unbounded response $\eta\int_0^t \sinh(t - s)e^{-s}\,ds$, forcing a finite-time crossing at energy bounded by the half-line integral $F(x) + 2(1 - x)\eta + \eta^2/2$.

For the amplitude-capped frontier (2.3) when $1 < M < 2$, set $s := \ln\frac{M}{2(M - 1)} > 0$ and $\lambda := M e^s = M^2/[2(M - 1)] > M$. On $[0, \infty)$, the pointwise Lagrange lower bound gives $u^2 - 2\lambda e^{-\tau} u \ge M^2 - 2\lambda M e^{-\tau}$ for $\tau \le s$ (where $\lambda e^{-\tau} \ge M \ge u$) and $\ge -\lambda^2 e^{-2\tau}$ for $\tau > s$. Because this pointwise lower bound is nonpositive everywhere, its integral over $[0, T]$ exceeds its integral over $[0, \infty)$ for every finite $T > 0$, proving the lower bound $\int_0^T u^2\,d\tau \ge \mathcal{E}_0(M)$. For **exactness (recovery)**, consider on $[0, \infty)$ the clipped control $u_\lambda(t) = \min(M, \lambda e^{-t})$ with $\lambda = M^2/[2(M - 1)] > M$. Its weighted moment is $\int_0^\infty e^{-t} u_\lambda(t)\,dt = 1$ and its $L^2$ energy equals $\mathcal{E}_0(M)$. The critical solution satisfies $q'(0) = q'(\infty) = 0$ and $(-D^2 + 1)q' = -(u_\lambda)' \ge 0$ weakly (strictly positive on $(s, \infty)$). Because the Dirichlet Green function $G(t, s) = \frac{1}{2}(e^{-|t - s|} - e^{-(t + s)})$ for $-D^2 + 1$ on $(0, \infty)$ is strictly positive, we obtain $q' > 0$ on $(0, \infty)$ and $q \uparrow 1$. Increasing $\lambda$ slightly to $\lambda + \delta$ ($\delta > 0$) preserves the amplitude cap $|u_{\lambda + \delta}| \le M$ and adds a nonnegative nontrivial increment $\Delta u \ge 0$; its response $\int_0^t \sinh(t - s)\Delta u(s)\,ds$ is strictly positive and grows without bound, so the perturbed trajectory crosses $q = 1$ in finite time with energy converging to $\mathcal{E}_0(M)$ as $\delta \downarrow 0$. $\square$

By comparison, classical 0-impact pulses require substantially higher Arias energy: the optimal rectangular pulse requires $\mathcal{E}_{\text{rect}} = 2.455408$ ($+22.8\%$), and the optimal physical half-sine pulse (accounting for uplift delay $A\sin(\pi t_0/T) = 1$) requires $\mathcal{E}_{\text{hs}} = 2.529412$ ($+26.5\%$).

### 2.2 Theorem 2: Single-Swing Hilbert Projection and Strict Interior Positivity

**Theorem 2 (Single-Swing Hilbert Projection and Strict Interior Positivity).** *Every completed positive excursion on $[-L, L]$ ($L > 0$) from $(0, x)$ to $(0, -y)$ obeys the exact moment identities*
$$\int_{-L}^{L} u(t)\cosh t\,dt = 2\sinh L - (x + y)\cosh L, \qquad \int_{-L}^{L} u(t)\sinh t\,dt = (x - y)\sinh L, \tag{2.4}$$
*and the sharp $L^2$ lower bound*
$$\int_{-L}^{L} u(t)^2\,dt \;\ge\; C(x, y; L) := A(L)\big(x + y - 2\tanh L\big)^2 + B(L)(x - y)^2, \tag{2.5}$$
*where*
$$A(L) := \frac{\cosh^2 L}{\sinh L \cosh L + L}, \qquad B(L) := \frac{\sinh^2 L}{\sinh L \cosh L - L}, \qquad m(L) := \tanh L, \tag{2.6}$$
*satisfy $0 < A(L) \le B(L)$ and $B(L) \ge 1$ for all $L > 0$. Moreover, for all $x, y \ge 0$ and $L > 0$, the unique $L^2$-minimizing control $u^* \in \operatorname{span}\{\cosh t, \sinh t\}$ matching (2.4) attains $\int_{-L}^L u^*(t)^2\,dt = C(x, y; L)$ and generates a trajectory satisfying $\phi(t) > 0$ strictly for all $t \in (-L, L)$.*

*Proof:* Testing (1.1) against the $L^2$-orthogonal modes $\cosh t$ and $\sinh t$ on $[-L, L]$ ($\int_{-L}^L \cosh t \sinh t\,dt = 0$, $\int_{-L}^L \cosh^2 t\,dt = \sinh L\cosh L + L$, $\int_{-L}^L \sinh^2 t\,dt = \sinh L\cosh L - L$) yields (2.4). Decomposing any admissible $u = u^* + h$ with $h \perp \operatorname{span}\{\cosh t, \sinh t\}$ in $L^2(-L, L)$ yields $\|u\|_{L^2}^2 = C(x, y; L) + \|h\|_{L^2}^2$, establishing both (2.5) and $L^2$-uniqueness of $u^*$.

Because $(D^2 - 1)u^* = 0$, the projected trajectory solves $(D^2 - 1)^2 \phi = 1$ with $\phi(\pm L) = 0$, $\phi'(-L) = x$, $\phi'(L) = -y$. By linearity, $\phi = \phi_0 + x \psi_- + y \psi_+$, where $\phi_0$ solves $(D^2 - 1)^2 \phi_0 = 1$ with homogeneous clamped ends $\phi_0(\pm L) = \phi_0'(\pm L) = 0$, and $\psi_\pm$ solve $(D^2 - 1)^2 \psi = 0$ with unit slope at one endpoint and triple zero conditions at the other. Explicitly, $\phi_0$ is even and on $(0, L)$,
$$\phi_0'(t) = \frac{\sinh L}{\sinh L \cosh L + L}\,\sinh t\,\big(t\coth t - L\coth L\big) < 0$$
because $t \mapsto t\coth t$ is strictly increasing on $(0, \infty)$; since $\phi_0(L) = 0$, $\phi_0(t) > 0$ on $(-L, L)$. For $\psi_- \in \operatorname{span}\{e^t, t e^t, e^{-t}, t e^{-t}\}$, dividing by $e^t$ gives $a + bt + (c + dt)e^{-2t}$, whose second derivative times $e^{2t}$ is affine and has at most one root; Rolle's theorem twice implies at most three zeros counted with multiplicity. Since $\psi_-$ already has three endpoint zeros ($\psi_-(-L) = 0$, $\psi_-(L) = \psi_-'(L) = 0$) and $\psi_-'(-L) = 1 > 0$, $\psi_-$ cannot vanish inside $(-L, L)$ and is strictly positive there. Reflection gives $\psi_+(t) = \psi_-(-t) > 0$. Since $x, y \ge 0$, $\phi = \phi_0 + x\psi_- + y\psi_+ > 0$ strictly throughout $(-L, L)$. $\square$

---

## 3. Bellman Selection, Countable-Excursion Reduction, and the $r_c = 1/2$ Phase Transition

### 3.1 Finite-Chain Bellman Selection, Backward-Chain Theorem, and Zeno Accumulation

Define the $n$-step algebraic chain value functions recursively by $J_0(x) := F(x)$ and
$$J_{n+1}(x) := \min\!\left\{F(x),\; \inf_{y \ge 0,\; L > 0}\big[C(x, y; L) + J_n(r y)\big]\right\}, \qquad J(x) := \inf_{n \ge 0} J_n(x). \tag{3.1}$$
Because $J_{n+1} \le J_n$, $J(x)$ is the exact infimum of the finite-chain cost $\mathcal{E}_{\mathrm{chain}}(r, x; \text{steps})$ over all finite algebraic chains starting from launch speed $x$. Crucially, the unguarded Bellman equation $V(x) = \min\{F(x), \inf_{y \ge 0, L > 0}[C(x, y; L) + V(ry)]\}$ also admits the spurious fixed point $V \equiv 0$: on $x \in [0, 1)$, free symmetric swings ($y = x, L = \operatorname{atanh} x$ for $x > 0$) or vanishing swings ($y = 0, L = \varepsilon/8$ at $x = 0$) give $\inf_{y \ge 0, L > 0} C(x, y; L) = 0$ (Lean: `unguarded_bellman_admits_zero`), while $F(x) = 0$ on $x \ge 1$. Initializing at $J_0 = F$ is therefore essential.

We now prove that the finite-chain Bellman value $J(0)$ equals the exact crossing infimum over **all** admissible histories with countably many excursions—even though finite-time Zeno accumulation is possible.

**Proposition 1 (Backward-Chain Reduction for Countably Many Excursions).** *For every $r \in (0, 1)$,*
$$\mathcal{E}^*_{\mathrm{countable}}(r) = \mathcal{E}^*_{\mathrm{finite}}(r) = J(0), \tag{3.2}$$
*where the finite class consists of admissible histories with finitely many excursions.*

*Proof:*
**Local speed-sum estimate.** On any completed oriented excursion $(a, b)$ with $q(a) = q(b) = 0$, $x = q'(a^+) \ge 0$, $y = -q'(b^-) \ge 0$, and $0 < q < 1$ on $(a, b)$, absolute continuity gives
$$x + y = -\int_a^b q''(t)\,dt = \int_a^b (1 - q - v)\,dt \le (b - a) + \sqrt{b - a}\,\|u\|_{L^2(a, b)}. \tag{3.3}$$
In particular, **both** endpoint speeds vanish along any sequence of distinct completed excursions whose lengths tend to zero; this estimate needs neither a forward recurrence nor a prior bound on the impact speeds.

**Lower bound ($J(0) \le \mathcal{E}^*_{\mathrm{countable}}(r)$).** Stop an admissible crossing history at its first time $T$ where $|\phi(T)| = 1$. The first crossing belongs to a terminal excursion in the relative topology of the stopped path; write $x_{\mathrm{end}} \ge 0$ for its initial outward speed. At first crossing the outward velocity is nonnegative, hence $w(T) \le 0$. Theorem 1 gives a cost of at least $F(x_{\mathrm{end}})$ when $x_{\mathrm{end}} < 1$, while for $x_{\mathrm{end}} \ge 1$, $F(x_{\mathrm{end}}) = 0$ holds directly.

Starting at the terminal excursion, follow a predecessor whenever a completed excursion ends exactly where the current one starts. The predecessor is unique; at each link the unsigned speeds obey $x_{\mathrm{next}} = r y$, and each completed excursion costs at least $C(x, y; L)$ by Theorem 2.
- *If the backward search stops:* its earliest excursion starts with speed zero by initial rest or the no-impulse contact launch rule. The extracted finite chain therefore costs at least $J(0)$ and at most $\mathcal{E}[u]$.
- *If the backward search continues indefinitely:* retain the last $m$ completed excursions and the terminal leg, and let $x_m \ge 0$ be the initial speed of the earliest retained excursion. Because the completed excursions are pairwise disjoint in the finite interval $[0, T]$, their durations tend to zero as $m \to \infty$, so (3.3) forces $x_m \to 0$. When $x_m > 0$, prepend one projected seed swing with pre-impact speed and half-duration both equal to $z_m = x_m / r$ (whose velocity reset produces exactly $r z_m = x_m$); when $x_m = 0$, omit the seed. As $z \downarrow 0$,
  $$A(z) = \frac{1}{2z} + O(z), \qquad B(z) = \frac{3}{2z} + O(z), \qquad C(0, z; z) = 2z + O(z^3) \to 0.$$
  The resulting finite algebraic chain satisfies $J(0) \le C(0, z_m; z_m) + \mathcal{E}[u]$ (with the seed term zero when omitted). Letting $m \to \infty$ proves $J(0) \le \mathcal{E}[u]$.

Notice that only the energy of the retained excursions and the terminal leg is charged; earlier rest intervals, accumulation points, and restarts may have any arrangement permitted by admissibility.

**Upper bound ($\mathcal{E}^*_{\mathrm{countable}}(r) \le \mathcal{E}^*_{\mathrm{finite}}(r) \le J(0)$).** Take any finite algebraic chain and realize its swings with Theorem 2's strictly positive projected controls, reflecting signs across shared endpoints. If a projected swing reaches $|\phi| = 1$ early, stop there; its energy up to crossing is bounded by the full chain cost. Otherwise, append the terminal leg: for $0 \le x \le 1$, the critical exponential $2(1 - x)e^{-t}$ generates $q_x(t) = 1 - (1 + (1 - x)t)e^{-t} > 0$, and adding $\eta e^{-t}$ ($\eta > 0$) adds the positive unbounded response $\eta\int_0^t \sinh(t - s)e^{-s}\,ds$, forcing a finite-time crossing at energy at most $F(x) + 2(1 - x)\eta + \eta^2/2$; for $x > 1$, the unforced solution crosses in finite time. Taking the infimum over finite chains and sending $\eta \downarrow 0$ gives the reverse inequality and proves (3.2). $\square$

Proposition 1 distinguishes finitely many excursions from counting only nonzero-speed resets, proves equality of infima with an explicit energy-recovery construction, and makes no assertion of density in a trajectory norm.

**Remark 1 (Forward Zeno Accumulation and Restart from Rest).** *Finite energy—even zero input energy during the tail—permits forward Zeno accumulation. Starting at contact with outward speed $x_0 \in (0, 1)$ (producible by one finite-energy seed from rest), the unforced excursion $q(t) = 1 - \cosh t + x_0\sinh t$ returns to contact in time $2\operatorname{atanh} x_0$ with inward speed $x_0$. Repeating after each velocity reset gives $x_k = r^k x_0$ and total duration*
$$\sum_{k \ge 0} 2\operatorname{atanh}(r^k x_0) \le \frac{2 x_0}{1 - x_0^2} \sum_{k \ge 0} r^k < \infty.$$
*For general shrinking completed excursions, (3.3) together with $\sup_{(a, b)} |q'| \le x + (b - a) + \sqrt{b - a}\,\|u\|_{L^2(a, b)}$ forces convergence to $(0, 0)$ throughout the shrinking swings. At the accumulation instant, continuity and the no-impulse launch rule yield the rest state; a rest interval can be inserted with $u = 0$ at no cost, and any subsequent uplift obeys the contact rule and pays its own input energy. Proposition 1 establishes $\mathcal{E}^*_{\mathrm{countable}}(r) = J(0)$ unconditionally without banning Zeno tails or restricting restarts.*

### 3.2 Theorem 3: Exact Global Phase Transition at $r_c = 1/2$

**Theorem 3 (Global Phase Transition at $r_c = 1/2$).**
1. *For every $r \in (0, 1/2]$ and every finite-impact chain starting from rest, $\mathcal{E}_{\mathrm{chain}}(r, 0; \text{steps}) \ge 2$. Consequently, by Proposition 1, $\mathcal{E}^*_{\mathrm{countable}}(r) = \mathcal{E}^*_{\mathrm{finite}}(r) = J(0) = 2$ for all $r \in (0, 1/2]$.*
2. *For every $r \in (1/2, 1)$, the explicit 1-impact competitor from rest with $y = L = \varepsilon := (2r - 1)/7 > 0$ satisfies $\mathcal{E}_{\mathrm{chain}}(r, 0; [(\varepsilon, \varepsilon)]) < 2$. Consequently, $\mathcal{E}^*(r) < 2$ for all $r \in (1/2, 1)$.*

*Proof:*
**Part 1 ($0 < r \le 1/2$).** Let $T = 2L > 0$, and define
$$d(T) := 1 - \frac{1 - e^{-T}}{T}, \qquad n(T) := \frac{2T^2 - 2T + 1 - e^{-2T}}{4T^2}. \tag{3.4}$$
Since $(2T^2 - 2T + 1 - e^{-2T})' = 2(2T - 1 + e^{-2T}) > 0$ for all $T > 0$, we have $0 < n(T) < 1/2$. Direct hyperbolic algebra gives
$$(\sinh L\cosh L + L)(\sinh L\cosh L - L)\big(A(L) + B(L) - 2\big) = T^2 n(T) > 0,$$
and completing the square in $x$ yields
$$C(x, y; L) + 2(1 + y)^2 - 2(1 - x)^2 \;\ge\; \frac{(y + d(T))^2}{n(T)} \qquad (\forall x, y \in \mathbb{R},\; L > 0). \tag{3.5}$$
Adding $2(1 - y/2)^2 - 2(1 + y)^2 = -\frac{3}{2}y^2 - 6y$ and multiplying by $2n(2 - 3n) > 0$ (as $n < 1/2$), we obtain
$$2n(2 - 3n)\Big[C(x, y; L) + 2(1 - y/2)^2 - 2(1 - x)^2\Big] \;\ge\; \big[(2 - 3n)y + 2(d - 3n)\big]^2 + 12n\,H_{1/2}(T),$$
where $H_{1/2}(T) := 2d(T) - \frac{1}{2}d(T)^2 - 3n(T)$ satisfies
$$4T^2 H_{1/2}(T) = 2T - 5 + (4T + 4)e^{-T} + e^{-2T}. \tag{3.6}$$
At $T = 0$ the right-hand side vanishes, and its derivative is $4e^{-T}(\sinh T - T) > 0$ for all $T > 0$. Hence $H_{1/2}(T) > 0$ and
$$Q_{1/2}(x, y; L) := C(x, y; L) + 2(1 - y/2)^2 - 2(1 - x)^2 \;\ge\; 0 \qquad (\forall x, y \in \mathbb{R},\; L > 0). \tag{3.7}$$
Now fix any $r \in (0, 1/2]$, $x \in [0, 1]$, $y \ge 0$, and $L > 0$:
- *Subcritical outgoing speed ($0 \le y \le 2$):* Then $r y \le y/2 \le 1$, so $F(ry) = 2(1 - ry)^2 \ge 2(1 - y/2)^2$, and (3.7) gives $C(x, y; L) + F(ry) \ge 2(1 - x)^2 = F(x)$.
- *Supercritical outgoing speed ($y > 2$):* Using $A(L) > 0$ and $B(L) \ge 1$,
  $$C(x, y; L) \;\ge\; B(L)(y - x)^2 \;\ge\; (2 - x)^2 = 2(1 - x)^2 + (2 - x^2) \;>\; F(x)$$
  since $0 \le x \le 1$, and $F(ry) \ge 0$.

Thus $F(x) \le C(x, y; L) + F(ry)$ holds on the entire physical domain; induction on chain length proves $J_n(0) \ge F(0) = 2$, and Proposition 1 extends the floor to $\mathcal{E}^*_{\mathrm{countable}}(r) = 2$.

**Part 2 ($1/2 < r < 1$).** For $x = 0$ and $y = L = \varepsilon \in (0, 1]$, elementary hyperbolic bounds ($|2\sinh\varepsilon - \varepsilon\cosh\varepsilon| \le \varepsilon$, $\sinh\varepsilon\cosh\varepsilon + \varepsilon > 2\varepsilon$, $\sinh\varepsilon\cosh\varepsilon - \varepsilon > \frac{2}{3}\varepsilon^3$, and $\sinh\varepsilon \le \varepsilon + \varepsilon^2$) give
$$C(0, \varepsilon; \varepsilon) + F(r\varepsilon) \;<\; \frac{\varepsilon}{2} + \left(\frac{3}{2}\varepsilon + \frac{9}{2}\varepsilon^2\right) + 2(1 - r\varepsilon)^2 \;<\; 2 - 2(2r - 1)\varepsilon + \frac{13}{2}\varepsilon^2.$$
Substituting $\varepsilon = (2r - 1)/7 \in (0, 1/7)$ yields $2 - \frac{15}{14}(2r - 1)\varepsilon < 2$. $\square$

---

## 4. Small-Amplitude Pumping and the Weak-Loss Limit ($r \uparrow 1$)

### 4.1 Theorem 4: Small-Amplitude Optimal Pumping and Narrowed $\sqrt{3} - 1$ Threshold

For small swings ($x, y, L \downarrow 0$ with $L \asymp x + y$), expanding $A(L) = \frac{1}{2L} + O(L)$, $B(L) = \frac{3}{2L} + O(L)$, and $\tanh L = L + O(L^3)$ yields
$$C(x, y; L) = 2L - 2(x + y) + \frac{2(x^2 - xy + y^2)}{L} + O\big((x + y)^3\big),$$
whose leading-order minimum over $L > 0$ occurs at $L = \sqrt{x^2 - xy + y^2}$:
$$\inf_{L > 0} C(x, y; L) = C_{\text{small}}(x, y) + O\big((x + y)^3\big), \qquad C_{\text{small}}(x, y) := 4\sqrt{x^2 - xy + y^2} - 2(x + y). \tag{4.1}$$

**Theorem 4 (Small-Amplitude Optimal Pumping).**
*For every $r \in (1/2, 1)$ and all $x, y \in \mathbb{R}$,*
$$k^*(r)\,(r y - x) \;\le\; C_{\text{small}}(x, y), \qquad k^*(r) := \frac{6(1 - r)}{1 - r + r^2}, \tag{4.2}$$
*with exact equality in the physical pumping direction ($x < r y$) for every $x > 0$ at the optimal pre-impact speed ratio $\lambda^*(r) := y/x = \frac{r(2 - r)}{2r - 1}$. The exact algebraic certificate underlying (4.2) is the square identity over $\mathbb{R}$:*
$$16(1 - r + r^2)^2(x^2 - xy + y^2) - \big[(2r^2 + 4r - 4)x + (2 + 4r - 4r^2)y\big]^2 = 12\big(r(2 - r)x - (2r - 1)y\big)^2 \ge 0. \tag{4.3}$$
*The leading optimal control is affine in swing time with endpoint values $+k^*(r)/2$ and $-r k^*(r)/2$; its peak magnitude $u_{\text{peak}}(r) = \frac{3(1 - r)}{1 - r + r^2}$ is strictly sub-uplift ($u_{\text{peak}}(r) < 1$) if and only if*
$$r > \sqrt{3} - 1 \approx 0.7320508. \tag{4.4}$$

**Physical qualification.** The threshold $r = \sqrt{3} - 1$ characterizes when the **Arias-optimal** local pumping waveform becomes sub-uplift—it is **not** a general feasibility threshold for sub-uplift amplification. Applying a constant-amplitude bang-bang input $+U$ during ascent and $-U$ during descent satisfies exact energy integrals $x^2 = 2(1 - U)h - h^2$ and $y^2 = 2(1 + U)h - h^2$ at peak height $h \in (0, 1 - U)$, yielding $(ry)^2 - x^2 = h[2(U(1 + r^2) - (1 - r^2)) + (1 - r^2)h] > 0$ for **every** $r \in (0, 1)$ and **every** sub-uplift amplitude $U \in (\frac{1 - r^2}{1 + r^2}, 1)$ (Lean: `sub_uplift_bang_bang_amplifies`). Regular initiation from rest still requires a brief super-uplift seed: reaching launch speed $\varepsilon$ from rest via $(y, L) = (\varepsilon/r, \varepsilon/r)$ costs $2\varepsilon/r + O(\varepsilon^3)$.

### 4.2 Theorem 5: Exact Weak-Loss Constant $C_{\lim}$ and Quartic Slenderness Asymptotic

Write $\delta := 1 - r \downarrow 0$ and $z := r y$. Define the continuous positive kernel on $(0, 1)$
$$f_*(x) := 4 x\,B(\operatorname{atanh} x), \qquad f_*(0^+) = 6, \quad f_*(1^-) = 4. \tag{4.5}$$
Under the change of variables $x = \tanh L$, $dx = \operatorname{sech}^2 L\,dL$,
$$C_{\lim} := \int_0^1 f_*(x)\,dx = 4\int_0^\infty \frac{\tanh^3 L}{\sinh L \cosh L - L}\,dL = 5.503022588721\ldots \tag{4.6}$$
We establish Lebesgue integrability (using $4\operatorname{sech}^2 L < \text{integrand} < 6$ on $(0, \infty)$ and $\le 64 e^{-2L}$ on $[1, \infty)$) and the strict bound $4 < C_{\lim}$ (since $\tanh L \cdot B(L) > 1 \iff L\cosh L > \sinh L$) in Lean 4. High-precision 60-digit `mpmath` quadrature in both $L$ and $x$ coordinates (`code/certify_outward_bounds.py`) agrees to $0$ ulp on $C_{\lim} = 5.50302258872118793\ldots$, bracketed rigorously by the monotone $N = 2000$ Riemann enclosure $[5.50252189, 5.50352190]$ using $f_*$ antitone.

**Theorem 5 (Exact Weak-Loss Limit and Non-Asymptotic Upper Bound).** *For every $r \in (1/2, 1)$, $\mathcal{E}^*(r) = J(0)$ satisfies the explicit non-asymptotic upper bound*
$$\frac{\mathcal{E}^*(r)}{1 - r} \;\le\; \frac{C_{\lim}}{r} + \frac{16(1 - r)}{r},$$
*and converges as $r \uparrow 1$ to the exact constant:*
$$\lim_{r \uparrow 1} \frac{\mathcal{E}^*(r)}{1 - r} = C_{\lim}.$$

*Proof:*
- **Non-asymptotic upper bound:** The speed kernel $f_*(x) = 4x B(\operatorname{atanh} x) = 4\tanh L\cdot B(L)$ is **strictly decreasing** on $(0, 1)$, because its $L$-derivative has numerator $\frac{1}{2}\sinh^2 L\,[3\sinh(2L) - 2L(\cosh(2L)+2)] < 0$. Seed launch speed $x_0 = \delta^2$ from rest at cost $< 7\delta^2/r$, and iterate $z_{k+1} = (2 - r)x_k$, $y_k = z_{k+1}/r$, $L_k = \operatorname{atanh}(x_k/r)$ until $x_N > r/(2 - r) > 1 - 2\delta$. On each step, $x_k + y_k = 2\tanh L_k$ zeroes the $A(L_k)$ penalty identically, and because $z_{k+1} = (2 - r)x_k < x_k/r$ and $f_*$ decreases, every step satisfies
  $$C(x_k, y_k; L_k) = \frac{\delta}{r}\,f_*(x_k/r)\,(z_{k+1} - x_k) \;\le\; \frac{\delta}{r}\int_{x_k}^{z_{k+1}} f_*(s)\,ds. \tag{4.7}$$
  Telescoping gives $\le (\delta/r) C_{\lim}$ with zero Riemann-sum discretization error; adding the seed ($< 7\delta^2/r$) and terminal cost $F(x_N) \le 8\delta^2 \le 8\delta^2/r$ yields $\mathcal{E}^*(r)/\delta \le C_{\lim}/r + 16\delta/r$ for all $r \in (1/2, 1)$.
- **Matching general-chain lower bound (explicit endpoint estimate):** Restrict to chains of total cost $< 12\delta$ (since $C_{\lim} \le 12$), and fix any compact $[a, b] \subset (0, 1)$. Set $h := 6\sqrt{\delta}$ and take $\delta$ small enough that $h < \min(a, 1 - b)$ (so $a - 4\sqrt{\delta} > 0$ and $b + h < 1$). Using $A(L) \ge 1/2$ and $B(L) \ge 1$ gives $|y - x| < 4\sqrt{\delta}$ and $\tanh L < x + h$ on every swing, while $F(x_N) < 12\delta$ forces $x_N > b$. Define the clamped antiderivative $G(t) := \int_a^{\operatorname{clamp}_{[a,b]}(t)} f_*(s + h)\,ds$, and put $z := r y$. On any step with $G(z) > G(x)$, we have $x < b$ and $z > a$, so $z - x \le y - x < 4\sqrt{\delta}$ implies $x > a - 4\sqrt{\delta}$. Since $\tanh L < x + h < 1$, monotonicity of $B$ and $f_*$ yields
  $$4x B(L) \ge \frac{x}{x + h} f_*(x + h), \qquad G(z) - G(x) \le (z - x) f_*(x + h). \tag{4.8}$$
  Because $x \mapsto x/(x + h)$ increases on $(0, \infty)$ and $x > a - 4\sqrt{\delta} > 0$, AM–GM ($C(x, y; L) \ge B(L)(y - x)^2 \ge \frac{4\delta}{r^2} x(z - x) B(L) \ge 4\delta x(z - x) B(L)$) proves the telescoping step inequality
  $$c_\delta\big[G(z) - G(x)\big] \;\le\; \frac{C(x, y; L)}{\delta}, \qquad c_\delta := \frac{a - 4\sqrt{\delta}}{a + 2\sqrt{\delta}} \to 1 \quad (\delta \downarrow 0),$$
  whenever the numerator is positive; steps with $G(z) \le G(x)$ hold trivially since $C \ge 0$. (In Lean, `weak_loss_compact_lower` establishes the same bound with the slightly smaller explicit factor $\frac{1}{r^2}\frac{a - 4\sqrt{\delta}}{a + 6\sqrt{\delta}} \to 1$.) Induction over chain length yields $\liminf_{r\uparrow 1}\mathcal{E}^*(r)/\delta \ge \int_a^b f_*(u)\,du$; letting $a \downarrow 0, b \uparrow 1$ via monotone convergence completes the proof. $\square$

**Corollary 1 (Quartic Slenderness Asymptotic of the Linearized Model).** *In the $\alpha \downarrow 0$ slender limit of the linearized Housner model (1.1)–(1.2) with ideal rectangular-block restitution $1 - r = \frac{3}{2}\sin^2\alpha$, substituting $\mathcal{E}^*(r) \sim \frac{3}{2} C_{\lim}\sin^2\alpha$ into (1.3) gives*
$$I_A^* \;\sim\; \frac{3\pi C_{\lim}}{4}\,\frac{g\alpha^4}{p} \;\approx\; 12.96619\,\frac{g\alpha^4}{p} \qquad (\alpha \downarrow 0). \tag{4.9}$$
Thus, within the linearized rectangular-block model, multi-impact pumping lowers the minimum overturning Arias intensity by $\frac{3}{4} C_{\lim}\alpha^2 \approx 4.13\alpha^2$ relative to the 0-impact quadratic law $I_{A,0}^* = \pi g\alpha^2/p$.

---

## 5. Certified Storage Bounds, Outward-Rounded Witnesses, and Engineering Estimates

### 5.1 Theorem 6: Sharp Linear and Certified Quadratic Storage

**Theorem 6 (Sharp Linear and Certified Quadratic Storage).**
1. *On physical speeds $x, y \ge 0$, the sharp linear storage slope $k(r y - x) \le C(x, y; L)$ across all $L > 0$ is*
   $$k_{\text{phys}}(r) = \begin{cases} \dfrac{4(\sqrt{2} - 1)}{r}, & 0 < r \le \sqrt{2} - 1, \\[2.5mm] \dfrac{8(1 - r)}{1 + r^2}, & \sqrt{2} - 1 \le r < 1, \end{cases} \tag{5.1}$$
   *certifying the global floor $\mathcal{E}^*(r) \ge L_{\text{lin}}(r)$ ($L_{\text{lin}} = 2$ for $r \le \sqrt{2} - 1$, and $k_\infty - k_\infty^2/8$ for $r \ge \sqrt{2} - 1$), with exact weak-loss tightness $4 / C_{\lim} = 72.6873\%$ ($4 < C_{\lim}$ proved in Lean 4).*
2. *Any concave quadratic potential $W(x) = a x - b x^2$ ($b < 2$) satisfying the subcritical step inequality*
   $$Q_{a,b}(x, y; L) := C(x, y; L) - \big[W(ry) - W(x)\big] \;\ge\; 0 \qquad (\forall x \in [0, 1],\; 0 \le y \le 1/r,\; L > 0) \tag{5.2}$$
   *certifies the exact global floor*
   $$\mathcal{E}^*(r) \;\ge\; L_{\text{quad}}(a, b) := 2 - \frac{(4 - a)^2}{4(2 - b)}. \tag{5.3}$$

*Proof:*
**Linear storage sufficiency and sharpness.** Global sufficiency of $k_{\text{phys}}(r)$ is proved in Lean 4 (`linear_storage_all_real`, `linear_storage_physical_branch`, `linear_storage_physical_all`, `linear_certificate_global_floor`) using $3\sinh u < u(\cosh u + 2)$ and clipped terminal minimization $\inf_{x \ge 0}\{kx + F(x)\} = k - k^2/8$ ($0 \le k \le 4$) or $2$ ($k \ge 4$). For **sharpness** of $k_{\text{phys}}(r)$, let $L \to \infty$ so $A, B, \tanh L \to 1$ and $C_\infty(x, y) := \lim_{L\to\infty} C(x, y; L) = 2(x - 1)^2 + 2(y - 1)^2$. Completing squares gives
$$C_\infty(x, y) - k(r y - x) = 2(x - 1 + k/4)^2 + 2(y - 1 - k r/4)^2 + k(1 - r) - \frac{k^2}{8}(1 + r^2).$$
For $r \ge \sqrt{2} - 1$, the unconstrained minimizer has $x^* = 1 - k_\infty(r)/4 = \frac{r^2 + 2r - 1}{1 + r^2} \ge 0$ and $y^* = 1 + k_\infty(r) r / 4 > 1 > 0$, forcing $k \le k_\infty(r) = 8(1 - r)/(1 + r^2)$. For $0 < r \le \sqrt{2} - 1$, evaluating on physical speeds with $x = 0$ gives $C_\infty(0, y) - k r y = 2 y^2 - (4 + k r)y + 4$, which is nonnegative for all $y \ge 0$ iff $(4 + kr)^2 \le 32$, i.e., $k \le 4(\sqrt{2} - 1)/r$.

**Quadratic overshoot truncation.** Because $W(x) + F(x) \to -\infty$ as $x \to +\infty$ when $b > 0$, unrestricted minimization over $x \ge 0$ fails. If a finite chain first reaches post-impact speed $r y \ge 1$ on some step from $x \in [0, 1]$, truncate the chain there (discarding all subsequent nonnegative-cost legs) and replace that final pre-impact speed $y$ by $1/r \ge 1$. Whenever $x \le 1$ and $y \ge 1$, $A(L) \le B(L)$ gives
$$\partial_y C(x, y; L) = 2A(L)(x + y - 2\tanh L) + 2B(L)(y - x) \ge 4A(L)(y - \tanh L) > 0,$$
so replacing $y$ by $1/r$ cannot raise the swing cost (Lean: `C_swing_mono_ge_one`) and lands at terminal speed $1 \in [0, 1]$ where $F(1) = 0$. Now every retained speed lies in $[0, 1]$, where telescoping (5.2) and completing the square in $W(x) + F(x) = (2 - b)x^2 + (a - 4)x + 2 \ge L_{\text{quad}}(a, b)$ yields (5.3) (Lean: `quad_cert_chain_lower_bound`). $\square$

### 5.2 Cancellation-Free Determinant and Outward-Rounded `mpmath.iv` Witness Protocol

Writing $Q_{a,b}(x, y; L) = (x, y, 1)\,M(L)\,(x, y, 1)^\top$ as a $3 \times 3$ symmetric quadratic form yields a **rank-2 multilinearity identity** that eliminates all $A^2, B^2$ cancellation in $\det M(L)$:
$$\Delta_1(L) = A + B - b, \qquad \Delta_2(L) = 4AB + b(r^2 - 1)(A + B) - b^2 r^2,$$
$$\frac{\det M(L)}{A(L)B(L)m(L)} = 4\big(a(1 - r) - b(1 - r^2)m(L)\big) - \frac{a^2(1 - r)^2}{4 A(L) m(L)} - \frac{\big(a(1 + r) - 4 b r m(L)\big)^2}{4 B(L) m(L)}, \tag{5.4}$$
which has finite positive limits at **both** endpoints: $\frac{2}{3}a(1 - r + r^2)(k^*(r) - a)$ as $L \to 0^+$, and $A, B, m \to 1$ as $L \to \infty$.

Every displayed upper and lower bound in Tables 1 and 2 is deterministically regenerated and certified by [`code/certify_outward_bounds.py`](code/certify_outward_bounds.py) using genuine directed-rounding interval arithmetic (`mpmath.iv`, 60–80 decimal digits) and archived in [`code/certified_witnesses.json`](code/certified_witnesses.json):
1. **Outward-rounded feasible upper bounds ($U_{\text{feas}}, U_{N=1}, U_{N=5}, U_{N=10}$):** Each witness chain is stored as exact finite-decimal tokens $(y_k, L_k)$ paired with exact rational $r$. Launch speeds $x_0 = 0$ and $x_{k+1} = r y_k$ are derived directly from those tokens so impact resets match identically (never using independently rounded start/end speeds). An 80-digit `mpmath.iv` evaluator encloses $S = \sum_{k=0}^{N-1} C(x_k, y_k; L_k) + F(x_N)$ via directed-rounding interval exponentials and interval squares, certifying $\sinh L_k\cosh L_k - L_k > 0$ rigorously (with a certified positive-term Taylor fallback for small $L_k$), and rounds $\sup[S]$ strictly **upward** to the published decimal. Every archived upper bound additionally verifies $\sup[S] + 2(1 - x_N)_+ \eta + \eta^2/2 \le U_{\text{pub}}$ for $\eta = 10^{-10}$, certifying the energy of a concrete **finite-time** overturning waveform.
2. **Outward-rounded certified lower bounds ($L_{\text{lin}}, L_{\text{cert}}$) and tightness ($L/U$):** Exact rational $L_{\text{lin}}(r)$ and exact rational quadratic witnesses $(a, b) \in \mathbb{Q}^2$—each verified for all $L \in (0, \infty)$ via 60-digit `mpmath.iv` enclosures on $(0, L_{\min}]$, bisected $[L_{\min}, L_{\max}]$, and $[L_{\max}, \infty)$—are rounded strictly **downward**. Every reported tightness percentage $L_{\text{cert}}/U_{\text{feas}}$ is computed from the **two published outward-rounded endpoints** and rounded strictly **downward** ($88.94\%$–$97.75\%$ across $r \in [0.60, 0.95]$).
3. **Independent RK4 cross-check:** Integrating (1.1) with 200 RK4 substeps/swing on every archived Table 1 witness token corroborates boundary residuals $\le 5.11\times 10^{-9}$, energy discrepancies $\le 3.77\times 10^{-11}$, and strict interior positivity $\min\phi \ge 8.61\times 10^{-11} > 0$. (In Figure 1(a), curves connecting discrete certified grid points are piecewise-linear interpolants.)

### 5.3 Certified Lower–Upper Brackets and Baseline Comparisons

**Table 1.** *Outward-rounded certified brackets regenerated by `mpmath.iv` (`code/certify_outward_bounds.py`, archived in `code/certified_witnesses.json`). Lower bounds $L_{\text{lin}}$ and $L_{\text{cert}}$ (Lean 4 Theorem 3 exact on $r \le 0.50$; Lean 4 Theorem 6 + 60-digit all-$L$ `mpmath.iv` proofs on $r > 0.50$) are rounded **downward**; upper bounds $U_{\text{feas}}$ (with witness impact count $N_w$) and $U_{N=1,5,10}$ are evaluated from exact finite-decimal tokens $(y_k, L_k)$ in 80-digit `mpmath.iv` and rounded **upward**; tightness $L_{\text{cert}}/U_{\text{feas}}$ is rounded **downward** from the two published endpoints.*

| $r$ | $L_{\text{lin}}$ (dn) | $L_{\text{cert}}$ (dn) | $U_{\text{feas}}$ (up) | $U_{N=1}$ (up) | $U_{N=5}$ (up) | $U_{N=10}$ (up) | Cert. $L/U$ (dn) | IV Boxes | Exact Rational Witness $(a, b) \in \mathbb{Q}^2$ ($N_w$) |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 0.30 | 2.00000 | **2.00000** | 2.00000 | 2.00000 | 2.00000 | 2.00000 | **100.00%** | — | Lean Theorem 3, exact $\mathcal{E}^* = 2$ (0) |
| 0.40 | 2.00000 | **2.00000** | 2.00000 | 2.00000 | 2.00000 | 2.00000 | **100.00%** | — | Lean Theorem 3, exact $\mathcal{E}^* = 2$ (0) |
| 0.50 | 1.92000 | **2.00000** | 2.00000 | 2.00000 | 2.00000 | 2.00000 | **100.00%** | — | Lean Theorem 3, exact $\mathcal{E}^* = 2$ (0) |
| 0.60 | 1.66089 | **1.86472** | 1.90764 | 1.94116 | 1.90764 | 1.90764 | **97.75%** | 42,696 | $(1263/400,\; 3441/5000)$ (4) |
| 0.70 | 1.28642 | **1.52008** | 1.60813 | 1.82601 | 1.63335 | 1.60847 | **94.52%** | 35,712 | $(22781/10000,\; 911/2000)$ (9) |
| 0.75 | 1.07520 | **1.29439** | 1.39123 | 1.76397 | 1.46268 | 1.39695 | **93.03%** | 11,194 | $(2307/1250,\; 711/2000)$ (12) |
| 0.80 | 0.85663 | **1.04629** | 1.14196 | 1.70268 | 1.29034 | 1.17279 | **91.62%** | 11,418 | $(7141/5000,\; 1331/5000)$ (16) |
| 0.85 | 0.63599 | **0.78497** | 0.87242 | 1.64333 | 1.12650 | 0.95345 | **89.97%** | 10,250 | $(1289/1250,\; 373/2000)$ (21) |
| 0.90 | 0.41756 | **0.51896** | 0.58343 | 1.58652 | 0.97661 | 0.75458 | **88.94%** | 8,004 | $(659/1000,\; 579/5000)$ (55) |
| 0.95 | 0.20472 | **0.25499** | 0.28416 | 1.53248 | 0.84280 | 0.58347 | **89.73%** | 1,684 | $(157/500,\; 107/2000)$ (137) |

**Comparison with DeJong (2012) bang-bang resonant waves.** Optimizing constant-amplitude sub-uplift bang-bang square waves $|u| \equiv U \in (\frac{1-r^2}{1+r^2}, 1)$ [9] switching sign at every peak and impact requires **1.34× to 1.56× more Arias energy** than our certified outward-rounded $U_{\text{feas}}$ across $r \in [0.60, 0.95]$ ($2.9726$ vs. $1.90764$ at $r = 0.60$; $1.5721$ vs. $1.14196$ at $r = 0.80$; $0.3859$ vs. $0.28416$ at $r = 0.95$), because a flat square wave wastes $L^2$ energy away from the impact-synchronized $\cosh/\sinh$ adjoint kernels.

### 5.4 Slender-Model Arias Intensity Estimates for Representative Geometries

**Table 2.** *Slender-model Arias intensity estimates $I_A$ (m/s) for representative geometries under the linearized Housner model with exact rational rectangular restitution $r = 1 - \frac{3 b^2}{2(b^2 + h^2)}$ ($g = 9.81\text{ m/s}^2$), propagating $\alpha = \arctan(b/h)$, $p = \sqrt{3g/(4R)}$, $\pi g\alpha^2/(2p)$, and archived witness chains at the geometry-derived $r$ in 80-digit `mpmath.iv`. Lower bounds $I_{A,\text{lin}}$ and guaranteed model reduction quotients $I_{A,0}/I_{A,\text{feas}}$ are rounded **downward**; feasible upper bounds $I_{A,N=5}, I_{A,N=10}, I_{A,\text{feas}}$ (with witness impact count $N_w$) are rounded **upward** ($I_{A,\text{lin}} \le I_A^* \le I_{A,\text{feas}}$). †Slender-model extrapolations ($\alpha = 0.540$ and $0.381$ rad lie outside the small-angle linear regime).*

| Geometry ($b \times h$, half-dims in m) | $\alpha$ (rad) | $p$ ($\text{s}^{-1}$) | $r$ | $I_{A,0}$ (0-imp) | $I_{A,\text{lin}}$ (LB dn) | $I_{A,N=5}$ (UB up) | $I_{A,N=10}$ (UB up) | $I_{A,\text{feas}}$ (UB up, $N_w$) | $I_{A,0}/I_{A,\text{feas}}$ (dn) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Dry nuclear fuel cask† ($1.50 \times 2.50$) | 0.540 | 1.59 | 0.6029 | 5.6659 | 4.6778 | 5.3887 | 5.3887 | 5.3887 (4) | 1.05× |
| Data-center server rack† ($0.40 \times 1.00$) | 0.381 | 2.61 | 0.7931 | 1.7072 | 0.7571 | 1.1215 | 1.0278 | 1.0086 (14) | 1.69× |
| Precarious balanced rock ($0.45 \times 1.50$) | 0.291 | 2.17 | 0.8761 | 1.2078 | 0.3147 | 0.6319 | 0.5111 | 0.4409 (41) | 2.73× |
| Unreinforced masonry parapet ($0.15 \times 0.60$) | 0.245 | 3.45 | 0.9118 | 0.5363 | 0.0983 | 0.2531 | 0.1908 | 0.1372 (57) | 3.90× |
| Tall rocking bridge pier ($1.50 \times 6.00$) | 0.245 | 1.09 | 0.9118 | 1.6958 | 0.3110 | 0.8001 | 0.6032 | 0.4336 (57) | 3.91× |
| Parthenon Doric column ($0.95 \times 5.20$) | 0.181 | 1.18 | 0.9516 | 0.8530 | 0.0845 | 0.3578 | 0.2470 | 0.1178 (124) | 7.24× |

For the Parthenon Doric column ($\alpha = 0.181$ rad), the certified model reduction quotient is $I_{A,0}/I_{A,\text{feas}} \ge 7.24\times$ at witness impact count $N_w = 124$, whereas the stockier cask ($\alpha = 0.540$) and rack ($\alpha = 0.381$) are explicitly marked as slender-model extrapolations.

---

## 6. Numerical Shooting for the Nonlinear Housner Equations, Lean Formalization Map, and Scope

### 6.1 Numerical Shooting for the Nonlinear Housner Equations

To assess finite-angle discrepancies beyond the linearized model (1.1), [`code/verify_nonlinear_multi.py`](code/verify_nonlinear_multi.py) computes numerical stationary candidates via Pontryagin shooting for the exact nonlinear Housner ODE $\theta'' = -\sin(\alpha - \theta) + u_g \cos(\alpha - \theta)$ (stationary control $u_g^* = p_2 \cos(\alpha - \theta)$, boundary residuals $< 10^{-11}$, strict interior $\theta > 0$ checked on all swings) across three benchmark families:
1. **0-impact nonlinear shooting ($\alpha \in [0.05, 0.40]$ rad):** In $\int (a_g/g)^2\,d\tau$, numerical shooting agrees with $2\tan^2\alpha$ to $-0.010\%$ ($\alpha = 0.05$), $-0.163\%$ ($\alpha = 0.20$), and $-0.733\%$ ($\alpha = 0.40$ rad; $+0.16\%$ to $+10.90\%$ vs. $2\alpha^2$).
2. **Fixed-seed 1-impact crossover ($\varepsilon = 0.015$):** Evaluating the nonlinear 1-impact competitor from rest at fixed seed $\varepsilon = 0.015$ (linear crossover $r_c(\varepsilon) = 0.50188$), the finite-angle shift $r_{c,\text{NL}}(\alpha) - r_{c,\text{lin}}(\varepsilon)$ is $+2.8\times 10^{-6}$ ($\alpha=0.05$), $+1.3\times 10^{-5}$ ($\alpha=0.10$), $+6.7\times 10^{-5}$ ($\alpha=0.20$), $+2.2\times 10^{-4}$ ($\alpha=0.30$), and $+5.5\times 10^{-4}$ ($\alpha=0.40$ rad).
3. **Prescribed multi-impact vanishing-$A$ chains ($\alpha \in [0.10, 0.35]$ rad):** Solving the nonlinear 2-point BVP on each swing of the prescribed vanishing-$A$ chains under rectangular restitution $r(\alpha) = 1 - \frac{3}{2}\sin^2\alpha$ gives Table 3.

**Table 3.** *Numerical shooting for the nonlinear Housner equations along prescribed vanishing-$A$ chains ($r(\alpha) = 1 - \frac{3}{2}\sin^2\alpha$, strict interior $\theta > 0$ checked on all swings, `code/verify_nonlinear_multi.py`).*

| $\alpha$ (rad) | $r(\alpha)$ | Impacts $N$ | $E_{\text{NL}} / ((1-r)\alpha^2)$ | $E_{\text{lin}} / ((1-r)\alpha^2)$ | $E_{\text{NL}} / ((1-r)\tan^2\alpha)$ | NL vs. Lin ($\alpha^2$ / $\tan^2$) | Max BC err |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 0.10 | 0.9850 | 372 | 6.1264 | 6.0720 | 6.0856 | **+0.90% / +0.22%** | $9.7\times 10^{-12}$ |
| 0.15 | 0.9665 | 167 | 5.9347 | 5.8227 | 5.8458 | +1.92% / +0.40% | $9.8\times 10^{-12}$ |
| 0.20 | 0.9408 | 91 | 6.0306 | 5.8335 | 5.8704 | +3.38% / +0.63% | $9.9\times 10^{-12}$ |
| 0.25 | 0.9082 | 50 | 6.3739 | 6.0550 | 6.1100 | +5.27% / +0.91% | $8.1\times 10^{-12}$ |
| 0.30 | 0.8690 | 29 | 6.5515 | 6.0838 | 6.1620 | +7.69% / +1.29% | $5.0\times 10^{-12}$ |
| 0.35 | 0.8236 | 18 | 6.8233 | 6.1701 | 6.2730 | +10.59% / +1.67% | $3.5\times 10^{-12}$ |

These sampled numerical results are consistent with a relative $O(\alpha^2)$ discrepancy over the tested chains (within $+0.90\%$, or $+0.22\%$ under $\tan^2\alpha$ normalization, at $\alpha = 0.10$ rad across 372 impacts). A nonlinear global threshold, weak-loss limit, or uniform error bound requires a separate proof and remains open.

### 6.2 Manuscript-to-Lean Declaration Map and Reproducibility

**Table 4.** *Manuscript-to-Lean declaration map for the pinned `RockingOverturning/` codebase (`leanprover/lean4:v4.34.1`, base commit `0a7aa4d`; 33 declarations audited via `#print axioms` in [`scripts/check-axioms.sh`](scripts/check-axioms.sh) depending solely on `{propext, Classical.choice, Quot.sound}`, zero `sorry`), explicitly separating kernel-checked theorems from manuscript-level analytical proofs and `mpmath.iv` numerical certificates.*

| Manuscript Claim | Pinned Lean 4 Declarations (`RockingOverturning/`) | Formal Scope & Manuscript / Numeric Bridge |
|---|---|---|
| Theorem 1: 0-impact floor & amplitude-capped bound | `Core.lean`: `zero_impact_moment_identity`, `zero_impact_finite_time_floor`, `zero_impact_strict_floor`, `zero_impact_extremal_properties`, `zero_impact_pga_arias_bound` | Lean proves moment identity, strict floor, extremal ODE, & capped lower bound; manuscript proves finite-time & capped recovery. |
| Theorem 2: single-swing projection & interior positivity | `Core.lean`: `single_swing_moment_identities`, `single_swing_energy_lower_bound`; `ExcursionPositivity.lean`: `projected_swing_ode_and_energy`, `projected_swing_strictly_positive` | Lean proves lower bound, exact attainment, & strict interior $\phi > 0$ on $(-L, L)$; manuscript proves $L^2$ uniqueness via orthogonal projection. |
| Proposition 1 & Bellman selection | `Core.lean`: `unguarded_bellman_admits_zero` (on $x \in [0, 1)$), `telescoping_chain_lower_bound` | Lean proves zero-cost degeneracy & finite-chain telescoping; Proposition 1 backward-chain reduction & Remark 1 Zeno proof are manuscript proofs. |
| Theorem 3: $r_c = 1/2$ global phase transition | `PhaseTransition.lean`: `completed_square_swing_lower`, `Q_half_nonneg`, `bellman_step_below_half`, `phase_transition_below_half_general`, `phase_transition_below_half`, `phase_transition_above_half_strict` | Lean proves global finite-chain floor ($r \le 1/2$) & strict 1-impact beating ($r > 1/2$); Proposition 1 lifts to countable-excursion histories. |
| Theorem 4: local pumping & $\sqrt{3} - 1$ threshold | `Certificates.lean`: `small_amp_local_pump_lower`, `small_amp_local_pump_sharp`, `sub_uplift_optimal_pump_threshold`, `sub_uplift_bang_bang_amplifies` | Lean proves global lower bound, equality for $r \in (1/2, 1), x > 0$ in pumping direction ($x < r y$), and both sub-uplift criteria. |
| Theorem 5 & Corollary 1: weak-loss limit & quartic law | `WeakLossLimit.lean`: `C_lim_integrable`, `four_lt_C_lim`, `weak_loss_step_lower`, `weak_loss_step_localization`, `weak_loss_step_upper`, `quartic_slenderness_scaling`; `WeakLossAsymptotics.lean`: `weak_loss_nonasymptotic_upper`, `weak_loss_tendsto_C_lim` | Lean proves `infChainEnergy r / (1 - r) → C_lim` & algebraic quartic identity; 60-digit quadrature & monotone Riemann enclosure evaluate $C_{\lim}$. |
| Theorem 6: sharp linear & quadratic storage | `Certificates.lean`: `linear_storage_all_real`, `linear_storage_physical_branch`, `linear_storage_physical_all`, `linear_certificate_global_floor`, `quad_cert_chain_lower_bound`; `Core.lean`: `C_swing_mono_ge_one` | Lean proves both slope branches, overshoot clipping, & chain bounds; manuscript proves $k_{\text{phys}}$ sharpness; 60/80-digit `mpmath.iv` certifies witnesses. |

- **Reproducibility scripts:** `./papers/06-rocking-overturning/scripts/check-axioms.sh` audits all 33 core Lean 4 declarations via `#print axioms`; `./papers/06-rocking-overturning/scripts/run-benchmarks.sh` runs `verify_rocking.py`, `verify_nonlinear_multi.py`, and (when `mpmath` is available, e.g. via `nix develop`) `certify_outward_bounds.py` to regenerate `code/certified_witnesses.json`.

### 6.3 Scope and Limitations

1. **Linearized vs. nonlinear multi-impact dynamics:** All global theorems (Theorems 1–6, Proposition 1, and Corollary 1) govern the **linearized** pure-rocking Housner model (1.1)–(1.2). While Section 6.1 finds numerical shooting results consistent with a relative $O(\alpha^2)$ discrepancy over the sampled angles and prescribed chains, a nonlinear global threshold, weak-loss limit, or uniform error bound remains open.
2. **Restitution law and stocky blocks:** Under Housner's ideal rectangular restitution $r = 1 - \frac{3}{2}\sin^2\alpha$, $r = 1/2$ occurs at $\alpha = \arcsin(1/\sqrt{3}) \approx 0.6155$ rad, outside the slender regime. Thus Theorem 3 ($r_c = 1/2$) is primarily a sharp theorem for independently variable impact loss (e.g., damped or compliant bases), whereas Theorem 5 ($r \uparrow 1$) directly governs slender rigid blocks, and the cask ($\alpha = 0.540$) and rack ($\alpha = 0.381$) rows in Table 2 are slender-model extrapolations.
3. **Unconstrained $L^2$ worst case vs. realistic ground motions:** Because $\mathcal{E}^*(r)$ optimizes over arbitrary $L^2$ waveforms and unbounded impact counts, the weak-loss regime at $r = 0.95$ uses $O(1/(1-r)) \sim 100+$ synchronized cycles (see $N_w = 124$ for the Parthenon column in Table 2). Real earthquakes are finite-duration and band-limited; accordingly, Tables 1 and 2 report finite-impact upper bounds ($N = 1, 5, 10$) alongside the global lower floor.
4. **Pure rocking without sliding, bouncing, or vertical excitation:** Base sliding, uplift-induced bouncing, 3D rocking, and vertical ground acceleration are excluded from (1.1)–(1.2) and represent natural directions for future certified bounds.

---

## References

1. Housner, G. W. (1963). The behavior of inverted pendulum structures during earthquakes. *Bull. Seismol. Soc. Am.*, 53(2), 403–417.
2. Hogan, S. J. (1989). On the dynamics of rigid-block motion under harmonic forcing. *Proc. R. Soc. Lond. A*, 425(1869), 441–476.
3. Makris, N. & Roussos, Y. (2000). Rocking response of rigid blocks under near-source ground motions. *Géotechnique*, 50(3), 243–262.
4. Zhang, J. & Makris, N. (2001). Rocking response of free-standing blocks under cycloidal pulses. *J. Eng. Mech.*, 127(5), 473–483.
5. Voyagaki, E., Psycharis, I. N. & Mylonakis, G. (2013). Rocking response and overturning criteria for free standing rigid blocks to single-lobe pulses. *Soil Dyn. Earthq. Eng.*, 46, 85–95.
6. Lenci, S. & Rega, G. (2005). Heteroclinic bifurcations and optimal control in the nonlinear rocking dynamics of generic and slender rigid blocks. *Int. J. Bifurc. Chaos*, 15(6), 1901–1918.
7. Lenci, S. & Rega, G. (2006). A dynamical systems approach to the overturning of rigid blocks under harmonic excitation: optimal control and anti-control. *Int. J. Non-Linear Mech.*, 41(6–7), 783–796.
8. Lenci, S. & Rega, G. (2005). Dimension reduction and optimal control of overturning thresholds of rigid blocks. *Nonlinear Dyn.*, 40, 297–317.
9. DeJong, M. J. (2012). Amplification of rocking due to horizontal ground motion. *Earthquake Spectra*, 28(4), 1405–1421.
10. Dimitrakopoulos, E. G. & DeJong, M. J. (2012). Revisiting the rocking block: closed-form solutions and similarity laws. *Proc. R. Soc. A*, 468(2144), 2294–2318.
11. Dimitrakopoulos, E. G. & Fung, E. D. W. (2016). Closed-form rocking overturning conditions for a family of pulse ground motions. *Proc. R. Soc. A*, 472(2196), 20160662.
12. Nabeshima, K., Taniguchi, R., Kojima, K. & Takewaki, I. (2016). Closed-form overturning limit of rigid block under critical near-fault ground motions. *Front. Built Environ.*, 2, 9.
13. Casapulla, C. & Maione, A. (2017). Critical response of free-standing rocking blocks to the intense phase of an earthquake. *Int. Rev. Civ. Eng.*, 8(1), 1–10.
14. Charalampakis, A. E., Dimitrakopoulos, E. G. & Tsiatas, G. C. (2022). Exact overturning criteria for the nonlinear rocking block. *Earthq. Eng. Struct. Dyn.*, 51(9), 2051–2068.
15. Lachanas, C. G. & Vamvatsikos, D. (2022). Rocking incremental dynamic analysis. *Earthq. Eng. Struct. Dyn.*, 51(3), 688–703.
16. Lachanas, C. G., Vamvatsikos, D. & Dimitrakopoulos, E. G. (2023). Intensity measures as interfacing variables versus response proxies: The case of rigid rocking blocks. *Earthq. Eng. Struct. Dyn.*, 52(6), 1722–1739.
17. Drenick, R. F. (1970). Model-free design of aseismic structures. *J. Eng. Mech. Div.*, 96(4), 483–493.
18. Willems, J. C. (1972). Dissipative dynamical systems, Part I: General theory. *Arch. Rational Mech. Anal.*, 45(5), 321–351.
19. Chu, S., Giouvanidis, A. I., Loong, C. N. & Dimitrakopoulos, E. G. (2025). New perspectives in causal relationships between the response of a rocking block and intensity measures via ensemble machine learning methodologies. *Earthq. Eng. Struct. Dyn.*, 54(14), 3576–3593.
20. Nodargi, N. A. & Bisegna, P. (2026). Efficiency of seismic intensity measures for the overturning fragility analysis of rocking rigid blocks. *Earthq. Eng. Struct. Dyn.*, 55(6), 1434–1448.
