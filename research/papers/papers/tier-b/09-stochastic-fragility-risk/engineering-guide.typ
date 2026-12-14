#import "../../_template/article.typ": *

#show: article.with(
  title: [Engineering Guide: Beyond Smooth Lognormal Fragility — Energy Barriers, Bandwidth, and Aftershock Collapse Risk],
  short-title: "Engineering Guide: Energy-Barrier Seismic Fragility & Aftershock Risk",
  authors: [Federico Carrone#super[1,2,\*], Bautista Chesta#super[1,2], and Diego Kingston#super[1,2]],
  affiliations: (
    [#super[1]Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina],
    [#super[2]Stabileo #h(0.8em) #super[\*]Corresponding author: `mail@fcarrone.com`],
  ),
  venue: [Engineering Practice Companion — Plain-Language Guide to the Research Paper],
)

= 1. Practical Applications

#callout("Practical Applications.")[
  Performance-based seismic design codes require engineers to prove that ordinary buildings keep their fifty-year collapse probability below one percent and that essential hospitals stay below one tenth of a percent. In everyday practice, structural engineers run suites of dynamic ground-motion simulations and fit a smooth bell-shaped curve to the collapse points. That familiar curve carries two quiet blind spots. First, it assigns a fake chance of collapse to tiny earthquakes that physically lack the energy to overturn a rocking pier or bottom out a base isolator—inflating modeled risk in the low-shaking range. Second, a curve fitted to broad, long-duration earthquakes can seriously underpredict real collapse during short, narrowband near-fault velocity pulses that dump their energy right into a building's resonant period.

  This paper gives structural engineers practical, mathematically guaranteed formulas that bridge deterministic energy safety limits directly to fifty-year collapse targets. Engineers can now size seismic barriers explicitly for near-fault versus subduction sites, quantify how residual post-earthquake lean explodes aftershock collapse danger, and see exactly how much protection self-centering systems preserve across earthquake sequences.
]

= 2. Affected Code Provisions & Practice Impact

Risk-targeted seismic codes rely on ASCE 7-22 ($P_(50) <= 1\%$ for Risk Category~II, $P_(50) <= 0.1\%$ for Category~IV), ASCE 43-19 ($lambda_"col" <= 10^(-4) " yr"^(-1)$), FEMA P695 (smooth lognormal IDA fragility curves), and FEMA P-58. Table~1 contrasts current workflow assumptions with what Paper~9 proves in Lean~4 and validates across 149 real earthquakes and 57,000 nonlinear dynamic runs.

#captioned-table(
  breakable: false,
  [*Table 1.* Seismic fragility and risk-code assumptions versus formally verified results from the companion research paper.],
  table(
    columns: (1.10fr, 1.28fr, 1.12fr, 1.10fr),
    align: (left, left, left, left),
    [*Current Code / Practice Assumption*],
    [*What the Paper Proves*],
    [*Quantitative Gap / Risk*],
    [*Engineering Takeaway*],
    [FEMA P695 / P-58 smooth lognormal fragility $F_"LN" (x)$ holds down to zero intensity.],
    [With a proved deterministic energy barrier $B^* > 0$, true collapse probability is *zero* on $[0, B^*)$, whereas every smooth lognormal curve adds spurious risk below $B^*$.],
    [Smooth lognormal fits place 3.05% (RC wall), 10.27% (rocking pier), 11.29% (PT wall), and 15.26% (Hospital FPS) of annual risk inside $[0, B^*)$.],
    [Left-truncate fragility curves at proven energy floors $B^*$ rather than extrapolating smooth tails below $B^*$.],
    [A single broadband IDA lognormal curve applies equally to near-fault and subduction sites.],
    [Tail risk depends exponentially on effective bandwidth $N_"eff"$: $PP("Fail") <= exp(-(N_"eff" \/ 2) Psi(r))$. Narrowing bandwidth at equal mean Arias energy raises resonant risk.],
    [Near-fault records have 2.49× narrower $N_"eff"$ (12.36 vs. 30.75 subduction); on an 8-story RC wall at resonant $mu_(I_A) = 40 B^*$, RK4 collapse hits 80.13% vs. 36.57% lognormal (2.19× underprediction).],
    [Screen site hazard for narrowband pulses ($N_"eff"$); near-fault sites need 1.4×--2.2× higher $B^*$ than subduction sites for equal ASCE~7 targets.],
    [Single-event ASCE~7 / FEMA P695 checks remain indicative for buildings with residual mainshock drift.],
    [Residual drift $delta = theta x_(p 1)$ contracts the $P$--$Delta$ energy barrier *quadratically* ($B^*_"after" = (1 - delta)^2 B_0^*$), flipping supercritical at $delta_"crit" = 1 - 1 \/ sqrt(r_0)$.],
    [At $r_0 = 4.0$, $delta = 0.335$ (1999 İzmit $->$ Düzce) inflates the Chernoff bound 10,662× (0.0026% to 27.3%); $delta = 0.45$ (2023 Elbistan) hits 96.3% near $delta_"crit" = 0.50$.],
    [Use $theta x_(p 1)$ for post-earthquake red-tagging; specify self-centering PT walls or isolators ($x_(p 1) = 0$) for essential facilities.],
  ),
)

