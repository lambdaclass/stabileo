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
      set text(size: 7.4pt, fill: luma(100), style: "italic")
      grid(
        columns: (1fr, auto),
        align: (left, right),
        [Non-Asymptotic Sub-Gaussian Fragility & Spectral-Bandwidth Risk Bounds in Lean~4],
        [#counter(page).display()],
      )
      v(-0.55em)
      line(length: 100%, stroke: 0.45pt + rule-gray)
    }
  },
  footer: context {
    if counter(page).get().first() == 1 {
      align(center)[#text(size: 7.8pt, fill: luma(110))[1]]
    }
  },
)
#set text(font: "New Computer Modern", size: 8.45pt, fill: luma(20))
#set par(justify: true, leading: 0.46em, first-line-indent: 0pt)
#set heading(numbering: "1.1")
#set math.equation(numbering: none, supplement: [Eq.])
#show heading.where(level: 1): it => block(above: 0.78em, below: 0.28em, sticky: true)[
  #set text(size: 9.4pt, weight: "bold", fill: navy, hyphenate: false)
  #it
]
#show heading.where(level: 2): it => block(above: 0.56em, below: 0.20em, sticky: true)[
  #set text(size: 8.8pt, weight: "bold", fill: luma(35))
  #it
]
#show figure.caption: it => {
  set text(size: 7.35pt, fill: luma(45))
  set par(justify: true, leading: 0.41em)
  it
}
#show figure: set block(above: 0.44em, below: 0.48em)

#let eq(body, lbl) = {
  set math.equation(numbering: "(1)")
  [#body #lbl]
}

#let thm-counter = counter("theorem")
#let theorem(title: none, breakable: false, body) = {
  thm-counter.step()
  block(
    above: 0.42em,
    below: 0.42em,
    inset: (left: 0.50em, right: 0.42em, y: 0.32em),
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
      Certified Probabilistic Collapse Risk Above $B^*$: Non-Asymptotic\
      Weighted-$chi^2$ and Sub-Gaussian Fragility Envelopes in Lean~4
    ]
    #v(0.28em)
    #text(size: 9.5pt, fill: luma(25))[
      Federico Carrone#super[1,2,\*], Bautista Chesta#super[1,2], and Diego Kingston#super[1,2]
    ]
    #v(0.14em)
    #text(size: 7.75pt, style: "italic", fill: luma(85))[
      #super[1]Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina \
      #super[2]Stabileo #h(0.8em) #super[\*]Corresponding author: `mail@fcarrone.com`
    ]
    #v(0.28em)
  ]
  #block(
    inset: (x: 1.08em, y: 0.42em),
    fill: tint,
    stroke: (y: 0.7pt + navy),
    width: 100%,
  )[
    #set text(size: 7.95pt)
    #set par(justify: true, leading: 0.43em)
    *Abstract.* Deterministic energy barriers $B^*$ proved in Lean~4 certify exact zero collapse probability whenever modeled ground-motion or gust energy satisfies $"IM"(omega) < B^*$, yet risk-targeted design codes (ASCE~7, FEMA~P695, ASCE~43) govern *probabilistic* collapse rates above $B^*$. Standard practice fits smooth lognormal fragility curves to Incremental Dynamic Analysis (IDA), which assign nonzero collapse probability below $B^*$ and can underpredict narrowband resonance collapse above $B^*$. We present a machine-checked finite-dimensional measure-theoretic concentration library in Lean~4 (`StochasticFragility`, *35 kernel-audited theorems*, zero `sorry`, strictly `[Classical.choice, Quot.sound, propext]`) addressing finite-mode Gaussian Parseval energy while leaving the infinite-dimensional continuous-time Itô--Freidlin--Wentzell extension open. Starting from Mathlib's probability and Gaussian-measure primitives, we derive the exact weighted Karhunen--Loève / Fourier Parseval $chi^2$ moment generating function and establish the *exact non-asymptotic spectral-bandwidth fragility envelope*: for any finite-mode Gaussian excitation of mean energy $mu_E < B^*$, safety ratio $r = B^* / mu_E > 1$, Cramér rate function $Psi(r) := r - 1 - ln r$, and effective spectral bandwidth $N_"eff" = (sum_k sigma_k^2) / sigma_"max"^2 in [1, m]$, collapse probability obeys $PP("Fail") <= exp(-frac(N_"eff", 2) Psi(r))$, alongside a first-principles Lean~4 proof of the Laurent--Massart~(2000) quadratic tail bound and the exact ratio $exp(frac(N_2 - N_1, 2) Psi(r)) > 1$ amplifying the *certified Chernoff collapse-probability upper bound* when bandwidth shrinks from $N_2$ to $N_1 < N_2$ at equal mean energy. Coupling this envelope to disjoint marked-event Poisson hazard tiers yields certified 50-year collapse-rate upper bounds, closed-form sufficient deterministic barriers $B^*_"min"$ for ASCE~7 targets, and an algebraic aftershock upper-bound sensitivity law under quadratic barrier contraction $B^*_"after" = (1 - delta)^2 B_0^*$ with exact supercritical flip $delta_"crit" = 1 - 1 / sqrt(r_0)$. From Mathlib's Gaussian CDF $Phi(z)$, we prove that every smooth lognormal fragility assigns strictly positive spurious risk mass over any sub-barrier window $(a, B^*)$ carrying positive hazard mass, and we pair Lean's algebraic single-mode point inequality with a *common-probability-space* comparison integrating $EE_E [F_"LN" (E)]$ against exact energy-exceedance tails and empirical nonlinear RK4 collapse frequencies. Across *149 real recorded strong-motion accelerograms* from 21 earthquakes, *50,000-sample spectral Monte Carlo* sweeps (0/52 violations; also quantifying the conservatism price of summarizing the spectrum by $N_"eff"$ alone), and *57,000 idealized nonlinear RK4 ODE runs* (0/57,000 sub-barrier violations), near-fault records show 2.49× narrower $D_(5text("--")95)$ time--bandwidth proxy than subduction records (1.93× event-clustered across 21 earthquakes), smooth lognormal fits place 3.05%--15.26% of modeled annual risk inside $[0, B^*)$, and on an 8-story RC shear wall under strong resonant excitation ($mu_(I_A) = 40 B^*$), actual RK4 collapse reaches 80.13% vs.~36.57% predicted by the common-space integrated broadband lognormal curve ($2.19 times$ underprediction).
  ]
  #v(0.32em)
]

= Introduction

Modern performance-based earthquake and wind engineering governs structural safety through probabilistic collapse targets: ASCE~7 @asce7_22 stipulates a 50-year collapse probability below $1%$ for Risk Category~II buildings ($lambda_"col" <= 2.01 times 10^(-4) "yr"^(-1)$) and below $0.1%$ for Risk Category~IV essential facilities ($lambda_"col" <= 2.00 times 10^(-5) "yr"^(-1)$), while nuclear structures @asce43_19 enforce $lambda_"col" <= 10^(-4) "yr"^(-1)$ @luco2007. In current engineering workflows @fema_p695 @cornell2002 @baker2015, conditional collapse fragility $PP("Fail" | "IM" = x)$ is modeled by a two-parameter smooth lognormal cumulative distribution $F_"LN" (x) = Phi(ln(x / theta_m) / beta)$ fitted to finite Incremental Dynamic Analysis (IDA) suites @vamvatsikos2002, where $Phi(z)$ denotes the standard normal CDF throughout this paper.

Prior papers in this repository established machine-checked deterministic energy barriers $B^* > 0$ via optimal-control and storage--supply arguments for rocking blocks and friction-pendulum isolators (Papers~6--7). Whenever a deterministic theorem guarantees $"Fail" subset.eq {omega | B^* <= "IM"(omega)}$, distribution-free measure monotonicity forces exact zero collapse probability on the entire sub-barrier domain ${"IM" < B^*}$. A natural question---and the finite-dimensional discrete-spectrum precursor to the open infinite-dimensional continuous-time Itô--Freidlin--Wentzell large-deviations problem---is: *how can a machine-checked deterministic barrier $B^*$ be converted into a non-asymptotic probabilistic collapse upper bound above $B^*$ for finite-mode Gaussian excitations inside Mathlib?*

