# Exact Minimum Arias Intensity for a Coulomb Friction-Pendulum Base Isolator: First-Order Reversal Cascade, Weak-Friction Asymptotics, and the Factor-of-Two Breakdown of Equivalent Linearization

**Federico Carrone¹˒², Bautista Chesta¹˒², and Diego Kingston¹˒²**

*¹ Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina*  
*² Stabileo*

## Abstract

We determine the minimum Arias intensity required to drive a Coulomb friction-pendulum base isolator from rest to a prescribed displacement. The result holds over all square-integrable excitations and free durations, including Filippov trajectories with infinitely many sliding intervals. Exact half-cycle costs and a Bellman inequality reduce the minimum to a sequence indexed by reversal count. As normalized friction decreases, the optimal count increases through an infinite sequence of first-order transitions. At each threshold, two adjacent branches attain the minimum and have distinct first-reversal amplitudes. Monotone loading is strictly optimal above the first threshold, $\mu_c = 0.3731513993546\ldots$, and coexists with a one-reversal solution at equality. In the weak-friction limit, the exact minimum is asymptotic to $16\mu/\pi$, twice the Den Hartog equivalent-linear prediction.

---

## 1. Problem Formulation and Literature Context

### 1.1 Normalized Friction-Pendulum Dynamics and Unrestricted Filippov Class

Consider a spherical friction-pendulum seismic base isolator (FPS) [1, 2] supporting a rigid superstructure mass $m$ on a spherical sliding dish of effective radius $R$ and dry Coulomb friction coefficient $\mu_f > 0$. Under small-angle spherical-dish linearization ($\sin\theta \approx x_{\text{phys}}/R$), normalizing dimensionless time $\tau := \omega_0 t$ with pendulum frequency $\omega_0 := \sqrt{g/R}$ ($T_{\text{iso}} = 2\pi/\omega_0$), displacement $x(\tau) := x_{\text{phys}}(t)/D$, and ground acceleration $u(\tau) := -a_g(t)/(\omega_0^2 D)$ yields the one-parameter Filippov differential inclusion
$$\ddot x(\tau) + x(\tau) + f(\tau) = u(\tau), \qquad f(\tau) \in \mu\,\operatorname{Sgn}(\dot x(\tau)) \quad\text{a.e.}, \tag{1}$$
governed solely by the dimensionless friction parameter $\mu := \mu_f R / D > 0$, where $\operatorname{Sgn}(v) = \{+1\}$ for $v > 0$, $\{-1\}$ for $v < 0$, and $[-1, 1]$ for $v = 0$ (modeling static sticking inside the deadband $|x| \le \mu$). The dimensionless $L^2$ control energy maps directly to physical Arias intensity $I_A := \frac{\pi}{2g}\int_0^{T_{\text{phys}}} a_g(t)^2\,dt$:
$$\mathcal{E}[u] := \int_0^T u(\tau)^2\,d\tau = \frac{2g}{\pi \omega_0^3 D^2}\,I_A, \qquad I_A = \frac{\pi}{2}\,g^{1/2}\,R^{-3/2}\,D^2\,\mathcal{E}[u]. \tag{2}$$

We formulate the problem over the **unrestricted** Filippov–Sobolev admissible class $\mathcal{A}(\mu)$ consisting of all triples $(T, u, x)$ with free duration $T > 0$, excitation $u \in L^2(0, T)$, and trajectory $x \in W^{2,2}(0, T)$ solving (1) for some measurable selection $f \in \mu\operatorname{Sgn}(\dot x)$ a.e., starting from rest $(x(0), \dot x(0)) = (0, 0)$ and satisfying the displacement-only terminal condition $|x(T)| \ge 1$ (with no restriction on terminal velocity $\dot x(T)$ and no finite-reversal assumption). Define the unrestricted variational infimum
$$\mathcal{E}^*(\mu) := \inf_{(T, u, x) \in \mathcal{A}(\mu)} \int_0^T u(\tau)^2\,d\tau. \tag{3}$$
Below we construct a candidate branch family $\{E_K(\mu)\}_{K \ge 0}$ indexed by reversal count and prove in Theorem 4 that $\mathcal{E}^*(\mu) = \inf_{K \ge 0} E_K(\mu)$ is attained by a finite-reversal $W^{2,2}$ trajectory.

### 1.2 Literature Context

Classical studies span Den Hartog's steady-state harmonic analysis of Coulomb damping [3] (equivalent viscous damping $\zeta_{\text{eq}}(\mu) = 2\mu/\pi$), Drenick's linear critical-excitation floor [4] ($\mathcal{E}_{\text{visc}}^* = 4\zeta$, yielding the Den Hartog equivalent-linear estimate $\mathcal{E}_{\text{DH}}(\mu) = 8\mu/\pi$), Westermo's periodic sliding analysis [5], FPS pulse-response and modern double/conical bearing optimization and vertical-coupling studies [6–11], and Takewaki–Kojima's impulsive critical-excitation framework [12–15] (where Dirac impulses carry infinite $L^2$ energy). Despite a century of nonlinear vibration theory, the exact global solution to the free-duration, unrestricted $L^2$ multi-reversal problem (1)–(3) appears to have remained open.

---

## 2. Sharp $W^{2,2}$ Half-Cycle Theory and Zero-Reversal Floor

We first derive the exact minimum $L^2$ cost of a single sliding component $(a, b)$ in the Sobolev space $W^{2,2}(a, b)$, requiring neither $C^2$ smoothness nor control continuity.

**Theorem 1 (Sharp $W^{2,2}$ Single Half-Cycle Solution).** *Fix $\mu > 0$, an interval $(a, b)$ of length $h := b - a > 0$, $u \in L^2(a, b)$, and $x \in W^{2,2}(a, b)$ satisfying $\ddot x + x + \mu = u$ a.e., $\dot x > 0$ on $(a, b)$, and $\dot x(a) = \dot x(b) = 0$. Set $p := x(a) + \mu$, $q := x(b) + \mu$, $S := p + q = x(a) + x(b) + 2\mu$, and $d := q - p = x(b) - x(a) > 0$.*
1. *For every $h > 0$ (regardless of the sign of $S$),*
   $$\int_a^b u^2\,dt \;\ge\; C_{\text{fric}}(h) := S^2\,\frac{1 - \cos h}{h + \sin h} + d^2\,\frac{1 + \cos h}{h - \sin h}, \tag{4}$$
   *with transversality derivative*
   $$C_{\text{fric}}'(h) = \frac{4h\sin h}{(h^2 - \sin^2 h)^2}(qh - p\sin h)(ph - q\sin h).$$
2. *If $h \ge \pi$ and $S \ge 0$, then $\int_a^b u^2\,dt \ge \frac{2}{\pi} S^2$.*
3. *Whenever $S \ge 0$, the sharp free-duration lower bound is*
   $$C_{\text{half}}^*(x(a), x(b); \mu) := \begin{cases} \dfrac{2q(q - p\cos h_*)}{h_*}, & p > 0 \;\text{(Regime I)}, \\[8pt] \dfrac{2}{\pi} S^2, & p \le 0 \text{ and } S \ge 0 \;\text{(Regime II)}, \end{cases} \tag{5}$$
   *where $h_* = \operatorname{sinc}^{-1}(p/q) \in (0, \pi)$ (in Regime II, $S \ge 0$ and $d > 0$ force $2q = S + d > 0$). Both bounds are attained by smooth arcs with strict interior velocity positivity $\dot x^* > 0$: $u^*(t) = \frac{2q}{h_*}\sin(h_* - t)$ on $[0, h_*]$ in Regime I, and $u^*(t) = \frac{2S}{\pi}\sin t$ on $[0, \pi]$ in Regime II.*
4. *If $S < 0$, then $x(b) + x(a) < -2\mu < 0$ and $x(b)^2 - x(a)^2 = (x(b) - x(a))(x(b) + x(a)) < 0$, so the arc strictly decreases $|x|$. Reflection $(x, u) \mapsto (-x, -u)$ transfers all statements to downward arcs ($\dot x < 0$, $\ddot x + x - \mu = u$ a.e.).*

*Proof.* Translate $(a, b)$ to $(0, h)$ and write $y = x + \mu$, $v = \dot x$, using the absolutely continuous representatives of $y$ and $v$. Since $v$ is continuous, $y$ is $C^1$ with classical derivative $v$ (including one-sided endpoint derivatives), $v(0) = v(h) = 0$, $d = q - p > 0$, and $v' + y = u$ a.e.