= 3. How the Mechanism Works (Plain English)

Think of structural collapse in energy terms using *Arias intensity* $I_A = (pi \/ (2 g)) integral_0^T a_g (t)^2 d t$ (units: m/s or ft/s), which measures the total shaking energy delivered by an accelerogram. For many well-engineered systems—rocking bridge piers, friction-pendulum (FPS) base isolators, post-tensioned (PT) walls, and ductile shear walls—mechanics yields a hard minimum *energy barrier* $B^*$: no earthquake waveform with total Arias energy below $B^*$ can possibly push the structure past its overturning or displacement limit.

*Why Smooth Lognormal Curves Fail at Both Ends (@fig:guide-chernoff).* A standard FEMA P695 lognormal curve $F_"LN" (x)$ smoothly approaches zero only at $x = 0$, so it violates physics over the entire sub-barrier zone $0 < I_A < B^*$—assigning 15.26% of the Hospital FPS isolator's annual collapse risk to small tremors that cannot physically bottom out the slider. Above $B^*$, the hazard depends not only on *how much* average shaking energy $mu_E$ arrives, but on *how many independent frequency-time modes* carry that energy—captured by the dimensionless *effective spectral bandwidth* $N_"eff"$ (between 1 for a single pure resonant pulse and the total mode count $m$ for flat white noise).

When shaking energy is spread across dozens of independent modes—like a long, 50-second subduction earthquake ($N_"eff" approx 30.8$)—random phase cancellations make extreme energy spikes exponentially rare. When the *exact same mean energy* is packed into a short, 13-second near-fault velocity pulse ($N_"eff" approx 12.4$, dropping to 4.47 at the 10th percentile and 2.69 at 2016 Norcia), the energy distribution develops a heavy right tail and hammers the building's fundamental mode coherently. Paper~9 proves in Lean~4 (35 kernel-audited theorems) a clean, non-asymptotic upper bound with *zero* fudge factors:
$ PP("Fail") <= exp(-frac(N_"eff", 2) (r - 1 - ln r)), quad r = frac(B^*, mu_E) > 1. $

#figure(
  image("figures/fig1_left_truncated_and_chernoff_fragility.svg", width: 82%),
  caption: [*Guaranteed energy-barrier fragility envelopes versus smooth FEMA P695 lognormal fits.* (a) Lean~4 spectral-bandwidth envelopes (solid) and Laurent--Massart bounds (dashed) cleanly bound 50,000-sample Monte Carlo draws across four spectra (0/52 violations). (b) On the Hospital FPS isolator ($B^* = 0.349 "m/s"$), smooth lognormal (crimson) puts 15.26% of modeled annual risk inside $[0, B^*)$, with a 77.9× common-space gap against single-mode exceedance at $mu_E = B^* \/ 2$.],
) <fig:guide-chernoff>