In this paper, we formalize this finite-dimensional weighted-$chi^2$ / Laurent--Massart concentration theory inside a 35-theorem, kernel-audited Lean~4 probability library (`StochasticFragility`), paired with spectral bandwidth measurements on *149 real historical strong-motion accelerograms* from 21 earthquakes and simulator-to-theorem checks across *57,000 idealized nonlinear RK4 ODE runs*:
+ *Measure-theoretic Chernoff core (`ChernoffCore.lean`, 9 theorems):* Starting directly from Mathlib's `MeasureTheory.mul_meas_ge_le_lintegral₀`, Bochner expectation, `gaussianReal 0 1`, and `iIndepFun.mgf_sum`, we prove the exact chi-square MGF $(1 - 2 t)^(-1/2)$ from `integral_gaussian`, establish Bochner integrability of weighted Karhunen--Loève / Fourier Parseval energies $E = sum_(k=1)^m sigma_k^2 Z_k^2$, and prove the sharp spectral-bandwidth cumulant bound via superlinearity of $-ln(1 - x) / x$ on $(0, 1)$.
+ *Non-asymptotic fragility & spectral-bandwidth upper-bound sensitivity (`SpectralBandwidth.lean`, 11 theorems):* Defining the Cramér rate function $Psi(r) := r - 1 - ln r$ (`rateFunction`, distinct from the normal CDF $Phi(z)$) and optimizing the Chernoff tilt at $t^* = (1 - mu_E / B^*) / (2 sigma_"max"^2)$ yields the closed-form envelope $PP("Fail") <= exp(-frac(N_"eff", 2) Psi(r))$, a complete Lean~4 proof of the Laurent--Massart~(2000) quadratic tail bound @laurent2000, the bandwidth sandwich $1 <= N_"eff" <= N_"PR" <= m$, and the exact multiplicative amplification of the certified Chernoff upper bound when bandwidth narrows.
+ *Annual code targets & post-mainshock drift sensitivity (`AnnualRiskAndCodes.lean`, 9 theorems):* Over disjoint marked-event homogeneous Poisson hazard tiers, we certify annual collapse-rate upper bounds, 50-year risk bounds, closed-form sufficient deterministic barriers $B^*_"min"$ meeting ASCE~7 Categories~II/IV and Nuclear targets, and the exact post-mainshock quadratic $P$--$Delta$ upper-bound inflation and supercritical regime flip at $theta x_(p 1) = 1 - 1 / sqrt(r_0)$.
+ *Formal limitations of smooth lognormal fragility (`LognormalBreakdown.lean`, 6 theorems) & common-probability-space audit:* Using Mathlib's genuine `gaussianReal 0 1` CDF $Phi(z)$, we prove that *every* smooth lognormal fragility assigns strictly positive spurious risk mass below $B^*$, and we carefully separate Lean's algebraic single-mode point inequality from a rigorous common-probability-space integration $EE_E [F_"LN" (E)]$ evaluated against exact energy-exceedance tails and empirical nonlinear RK4 collapse frequencies.

= Measure-Theoretic Chernoff Core & Spectral Cumulants

Let $(Omega, cal(F), mu)$ be a probability space (`[IsProbabilityMeasure μ]`), let $"Fail" subset.eq Omega$ denote a structural collapse event, and let $"IM" : Omega -> RR$ be a measurable intensity measure---specifically $L^2$ Arias intensity $I_A = frac(pi, 2 g) integral_0^T a_g (t)^2 d t$ @arias1970 @drenick1970 or wind gust energy. Suppose a deterministic structural theorem certifies $"Fail" subset.eq {omega | B^* <= "IM"(omega)}$.

In `StochasticFragility/`#sym.zws`ChernoffCore.lean`, `deterministic_`#sym.zws`exclusion_`#sym.zws`zero_tail` proves $mu("Fail" inter {"IM" < B^*}) = 0$ and $mu("Fail") <= mu({"IM" >= B^*})$. Directly from Mathlib's extended-nonnegative Markov lemma `mul_meas_ge_`#sym.zws`le_lintegral₀`, `ennreal_`#sym.zws`exponential_`#sym.zws`markov_`#sym.zws`collapse_bound` certifies $op("ofReal")(e^(t B^*)) mu("Fail") <= integral^(-) op("ofReal")(e^(t "IM")) d mu$ for every $t > 0$ and measurable $"IM"$, and `exponential_`#sym.zws`markov_`#sym.zws`collapse_bound` establishes the Bochner Chernoff bound:
#eq($ (mu("Fail")).op("toReal") <= e^(-t B^*) integral_Omega e^(t "IM"(omega)) d mu(omega), $, <eq:chernoff>)
requiring explicit integrability of $omega |-> e^(t "IM"(omega))$.

To evaluate @eq:chernoff without unverified assumptions, expand a stochastic ground-motion or wind record in an $L^2$-orthonormal Karhunen--Loève or Fourier basis $u(t, omega) = sum_(k=1)^m sigma_k Z_k (omega) phi_k (t)$ with $norm(phi_k)_(L^2) = 1$ and independent standard Gaussian modal amplitudes $Z_k tilde cal(N)(0, 1)$ (`iIndepFun Z μ`, `Measure.map (Z k) μ = gaussianReal 0 1`). By Parseval's identity, total $L^2$ excitation energy is the weighted chi-square quadratic form
#eq($ E(omega) = sum_(k=1)^m sigma_k^2 Z_k (omega)^2, quad mu_E := EE[E] = sum_(k=1)^m sigma_k^2. $, <eq:parseval>)

Evaluating `integral_gaussian` directly on `gaussianReal 0 1`, `gaussian_sq_mgf_exact` and `gaussian_sq_mgf_bound` prove that for every $2 t sigma_k^2 < 1$, $omega |-> e^(t sigma_k^2 Z_k (omega)^2)$ is Bochner integrable with exact MGF $(1 - 2 t sigma_k^2)^(-1/2) = exp(-frac(1, 2) ln(1 - 2 t sigma_k^2))$. Induction over finite subsets via `iIndepFun.indepFun_finsetSum_of_notMem` and `IndepFun.integrable_mul` (`weighted_chi_square_exp_integrable`) certifies full Bochner integrability of $e^(t E)$, while `iIndepFun.mgf_sum` yields the exact logarithmic cumulant sum $Lambda_E (t) = sum_(k=1)^m (-frac(1, 2) ln(1 - 2 t sigma_k^2))$.

#theorem(title: "Spectral-Bandwidth Cumulant Bound")[
  Let $h(u) = (-ln(1 - u)) / u$ on $(0, 1)$. Because $h'(u) = (u / (1 - u) + ln(1 - u)) / u^2 >= 0$, every modal energy weight $sigma_k^2 <= sigma_"max"^2$ ($sigma_"max" > 0$) and tilt $0 < t < 1 / (2 sigma_"max"^2)$ satisfies
  $ sum_(k=1)^m (-frac(1, 2) ln(1 - 2 t sigma_k^2)) <= -frac(N_"eff", 2) ln(1 - 2 t sigma_"max"^2), $
  where $N_"eff" := (sum_(k=1)^m sigma_k^2) / sigma_"max"^2 = mu_E / sigma_"max"^2$ is the *effective spectral bandwidth*. Consequently, the moment generating function $EE[e^(t E)]$ is bounded above by $exp(-frac(N_"eff", 2) ln(1 - 2 t sigma_"max"^2))$.
]