For every smooth $\phi$ satisfying $\phi'' + \phi = 0$, the product $v\phi - y\phi'$ is absolutely continuous with a.e. derivative $(v\phi - y\phi')' = v'\phi - y\phi'' = u\phi$. The fundamental theorem for absolutely continuous functions gives
$$\int_0^h u\phi\,dt = [v\phi - y\phi']_0^h = -q\phi'(h) + p\phi'(0).$$
For $\phi_c(t) = \cos(t - h/2)$ and $\phi_s(t) = \sin(t - h/2)$, these moments equal $S\sin(h/2)$ and $-d\cos(h/2)$, respectively. By parity on the centered interval, $\phi_c$ and $\phi_s$ are orthogonal in $L^2(0, h)$ with positive squared norms $(h + \sin h)/2$ and $(h - \sin h)/2$; orthogonal projection in $L^2(0, h)$ yields (4).

For $h \ge \pi$ and $S \ge 0$, apply the same product rule on $[h - \pi, h]$ with $\phi(t) = \sin(h - t)$. Because $\phi$ vanishes at **both** endpoints $h - \pi$ and $h$, no rest condition at $h - \pi$ is needed; since $\phi'(h) = -1$ and $\phi'(h - \pi) = 1$,
$$\int_{h - \pi}^h u(t)\sin(h - t)\,dt = q + y(h - \pi) \ge q + p = S$$
by monotonicity of $y$. Cauchy–Schwarz and $\int_{h-\pi}^h \sin^2(h - t)\,dt = \pi/2$ give $\int_0^h u^2\,dt \ge \int_{h-\pi}^h u^2\,dt \ge 2S^2/\pi$.

For $0 < h < \pi$ and $S \ge 0$, we have $q = (S + d)/2 > 0$, so $qh - p\sin h > 0$ (since $p < q$ and $0 < \sin h < h$). If $p \le 0$, then $ph - q\sin h < 0$, so $C_{\text{fric}}$ decreases strictly to $C_{\text{fric}}(\pi) = 2S^2/\pi$. If $p > 0$, then $ph - q\sin h$ has the sign of $p/q - \operatorname{sinc} h$. Because $(\sin h - h\cos h)' = h\sin h > 0$, $\operatorname{sinc}$ strictly decreases from $1$ to $0$ on $(0, \pi)$, so $C_{\text{fric}}$ decreases up to $h_* = \operatorname{sinc}^{-1}(p/q)$ and increases thereafter to $C_{\text{fric}}(\pi)$.

Sharpness is exhibited by smooth arcs: for $p > 0$, solving $y'' + y = (2q/h_*)\sin(h_* - t)$ from $(p, 0)$ gives $y(h_*) = p\cos h_* + (q/h_*)(h_* - \sin h_*\cos h_*) = q$ and, using $p = q\sin h_*/h_*$, $v(t) = (q/h_*)t\sin(h_* - t) > 0$ on $(0, h_*)$ with $v(0) = v(h_*) = 0$ and squared $L^2$ norm $2q(q - p\cos h_*)/h_*$. For $p \le 0$ and $S \ge 0$, taking $h = \pi$ and $u(t) = (2S/\pi)\sin t$ gives $y(\pi) = -p + S = q$ and $v(t) = (St/\pi - p)\sin t > 0$ on $(0, \pi)$ (including when $p = 0 < S$ or $S = 0$ and $p < 0$) with squared norm $2S^2/\pi$. The $S < 0$ amplitude decrease and downward reflection follow directly. $\square$

Physically, when starting inside or ahead of the deadband ($x(a) > -\mu$, Regime I), the optimal acceleration decays over an optimal sub-half-period duration $h_* < \pi$; whenever the isolator reverses from beyond the sticking threshold ($x(a) \le -\mu$, Regime II), gravity assists the return and locks the optimal duration identically to $h_* = \pi$ with pure half-sine drive.

**Theorem 2 (Zero-Reversal Floor).** *Setting $x(a) = 0, x(b) = 1$ in (5) gives $T_0(\mu) := \operatorname{sinc}^{-1}\!\big(\frac{\mu}{1+\mu}\big) \in (0, \pi)$ and*
$$E_0(\mu) := C_{\text{half}}^*(0, 1; \mu) = \frac{2(1+\mu)(1+\mu - \mu\cos T_0)}{T_0} = \frac{2\mu^2(T_0 - \sin T_0\cos T_0)}{\sin^2 T_0},$$
*satisfying $\lim_{\mu\downarrow 0} E_0(\mu) = 2/\pi$ and $E_0(\mu) \sim \frac{4}{3}\sqrt{6}\,\mu^{3/2}$ as $\mu \to \infty$.*

---

## 3. Unified $K$-Reversal Family, Bellman Subsolution, and Unrestricted $W^{2,2}$ Optimality

For every $K \in \mathbb{N}$ and $T \in (0, \pi)$, define
$$\Phi_K(T) := \frac{K\pi + T}{\sin T} - (2K + 1), \qquad \Psi_K(T) := \frac{2(K\pi + T - \sin T\cos T)}{\sin^2 T}, \tag{6}$$
and let $T_{\text{stick}} := \operatorname{sinc}^{-1}(1/2) = 1.895494267033981\ldots$ ($\Phi_0(T_{\text{stick}}) = 1$). Write $F_0(a) := V_0(\mu, a) := C_{\text{half}}^*(0, a; \mu)$ for $a > 0$ and $F_0(0) := 0$. For $K \ge 1$, define the $K$-reversal branch cost at amplitude $a > 0$ by
$$F_K(a) := \min_{\alpha \ge \mu}\left[F_0(\alpha) + \frac{2}{\pi K}(a - \alpha + 2K\mu)^2\right], \tag{7}$$
with unit-target cost $E_K(\mu) := F_K(1)$ ($E_0(\mu) = F_0(1)$), satisfying the scaling $F_K(a) = a^2 E_K(\mu/a)$. Define the candidate value function $V(a) := V^*(\mu, a) := \inf_{K \ge 0} F_K(a)$ for $a > 0$ and $V(0) := 0$, so $V^*(\lambda\mu, \lambda a) = \lambda^2 V^*(\mu, a)$ for all $\lambda > 0$ and $a \ge 0$.

**Theorem 3 (Closed-Form $K$-Reversal Family and Static Endpoint Bellman Subsolution).**
1. *For all $K \in \mathbb{N}$ and $T \in (0, \pi)$, $\Psi_K'(T) = \frac{4}{\sin T}\Phi_K'(T)$.*
2. *For any $K \ge 1$, Cauchy–Schwarz collapses the $K$-step Regime II cost to uniform amplitude increments $\Delta a = (1 - a_1)/K$, yielding $E_K(\mu) = F_K(1)$ in (7). Since $F_0'(a) = \frac{4\mu}{\sin\theta(a)}$ where $\operatorname{sinc}\theta(a) = \mu/(\mu + a)$, whenever $1/\mu \ge \Phi_K(T_{\text{stick}})$ stationarity reduces identically to $\Phi_K(T_1) = 1/\mu$, with unique interior minimizer $a_1^* = \mu\Phi_0(T_1) \ge \mu$ and exact closed-form energy $E_K(\mu) = \mu^2\Psi_K(T_1)$ (and boundary minimizer $a_1^* = \mu$ otherwise).*
3. *(Static endpoint Bellman inequality): For every $\mu > 0$ and every upward pair $x_a < x_b$ with $S = x_a + x_b + 2\mu \ge 0$,*
   $$V^*(\mu, |x_b|) \;\le\; V^*(\mu, |x_a|) + C_{\text{half}}^*(x_a, x_b; \mu). \tag{8}$$

Before proving (8) and extending it to unrestricted $W^{2,2}$ Filippov trajectories, we establish the regularity and monotonicity of $V$. Crucially, $V(a)$ is **not** Lipschitz at $a = 0$ because $V(a) \sim c\sqrt{a}$ as $a \downarrow 0$; truncating at $V(\varepsilon)$ repairs Lipschitzness across $[0, R]$ while preserving the Bellman inequality.

**Lemma 1 (Value Estimates and Lipschitz Truncations $W_\varepsilon$).** *Fix $\mu > 0$. Write $V(a) = V^*(\mu, a)$ and $\theta(a) := \operatorname{sinc}^{-1}(\mu/(\mu + a)) \in (0, \pi)$ for $a > 0$.*
1. *(Zero-reversal asymptotics and non-Lipschitz behavior at $0$): For $a > 0$,*
   $$F_0(a) = 2\mu^2\frac{\theta(a) - \sin\theta(a)\cos\theta(a)}{\sin^2\theta(a)}, \qquad F_0'(a) = \frac{4\mu}{\sin\theta(a)} \ge 4\mu. \tag{9}$$
   *As $a \downarrow 0$, $a \sim \mu\theta(a)^2/6$ and $F_0(a) \sim \frac{4}{3}\mu^2\theta(a) \sim \frac{4\sqrt{6}}{3}\mu^{3/2}\sqrt{a}$. In particular $F_0$ is continuous at $0$ and $F_0(a)/a \to +\infty$.*
2. *(Deadband identity and finite attainment): For every $K \ge 1$, every minimizer $\alpha$ of (7) lies in $[\mu, \max(a, \mu)]$. Consequently, $V = F_0$ on $[0, \mu]$ (hence $V$ is not Lipschitz on $[0, R]$ for any $R > 0$), while for $a \ge \mu$, $F_K(a) \ge 8K\mu^2/\pi$. Thus at every $a \ge 0$ the infimum $V(a) = \inf_{K \ge 0} F_K(a)$ is attained by a finite branch; on $[\mu, R]$, any positive-index minimizer obeys $K \le \pi F_0(R)/(8\mu^2)$.*
3. *(Monotonicity and Lipschitz constant on $[\varepsilon, R]$): $V$ is nondecreasing on $[0, \infty)$. For $0 < \varepsilon < R$, $V$ is $L_{\varepsilon, R}$-Lipschitz on $[\varepsilon, R]$ with*
   $$L_{\varepsilon, R} := \max\!\left\{\frac{4\mu}{m_{\varepsilon, R}},\; \frac{4(R + 2\mu)}{\pi}\right\}, \qquad m_{\varepsilon, R} := \min\{\sin\theta(\varepsilon), \sin\theta(R)\} > 0. \tag{10}$$
4. *(Truncated value $W_\varepsilon$): For $0 < \varepsilon < R$, set $W_\varepsilon(a) := (V(a) - V(\varepsilon))_+$. Then $W_\varepsilon \equiv 0$ on $[0, \varepsilon]$, $W_\varepsilon$ is $L_{\varepsilon, R}$-Lipschitz on all of $[0, R]$, $0 \le V(a) - W_\varepsilon(a) \le V(\varepsilon) \downarrow 0$ uniformly in $a \ge 0$, and whenever $V(B) - V(A) \le c$ with $c \ge 0$,*
   $$W_\varepsilon(B) - W_\varepsilon(A) \;\le\; (V(B) - V(A))_+ \;\le\; c. \tag{11}$$

*Proof.* (1) The zero-reversal formula and Theorem 3(1) yield (9) immediately, so $F_0$ is strictly increasing with $F_0' \ge 4\mu$. Expanding $\operatorname{sinc}\theta = 1 - \theta^2/6 + O(\theta^4) = 1 - a/\mu + O(a^2)$ gives $a \sim \mu\theta^2/6$, whence $F_0(a) \sim \frac{4}{3}\mu^2\theta(a) \sim \frac{4\sqrt{6}}{3}\mu^{3/2}\sqrt{a}$ as $a \downarrow 0$.

(2) Existence of a minimizer in (7) follows from continuity and coercivity in $\alpha$. For $\alpha \ge \max(a, \mu)$, the $\alpha$-derivative of the objective in (7) is $F_0'(\alpha) - \frac{4}{\pi K}(a - \alpha + 2K\mu) \ge 4\mu - \frac{8\mu}{\pi} > 0$, so every minimizer satisfies $\alpha \in [\mu, \max(a, \mu)]$. If $0 < a \le \mu$, the unique minimizer is $\alpha = \mu$, giving $F_K(a) = F_0(\mu) + \frac{2}{\pi K}(a - \mu + 2K\mu)^2 > F_0(\mu) \ge F_0(a)$, hence $V = F_0$ on $[0, \mu]$ and $V(a)/a \to +\infty$. If $a \ge \mu$, then $\alpha \le a$ implies $a - \alpha + 2K\mu \ge 2K\mu$, so $F_K(a) \ge 8K\mu^2/\pi$, forcing any minimizing $K \ge 1$ at $a \in [\mu, R]$ to satisfy $8K\mu^2/\pi \le F_K(a) \le F_0(a) \le F_0(R)$.

(3) For $K \ge 1$ and $0 < a \le b$ with $b - a \le \mu$, let $\alpha_b \in [\mu, \max(b, \mu)]$ attain $F_K(b)$. Then $a - \alpha_b + 2K\mu \ge a - b + 2\mu \ge \mu > 0$, so $s \mapsto (s - \alpha_b + 2K\mu)^2$ is nondecreasing on $[a, b]$ and $F_K(a) \le F_0(\alpha_b) + \frac{2}{\pi K}(a - \alpha_b + 2K\mu)^2 \le F_K(b)$. Subdividing proves monotonicity of $F_K$ on $(0, \infty)$, hence of $V = \inf_{K \ge 0} F_K$ (and $V(0) = 0 \le V(a)$ extends it to $a = 0$). Next, for $0 < \varepsilon \le a \le b \le R$ and $K \ge 1$, testing $F_K(b)$ at a minimizer $\alpha_a \ge \mu$ of $F_K(a)$ gives a $b$-derivative bounded on $[a, b]$ by $\frac{4}{\pi K}(R - \mu + 2K\mu) \le \frac{4(R + 2\mu)}{\pi}$. On $[\theta(\varepsilon), \theta(R)] \subset (0, \pi)$, $\sin\theta$ attains its minimum at an endpoint, bounding $F_0' \le 4\mu / \min\{\sin\theta(\varepsilon), \sin\theta(R)\}$. Taking the pointwise infimum preserves the common Lipschitz constant (10).

(4) For any interval $[a, b] \subset [0, R]$ straddling $\varepsilon$, $W_\varepsilon(b) - W_\varepsilon(a) = V(b) - V(\varepsilon) \le L_{\varepsilon, R}(b - \varepsilon) \le L_{\varepsilon, R}(b - a)$, so $W_\varepsilon$ is $L_{\varepsilon, R}$-Lipschitz on all of $[0, R]$. Uniform convergence $0 \le V - W_\varepsilon \le V(\varepsilon) \downarrow 0$ follows from $V = F_0$ on $[0, \mu]$ and continuity of $F_0$ at $0$. Finally, $s \mapsto (s - V(\varepsilon))_+$ is nondecreasing and $1$-Lipschitz, giving (11). $\square$

*Proof of Theorem 3(3) (quantitative inequalities verified in GlobalOptimality.lean) (Static Endpoint Bellman Subsolution).* If $|x_b| \le |x_a|$, monotonicity of $V$ (Lemma 1(3)) gives $V^*(\mu, |x_b|) \le V^*(\mu, |x_a|)$ directly. Assume $|x_a| < |x_b|$; with $x_a < x_b$, this forces $b := x_b > 0$. If $x_a = 0$, then $V^*(\mu, b) \le F_0(b) = C_{\text{half}}^*(0, b; \mu)$. Three remaining cases exhaust all geometries (matching `FrictionIsolator/GlobalOptimality.lean` verbatim):

- **Case 1 (Same-sign continuation, $0 < a < b$).** By the shift identity $C_{\text{half}}^*(a, b; \mu) = V_0(a + \mu, b - a)$, define $h(s) := V_0(\mu, a) + V_0(a + \mu, s - a) - V_0(\mu, s)$ for $s > a$. From $\operatorname{sinc} T = \nu/(c + \nu)$ we have $\partial_c V_0(\nu, c) = 4\nu/\sin T = 4(c + \nu)/T$, so $h'(s) = 4(s + \mu)(T_{as}^{-1} - T_{0s}^{-1}) > 0$ since $(a + \mu)/(s + \mu) > \mu/(s + \mu)$ implies $T_{as} < T_{0s}$. As $h(a^+) = 0$, $V_0(\mu, b) \le V_0(\mu, a) + C_{\text{half}}^*(a, b; \mu)$, settling $K = 0$ and all $a \le \mu$ (where $V^* = V_0$ by Lemma 1(2)). For $a > \mu$ and $K \ge 1$, let $a_1 \in [\mu, a]$ attain $F_K(a)$. Exact algebra gives
  $$\frac{2}{\pi}(b - a)(a + b + 2\mu) - \frac{2}{\pi K}\Big[(b - a_1 + 2K\mu)^2 - (a - a_1 + 2K\mu)^2\Big] = \frac{2(b - a)}{\pi K}\big[(K - 1)(a + b) + 2a_1 - 2K\mu\big] \ge 0$$
  because $a + b \ge 2a_1 \ge 2\mu$. Hence $F_K(b) - F_K(a) \le \frac{2}{\pi}(b - a)(a + b + 2\mu) = \frac{2}{\pi}[(b + \mu)^2 - (a + \mu)^2]$. Setting $T := \operatorname{sinc}^{-1}(\frac{a+\mu}{b+\mu}) \in (0, \pi)$ gives $C_{\text{half}}^*(a, b; \mu) = \frac{2(b+\mu)^2}{T^2}(T - \sin T\cos T)$ and $\frac{2}{\pi}[(b+\mu)^2 - (a+\mu)^2] = \frac{2(b+\mu)^2}{\pi T^2}(T^2 - \sin^2 T)$, reducing the bound to $N(T) := \pi(T - \sin T\cos T) - (T^2 - \sin^2 T) \ge 0$ on $(0, \pi]$. Indeed $N(0) = N(\pi) = N'(0) = 0$ and $N''(T) = 4\sin T(\pi\cos T - \sin T)$ is positive on $(0, \arctan\pi)$ and negative on $(\arctan\pi, \pi)$; hence $N > 0$ on $(0, \arctan\pi]$ and $N$ is strictly concave on $[\arctan\pi, \pi]$ with $N(\arctan\pi) > 0 = N(\pi)$, proving $N \ge 0$. Taking the infimum over $K \ge 0$ yields (8).

- **Case 2 (Regime II reversal, $x_a = -a \le -\mu$, $a < b$).** Here $C_{\text{half}}^*(-a, b; \mu) = \frac{2}{\pi} d^2$ with $d := b - a + 2\mu$. For $K = 0$, taking $\alpha = a \ge \mu$ in $F_1(b)$ gives $V^*(\mu, b) \le F_1(b) \le V_0(\mu, a) + \frac{2}{\pi} d^2$. For $K \ge 1$ with $a_1 \ge \mu$ attaining $F_K(a)$ and $S_K := a - a_1 + 2K\mu$,
  $$\frac{2}{\pi K} S_K^2 + \frac{2}{\pi} d^2 - \frac{2}{\pi(K + 1)}(S_K + d)^2 = \frac{2}{\pi K(K + 1)}(S_K - Kd)^2 \ge 0,$$
  so $V^*(\mu, b) \le F_{K+1}(b) \le F_K(a) + \frac{2}{\pi} d^2$. Infimizing over $K \ge 0$ completes Case 2.

- **Case 3 (Deadband reversal, $x_a = -a$, $0 < a < \mu$, $a < b$).** By Lemma 1(2), $V^*(\mu, a) = V_0(\mu, a)$; rescaling by $\mu^2$ sets $\mu = 1$ with $0 < a < 1$ and $a < b$. Define $g(a) := V_0(1, a) + C_{\text{half}}^*(-a, b; 1)$ on $[0, 1]$, noting $g$ is continuous on $[0, 1]$ with $g(0) = V_0(1, b) \ge V^*(1, b)$ and $g(1) = V_0(1, 1) + \frac{2}{\pi}(b + 1)^2 \ge F_1(b) \ge V^*(1, b)$. For $a \in (0, 1)$, let $T_1(a) = \operatorname{sinc}^{-1}(\frac{1}{a+1})$ and $T_2(a) = \operatorname{sinc}^{-1}(\frac{1-a}{b+1}) \in (0, \pi)$. Implicitly differentiating $1 - (b + 1)\operatorname{sinc} T_2 = a$ yields $T_2'(a) = \frac{T_2^2}{(b+1)(\sin T_2 - T_2\cos T_2)}$ and $\frac{d}{da} C_{\text{half}}^*(-a, b; 1) = 4(b + 1)\frac{\cos T_2}{T_2}$, while $V_0'(1, a) = \frac{4}{\sin T_1}$ and $T_1'(a) = \frac{\sin^2 T_1}{\sin T_1 - T_1\cos T_1}$. Because $g$ is **not** globally quasiconcave for $b \in (2.0, 2.315)$, we split at $b = 5/2$:
  - *(3a) $0 < b \le 5/2$:* Setting $r(s) := V_0(1, s)/s$ gives $s^2 r'(s) = \frac{4s}{\sin T_1} - V_0(1, s) = \frac{2}{\sin^2 T_1} w(T_1)$, where $w(T) := T - 2\sin T + \sin T\cos T$ satisfies $w(0) = 0$, $w'(T) = 2\cos T(\cos T - 1)$ (negative on $(0, \pi/2)$, positive on $(\pi/2, T_{\text{stick}})$), and $w(T_{\text{stick}}) = \sin T_{\text{stick}}\cos T_{\text{stick}} < 0$ (since $2\sin T_{\text{stick}} = T_{\text{stick}}$ and $T_{\text{stick}} > \pi/2$). Thus $w < 0$ on $(0, T_{\text{stick}}]$, $r$ decreases strictly on $(0, 1]$, and $V_0(1, a) \ge V_0(1, 1)a = \Psi_0(T_{\text{stick}})a > \frac{488}{100}a$ (as $\cos T_{\text{stick}} < -0.318$). Meanwhile $q(T) := \cos T + \frac{17}{50} T$ is positive on $(0, \pi/2]$ and minimizes on $(\pi/2, \pi]$ at $T_* = \pi - \arcsin(17/50)$ with $q(T_*) > 0$, giving $\frac{\cos T}{T} \ge -\frac{17}{50}$ on $(0, \pi]$. By the mean value theorem, $C_{\text{half}}^*(-a, b; 1) - V_0(1, b) \ge -\frac{34}{25}(b + 1)a \ge -\frac{476}{100}a$, so $g(a) \ge V_0(1, b) + (\frac{488}{100} - \frac{476}{100})a > V^*(1, b)$.
  - *(3b) $b > 5/2$:* Set $\tilde T_1 := \arcsin(\frac{\pi}{b+1}) \in (0, 1.15)$ (since $\frac{\pi}{b+1} < 0.90 < \sin 1.15$) and $\tilde a := \Phi_0(\tilde T_1) \in (0, 1)$. Elementary Taylor bounds across the partition $b \in (5/2, 2.7], (2.7, 3], (3, 3.3], (3.3, \infty)$ show $\frac{1 - \tilde a}{b + 1} < \operatorname{sinc}(2.51)$, so $T_2(s) > 2.51$ for all $s \in [\tilde a, 1)$. On $[\tilde a, 1)$, $\tilde T_1 < T_1(s) < T_{\text{stick}}$ and $\sin T_{\text{stick}} = T_{\text{stick}}/2 > \pi/(b + 1) = \sin\tilde T_1$ imply $\sin T_1(s) \ge \frac{\pi}{b + 1}$. Since $q_2(T) := \cos T + T/\pi$ is strictly convex on $[2.51, \pi]$ with $q_2(2.51) < 0 = q_2(\pi)$, $\frac{\cos T_2}{T_2} \le -\frac{1}{\pi}$, whence $g'(s) \le \frac{4(b+1)}{\pi} - \frac{4(b+1)}{\pi} = 0$ and $g(a) \ge g(1) \ge V^*(1, b)$. On $(0, \tilde a)$, differentiating $g'$ cancels $\sin^2 T_1$, $(b + 1)$, and $T_2^2$ identically:
    $$g''(s) = -4\!\left[\frac{\cos T_1}{\sin T_1 - T_1\cos T_1} + \frac{T_2\sin T_2 + \cos T_2}{\sin T_2 - T_2\cos T_2}\right].$$
    Since $T_1 < 1.15$, $\cos T_1 > 0.408$ and $\sin T_1 - T_1\cos T_1 < 0.45$, so the first ratio exceeds $1/2$. For every $T_2 \in (0, \pi)$, $\frac{T_2\sin T_2 + \cos T_2}{\sin T_2 - T_2\cos T_2} > -\frac{1}{2}$ (immediate on $(0, \pi/2]$; on $(\pi/2, 2.51]$ since numerator $> 1.57\cdot 0.5903 - 1 > -0.075$ and denominator $\ge 1$; on $(2.51, \pi)$ since numerator $> -1$ and denominator $> 2$). Thus $g''(s) < 0$, making $g$ strictly concave on $[0, \tilde a]$, so $g(a) \ge \min\{g(0), g(\tilde a)\} \ge V^*(1, b)$. $\square$

We now prove the main variational theorem over the full unrestricted $W^{2,2}$ Filippov class $\mathcal{A}(\mu)$—allowing nonzero terminal velocity, arbitrary sticking sets of positive measure, and infinitely many sliding intervals with accumulation points.

**Theorem 4 (Unrestricted $W^{2,2}$ Filippov Global Optimality).** *Fix $\mu > 0$. For every $(T, u, x) \in \mathcal{A}(\mu)$—i.e., $T > 0$, $u \in L^2(0, T)$, and $x \in W^{2,2}(0, T)$ solving (1) from $(x(0), \dot x(0)) = (0, 0)$ with $|x(T)| \ge 1$—we have*
$$\int_0^T u^2\,dt \;\ge\; V^*(\mu, 1) = \inf_{K \ge 0} E_K(\mu). \tag{12}$$
*Equality is attained for some finite duration by a finite-reversal $W^{2,2}$ trajectory, so $\mathcal{E}^*(\mu) = V^*(\mu, 1) = \inf_{K \ge 0} E_K(\mu)$.*

*Proof.*
**(a) Arc inequality on $W^{2,2}$ components.** Consider an upward $W^{2,2}$ sliding component $(a_n, b_n)$ with $\dot x > 0$ on $(a_n, b_n)$ and $\dot x(a_n) = \dot x(b_n) = 0$. If $S = x(a_n) + x(b_n) + 2\mu \ge 0$, applying Theorem 3(3) (equivalently `bellman_subsolution_upward` on the sharp smooth arc with endpoints $x(a_n), x(b_n)$ from Theorem 1) together with the Sobolev bound $C_{\text{half}}^*(x(a_n), x(b_n); \mu) \le \int_{a_n}^{b_n} u^2\,dt$ from Theorem 1 yields
$$V^*(\mu, |x(b_n)|) - V^*(\mu, |x(a_n)|) \;\le\; \int_{a_n}^{b_n} u^2\,dt.$$
If $S < 0$, Theorem 1(4) gives $|x(b_n)| < |x(a_n)|$, so monotonicity of $V^*$ (Lemma 1(3)) implies the same inequality trivially. Reflection $(x, u) \mapsto (-x, -u)$ covers downward components. No approximation of controls, endpoints, or reversals is required.

**(b) Reduction to a rest endpoint.** By continuity, the first hitting time $t_* := \min\{t \in [0, T] : |x(t)| \ge 1\}$ exists, is positive, and satisfies $|x(t_*)| = 1$. Put $s := x(t_*) \in \{-1, 1\}$. For $0 < h < t_*$, $sx(t_* - h) < 1 = sx(t_*)$, so left difference quotients of $sx$ at $t_*$ are positive and $w := s\dot x(t_*) \ge 0$ (including when $t_* = T$). Discard the excitation after $t_*$. If $w = 0$, set $T' := t_*$. If $w > 0$, append $u \equiv 0$ and define $z := sx$ on $[t_*, T']$ with $T' := t_* + \arctan(w/(1 + \mu))$ by
$$z(t_* + \tau) + \mu = (1 + \mu)\cos\tau + w\sin\tau, \qquad 0 \le \tau \le \arctan\!\left(\frac{w}{1 + \mu}\right).$$
Its velocity is strictly positive on $[0, T' - t_*)$ and vanishes at $T'$; it satisfies $\ddot z + z + \mu = 0$ a.e. and ends at $z(T') = \sqrt{(1 + \mu)^2 + w^2} - \mu > 1$. Because position and velocity traces match at $t_*$, the absolutely continuous representatives glue and the piecewise second derivative lies in $L^2(0, T')$, giving an extended $W^{2,2}$ Filippov trajectory (the inclusion is an a.e. condition and the join is a single time). In either case, the resulting trajectory starts and ends at rest, satisfies $|x(T')| \ge 1$, and has $L^2$ energy at most $\int_0^T u^2\,dt$.

**(c) Countable moving components.** Denote the reduced rest-to-rest trajectory and control again by $x, u$. Continuity of $\dot x$ makes $U := \{t \in (0, T') : \dot x(t) \neq 0\}$ open, hence an at most countable disjoint union $U = \bigsqcup_n (a_n, b_n)$ of open intervals (each containing a distinct rational). On each $(a_n, b_n)$, $\dot x$ has constant strict sign, and $\dot x(a_n) = \dot x(b_n) = 0$ (by continuity and maximality at interior endpoints, and by the rest conditions at $0$ and $T'$). Part (a) and Lemma 1(4) ((11)) therefore give, for every $0 < \varepsilon < 1$ and every $n$,
$$W_\varepsilon(|x(b_n)|) - W_\varepsilon(|x(a_n)|) \;\le\; \int_{a_n}^{b_n} u^2\,dt. \tag{13}$$

**(d) Lipschitz chain rule and countable summation.** Set $R := \|x\|_\infty \ge 1$ and fix $0 < \varepsilon < 1$. Because $z \mapsto |z|$ is $1$-Lipschitz, $H_\varepsilon(z) := W_\varepsilon(|z|)$ is $L_{\varepsilon, R}$-Lipschitz on $[-R, R]$ by Lemma 1(4). Consequently $g := H_\varepsilon \circ x$ obeys $|g(t) - g(r)| \le L_{\varepsilon, R}\int_r^t |\dot x|\,ds$ for $0 \le r \le t \le T'$, which implies $g$ is absolutely continuous on $[0, T']$. At every interior point where $g'$ exists, the difference-quotient bound and differentiability of $x$ give $|g'| \le L_{\varepsilon, R}|\dot x|$. In particular $g' = 0$ a.e. on $U^c$, regardless of the geometry or Lebesgue measure of $U^c$ and without differentiating $H_\varepsilon$ at $x = 0$ or at any branch transition. By the fundamental theorem for absolutely continuous functions and countable additivity of the Lebesgue integral of $g' \in L^1(0, T')$,
$$W_\varepsilon(|x(T')|) - W_\varepsilon(0) = \int_0^{T'} g'(t)\,dt = \sum_n \int_{a_n}^{b_n} g'(t)\,dt = \sum_n \big[W_\varepsilon(|x(b_n)|) - W_\varepsilon(|x(a_n)|)\big].$$
The sum converges absolutely because $\sum_n |W_\varepsilon(|x(b_n)|) - W_\varepsilon(|x(a_n)|)| \le \int_0^{T'} |g'|\,dt < \infty$, so negative increments cause no difficulty and no chronological ordering of $(a_n, b_n)$ is needed. Summing (13) over the disjoint intervals $(a_n, b_n)$ bounds the right-hand side by $\int_0^{T'} u^2\,dt$. Since $W_\varepsilon(0) = 0$, letting $\varepsilon \downarrow 0$ yields $V^*(\mu, |x(T')|) \le \int_0^{T'} u^2\,dt$ by Lemma 1(4). Monotonicity gives $V^*(\mu, 1) \le V^*(\mu, |x(T')|) \le \int_0^T u^2\,dt$.

**(e) Attainment in $W^{2,2}$.** By Lemma 1(2), some finite branch $K \ge 0$ attains $V^*(\mu, 1) = E_K(\mu)$. If $K = 0$, the smooth Regime I seed arc of Theorem 1 attains $E_0(\mu)$. If $K \ge 1$, then $1 > \mu$ (since $K = 0$ strictly wins on $0 < a \le \mu$), and any minimizing first peak $\alpha$ in (7) at $a = 1$ lies in $[\mu, 1)$ (the strict upper bound holds because the $\alpha$-derivative at $\alpha = 1 > \mu$ is at least $4\mu - 8\mu/\pi > 0$). Concatenate the smooth seed arc $0 \to \alpha$ with $K$ alternating smooth Regime II arcs of uniform increment $(1 - \alpha)/K > 0$: each reflected Regime II arc starts at shifted coordinate $\mu - a_j \le 0$ with $S = (1 - \alpha)/K + 2\mu > 0$, attains cost $\frac{2}{\pi}((1 - \alpha)/K + 2\mu)^2$, and matches position and zero velocity at every join. The concatenation belongs to $W^{2,2}$ with piecewise-smooth $L^2$ input, obeys (1) a.e., reaches $|x(T)| = 1$, and achieves energy $E_K(\mu) = V^*(\mu, 1)$. $\square$

---

## 4. First-Order Phase Transition Cascade and Branch Coexistence

**Theorem 5 (Critical Monotonicity Threshold).** *For all $K \ge 2$, $\mu \ge 1/3$, and $a_1 \in [\mu, 1]$,*
$$\frac{2}{\pi K}(1 - a_1 + 2K\mu)^2 - \frac{2}{\pi}(1 - a_1 + 2\mu)^2 = \frac{2(K - 1)}{\pi K}\big(4K\mu^2 - (1 - a_1)^2\big) \ge 0,$$
*eliminating $K \ge 2$. Since $\frac{d}{du}[\Psi_1(T_1(u)) - \Psi_0(T_0(u))] = 4(\sin^{-1} T_1 - \sin^{-1} T_0) < 0$, there exists a unique $\mu_c \in (\frac{7}{20}, \frac{2}{5})$ (65-digit certified $\mu_c = 0.3731513993546\ldots$) such that the zero-reversal branch is uniquely minimizing for $\mu > \mu_c$ ($\mathcal{E}^*(\mu) = E_0(\mu) < E_K(\mu)$ for all $K \ge 1$), the zero- and one-reversal branches coexist at $\mu = \mu_c$ ($E_0(\mu_c) = E_1(\mu_c) = \mathcal{E}^*(\mu_c)$), and $\mathcal{E}^*(\mu) \le E_1(\mu) < E_0(\mu)$ for all $0 < \mu < \mu_c$. At $\mu_c$, the two coexisting minimizers have distinct first-reversal amplitudes $a_1^{*,-} = 0.453002\ldots > \mu_c$ (branch 1) and $a_1^{*,+} = 0$ (branch 0).*

This branch-level uniqueness accounts for the exact odd symmetry $(x, u) \mapsto (-x, -u)$ and arbitrary insertion of zero-cost waiting at the origin. The threshold $\mu_c = \mu_c^{(1)}$ is the first member of an infinite staircase of **first-order** transitions $\mu_1 > \mu_2 > \dots \downarrow 0$. Using superscripts $-$ and $+$ for one-sided limits in **increasing $\mu$**, at each threshold $\mu_K := \mu_c^{(K)}$ branch $K$ supplies the left limit and branch $K - 1$ supplies the right limit: with $T_j = \Phi_j^{-1}(1/\mu_K) \in (T_{\text{stick}}, \pi)$,
$$a_1^{*,-} = \mu_K\Phi_0(T_K), \qquad a_1^{*,+} = \begin{cases} 0, & K = 1, \\ \mu_K\Phi_0(T_{K-1}), & K \ge 2, \end{cases} \tag{14}$$
where $0$ denotes the absence of a reversal on branch 0.

**Proposition 1 (Analytical Infinite First-Order Staircase and Branch Coexistence).**
1. *(Unique crossing):* For every $K \ge 1$, $E_{K-1}(\mu)$ and $E_K(\mu)$ intersect at a unique threshold $\mu_K = \mu_c^{(K)} \in (0, 1/\Phi_K(T_{\text{stick}}))$ with $\mu_K \downarrow 0$ as $K \to \infty$. For $K \ge 2$, both branches $K - 1$ and $K$ are strictly interior with $a_1^{*,+} > a_1^{*,-} > \mu_K$; at $K = 1$, only the reversing branch $K = 1$ has a first reversal amplitude above the deadband ($a_1^{*,-} > \mu_1$), coexisting with the zero-reversal branch ($a_1^{*,+} = 0$).
2. *(Strict ordering—no skipped branches—and two-branch coexistence):* The thresholds satisfy $\mu_1 > \mu_2 > \dots \downarrow 0$. For every $\mu \in (\mu_{K+1}, \mu_K)$ (with $\mu_0 := +\infty$), branch $K$ is uniquely minimizing; at each $\mu = \mu_K$, exactly the two adjacent branches $K - 1$ and $K$ coexist ($E_{K-1} = E_K < E_j$ for all $j \notin \{K - 1, K\}$).
3. *(First-order slope and amplitude jumps):* At every $\mu_K$ ($K \ge 1$), $\frac{dE_K}{d\mu} - \frac{dE_{K-1}}{d\mu} = \frac{4}{\sin T_{K-1}} - \frac{4}{\sin T_K} > 0$ (concave kink in $\mathcal{E}^*$), and the coexisting first-reversal amplitudes (14) are strictly distinct.

*Proof.* Set $u = 1/\mu > 1$ and $\widetilde{E}_K(u) := u^2 E_K(1/u) = \min_{\alpha \ge 1} F(K, \alpha)$ for $K \ge 1$, where $F(K, \alpha) := V_0(1, \alpha) + \frac{2}{\pi K}(u - \alpha + 2K)^2$, and $\widetilde{E}_0(u) := V_0(1, u)$.
(1) $K = 1$ is Theorem 5 ($u_1 = 1/\mu_1 \approx 2.6799 > \Phi_1(T_{\text{stick}}) \approx 2.3148$). For $K \ge 2$, write $c_{\text{stick}} := \Phi_1(T_{\text{stick}}) - 1 = \frac{2\pi}{T_{\text{stick}}} - 2 \approx 1.31480 < \sqrt{2}$, so $\Phi_K(T_{\text{stick}}) = 1 + K c_{\text{stick}}$. On $1 < u \le \Phi_K(T_{\text{stick}})$, $\alpha = 1$ minimizes $F(K, \cdot)$ and $F(K, 1) - F(K-1, 1) = \frac{2}{\pi K(K-1)}[4K(K-1) - (u-1)^2] > 0$ since $(u-1)^2 \le c_{\text{stick}}^2 K^2 < 2K^2 \le 4K(K-1)$, giving $\widetilde{E}_K(u) > \widetilde{E}_{K-1}(u)$. On $u > \Phi_K(T_{\text{stick}}) > \Phi_{K-1}(T_{\text{stick}})$, both branches are strictly interior with $\frac{\pi}{2} < T_{\text{stick}} < T_K(u) < T_{K-1}(u) < \pi$ (as $\Phi_K > \Phi_{K-1}$), so $a_1^{*,+} = \mu\Phi_0(T_{K-1}) > \mu\Phi_0(T_K) = a_1^{*,-} > \mu$. By Theorem 3(1), $\frac{d}{du}[\widetilde{E}_K - \widetilde{E}_{K-1}] = \frac{4}{\sin T_K} - \frac{4}{\sin T_{K-1}} < 0$, while as $u \to \infty$ ($T_j \uparrow \pi$), $\pi - T_j \sim (j+1)\pi/u$ yields $\widetilde{E}_j(u) \sim \frac{2u^2}{(j+1)\pi}$ and $\widetilde{E}_K - \widetilde{E}_{K-1} \sim -\frac{2u^2}{\pi K(K+1)} \to -\infty$, giving a unique root $u_K > \Phi_K(T_{\text{stick}}) \to \infty$ ($\mu_K = 1/u_K \downarrow 0$).
(2) Fix $u > 1$. Since $\partial_\alpha V_0(1, \alpha) = \frac{4}{\sin T_1}$ with $T_1 \in [T_{\text{stick}}, \pi)$, $\partial_{\alpha\alpha} V_0(1, \alpha) = \frac{-4\cos T_1}{\sin T_1 - T_1\cos T_1} > 0$. On $(0, \infty) \times [1, \infty)$, $\nabla^2(\frac{2}{\pi K}(u-\alpha+2K)^2) \succeq 0$ and $\det \nabla^2 F(K, \alpha) = \frac{4(u-\alpha)^2}{\pi K^3} V_0''(1, \alpha) > 0$ for $\alpha \neq u$. At $\alpha = u$, $\partial_\alpha F(K, u) \ge 4 - \frac{8}{\pi} > 0$, so the unique minimizer satisfies $1 \le \alpha^*(K, u) < u$ inside the strictly convex region; hence $K \mapsto \widetilde{E}_K(u)$ is strictly convex on $(0, \infty)$. At $u = u_K$ ($K \ge 2$), strict convexity gives $\widetilde{E}_{K+1} - \widetilde{E}_K > \widetilde{E}_K - \widetilde{E}_{K-1} = 0$, forcing $u_{K+1} > u_K$; at $K = 1$, $\mu_1 > 7/20 > 1/3$ gives $E_2(\mu_1) > E_1(\mu_1) = E_0(\mu_1)$, forcing $u_2 > u_1$. Strict ordering $u_1 < u_2 < \dots$ plus strict convexity on $K \ge 1$ yields unique branch optimality on $(\mu_{K+1}, \mu_K)$ and exact two-branch coexistence at each $\mu_K$.
(3) Differentiating $E_j(\mu) = \mu^2\Psi_j(T_j(1/\mu))$ via Theorem 3(1) gives $\frac{dE_j}{d\mu} = 2\mu\Psi_j(T_j) - \frac{4}{\sin T_j}$; at $\mu_K$, $\Psi_K(T_K) = \Psi_{K-1}(T_{K-1})$ leaves $\frac{dE_K}{d\mu} - \frac{dE_{K-1}}{d\mu} = \frac{4}{\sin T_{K-1}} - \frac{4}{\sin T_K} > 0$, and $T_K < T_{K-1}$ separates (14). $\square$

### Table 1: Directed-Rounding Interval-Certified Branch Coexistence ($K = 1, \dots, 10$)

All entries below are certified by [`code/certify_coexistence.py`](code/certify_coexistence.py) (emitted to [`code/certified_coexistence.json`](code/certified_coexistence.json)) using 65-digit directed-rounding `mpmath.iv` interval arithmetic with all enclosure widths $\le 2.1 \times 10^{-43}$. Each threshold enclosure $[\mu_{K,\text{lo}}, \mu_{K,\text{hi}}]$ is propagated through the monotone inverse of $\Phi_j$ on $[T_{\text{stick}}, \pi)$ to enclose $T_K, T_{K-1}$, the common minimum energy $\mathcal{E}^*(\mu_K)$, and both one-sided dimensionless first-reversal amplitudes $(a_1^{*,-}, a_1^{*,+})$ in (14) (confirming $a_1^{*,+} > a_1^{*,-} > \mu_K$ for $K \ge 2$, and $0$ vs. $0.453002 > \mu_1$ at $K = 1$; certified slope jumps decrease from $1.66230$ at $K = 1$ to $0.24013$ at $K = 10$).

| Branch pair | $\mu_K$ | Common energy $\mathcal{E}^*(\mu_K)$ | $a_1^{*,-}$ | $a_1^{*,+}$ |
|---:|---:|---:|---:|---:|
| $0 \leftrightarrow 1$ | $0.3731513993546$ | $1.874792$ | $0.453002$ | $0.000000$ |
| $1 \leftrightarrow 2$ | $0.2105576619508$ | $1.057187$ | $0.304671$ | $0.488253$ |
| $2 \leftrightarrow 3$ | $0.1475305022322$ | $0.742422$ | $0.229308$ | $0.321405$ |
| $3 \leftrightarrow 4$ | $0.1137108926358$ | $0.573312$ | $0.183795$ | $0.239164$ |
| $4 \leftrightarrow 5$ | $0.0925551757119$ | $0.467317$ | $0.153346$ | $0.190307$ |
| $5 \leftrightarrow 6$ | $0.0780556563533$ | $0.394540$ | $0.131547$ | $0.157973$ |
| $6 \leftrightarrow 7$ | $0.0674923028171$ | $0.341439$ | $0.115173$ | $0.135006$ |
| $7 \leftrightarrow 8$ | $0.0594515202529$ | $0.300968$ | $0.102422$ | $0.117857$ |
| $8 \leftrightarrow 9$ | $0.0531250147372$ | $0.269091$ | $0.092213$ | $0.104567$ |
| $9 \leftrightarrow 10$ | $0.0480168319495$ | $0.243331$ | $0.083854$ | $0.093965$ |

As $K \to \infty$, both angles $T_{K-1}, T_K$ pinch onto $T_1^\infty = \pi - \arcsin(\pi/4) = 2.238253542823\ldots$, $a_1^*/\mu \uparrow \Phi_0(T_1^\infty) = 1.849832921866\ldots$, $\mu_K \sim \frac{1}{2K}$ (giving $K^*(\mu) \sim \frac{1}{2\mu}$), and $\mathcal{E}^*/\mu \uparrow 16/\pi = 5.092958178941\ldots$ strictly from below.

---

## 5. Weak-Friction Asymptotics, Factor-of-Two Breakdown, and Engineering Scope

**Theorem 6 (Polar Bound, Two-Term Sandwich, and Den Hartog Breakdown).**
1. *(Unconditional $W^{2,2}$ Filippov polar bound):* For every $\mu > 0$, $T > 0$, and $W^{2,2}(0, T)$ solution of (1) from rest reaching $x(T)^2 + \dot x(T)^2 \ge 1$, $\int_0^T u^2\,dt \ge 4\mu$.
2. *(Non-asymptotic two-term sandwich):* Let $C_2 := \frac{32}{\pi^2}(\arccos\frac{\pi}{4} - \frac{\pi}{4}\sqrt{1 - \frac{\pi^2}{16}}) \approx 0.587834401 > 0$. Then $E_K(\mu) \ge \frac{16}{\pi}\mu - C_2\mu^2$ for every $K \ge 1$ and $\mu > 0$, and for all $0 < \mu < 1/8$:
   $$\frac{16}{\pi}\mu - C_2\mu^2 \;\le\; \mathcal{E}^*(\mu) \;\le\; \frac{16}{\pi}\mu - C_2\mu^2 + \frac{64}{\pi}\mu^3. \tag{15}$$
3. *(Exact Den Hartog breakdown):* Consequently, $\lim_{\mu\downarrow 0} \mathcal{E}^*(\mu)/\mu = 16/\pi = 5.092958\ldots$, and relative to Den Hartog equivalent linearization $\mathcal{E}_{\text{DH}}(\mu) = 4\zeta_{\text{eq}}(\mu) = 8\mu/\pi$,
   $$\lim_{\mu\downarrow 0} \frac{\mathcal{E}^*(\mu)}{\mathcal{E}_{\text{DH}}(\mu)} = \mathbf{2} \qquad\text{(exact)}. \tag{16}$$

*Proof.* (1) For any $\varepsilon > 0$, $A_\varepsilon := \sqrt{x^2 + \dot x^2 + \varepsilon^2} \ge \varepsilon$ is absolutely continuous on $[0, T]$ (as a smooth composition of $W^{1,2}$ components). Writing $s := |\dot x|/A_\varepsilon \in [0, 1]$ and using $\mu|\dot x| \le \dot x f$ a.e. (from $f \in \mu\operatorname{Sgn}(\dot x)$ a.e.),
$$\dot A_\varepsilon = \frac{\dot x(u - f)}{A_\varepsilon} \le s|u| - \mu s = \frac{u^2}{4\mu} - \frac{(|u| - 2\mu s)^2 + 4\mu^2 s(1 - s)}{4\mu} \le \frac{u^2}{4\mu} \quad\text{a.e.}$$
Integrating over $[0, T]$ gives $1 - \varepsilon \le A_\varepsilon(T) - A_\varepsilon(0) \le \frac{1}{4\mu}\int_0^T u^2\,dt$; letting $\varepsilon \downarrow 0$ yields $4\mu$.
(2)–(3) Using the identity $\frac{2}{\pi K}(1 - a_1 + 2K\mu)^2 = \frac{16}{\pi}\mu(1 - a_1) + \frac{2}{\pi K}(1 - a_1 - 2K\mu)^2 \ge \frac{16}{\pi}\mu(1 - a_1)$ in (7) decouples $K$ and reduces the lower bound to $\min_{s > 0}[V_0(1, s) - \frac{16}{\pi}s] = -C_2$, uniquely attained at $T_1^\infty = \pi - \arcsin(\pi/4)$ (so $a_1/\mu \to \Phi_0(T_1^\infty) \approx 1.849833$). For $0 < \mu < 1/8$, $E_0(\mu) > 2/\pi > \frac{16}{\pi}\mu$ covers $K = 0$, while taking $a_1 = \mu\Phi_0(T_1^\infty)$ and $K = \lfloor (1 - a_1)/(2\mu) \rfloor$ bounds the excess square by $4\mu^2$ with $K > 1/(8\mu)$, yielding (15) and (16). $\square$

*Remark (Physical origin of the factor of two).* In a weak-friction resonant cycle of amplitude $A$, Coulomb friction exerts a constant opposing force $\mu$ (dissipating $4\mu A$ per cycle), whereas a matched viscous damper ($\zeta_{\text{eq}} = 2\mu/\pi$) dissipates $2\pi\zeta_{\text{eq}} A^2$, matching steady-state loss at $A = 1$. Along an optimal transient ramp from $A = 0$ to $A = 1$, however, the marginal $L^2$ excitation cost per unit amplitude gain is linear in $A$ for viscous damping ($8\zeta_{\text{eq}} A$, integrating via $\int_0^1 A\,dA = 1/2$ to $4\zeta_{\text{eq}} = 8\mu/\pi$), whereas across the Regime II resonant ramp Coulomb friction exacts a constant marginal $L^2$ cost $16\mu/\pi$ per unit amplitude gain ($\int_0^1 1\,dA = 1$, with the initial seeding excursion entering only at $O(\mu^2)$ via $-C_2\mu^2$)—doubling the exact minimum Arias intensity as $\mu \downarrow 0$.

Substituting $\mathcal{E}^*(\mu) \sim \frac{16}{\pi}\mu$ into (2) shows that physical minimum Arias intensity scales **linearly** in target displacement $D$ rather than quadratically:
$$I_A^*(D) \;\sim\; 8\mu_f \sqrt{\frac{g}{R}}\,D = \frac{16\pi\mu_f}{T_{\text{iso}}}\,D.$$
Across six representative FPS base-isolator designs (Table 2), Den Hartog equivalent linearization underpredicts $I_A^*$ by $1.90\times$–$1.97\times$. Hospitals and long-period seismic bridges sit right near $\mu_c \approx 0.3732$, while tall triple-FPS buildings and LNG storage tanks fall cleanly inside the resonant multi-reversal regime ($K^* = 1, 2$). Appendix A shows that the undamped elastoplastic oscillator has a zero Arias infimum beyond yield, illustrating the role of post-yield recentering in the friction-pendulum model.

### Table 2: Real-World FPS Base-Isolator Benchmarks

| FPS Design ($R, \mu_f, D$) | $T_{\text{iso}}$ (s) | $\mu = \frac{\mu_f R}{D}$ | $K^*$ | Regime | $I_A^*$ (m/s) | $I_{A,0}$ (m/s) | $I_{A,\text{DH}}$ (m/s) | Ratio |
|---|---:|---:|---:|---|---:|---:|---:|---:|
| Nuclear ($2.0, 0.10, 0.20$) | $2.84$ | $1.000$ | $0$ | Monotonic | $0.341$ | $0.341$ | $0.177$ | **$1.922\times$** |
| Stiff bridge ($1.5, 0.08, 0.25$) | $2.46$ | $0.480$ | $0$ | Monotonic | $0.388$ | $0.388$ | $0.205$ | **$1.895\times$** |
| Long bridge ($3.5, 0.05, 0.45$) | $3.75$ | $0.389$ | $0$ | Monotonic | $0.295$ | $0.295$ | $0.151$ | **$1.957\times$** |
| Hospital ($2.2, 0.06, 0.35$) | $2.98$ | $0.377$ | $0$ | Monotonic | $0.349$ | $0.349$ | $0.177$ | **$1.969\times$** |
| Tall bldg ($4.0, 0.04, 0.60$) | $4.01$ | $0.267$ | $1$ | Resonant | $0.291$ | $0.325$ | $0.150$ | **$1.939\times$** |
| LNG tank ($3.0, 0.03, 0.50$) | $3.47$ | $0.180$ | $2$ | Resonant | $0.213$ | $0.277$ | $0.108$ | **$1.960\times$** |

### Table 3: Independent RK4 ODE Verification of Optimal Multi-Reversal Trajectories

Forward 4th-order Runge–Kutta integration (`code/verify_isolator.py`) of the exact piecewise-sinusoidal controls from Theorems 1, 3, and 4 across $\mu \in [0.01, 1.00]$ ($K^* = 0\dots 49$) matches the closed-form energy to $\le 3.4 \times 10^{-14}$ with verified strict interior velocity positivity $\dot x^* > 0$ on every half-cycle:

| $\mu$ | $K^*$ | $a_1^*$ | $\mathcal{E}_{\text{analytic}}^*$ | $\mathcal{E}_{\text{RK4}}$ | $E_0(\mu)$ | Savings vs. $E_0$ | $\mathcal{E}^* / \mathcal{E}_{\text{DH}}$ | Total $T^*$ (rad) | Max BC err |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| $1.0000$ | $0$ | $0.00000$ | $4.8937579$ | $4.8937579$ | $4.8937579$ | $0.00\%$ | $1.9218\times$ | $1.8955$ | $1.44\!\times\!10^{-13}$ |
| $0.5000$ | $0$ | $0.00000$ | $2.4027552$ | $2.4027552$ | $2.4027552$ | $0.00\%$ | $1.8871\times$ | $2.2789$ | $2.24\!\times\!10^{-13}$ |
| $0.4000$ | $0$ | $0.00000$ | $1.9825687$ | $1.9825687$ | $1.9825687$ | $0.00\%$ | $1.9464\times$ | $2.3899$ | $2.55\!\times\!10^{-13}$ |
| $0.3500$ | $1$ | $0.45986$ | $1.7462649$ | $1.7462649$ | $1.7836365$ | $2.10\%$ | $1.9593\times$ | $5.1932$ | $8.97\!\times\!10^{-13}$ |
| $0.2500$ | $1$ | $0.48221$ | $1.2369246$ | $1.2369246$ | $1.4096863$ | $12.26\%$ | $1.9430\times$ | $5.4017$ | $9.10\!\times\!10^{-13}$ |
| $0.1800$ | $2$ | $0.31391$ | $0.8982588$ | $0.8982588$ | $1.1682821$ | $23.11\%$ | $1.9597\times$ | $8.4902$ | $1.02\!\times\!10^{-12}$ |
| $0.1000$ | $4$ | $0.18825$ | $0.5034455$ | $0.5034455$ | $0.9149696$ | $44.98\%$ | $1.9770\times$ | $14.8138$ | $1.11\!\times\!10^{-12}$ |
| $0.0500$ | $9$ | $0.09332$ | $0.2531819$ | $0.2531819$ | $0.7700712$ | $67.12\%$ | $1.9885\times$ | $30.5173$ | $1.17\!\times\!10^{-12}$ |
| $0.0200$ | $24$ | $0.03713$ | $0.1016243$ | $0.1016243$ | $0.6885518$ | $85.24\%$ | $1.9954\times$ | $77.6384$ | $1.21\!\times\!10^{-12}$ |
| $0.0100$ | $49$ | $0.01853$ | $0.0508708$ | $0.0508708$ | $0.6623372$ | $92.32\%$ | $1.9977\times$ | $156.1772$ | $1.22\!\times\!10^{-12}$ |

---

## 6. Proof Boundary, Formal Verification, and Modeling Scope

### 6.1 Proof Boundary by Theorem

The companion Lean 4 development ([`FrictionIsolator/`](../../FrictionIsolator/), Mathlib `v4.34.1`, **41 kernel-audited theorems** with zero `sorry` and core axioms `{propext, Classical.choice, Quot.sound}` only) formally certifies the smooth/finite-chain core:

| Module | Audited Theorems | Formalized Scope |
|---|---:|---|
| [`FrictionIsolator/HalfCycle.lean`](../../FrictionIsolator/HalfCycle.lean) | 11 | Smooth Regime I/II half-cycle lower bounds (`half_cycle_global_lower_regime1`, `half_cycle_global_lower_regime2`), smooth strict-positivity attainment (`regime1_optimal_trajectory`, `regime2_optimal_trajectory`), and Theorem 2 (`E0_exact_formula`, `E0_tendsto_two_div_pi`). |
| [`FrictionIsolator/MultiReversal.lean`](../../FrictionIsolator/MultiReversal.lean) | 10 | Theorem 3(1)–(2) (`hasDerivAt_Phi_Psi_relation`, `uniform_increments_optimal`, `EK_exact_parametric`) and Theorem 5 (`exists_unique_mu_c`, `monotonic_optimal_above_mu_c`, `reversal_beats_monotonic_below_mu_c`, `first_order_amplitude_jump`). |
| [`FrictionIsolator/GlobalOptimality.lean`](../../FrictionIsolator/GlobalOptimality.lean) | 8 | Static Bellman inequalities (`bellman_subsolution_same_sign`, `bellman_subsolution_reversal_ge_mu`, `deadband_no_advantage`, `bellman_subsolution_upward`, `bellman_subsolution_downward`) and `global_optimality_all_chains`, establishing the lower bound for finite rest-to-rest chains under the arc-wise differentiability and control-continuity hypotheses stated in its signature. |
| [`FrictionIsolator/WeakFriction.lean`](../../FrictionIsolator/WeakFriction.lean) | 7 | `polar_universal_lower_bound_4mu` (for $C^2$ trajectories with continuous $u, \dot x, f$), `C2_const_pos`, `EK_nonasymptotic_lower_C2`, `E_star_two_term_sandwich`, `weak_friction_tendsto_16_div_pi`, `weak_friction_second_order_limit`, and `den_hartog_factor_of_two`. |
| [`FrictionIsolator/ElastoplasticContrast.lean`](../../FrictionIsolator/ElastoplasticContrast.lean) | 5 | Theorem A.1 in Appendix A (`drenick_viscous_exact_4zeta`, `epp_damped_lower_bound`, `epp_undamped_elastic_seed`, `epp_undamped_ratchet_cycle`, `epp_undamped_infimum_zero`). |
| **Total** | **41** | Audited end-to-end by [`scripts/check-axioms.sh`](scripts/check-axioms.sh). |

Beyond the Lean 4 kernel, four results are established analytically or via directed-rounding interval arithmetic in this paper:
1. **Theorem 1** upgrades the single half-cycle bound to $W^{2,2}$, and **Lemma 1 + Theorem 4** extend global optimality to unrestricted $L^2$ inputs and $W^{2,2}$ Filippov trajectories via Lipschitz truncation $W_\varepsilon$ and countable summation.
2. **Theorem 6(1)** extends the polar $4\mu$ proof to $W^{2,2}$ Filippov solutions via absolute continuity of $A_\varepsilon$.
3. **Proposition 1** establishes the entire $K \ge 1$ infinite staircase and two-branch coexistence analytically beyond Lean's first crossing (`exists_unique_mu_c`).
4. [`code/certify_coexistence.py`](code/certify_coexistence.py) (`mpmath.iv`, 65 decimal digits) certifies every displayed digit of Table 1 (all enclosure widths $\le 2.1 \times 10^{-43}$), complemented by independent RK4 integration ($\le 3.4 \times 10^{-14}$ energy match across $K^* = 0\dots 49$) and dense Bellman grid verification (maximum residual $8.88 \times 10^{-16}$).

### 6.2 Physical Limitations

Our exact results apply to constant dry Coulomb friction (neglecting velocity-, pressure-, and heating-dependent PTFE variations), small-angle spherical-dish linearization ($D/R \le 0.17$ across Table 2), unidirectional horizontal shaking without vertical normal-force coupling, and unconstrained excitation duration. They provide sharp baseline floors against which realistic multi-component numerical models and code-based equivalent-linearization procedures can be audited.

---

## Appendix A. Elastoplastic Contrast and Undamped Ratcheting

To isolate the structural role of spherical-dish recentering, we contrast (1) with a normalized elastic-perfectly-plastic (EPP) frame oscillator having zero post-yield restoring stiffness:
$$\ddot x + 2\zeta\dot x + (x - x_p) = u(\tau), \qquad |x - x_p| \le 1, \qquad (x - x_p)\dot x_p = |\dot x_p|,$$
where $x_p(\tau)$ is permanent plastic drift and target displacement $x(T) \ge \Delta \ge 1$ represents ductility demand $\Delta$. The associative flow rule $(x - x_p)\dot x_p = |\dot x_p|$ immediately implies the unilateral dissipation inequality $(x - x_p)\dot x_p \ge \dot x_p$ used in Lean's `epp_damped_lower_bound`.

**Theorem A.1 (Elastoplastic Contrast and Undamped Ratcheting).** *Driven from rest to ductility $x(T) \ge \Delta \ge 1$:*
1. *For every $\zeta > 0$ and every $C^2$ trajectory, the modified energy $V_{\text{EPP}} := \frac{1}{2}\dot x^2 + \frac{1}{2}(x - x_p)^2 + x_p$ satisfies $\dot V_{\text{EPP}} \le u\dot x - 2\zeta\dot x^2 \le u^2/(8\zeta)$ and $V_{\text{EPP}}(T) \ge \Delta - 1/2$, proving $\int_0^T u^2\,d\tau \ge 8\zeta(\Delta - 1/2)$ (recovering Drenick's $4\zeta$ at $\Delta = 1$).*
2. *For $\zeta = 0$, $\inf \mathcal{E}_{\text{EPP}}(\Delta; 0) = 0$ for every $\Delta > 1$: an $M$-half-cycle elastic seed ($E_{\text{seed}} = \frac{2}{M\pi}$) followed by $N$ infinitesimal resonant ratcheting cycles ($u = a\sin t$ to yield, free plastic coast $\delta = v_1^2/2$, free elastic unload, $E_{\text{cyc}} \le a\delta$) reaches $x \ge \Delta$ with total $L^2$ energy $< \varepsilon$ for arbitrary $\varepsilon > 0$.*

Independent RK4 integration at $\Delta = 3.0$ confirms $\mathcal{E}_{\text{total}} = 0.516 \to 0.183 \to 0.058 \to 0.0185$ as $a$ shrinks from $0.25$ to $0.008$:

| Seed half-cycles $M$ | Push amplitude $a$ | Ratchet cycles $N$ | Plastic drift/cycle $\delta$ | Energy/drift $E_{\text{cyc}}/\delta$ | Total RK4 energy $\mathcal{E}_{\text{total}}$ |
|---:|---:|---:|---:|---:|---:|
| $9$ | $0.250$ | $5$ | $0.422045$ | $0.211180$ | $0.516373$ |
| $25$ | $0.080$ | $16$ | $0.130433$ | $0.075349$ | $0.182714$ |
| $81$ | $0.025$ | $51$ | $0.039862$ | $0.024520$ | $0.057708$ |
| $251$ | $0.008$ | $159$ | $0.012635$ | $0.007950$ | $0.018508$ |

Thus the FPS isolator's strict positive Arias barrier $\mathcal{E}^*(\mu) \ge 4\mu > 0$ depends essentially on spherical-dish recentering: removing post-yield stiffness collapses the worst-case Arias floor to zero unless supplemented by viscous damping $\zeta > 0$.

---

## References

1. V. A. Zayas, S. S. Low, and S. A. Mahin, "A simple pendulum technique for achieving seismic isolation," *Earthquake Spectra*, vol. 6, no. 2, pp. 317–333, 1990.
2. M. Constantinou, A. Mokha, and A. Reinhorn, "Teflon bearings in base isolation II: Modeling," *Journal of Structural Engineering (ASCE)*, vol. 116, no. 2, pp. 455–474, 1990.
3. J. P. Den Hartog, "Forced vibrations with combined Coulomb and viscous friction," *Transactions of the ASME*, vol. 53, pp. 107–115, 1931.
4. R. F. Drenick, "Model-free design of aseismic structures," *Journal of the Engineering Mechanics Division (ASCE)*, vol. 96, no. 4, pp. 483–493, 1970.
5. B. D. Westermo, "The critical excitation and response of simple dynamic systems," *Journal of Sound and Vibration*, vol. 100, no. 2, pp. 233–242, 1985.
6. N. Makris and S.-P. Chang, "Effect of viscous, viscoplastic and friction damping on the response of seismic isolated structures," *Earthquake Engineering & Structural Dynamics*, vol. 29, no. 1, pp. 85–107, 2000.
7. R. S. Jangid, "Optimum friction pendulum system for near-fault motions," *Engineering Structures*, vol. 27, no. 3, pp. 349–359, 2005.
8. I. Imran, D. M. Siringoringo, and J. Michael, "Seismic performance of reinforced concrete buildings with double concave friction pendulum base isolation system: case study of design by Indonesian code," *Structures*, vol. 34, pp. 462–478, 2021.
9. W. Zheng, P. Tan, J. Li, H. Wang, Y. Liu, and Z. Xian, "Superelastic conical friction pendulum isolator for seismic isolation of bridges under near-fault ground motions," *Structural Control and Health Monitoring*, vol. 2023, article 5497731, 2023.
10. J. Li, P. Tan, K. Yang, J. Liu, S. Yamazaki, and S. Yamada, "Optimum design parameters for double concave friction pendulum system considering ground motion characteristics and friction heating," *Nonlinear Dynamics*, vol. 112, no. 19, pp. 16891–16915, 2024.
11. G. Shid, M. R. Shiravand, and S. Mahboubi, "Direction effect of vertical ground motion on seismic damages of friction-based isolated RC piers," *Advances in Bridge Engineering*, vol. 6, no. 1, article 9, 2025.
12. I. Takewaki, *Critical Excitation Methods in Earthquake Engineering*, 2nd ed., Butterworth-Heinemann, 2013.
13. K. Kojima and I. Takewaki, "Critical earthquake response of elastic-plastic structures under near-fault ground motions (Part 1: Fling-step input)," *Frontiers in Built Environment*, vol. 1, article 12, 2015.
14. T. Nakamura, K. Fujita, and I. Takewaki, "A simple critical response evaluation method for base-isolation building-connection hybrid system under double impulse as representative of near-fault ground motion," *Frontiers in Built Environment*, vol. 7, article 790584, 2021.
15. I. Takewaki, "Review: Critical excitation problems for elastic–plastic structures under simple impulse sequences," *Japan Architectural Review*, vol. 8, no. 1, article e70037, 2025.