*Turning Barriers into ASCE 7 Design Charts and Aftershock Limits (@fig:guide-asce7).* Inverting the envelope yields a closed-form minimum barrier $B^*_"min"$ certifying any 50-year target $P_"target"$ from a 475-year tier ($lambda_0 = 1\/475 " yr"^(-1)$): set $kappa = (2 \/ N_"eff") ln(lambda_0 \/ lambda_"target")$, then $B^*_"min" = mu_E (1 + kappa + sqrt(kappa^2 + 2 kappa))$. Because $kappa$ scales inversely with $N_"eff"$, near-fault pulse sites require 1.4×--2.2× larger barriers than subduction sites at equal mean Arias intensity. After a mainshock leaves residual drift $delta = theta x_(p 1)$, gravity $P$--$Delta$ shrinks the surviving barrier *quadratically* to $B^*_"after" = (1 - delta)^2 B_0^*$—losing half the drift capacity ($delta = 0.50$) wipes out *75%* of the barrier and ends exponential protection at $delta_"crit" = 1 - 1\/sqrt(r_0)$.

#figure(
  image("figures/fig4_asce7_annual_risk_and_cures.svg", width: 82%),
  caption: [*ASCE 7-22 lifetime collapse bounds and closed-form barrier sizing.* (a) Illustrative 50-year collapse upper bounds $P_(50)$ across nine archetypes: soft-story frames sit near 99.8%, while rocking piers (0.95%) and Hospital FPS isolators (0.80%) fall below ASCE~7 Risk Category~II (1%) on broadband CEUS sites. (b) Sufficient barrier ratio $B^*_"min" \/ mu_"DBE"$ vs. $N_"eff"$: near-fault pulse sites require 1.4×--2.2× larger barriers than subduction sites for identical targets.],
) <fig:guide-asce7>

= 4. Worked Real-Unit Seismic Design & Audit Example

*Part A — 8-Story RC Shear Wall & Lognormal Fragility Audit.* Consider an 8-story reinforced-concrete shear wall building ($T_0 = 0.80 "s"$, damping $zeta = 5\%$, certified deterministic Arias energy barrier $B^* = 0.1127 "m/s"$ [0.370 ft/s]). Fitting a standard FEMA P695 smooth lognormal curve to Incremental Dynamic Analysis across 149 real historical earthquakes yields median collapse Arias intensity $hat(theta)_m = 6.554 "m/s"$ (21.50 ft/s) and total dispersion $hat(beta)_"tot" = 1.26$.
- *Sub-barrier distortion:* Integrated over a California Site~D Arias hazard curve (475-yr DBE 0.80 m/s, 2475-yr MCE 2.40 m/s), the smooth FEMA P695 fit places 3.05% of its modeled annual collapse rate below 0.1127 m/s, where true collapse is physically impossible. (On a Hospital FPS base isolator with $B^* = 0.349 "m/s"$ [1.145 ft/s], this spurious sub-barrier share reaches 15.26%.)
- *Narrowband collapse underprediction:* Under strong narrowband resonant shaking at mean Arias energy $mu_(I_A) = 40 B^* = 4.51 "m/s"$ (14.80 ft/s—still well *below* the broadband IDA median 6.55 m/s!), integrating the broadband FEMA P695 lognormal curve over the exact same stochastic energy distribution predicts *36.57%* collapse probability, while direct nonlinear RK4 dynamic simulation suffers *80.13%* actual collapses—a genuine *2.19× unsafe underprediction*!

*Part B — Closed-Form ASCE 7-22 Category II Barrier Sizing.* Suppose a structural engineer wants a guaranteed 50-year collapse probability $P_(50) <= 1\%$ ($lambda_"target" = -ln(0.99) \/ 50 = 2.010 times 10^(-4) " yr"^(-1)$) against a 475-year Design Basis Earthquake tier ($lambda_0 = 1\/475 = 2.105 times 10^(-3) " yr"^(-1)$, so $ln(lambda_0 \/ lambda_"target") = 2.349$). Table~2 computes the closed-form sufficient barrier $B^*_"min"$ via `certstruct risk` across tectonic regimes for both a Moderate Western US site ($mu_"DBE" = 0.25 "m/s" = 0.82 "ft/s"$) and California Site~D ($mu_"DBE" = 0.80 "m/s" = 2.62 "ft/s"$).