The analytic step is remarkably clean: applying $ln(z) <= z - 1$ at $z = (1 - u)^(-1)$ immediately gives $u / (1 - u) + ln(1 - u) >= 0$, certifying global monotonicity of $h$ on $(0, 1)$ without higher-order Taylor remainders.

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig1_left_truncated_and_chernoff_fragility.svg", width: 100%),
    caption: [
      *Non-asymptotic Chernoff fragility envelopes vs.~50,000-run Monte Carlo and FEMA~P695 lognormal comparison.*
      *(a)* Exact Lean~4 Theorem~16 spectral-bandwidth envelopes (solid) and Theorem~18 Laurent--Massart bounds (dashed) strictly upper-bound empirical 50,000-sample Monte Carlo exceedance probabilities across all four Kanai--Tajimi / Fourier spectral regimes (*0 / 52 violations*).
      *(b)* For the idealized Hospital FPS isolator ($B^* = 0.349 "m/s"$, 149 real-earthquake IDA median $theta_m = 18.96 "m/s"$), FEMA~P695 smooth lognormal fragility $F_"LN" (x)$ (solid crimson) assigns *15.26%* of its modeled annual collapse risk inside the zero-probability sub-barrier region $[0, B^*)$. Comparing against the single-mode $chi^2_1$ energy-exceedance tail $2 Phi(-sqrt(B^* / mu_E))$ (dash-dot navy) on a *common probability space* by integrating $EE[F_"LN" (mu_E Z^2)]$ (dashed purple) yields a $77.9 times$ gap at $mu_E = B^* / 2$ (vs.~$240 times$ for the algebraic point evaluation $F_"LN" (mu_E)$ of Theorem~35).
    ],
  ) <fig:chernoff>
]

= Exact Non-Asymptotic Fragility & Spectral-Bandwidth Vulnerability

Define the chi-square Cramér rate function $Psi(r) := r - 1 - ln r$ (`rateFunction` in Lean, reserving $Phi(z)$ exclusively for the standard normal CDF). In `StochasticFragility/SpectralBandwidth.lean`, `rate_function_strictly_positive` and `rate_function_strictMonoOn` prove $Psi(r) > 0$ and strict monotonicity on $[1, oo)$, while `rate_function_quadratic_lower_bound` proves the sharp rational lower bound
#eq($ Psi(r) = r - 1 - ln r >= frac((r - 1)^2, 2 r) quad forall r >= 1, $, <eq:quad_lb>)
with exact equality at $r = 1$. Optimizing the Chernoff exponent $g(t) = -t B^* - frac(N_"eff", 2) ln(1 - 2 t sigma_"max"^2)$ over $t in (0, 1 / (2 sigma_"max"^2))$ yields the unique exact global minimizer (`spectral_bandwidth_chernoff_optimal_t`, `spectral_bandwidth_chernoff_exponent_minimality`):
#eq($ t^* = frac(1 - mu_E / B^*, 2 sigma_"max"^2) = frac(1 - r^(-1), 2 sigma_"max"^2), quad r := frac(B^*, mu_E) > 1. $, <eq:tstar>)

#theorem(title: "Spectral-Bandwidth Chernoff Envelope and Laurent--Massart Tail")[
  Let $E(omega) = sum_(k=1)^m sigma_k^2 Z_k (omega)^2$ be the Parseval energy of $m$ independent standard Gaussian modes with mean $mu_E = sum_k sigma_k^2 > 0$, variance proxy $v = sum_k sigma_k^4 > 0$, peak modal weight $sigma_"max"^2 >= sigma_k^2$, and effective bandwidth $N_"eff" = mu_E / sigma_"max"^2$. For any deterministic Lean~4 barrier $B^* > mu_E$ certifying $"Fail" subset.eq {omega | B^* <= E(omega)}$:
  (i) *Exact Spectral-Bandwidth Envelope*:
  $ (mu("Fail")).op("toReal") <= exp(-frac(N_"eff", 2) Psi(r)), quad r = frac(B^*, mu_E) > 1, $
  which also holds verbatim for any random intensity $I : Omega -> RR$ and scalars $sigma_"max" > 0$, $0 < mu_E < B^*$ (with $N_"eff" := mu_E / sigma_"max"^2$) obeying $"Fail" subset.eq {omega | B^* <= I(omega)}$ and, for every $t in (0, 1 / (2 sigma_"max"^2))$, both exponential integrability $omega |-> e^(t I(omega)) in L^1(mu)$ and $op("mgf")(I, mu, t) <= exp(-frac(N_"eff", 2) ln(1 - 2 t sigma_"max"^2))$;
  (ii) *Exact Laurent--Massart Quadratic Tail*: for every $x > 0$, $PP(E >= mu_E + 2 sqrt(v x) + 2 sigma_"max"^2 x) <= e^(-x)$, and inverting at $B^* > mu_E$ gives $(mu("Fail")).op("toReal") <= exp(-x^*(B^*))$ with
  $ x^*(B^*) = frac((sqrt(v + 2 sigma_"max"^2 (B^* - mu_E)) - sqrt(v))^2, 4 sigma_"max"^4). $
]

Unlike asymptotic Freidlin--Wentzell large deviations @freidlin1998, both bounds hold *non-asymptotically* for every finite mode count $m >= 1$ and every safety ratio $r > 1$, with zero undetermined prefactors.

== Spectral-Bandwidth Sandwich & Upper-Bound Sensitivity

Two dimensionless spectral invariants govern tail concentration: the peak-normalized effective bandwidth $N_"eff" = mu_E / sigma_"max"^2$ and the spectral participation ratio $N_"PR" := mu_E^2 / (sum_(k=1)^m sigma_k^4) = mu_E^2 / v$. In `spectral_bandwidth_bounds_1_to_m`, we prove via Cauchy--Schwarz the exact ordering
#eq($ 1 <= N_"eff" <= N_"PR" <= m, $, <eq:sandwich>)
attaining $N_"eff" = 1$ for a single-mode resonant pulse ($sigma_(k_0) = sigma_"max"$, $sigma_k = 0$ for $k != k_0$) and $N_"eff" = m$ for flat white noise ($sigma_k^2 = sigma_"max"^2$ for all $k$).

Comparing two stochastic ground-motion classes that share the *exact same mean Arias intensity* $mu_E < B^*$ (identical safety ratio $r = B^* / mu_E > 1$) but differ in effective bandwidth $N_1 < N_2$, `narrowband_vs_broadband_exponential_vulnerability` proves the exact ratio of their *certified Chernoff collapse-probability upper bounds*:
#eq($ frac(exp(-frac(N_1, 2) Psi(r)), exp(-frac(N_2, 2) Psi(r))) = exp(frac(N_2 - N_1, 2) Psi(r)) > 1. $, <eq:narrowband>)
We emphasize carefully that @eq:narrowband is a ratio of *certified Chernoff upper-bound envelopes*, not directly a ratio of exact collapse-tail probabilities; nevertheless, it captures the same concentration mechanism behind narrowband basin resonance @singh1988 and near-fault velocity pulses @baker2007—consistent with the empirical $8.2 times$ jump in actual nonlinear RK4 collapse frequency observed at equal mean Arias energy in Section~6.2.

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig2_spectral_bandwidth_149_real_records.svg", width: 100%),
    caption: [
      *Descriptive spectral bandwidth proxy across 149 real recorded historical earthquakes (zero synthetics) and Chernoff upper-bound ratio.*
      *(a)* Strong-motion ($D_(5text("--")95}$) sample Parseval bandwidth proxy $N_"eff" = (sum_k |A_k|^2) / (max_k |A_k|^2)$ vs.~duration across 21 historical earthquakes: near-fault pulses ($n=88$, record median $12.36$, event-clustered median $12.37$, min~$2.69$ at 2016 Norcia) have *2.49× narrower* record-level (1.93× event-clustered) time--bandwidth proxy than long-duration subduction records ($n=27$, record median $30.75$, event-clustered $23.92$, max~$75.24$ at 2015 Illapel; 0/149 violations of Theorem~19's sandwich).
      *(b)* Theorem~20 multiplicative amplification of the *certified Chernoff collapse-probability upper bound* vs.~subduction median ($N_2 = 30.75$) at equal mean Arias energy, reaching *3,980×* (near-fault median) and *$1.39 times 10^5$×* (near-fault p10) at $r = 3$.
    ],
  ) <fig:real149>
]

= Certified Annual Collapse Rates, ASCE~7 Targets & Aftershock Sensitivity

In `StochasticFragility/AnnualRiskAndCodes.lean`, we bridge instantaneous fragility envelopes to lifetime code reliability and multi-hazard mainshock--aftershock risk.

== Disjoint Marked-Event Poisson Hazard Tiers & Sufficient Barriers

Model seismic or wind arrivals as a *homogeneous marked Poisson process* with stationary, independent event arrivals and conditionally independent collapse outcomes given each event's intensity mark (single-event independence; sequential mainshock--aftershock clustering is treated separately in Section~4.2). Partition the mark space into $K$ *disjoint* sub-barrier event tiers with annual occurrence rates $lambda_j >= 0$ (mean energies $mu_(E,j) < B^*$, bandwidths $N_("eff",j) > 0$, conditional collapse probabilities $p_j <= exp(-frac(N_("eff",j), 2) Psi(B^* / mu_(E,j)))$) plus a disjoint super-barrier residual tier at rate $lambda_"ext" >= 0$ ($p_"ext" <= 1$). Theorem~21 (`certified_annual_collapse_rate_bound`) and Theorem~22 (`fifty_year_collapse_risk_bound`) certify the marked-Poisson collapse rate and $T$-year lifetime risk upper bounds:
#eq($ lambda_"col" = lambda_"ext" p_"ext" + sum_(j=1)^K lambda_j p_j \ <= lambda_"ext" + sum_(j=1)^K lambda_j exp(-frac(N_("eff",j), 2) Psi(frac(B^*, mu_(E,j)))) =: overline(lambda)_"col", \ P_T = 1 - e^(-T lambda_"col") <= 1 - e^(-T overline(lambda)_"col") <= T overline(lambda)_"col". $, <eq:annual>)

Using `poisson_return_period_target_iff` ($1 - e^(-T lambda_"col") <= P_"target" <==> lambda_"col" <= -ln(1 - P_"target") / T$) together with @eq:quad_lb, `sufficient_safety_ratio_for_rate_target` solves $(r_0 - 1)^2 / (2 r_0) = kappa$ in closed form to yield an explicit engineering design formula (`asce7_risk_target_sufficient_barrier`, `asce7_fifty_year_sufficient_barrier`):

#theorem(title: "Closed-Form ASCE 7 Sufficient Barrier")[
  Let a marked hazard tier occur at annual rate $lambda_0 > 0$ with mean energy $mu_E > 0$ and spectral bandwidth $N_"eff" > 0$. For any target lifetime collapse probability $P_"target" in (0, 1)$ over $T > 0$ years with implied annual rate $lambda_"target" := -ln(1 - P_"target") / T < lambda_0$, define $kappa := (2 / N_"eff") ln(lambda_0 / lambda_"target") > 0$. Then *every* structure whose Lean~4 deterministic barrier satisfies
  $ B^* >= B^*_"min" := mu_E (1 + kappa + sqrt(kappa^2 + 2 kappa)) $
  is mathematically certified to obey the single-tier rate bound $lambda_0 exp(-frac(N_"eff", 2) Psi(B^* / mu_E)) <= lambda_"target"$, and hence the $T$-year Poisson target $1 - e^(-T lambda_"col") <= P_"target"$ whenever $lambda_"col" <= lambda_0 exp(-frac(N_"eff", 2) Psi(B^* / mu_E))$ (or whenever the aggregate multi-tier upper bound satisfies $overline(lambda)_"col" <= lambda_"target"$).
]

Because $kappa prop 1 / N_"eff"$, the sufficient safety ratio $B^*_"min" / mu_E$ grows monotonically as $1 / N_"eff"$ increases: certifying ASCE~7 Category~II ($P_(50) <= 1%$, $lambda_"target" = 2.01 times 10^(-4) "yr"^(-1)$) from a 475-year DBE hazard tier ($lambda_0 = 1/475$) requires $B^*_"min" / mu_"DBE" = 1.726$ on broadband subduction sites ($N_"eff" = 30.8$), rising to $2.328$ at the near-fault median ($N_"eff" = 12.4$), $3.826$ at the near-fault 10th percentile ($N_"eff" = 4.47$), and $11.31$ for a single-mode resonant pulse ($N_"eff" = 1$).

== Quadratic Barrier Contraction & Aftershock Sensitivity

Prior work @carrone2026unified (release `v2.0.0`) proved a two-sided quadratic contraction of the certified aftershock collapse barrier for an idealized $P$--$Delta$ hysteretic frame @bernal1987 @ruizgarcia2012 resting statically at post-mainshock residual plastic drift $x_(p 1) >= 0$ with stability coefficient $theta > 0$:
#eq($ B^*_"after" = (1 - delta)^2 B_0^*, quad delta := theta x_(p 1) in [0, 1), $, <eq:junctionE>)
where $B_0^* = 4 zeta (1 + 1 / theta)$ is the undamaged energy floor. Substituting @eq:junctionE into our spectral-bandwidth envelope produces three coupled theorems:

#theorem(title: "Aftershock Upper-Bound Inflation, Critical Flip, and Self-Centering Invariance")[
  Let $r_0 = B_0^* / mu_E > 1$ be the undamaged aftershock safety ratio and $delta = theta x_(p 1) in (0, 1)$ the post-mainshock residual drift fraction.
  (i) *Exponential Upper-Bound Inflation*: Whenever $0 < delta < 1 - 1 / sqrt(r_0)$, the contracted safety ratio $r_"after" = (1 - delta)^2 r_0 in (1, r_0)$ strictly inflates the certified Chernoff aftershock collapse upper bound by the exact multiplicative factor
  $ exp(frac(N_"eff", 2) [r_0 (1 - (1 - delta)^2) + 2 ln(1 - delta)]) > 1. $
  (ii) *Critical Supercritical Regime Flip*:
  $ (1 - delta)^2 r_0 <= 1 <==> delta >= delta_"crit" := 1 - frac(1, sqrt(r_0)), $
  so reaching $theta x_(p 1) = 1 - 1 / sqrt(r_0)$ extinguishes exponential Chernoff protection and transitions the damaged model into the supercritical regime ($r_"after" <= 1$).
  (iii) *Self-Centering Invariance*: Idealized self-centering systems enforcing $x_(p 1) = 0$ keep $B^*_"after" = B_0^*$ and preserve the certified Chernoff envelope identically across mainshock--aftershock sequences.
]

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig3_aftershock_fragility_explosion.svg", width: 100%),
    caption: [
      *Mainshock--aftershock $P$--$Delta$ Chernoff upper-bound inflation and idealized nonlinear RK4 consistency sweeps.*
      *(a)* Exact Theorem~27--29 certified Chernoff aftershock collapse upper bounds at undamaged safety ratio $r_0 = 4.0$ across real aftershock spectral bandwidth proxies ($N_"eff"=3.94$ Elbistan, $13.1$ Düzce, $30.8$ subduction): post-mainshock residual drift $theta x_(p 1)$ inflates the certified Chernoff upper bound by 10,662×--52,357× on the 1999 İzmit $->$ Düzce doublet and pushes 2023 Pazarcık $->$ Elbistan ($theta x_(p 1) = 0.45$, $N_"eff" = 3.94$) to a $96.3%$ upper bound just shy of the exact critical regime flip $delta_"crit" = 1 - 1/sqrt(4) = 0.50$. Self-centering ($theta x_(p 1) = 0$) preserves the bound identically.
      *(b)* Idealized nonlinear RK4 stochastic aftershock sweeps (12,000 runs at $mu_(I_A) = 0.08 "m/s"$, *0 / 57,000 sub-barrier simulator violations*): empirical RK4 collapse frequency rises from $34.9%$ undamaged to $69.9%$ at $theta x_(p 1)=0.10$, $97.1%$ at $0.30$, and $100.0%$ at $0.70$, tracking the quadratic contraction $(1 - theta x_(p 1))^2$.
    ],
  ) <fig:aftershock>
]

= Smooth Lognormal Fragility: Formal Inadmissibility & Common-Space Comparison

We define the standard normal CDF directly from Mathlib's Gaussian probability measure, $Phi(z) := (op("gaussianReal") 0 1 ((-infinity, z])).op("toReal")$ (`stdNormalCDF`), and the FEMA~P695 conditional lognormal fragility $F_"LN" (x) := Phi(ln(x / theta_m) / beta)$. Proving strict positivity of `gaussianReal 0 1` on every non-degenerate interval $[a, b]$ via its strictly positive density yields $0 < Phi(z) < 1$ and strict monotonicity of $Phi$:

#theorem(title: "Sub-Barrier Inadmissibility and Algebraic Single-Mode Point Inequality")[
  Let $theta_m > 0$, $beta > 0$, and let $B^* > 0$ be any deterministic Lean~4 barrier certifying $"Fail" subset.eq {omega | B^* <= "IM"(omega)}$.
  (i) *Sub-Barrier Inadmissibility* (`lognormal_fragility_violates_deterministic_barrier`, `lognormal_subbarrier_spurious_risk_mass`): For every $0 < x < B^*$, $0 < F_"LN" (x) < 1$ whereas $mu("Fail" inter {"IM" < B^*}) = 0$. Moreover, for *every* finite hazard measure $nu$ assigning positive mass $nu((a, B^*)) > 0$ to any window $0 < a < B^*$, integrating $F_"LN"$ produces strictly positive spurious risk:
  $ 0 < F_"LN" (a) dot (nu((a, B^*))).op("toReal") <= integral_(a)^(B^*) F_"LN" (x) d nu(x). $
  (ii) *Algebraic Point-Evaluation Inequality* (`narrowband_single_mode_exact_tail`, `broadband_lognormal_underestimates_narrowband_pulse`): A single-mode Gaussian pulse $E(z) = mu_E z^2$ ($N_"eff" = 1$, $z tilde cal(N)(0,1)$) has exact unconditional energy-exceedance probability $PP(E >= B^*) = 2 Phi(-sqrt(B^* / mu_E))$. Whenever $ln(mu_E / theta_m) / beta < -sqrt(B^* / mu_E)$, the point evaluation at $x = mu_E$ satisfies $F_"LN" (mu_E) < frac(1, 2) PP(E >= B^*) < PP(E >= B^*)$.
]

*Common-Probability-Space & Event-Equivalence Distinction.* Theorem~5(i) is unconditional: no smooth lognormal curve can vanish on $[0, B^*)$. By contrast, interpreting Theorem~5(ii) requires two essential statistical distinctions:
1. *Conditional point evaluation vs.~common-space integration:* $F_"LN" (mu_E)$ is a *conditional* fragility evaluated at the deterministic intensity $x = mu_E$, whereas $PP(E >= B^*)$ is the *unconditional* exceedance probability of the heavy-variance random variable $E = mu_E Z^2$. Comparing them directly conflates point evaluation with random-intensity averaging. An apples-to-apples comparison on the *same probability space* integrates the conditional lognormal curve over the identical random intensity distribution $p_E$:
   #eq($ EE_E [F_"LN" (E)] = integral_0^(infinity) F_"LN" (x) p_E (x) d x. $, <eq:common_space>)
2. *Energy exceedance vs.~actual collapse:* Because $"Fail" subset.eq {E >= B^*}$, $PP(E >= B^*)$ is an *upper bound* on collapse probability rather than an exact collapse probability; inferring underprediction of *actual collapse probability* from $PP(E >= B^*)$ alone would require either a collapse lower bound or event equivalence ($"Fail" = {E >= B^*}$). We therefore complement Theorem~5(ii) in Section~6.3 by computing both @eq:common_space across single-mode $chi^2_1$ and finite-bandwidth Kanai--Tajimi spectra *and* direct apples-to-apples comparisons against empirical nonlinear RK4 collapse frequencies on the exact same stochastic ensembles.

= Empirical Validation: 149 Real Earthquakes, Tightness Audit & 57,000 RK4 Runs

All numerical experiments are reproduced deterministically by `papers/`#sym.zws`09-stochastic-fragility-risk/`#sym.zws`code/`#sym.zws`verify_stochastic_fragility.py` (11.5~s total runtime, persisted in `code/verified_results.json`).

== Descriptive Spectral Bandwidth Across 149 Real Historical Records

We load all *149 horizontal strong-motion accelerograms* from *21 historical earthquakes* (`earthquake-benchmark/data/real_catalog_waveforms.npz`, 100% real recorded waveforms from INGV/ORFEUS ESM @paolucci2011, GeoNet NZ, EarthScope/IRIS, SCEDC, and NCEDC; zero synthetics). We emphasize that a single historical record's discrete FFT powers $|A_k|^2$ over its strong-motion window $D_(5text("--")95)$ are *descriptive sample proxies* for ensemble modal variances $sigma_k^2$, and that unequal $D_(5text("--")95)$ durations alter bin spacing $Delta f = 1 / D_(5text("--")95)$ so that $N_"eff" = (sum_k |A_k|^2) / (max_k |A_k|^2) approx "BW"_"eff" dot D_(5text("--")95)$ measures the active strong-motion *time--bandwidth product* (which governs the Parseval degree-of-freedom count in @eq:parseval). To control for both window-length dependence and within-earthquake station clustering, @tab:regimes reports: (a)~record-level $D_(5text("--")95)$ medians, (b)~*event-clustered medians* across the 21 distinct earthquakes (taking each event's within-regime median first), and (c)~*common fixed-window* ($T_"fix" = 20 "s"$, uniform $Delta f = 0.05 "Hz"$) medians.

Across all *149 / 149 records*, Theorem~19's sandwich $1 <= N_"eff" <= N_"PR" <= m$ holds with *0 violations* (@tab:regimes, @fig:real149):
- *Active strong-motion time--bandwidth proxy ($D_(5text("--")95)$):* Near-fault velocity pulses ($n = 88$ records across 15 events) exhibit record median $N_"eff" = 12.36$ (event-clustered *$12.37$*, p10 $= 4.47$, min $= 2.69$ at 2016 Norcia `3A.MZ24.HNN`, $3.94$ at 2023 Elbistan `TK.4612.HNN`), vs.~subduction records ($n = 27$ across 6 events) at record median $30.75$ (*2.49× broader*) and event-clustered *$23.92$* (*1.93× broader*, max $= 75.24$ at 2015 Illapel).
- *Fixed-window sensitivity check ($T_"fix" = 20 "s"$, uniform $Delta f = 0.05 "Hz"$):* Cropping/padding all records to a common 20~s window equalizes the discrete bin count ($19.43$ record / $20.30$ event near-fault vs.~$17.22$ record / $18.05$ event subduction; similarly $24.83$ vs.~$22.76$ at $T_"fix" = 30 "s"$), because subduction records actually have *lower* instantaneous frequency bandwidth ($"BW"_"eff" = 0.566 "Hz"$ event median vs.~$0.973 "Hz"$ near-fault) and attain larger Parseval degree-of-freedom count $N_"eff"$ precisely through their $3.8 times$ longer strong-motion duration ($D_(5text("--")95) = 49.9 "s"$ vs.~$13.0 "s"$).
- *Chernoff upper-bound sensitivity:* By Theorem~20 (@eq:narrowband), at equal mean Arias energy with $r = 2.0$ ($Psi(2) = 0.3069$), shrinking $N_"eff"$ from the subduction record median ($30.75$) to the near-fault median ($12.36$) or p10 ($4.47$) amplifies the *certified Chernoff collapse-probability upper bound* by *16.8×* and *56.4×*; at $r = 3.0$ ($Psi(3) = 0.9014$), the upper-bound ratio reaches *3,980×* and *$1.39 times 10^5$×* (using event-clustered medians $23.92$ vs.~$12.37$ gives *5.88×* at $r = 2$ and *182×* at $r = 3$).