#captioned-table(
  breakable: false,
  [*Table 2.* Closed-form ASCE 7-22 Risk Category II ($P_(50) <= 1\%$) sufficient deterministic Arias energy barriers $B^*_"min"$ across earthquake spectral bandwidth regimes (475-year DBE tier).],
  table(
    columns: (1.42fr, 0.58fr, 0.62fr, 0.80fr, 1.14fr, 1.14fr),
    align: (left, right, right, right, right, right),
    [*Site Spectral Regime*],
    [*$N_"eff"$*],
    [*$kappa$*],
    [*$B^*_"min" \/ mu_"DBE"$*],
    [*Mod. WUS (0.25~m/s)*],
    [*CA Site D (0.80~m/s)*],
    [Broadband subduction median],
    [30.8],
    [0.153],
    [*1.726*],
    [0.43 m/s (1.42 ft/s)],
    [1.38 m/s (4.53 ft/s)],
    [Near-fault pulse median],
    [12.4],
    [0.379],
    [*2.328*],
    [0.58 m/s (1.91 ft/s)],
    [1.86 m/s (6.11 ft/s)],
    [Near-fault 10th percentile],
    [4.5],
    [1.044],
    [*3.826*],
    [0.96 m/s (3.14 ft/s)],
    [3.06 m/s (10.04 ft/s)],
    [Single-mode resonant pulse],
    [1.0],
    [4.698],
    [*11.31*],
    [2.83 m/s (9.27 ft/s)],
    [9.05 m/s (29.68 ft/s)],
  ),
)

*Part C — Post-Mainshock Aftershock Red-Tag Check.* Consider a ductile frame designed with undamaged aftershock safety ratio $r_0 = B_0^* \/ mu_E = 4.0$ (critical flip $delta_"crit" = 1 - 1\/sqrt(4) = 0.50$) struck by a Düzce-like aftershock ($N_"eff" = 13.11$):
- *Undamaged (or self-centering PT system, $delta = theta x_(p 1) = 0$):* Certified collapse upper bound is *0.0026%* ($2.56 times 10^(-5)$).
- *Damaged with residual drift $delta = 0.335$ (1999 İzmit $->$ Düzce station `TK.8101`):* Remaining energy barrier drops to $(1 - 0.335)^2 = 44.2\%$ of $B_0^*$ ($r_"after" = 1.768$), inflating the certified Chernoff upper bound by *10,662×* to *27.3%*!
- *Severe near-fault doublet ($delta = 0.45$, 2023 Pazarcık $->$ Elbistan, $N_"eff" = 3.94$):* Remaining barrier is only 30.3% of $B_0^*$ ($r_"after" = 1.21$), driving the certified bound to *96.3%*—virtually on top of the critical loss of exponential protection at $delta_"crit" = 0.50$.

= 5. Actionable Engineering Checklist & Model Limitations

== What Engineers Can Act On Today
1. *Left-truncate FEMA P695 / P-58 fragility curves at proven barriers $B^*$:* Remove the 3%--15% spurious sub-barrier risk mass on base isolators, rocking piers, and PT walls whenever a minimum collapse energy is proved.
2. *Check site-specific spectral bandwidth $N_"eff"$ alongside spectral acceleration:* Compare near-fault (4.5--12.4) vs. subduction (24--31) proxies; never apply broadband IDA curves directly to narrowband pulse sites.
3. *Size preliminary barriers with `certstruct risk`:* Evaluate $B^*_"min" = mu_E (1 + kappa + sqrt(kappa^2 + 2 kappa))$ for ASCE~7 Risk Categories~II/IV or ASCE~43 targets before running full nonlinear time-history suites.
4. *Red-tag aftershock risk using residual drift $delta = theta x_(p 1)$:* Flag structures approaching $delta_"crit" = 1 - 1\/sqrt(r_0)$ for immediate shoring or evacuation, and favor self-centering systems ($x_(p 1) approx 0$) for hospitals and lifelines.