#figure(
  {
    set text(size: 7.3pt)
    table(
      columns: 7,
      inset: (x: 2.3pt, y: 2.2pt),
      stroke: (x: none, y: 0.45pt + rule-gray),
      align: (left, right, right, right, right, right, right),
      fill: (x, y) => if y == 0 { tint } else { none },
      [*Tectonic Regime*], [*$n$/Ev*], [*$D_(5text("--")95)$*], [*Rec $N_"eff"$*], [*Ev $N_"eff"$*], [*Fix20 (R/E)*], [*$N_"PR"$*],
      [Near-fault pulse], [88/15], [13.0 s], [*12.36*], [*12.37*], [19.4 / 20.3], [32.04],
      [Crustal strong], [16/10], [16.6 s], [15.78], [14.00], [23.2 / 23.7], [47.23],
      [Mod. regional], [18/9], [25.6 s], [20.27], [17.03], [19.7 / 20.0], [75.65],
      [Subduction], [27/6], [49.9 s], [*30.75*], [*23.92*], [17.2 / 18.1], [134.96],
    )
  },
  caption: [Descriptive Parseval spectral-bandwidth proxies across 149 real records (21 events, 0/149 Theorem~19 violations): record-level $D_(5text("--")95)$ median (`Rec`), within-earthquake event-clustered median (`Ev`), and fixed-$20 "s"$ uniform-$Delta f$ sensitivity check (`Fix20`, record/event medians).],
) <tab:regimes>

== Spectral Tightness Audit & Nonlinear RK4 Ensembles

We benchmark both the *conservatism price of summarizing the full modal spectrum by $N_"eff"$ alone* and simulator-to-theorem consistency:
1. *Spectral Monte Carlo & $N_"eff"$-only conservatism decomposition (50,000 realizations × 4 Kanai--Tajimi / Fourier spectra @kanai1957 @tajimi1960 × 13 ratios $r in [1.05, 5.0]$):* Across all 52 grid points, empirical exceedance frequencies incur *0 / 52 violations* of Theorem~16 and *0 / 52 violations* of Laurent--Massart Theorem~18 (@fig:chernoff(a)). Comparing the closed-form $N_"eff"$-only Chernoff bound against the exact full-spectrum Chernoff optimum $inf_t e^(-t B^*) product_k (1 - 2 t sigma_k^2)^(-1\/2)$, Laurent--Massart Theorem~18, and the 50k MC tail quantifies the spectral-summary price explicitly:
   - *Single-mode pulse ($N_"eff" = N_"PR" = 1.00$):* $N_"eff"$-Chernoff matches full-spectrum Chernoff identically (*1.00×* spectral-summary cost; $3.76 times$--$7.56 times$ above exact $2 Phi(-sqrt(r))$ over $r in [1.25, 3.0]$ purely from the Chernoff prefactor).
   - *Narrowband basin Kanai--Tajimi ($N_"eff" = 3.96, N_"PR" = 6.11$):* Summarizing 128 modes by $N_"eff"$ alone costs only *$1.03 times$* ($r = 1.25$), *$1.23 times$* ($r = 2.0$, vs.~$9.0 times$ over MC), and *$1.58 times$* ($r = 3.0$, vs.~$18.6 times$ over MC) relative to full-spectrum Chernoff.
   - *Near-fault crustal ($N_"eff" = 16.02, N_"PR" = 27.51$):* Spectral-summary cost grows from *$1.15 times$* ($r = 1.25$) to *$3.32 times$* ($r = 2.0$, $8.57 times 10^(-2)$ vs.~$2.58 times 10^(-2)$ full-spectrum Chernoff and $2.36 times 10^(-3)$ MC; Laurent--Massart improves to $5.78 times 10^(-2)$) and *$15.5 times$* ($r = 3.0$).
   - *Broadband subduction ($N_"eff" = 70.33, N_"PR" = 112.07$):* Because $N_"PR" > N_"eff"$ drives steep tail decay, $N_"eff"$-only costs *$1.66 times$* ($r = 1.25$, $9.58 times$ over MC), *$96.6 times$* ($r = 2.0$, $2.06 times 10^(-5)$ vs.~$2.13 times 10^(-7)$ full-spectrum), and *$5.32 times 10^4 times$* ($r = 3.0$, where all bounds are already $< 2 times 10^(-14)$). Thus $N_"eff"$-only Chernoff is sharp in the hazardous narrowband regime and progressively conservative in deep broadband tails where Laurent--Massart or full-spectrum tilting is tighter.
2. *Vectorized Nonlinear RK4 Stochastic ODE Ensembles (57,000 runs):* Driving both an idealized 8-story RC shear-wall oscillator ($T_0 = 0.8 "s"$, $zeta = 0.05$, $B^* = 0.11266 "m/s"$) and an idealized $P$--$Delta$ aftershock oscillator ($T_0 = 1.0 "s"$, $zeta = 0.05$, $theta = 0.15$, $B_0^* = 0.02437 "m/s"$) with Parseval-exact Gaussian Kanai--Tajimi accelerograms yields *0 / 57,000 sub-barrier violations* and *0 Chernoff bound violations*. At identical mean Arias energy $mu_(I_A) = 15 B^*$ ($1.69 "m/s"$), actual empirical RK4 collapse frequency jumps *$8.2 times$* under narrowband resonant vs.~broadband forcing (*$6.53%$* vs.~*$0.80%$*). On the damaged $P$--$Delta$ oscillator at $mu_(I_A) = 0.08 "m/s"$ (@fig:aftershock(b)), empirical RK4 collapse rises from *$34.93%$* undamaged to *$69.93%$* ($0.10$), *$86.93%$* ($0.20$), *$97.07%$* ($0.30$), and *$100.00%$* ($0.70$).

== Common-Probability-Space Lognormal Audit Across 9 Archetypes & RK4

Fitting FEMA~P695 smooth lognormal curves ($hat(theta)_m = exp(op("mean")(ln I_(A,"fail")))$, $hat(beta)_"tot" = (hat(beta)_"RTR"^2 + 0.45^2)^(1\/2)$) to all 149 real-earthquake IDA collapse intensities across 9 idealized archetypes (@tab:fema) exposes three distinct behaviors:
1. *Spurious sub-barrier annual risk (Theorem~5(i)):* Integrated over a California Site~D Arias hazard curve (475-yr DBE $0.80 "m/s"$, 2475-yr MCE $2.40 "m/s"$ @travasarou2003), smooth FEMA~P695 fits place *15.26%* (Hospital FPS), *11.29%* (PT Wall), *10.27%* (Tall Rocking Pier), and *3.05%* (RC Wall) of their modeled annual collapse rate inside the zero-probability sub-barrier region $[0, B^*)$.
2. *Common-probability-space comparison vs.~energy exceedance ($r = B^* / mu_E = 2.0$):* Integrating $EE_E [F_"LN" (E)]$ over the exact same single-mode $chi^2_1$ pulse law $E = mu_E Z^2$ (where $PP(E >= B^*) = 2 Phi(-sqrt(2)) = 0.15730$) reduces the Hospital FPS ratio from $240.4 times$ (point evaluation $F_"LN" (mu_E) = 6.54 times 10^(-4)$) to *$77.9 times$* ($EE_E [F_"LN" (E)] = 2.02 times 10^(-3)$), and across all 9 archetypes from $201 times$--$1.51 times 10^5 times$ down to *$49.3 times$--$7,680 times$* (@tab:fema). Under finite-bandwidth Kanai--Tajimi spectra at $r = 2.0$ on Hospital FPS, $PP(E >= B^*) \/ EE_E [F_"LN" (E)]$ equals *$66.2 times$* on narrowband basin ($N_"eff" = 3.96$: $6.16 times 10^(-2)$ vs.~$9.30 times 10^(-4)$) and *$3.3 times$* on crustal ($N_"eff" = 16.02$: $2.36 times 10^(-3)$ vs.~$7.25 times 10^(-4)$), then *reverses sign* on broadband subduction ($N_"eff" = 70.33$: $PP(E >= B^*) < 2.1 times 10^(-5)$ vs.~$EE_E [F_"LN" (E)] = 6.70 times 10^(-4)$, showing smooth lognormal overprediction of even the energy upper bound due to spurious sub-barrier mass!).
3. *Direct common-probability-space comparison against empirical RK4 collapse:* Because $PP(E >= B^*)$ is an upper bound rather than actual collapse probability, we evaluate $EE_(I_A) [F_"LN" (I_A)]$ and empirical RK4 collapse on the *exact same* 1,500-run Kanai--Tajimi ensembles for the 8-story RC shear wall ($B^* = 0.11266 "m/s"$, $hat(theta)_m = 6.554 "m/s"$, $hat(beta)_"tot" = 1.26$). For sub/near-barrier excitations ($mu_(I_A) <= 3 B^*$), detuning keeps empirical RK4 collapse at $0.00\%$ while $PP(I_A >= B^*)$ is conservative ($4.4\%$--$98.7\%$); at $mu_(I_A) = 15 B^*$ ($1.69 "m/s"$), integrated lognormal predicts $13.53\%$ vs.~empirical RK4 $5.47\%$ (narrowband) and $0.73\%$ (broadband). Crucially, at strong narrowband resonant excitation ($mu_(I_A) = 40 B^* = 4.51 "m/s"$, still below the broadband IDA median $hat(theta)_m = 6.55 "m/s"$), actual empirical RK4 collapse surges to *$80.13%$* vs.~*$36.57%$* predicted by the common-space integrated broadband lognormal curve---a genuine *$2.19 times$ collapse-probability underprediction* on the exact same probability space (vs.~$43.93\%$ vs.~$38.15\%$, $1.15 times$, under broadband crustal forcing).

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    {
      set text(size: 7.25pt)
      table(
        columns: 8,
        inset: (x: 3.1pt, y: 2.2pt),
        stroke: (x: none, y: 0.45pt + rule-gray),
        align: (left, right, right, right, right, right, right, right),
        fill: (x, y) => if y == 0 { tint } else { none },
        [*Idealized Archetype (149-Record IDA)*], [*$B^*$*], [*$hat(theta)_m$*], [*$hat(beta)_"tot"$*], [*Mass $< B^*$*], [*$EE[F_"LN" (E)]$*], [*Common $chi^2_1$*], [*Pt. Thm. 35*],
        [8-Story Soft-Story Frame (`v2.0.0`)], [0.00316], [0.455], [1.27], [0.01%], [$7.36 times 10^(-5)$], [$2.14 times 10^3$×], [$3.87 times 10^4$×],
        [4-Story Steel MRF (`v2.0.0`)], [0.03169], [4.986], [1.31], [0.38%], [$7.98 times 10^(-5)$], [$1.97 times 10^3$×], [$2.92 times 10^4$×],
        [8-Story Rocking Spine (`v2.0.0`)], [0.04252], [6.749], [1.36], [0.86%], [$1.23 times 10^(-4)$], [$1.28 times 10^3$×], [$1.29 times 10^4$×],
        [8-Story PT Rocking Spine (`v2.0.0`)], [0.04252], [12.794], [1.35], [0.23%], [$2.05 times 10^(-5)$], [$7.68 times 10^3$×], [$1.51 times 10^5$×],
        [Soft-Story $P$--$Delta$ Frame (`v2.0.0`)], [0.03728], [2.667], [1.34], [2.20%], [$6.65 times 10^(-4)$], [$2.37 times 10^2$×], [$1.42 times 10^3$×],
        [8-Story RC Shear Wall (`v2.0.0`)], [0.11266], [6.554], [1.26], [3.05%], [$6.62 times 10^(-4)$], [$2.38 times 10^2$×], [$1.88 times 10^3$×],
        [PT Self-Centering Wall (`v2.0.0`)], [0.28403], [7.902], [1.27], [*11.29%*], [$3.19 times 10^(-3)$], [$4.93 times 10^1$×], [$2.01 times 10^2$×],
        [Tall Rocking Bridge Pier (Paper 6)], [0.31102], [71.365], [1.65], [*10.27%*], [$3.44 times 10^(-4)$], [$4.57 times 10^2$×], [$1.60 times 10^3$×],
        [Hospital FPS Base Isolator (Paper 7)], [0.34914], [18.955], [1.46], [*15.26%*], [$2.02 times 10^(-3)$], [$7.79 times 10^1$×], [$2.40 times 10^2$×],
      )
    },
    caption: [FEMA~P695 smooth lognormal audit ($beta_"tot" = sqrt(beta_"RTR"^2 + 0.45^2)$; $B^*, hat(theta)_m$ in m/s) across 149 real records: spurious annual risk share inside $[0, B^*)$ (Theorems~32--33), common-probability-space integral $EE_E [F_"LN" (E)]$ under $E = (B^* \/ 2) Z^2$ ($r = 2$) with exceedance ratio $PP(E >= B^*) \/ EE_E [F_"LN" (E)]$ (`Common`), and algebraic point-evaluation ratio $PP(E >= B^*) \/ F_"LN" (B^* \/ 2)$ (`Pt. Thm. 35`). Note that $PP(E >= B^*) = 0.15730$ is an energy-exceedance upper bound rather than actual collapse probability; see Section~6.3 for direct RK4 collapse comparison.],
  ) <tab:fema>
]

== Historic Doublets & Model-Level 50-Year Risk Bounds

Combining quadratic barrier contraction with the descriptive stage-2 spectral bandwidth proxy $N_"eff"$ of three historical earthquake doublets illustrates the Chernoff upper-bound sensitivity (@fig:aftershock(a)): at undamaged safety ratio $r_0 = 4.0$, the same-station *1999 İzmit $->$ Düzce* doublet (`TK.8101`, $theta x_(p 1) = 0.335$ HNE / $0.319$ HNN, stage-2 $N_"eff" = 13.11$ / $15.78$) inflates the *certified Chernoff collapse-probability upper bound* by *10,662×--52,357×* ($2.56 times 10^(-5) -> 27.3%$ HNE); *2016 Amatrice $->$ Norcia* (`IT.NRC HGE`, $theta x_(p 1) = 0.318$, $N_"eff" = 10.78$) inflates the upper bound by *1,645×*; and *2023 Pazarcık $->$ Elbistan* (`TK.4612 HNN`, $theta x_(p 1) = 0.450$, narrowband $N_"eff" = 3.94$) contracts to $r_"after" = 1.210$ and reaches a *$96.3%$* upper bound, right beside the critical flip $delta_"crit" = 0.50$.

#place(
  top + center,
  scope: "parent",
  float: true,
)[
  #figure(
    image("figures/fig4_asce7_annual_risk_and_cures.svg", width: 95%),
    caption: [
      *Illustrative model-level 50-year collapse probability upper bounds and closed-form ASCE~7 barrier requirements (Theorems~21--26).*
      *(a)* Illustrative multi-tier marked-Poisson upper bounds $P_(50)(B^*)$ for idealized structural archetypes on Central/Eastern US (475-yr DBE $I_A = 0.045 "m/s"$) and Moderate Western US ($0.25 "m/s"$) hazard curves: low-barrier soft-story models yield bounds near $99.8%$, whereas higher-barrier archetypes (Tall Rocking Piers at $0.95%$ and Hospital FPS isolators at $0.80%$ on broadband CEUS; PT self-centering walls at $1.09%$) approach or cross below ASCE~7 Risk Category~II ($1%$) and Category~IV ($0.1%$) thresholds under the assumed unconditional Gaussian-mode and Poisson-arrival idealization.
      *(b)* Exact Theorem~25 closed-form sufficient barrier ratio $B^*_"min" / mu_"DBE"$ (solid) vs.~exact $Psi^(-1)$ inversion (dashed) across $N_"eff" in [2, 65]$, showing that empirical near-fault pulse sites require *1.4×--2.2× higher deterministic barriers* than subduction sites to meet identical risk-bound targets.
    ],
  ) <fig:asce7>
]