== Exact Simplifying Assumptions & Scope Limitations
- *Conservatism of energy-only worst-case bounds:* Bounding collapse by total energy exceedance ($PP("Fail") <= PP(E >= B^*)$) does not credit frequency detuning; detuned structures survive 50×--200× the instanton barrier, and $N_"eff"$-only summarization is conservative in deep broadband tails (where Laurent--Massart is tighter).
- *Finite-mode independent Gaussian Parseval model:* Lean~4 certifies finite-mode Gaussian Parseval energies (or random intensities obeying the MGF envelope); single-record FFT powers $|A_k|^2$ are descriptive proxies, and the continuous-time Itô--Freidlin--Wentzell extension remains open.
- *Idealized oscillators, deterministic $B^*$, & Poisson arrivals:* The 57,000 RK4 runs check consistency on idealized oscillators rather than full 3D FEA buildings; uncertainty in $B^*$ requires bounding over parameter boxes, and 50-year bounds assume stationary Poisson arrivals (clustering is modeled via quadratic contraction).

= 6. Notation & Physical Units

#captioned-table(
  breakable: false,
  [*Table 3.* Physical symbols and units used in this engineering guide.],
  table(
    columns: (0.76fr, 2.38fr, 0.86fr),
    align: (center, left, left),
    [*Symbol*], [*Plain-English Engineering Meaning*], [*Physical Units*],
    [$B^*, B_0^*, B^*_"after", B^*_"min"$], [Deterministic, undamaged, post-mainshock, and ASCE~7 minimum barriers], [m/s (ft/s)],
    [$D_(5text("--")95), E, I_A$], [5%--95% strong-motion duration; total energy and Arias intensity], [s; m/s (ft/s)],
    [$F_"LN" (x)$], [FEMA P695 smooth lognormal fragility $Phi(ln(x \/ theta_m) \/ beta)$], [dimensionless],
    [$N_"eff", N_"PR"$], [Effective bandwidth ($mu_E \/ sigma_"max"^2$) and participation ratio ($mu_E^2 \/ (sum sigma_k^4)$)], [dimensionless],
    [$P_(50), P_"target", T_0$], [50-year collapse probability, code target (1%, 0.1%), and period $T_0$], [%; s],
    [$r, r_0, r_"after", x_(p 1)$], [Safety ratio $B^* \/ mu_E$ (overall, undamaged, damaged) and residual drift $x_(p 1)$], [dimensionless],
    [$beta, hat(beta)_"tot"$], [Lognormal fragility dispersion (total record-to-record + modeling)], [dimensionless],
    [$delta, delta_"crit"$], [Residual drift fraction ($theta x_(p 1)$) and flip threshold ($1 - 1\/sqrt(r_0)$)], [dimensionless],
    [$zeta, theta, hat(theta)_m$], [Damping ($zeta$), $P$--$Delta$ stability ($theta$), and IDA median ($hat(theta)_m$)], [—; m/s (ft/s)],
    [$kappa, lambda_0, lambda_"col", lambda_"target"$], [Target parameter $(2\/N_"eff") ln(lambda_0\/lambda_"target")$; hazard and collapse rates], [—; $"yr"^(-1)$],
    [$mu_E, mu_(I_A), mu_"DBE"$], [Mean stochastic excitation / Arias energy (e.g., 475-yr DBE)], [m/s (ft/s)],
    [$Phi(z), Psi(r)$], [Standard normal CDF ($Phi(z)$) and Cramér rate function ($r - 1 - ln r$)], [dimensionless],
  ),
)

#callout("Companion Reference.")[
  For full mathematical proofs (35 Lean~4 kernel-audited theorems in `StochasticFragility`), exact Laurent--Massart quadratic tail bounds, full 149-real-earthquake spectral tables, 50,000-sample Monte Carlo tightness audits, and 57,000 nonlinear RK4 ODE verification scripts, see the full research paper (`paper.pdf`) and the analytical evaluator `certstruct risk`.
]