Finally, integrating @eq:annual across illustrative disjoint marked-event tiers discretized from USGS/Travasarou--Bray--Abrahamson Arias hazard curves (@fig:asce7, @tab:asce7) illustrates how model-level deterministic barriers map to 50-year upper bounds (assuming tier-level Gaussian modal envelopes; note that conditioning on realized energy intervals alters an unconditional Gaussian quadratic-form law, so these site numbers are illustrative rather than site-specific certifications): on a Central/Eastern US moderate hazard site (475-yr DBE $I_A = 0.045 "m/s"$), an idealized 8-story soft-story model ($B^* = 0.00316 "m/s"$) carries $P_(50) <= 99.8%$ ($N_"eff"=6$) / $98.9%$ ($N_"eff"=30.8$). Higher-barrier models---rocking spines ($0.04252 "m/s"$, $26.7%$ / $16.6%$) and PT self-centering walls ($0.284 "m/s"$, $1.92%$ / $1.09%$)---remain slightly above $1%$, whereas Tall Rocking Piers ($0.311 "m/s"$, $0.95%$) and Hospital FPS isolators ($0.349 "m/s"$, $0.80%$) fall below the $1%$ Risk Category~II target on illustrative broadband CEUS sites, and high-barrier models ($B^* = 1.50 "m/s"$, $0.09%$) fall below $0.1%$. On high-seismic California sites (DBE $0.80 "m/s"$), Theorem~25 shows that worst-case energy-barrier certification demands $B^* >= 1.38 "m/s"$ (broadband) to $2.61 "m/s"$ (narrowband $N_"eff"=6$), quantifying the conservatism cost of distribution-free worst-case bounds.

#figure(
  {
    set text(size: 7.0pt)
    set par(justify: false)
    table(
      columns: (auto, auto, auto, auto, auto),
      inset: (x: 2.0pt, y: 2.0pt),
      stroke: (x: none, y: 0.45pt + rule-gray),
      align: (left, right, right, right, right),
      fill: (x, y) => if y == 0 { tint } else { none },
      [*System / Cure*], [*$B^*$*], [*CEUS $N=6$*], [*CEUS $N=31$*], [*West. $N=31$*],
      [8-St. Soft-Story], [0.0032], [99.77%], [98.95%], [100.00%],
      [4-St. Steel MRF], [0.0317], [37.26%], [24.12%], [92.40%],
      [8-St. Rock. Spine], [0.0425], [26.69%], [16.59%], [84.07%],
      [8-St. RC Wall], [0.1127], [7.36%], [4.26%], [40.68%],
      [PT Self-Cent. Wall], [0.2840], [1.92%], [1.09%], [13.14%],
      [Tall Rocking Pier], [0.3110], [1.68%], [*0.95%*], [11.61%],
      [Hospital FPS], [0.3491], [1.41%], [*0.80%*], [9.90%],
      [PT Spine / FPS (1.5)], [1.5000], [0.16%], [*0.09%*], [1.19%],
      [Nuclear FPS (4.0)], [4.0000], [*0.04%*], [*0.02%*], [*0.27%*],
    )
  },
  caption: [Certified 50-year collapse risk upper bounds $P_(50)$ (Theorems~21--22; $B^*$ in m/s) on CEUS (475-yr DBE $0.045 "m/s"$) and Western US ($0.25 "m/s"$) marked-Poisson hazard curves. Bold satisfies ASCE~7 Cat.~II ($<= 1%$) or Cat.~IV ($<= 0.1%$).],
) <tab:asce7>

= Lean~4 Verification Architecture & Audit

The entire library `StochasticFragility` compiles cleanly under `leanprover/lean4:v4.34.1` with `autoImplicit = false`, zero compiler warnings, zero `sorry`, zero `admit`, zero `native_decide`, and zero custom axioms. Automated verification via `./papers/09-stochastic-fragility-risk/scripts/check-axioms.sh` audits all *35 core theorems* across four modules (`ChernoffCore.lean`: 9; `SpectralBandwidth.lean`: 11; `AnnualRiskAndCodes.lean`: 9; `LognormalBreakdown.lean`: 6), confirming via `#print axioms` that every theorem depends strictly on `[Classical.choice, Quot.sound, propext]`. @tab:lean summarizes the audited theorem inventory and exact notation-to-Lean mapping.

#figure(
  {
    set text(size: 7.45pt)
    set par(justify: false)
    table(
      columns: (auto, auto, 1fr),
      inset: (x: 3.0pt, y: 2.1pt),
      stroke: (x: none, y: 0.45pt + rule-gray),
      align: (left, right, left),
      fill: (x, y) => if y == 0 { tint } else { none },
      [*Lean~4 Module*], [*Thms*], [*Core Certified Results & Symbol Mapping*],
      [`ChernoffCore`], [9], [Zero sub-barrier mass, ENNReal & Bochner Markov, exact $chi^2_1$ MGF, integrability, spectral cumulant bound.],
      [`SpectralBandwidth`], [11], [Rate function $Psi(r)$ (`rateFunction`) & rational bound, optimal $t^*$, Chernoff & Laurent--Massart tails, $1 <= N_"eff" <= N_"PR" <= m$, Chernoff upper-bound ratio.],
      [`AnnualRiskAndCodes`], [9], [Multi-tier $lambda_"col"$, 50-yr Poisson bound, closed-form ASCE~7 $B^*_"min"$, quadratic $P$--$Delta$ upper-bound inflation, critical flip $delta_"crit"$, zero-drift invariance.],
      [`LognormalBreakdown`], [6], [Normal CDF $Phi(z)$ (`stdNormalCDF`) positivity/monotonicity, sub-barrier violation & spurious mass, exact $chi^2_1$ tail, algebraic point inequality.],
    )
  },
  caption: [Lean~4 kernel-audited module inventory for `StochasticFragility` (35/35 core theorems strictly on `[Classical.choice, Quot.sound, propext]`), mapping paper notation $Psi(r)$ to `rateFunction` and $Phi(z)$ to `stdNormalCDF`.],
) <tab:lean>

= Limitations, Scope & Open Continuous-Time Problem

Our non-asymptotic bounds certify collapse risk under five transparent modeling boundaries: (i)~the structural deterministic barrier $B^*$ holds for the idealized mathematical model and admissible load class (epistemic material uncertainty requires taking $B^*$ as the infimum over a parameter box or integrating over an explicit prior); (ii)~the stochastic intensity is either a finite-mode independent Gaussian Parseval quadratic form or an abstract random intensity obeying the explicit exponential integrability and logarithmic MGF envelope of Theorem~2(i) (single-record FFT powers $|A_k|^2$ serve strictly as descriptive sample proxies for ensemble modal variances $sigma_k^2$, and non-Gaussian phase locking requires substituting an appropriate sub-exponential MGF bound); (iii)~multi-tier lifetime risk (@eq:annual) assumes a stationary homogeneous marked Poisson arrival process with independent event outcomes (excluding temporal clustering except via the separate mainshock--aftershock model of Section~4.2); (iv)~because $PP("Fail") <= PP(E >= B^*)$ upper-bounds dynamic collapse by total energy exceedance without crediting waveform-to-structure spectral detuning—and summarizing the spectrum by $N_"eff"$ alone adds further conservatism in deep broadband tails—the bound can be conservative when real structures survive 50×--200× the worst-case instanton barrier; and (v)~this library formalizes the *finite-dimensional* weighted-$chi^2$ / Laurent--Massart setting—the infinite-dimensional continuous-time Brownian / Cameron--Martin / Itô--Freidlin--Wentzell large-deviations theorem remains open. Likewise, the 57,000 RK4 ODE runs test numerical consistency and empirical tightness on idealized oscillator models rather than physical validation of real buildings.

= Conclusion

We have constructed a machine-checked finite-dimensional measure-theoretic bridge from deterministic energy barriers $B^*$ to non-asymptotic weighted-$chi^2$ and Laurent--Massart probabilistic fragility upper bounds in Lean~4 (`StochasticFragility`, 35 kernel-audited core theorems). Starting directly from Mathlib's `MeasureTheory` and `gaussianReal 0 1`, we prove $PP("Fail") <= exp(-frac(N_"eff", 2) Psi(r))$, formalize the exponential bandwidth sensitivity of the certified Chernoff upper bound and quadratic barrier contractions, prove unconditional sub-barrier inadmissibility of smooth lognormal fragility curves, and evaluate the spectral-bandwidth proxies, $N_"eff"$-summary conservatism, and common-probability-space lognormal vs.~nonlinear RK4 collapse comparisons across 149 real strong-motion records, 50,000 spectral Monte Carlo draws, and 57,000 idealized RK4 ODE runs. Extending this framework to continuous-time stochastic differential equations and Cameron--Martin path-space large deviations remains open for future work.

#set text(size: 6.95pt)
#set par(leading: 0.42em)
#bibliography("refs.bib", title: "References", style: "ieee")
