#import "../../_template/article.typ": *

#show: article.with(
  title: [Engineering Guide: Friction-Pendulum Base Isolators — Why Equivalent Linearization Misses Arias Capacity by Twofold],
  short-title: "Engineering Guide: Friction-Pendulum Arias Capacity & Reversal Cascade",
  authors: [Federico Carrone#super[1,2,\*], Bautista Chesta#super[1,2], and Diego Kingston#super[1,2]],
  affiliations: (
    [#super[1]Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina],
    [#super[2]Stabileo #h(0.8em) #super[\*]Corresponding author: `mail@fcarrone.com`],
  ),
  venue: [Engineering Practice Companion — Plain-Language Guide to the Research Paper],
)

#set text(size: 9.05pt)
#set par(leading: 0.53em, spacing: 0.70em)
#set list(indent: 0.75em, spacing: 0.38em)
#show heading.where(level: 1): it => block(above: 0.95em, below: 0.38em, sticky: true)[
  #set text(size: 10.9pt, weight: "bold", fill: navy)
  #it
]
#show heading.where(level: 2): it => block(above: 0.70em, below: 0.28em, sticky: true)[
  #set text(size: 9.7pt, weight: "bold", fill: accent)
  #it
]
#show figure.where(kind: image): set block(above: 0.65em, below: 0.70em, breakable: false)

= 1. Practical Applications

#callout("Practical Applications.")[
  Friction-pendulum base isolators protect hospitals, long-span bridges, tall buildings, and liquefied natural gas storage tanks by letting the superstructure slide along a curved spherical dish that dissipates energy through friction while gravity centers the building back home. To size isolator displacement capacity and moat-wall clearances, seismic design standards rely heavily on equivalent linearization—replacing dry sliding friction with an effective viscous damping ratio calibrated to steady-state cyclic loops. This research proves that equivalent linearization systematically underpredicts the minimum earthquake energy required to drive a friction-pendulum isolator to its displacement limit by nearly a factor of two across realistic designs. The gap arises because dry friction extracts a constant opposing force from the very first millimeter of motion, whereas viscous damping offers almost no resistance during the small early cycles of a transient buildup. The study also uncovers a sharp design threshold separating two worst-case shaking regimes: higher-friction bearings used in hospitals and bridges are governed by a single directional push, whereas low-friction bearings in tall buildings and storage tanks are governed by synchronized back-and-forth reversals. Equally crucial, the friction-pendulum model retains a firm positive energy floor without viscous damping, contrasting sharply with an undamped elastoplastic oscillator whose Arias floor collapses to zero beyond yield.
]

= 2. Affected Code Provisions & Practice Impact

#captioned-table(breakable: false)[
  *Table 1.* Current seismic base-isolation modeling assumptions versus exact theorems proved in the companion paper.
][
  #table(
    columns: (24%, 28%, 23%, 25%),
    align: (left, left, left, left),
    inset: (x: 4.0pt, y: 2.9pt),
    table.header(
      [*Current Code / Practice Assumption*],
      [*What the Paper Proves*],
      [*Quantitative Gap / Risk*],
      [*Engineering Takeaway*],
    ),
    [ASCE/SEI 7-22 Ch. 17 & EN 1998-1 §10 equivalent linearization: replace dry friction by Den Hartog viscous damping $zeta_"eq" = 2 mu\/pi$ calibrated at full target displacement $D$ ($A = 1$).],
    [Exact global minimum Arias energy obeys $cal(E)^*\(mu\) tilde.op 16 mu\/pi$ as $mu arrow.b 0$—exactly *$2 times$* Den Hartog's $cal(E)_"DH" = 8 mu\/pi$ (Theorem 6).],
    [Across six illustrative single-surface FPS scenarios (nuclear to LNG tanks), Den Hartog (matched at $A = 1$) underpredicts $I_A^*$ by *$1.90$--$1.97 times$* (conservative for energy demand).],
    [Recognize that viscous equivalent linearization understates dry friction's transient buildup resistance by nearly $2 times$; do not confuse steady-state loops with transient energy bounds.],
    [Worst-case excitation type (single near-fault pulse vs. multi-cycle resonant shaking) treated qualitatively by site judgment.],
    [Theorem 5 & Proposition 1 prove an infinite staircase of exact *first-order transitions* $mu_1 > mu_2 > dots.c arrow.b 0$ starting at *$mu_c = mu_1 = 0.37315$*, where $mu = mu_f R\/D$.],
    [For $mu > 0.37315$ (hospital/bridge scenarios), a monotone ($K = 0$) trajectory attains $I_A^*$ and branch 0 is uniquely optimal within the constructed branch family; for $mu < 0.37315$, reversals cut $I_A^*$ by $10$--$23%+$.],
    [Compute $mu = mu_f R\/D$ immediately during preliminary sizing: if $mu < 0.373$, audit multi-cycle resonant ground motions, not only near-fault fling pulses!],
    [Scaling of isolator energy capacity with moat clearance $D$ assumed quadratic ($prop D^2$) as in linear oscillators.],
    [For weak friction ($mu < 1\/8$), Theorem 6 proves minimum Arias intensity scales *linearly* in displacement capacity: $I_A^*\(D\) tilde.op (16 pi mu_f\/T_"iso") D$.],
    [Doubling moat clearance $D$ doubles—rather than quadruples—the worst-case resonant Arias capacity; two-term sandwich is accurate within $< 0.5%$ for LNG tanks.],
    [Use $I_A^* approx (16 pi mu_f\/T_"iso") D$ for fast preliminary Arias screening and moat-clearance sensitivity studies.],
    [Post-yield restoring stiffness treated merely as a residual-drift control feature rather than an energy-floor safeguard.],
    [Theorem 6(1) proves an FPS polar floor $cal(E)^* >= 4 mu > 0$, whereas Appendix Theorem A.1 proves an undamped EPP oscillator ($zeta = 0$) has *zero* Arias infimum beyond yield.],
    [Establishes a sharp model contrast in floors ($4 mu > 0$ vs. *$0$* via ratcheting); replacing FPS with EPP changes both restoring and dissipation laws.],
    [Preserve recentering and continuous sliding dissipation; uncentered yielding systems lacking post-yield stiffness rely on supplemental damping ($zeta > 0$).],
  )
]

= 3. How the Mechanism Works (Plain English)

A spherical friction-pendulum base isolator of dish radius $R$ (pendulum natural period $T_"iso" = 2 pi sqrt(R\/g)$, frequency $omega_0 = sqrt(g\/R)$), dry Coulomb friction coefficient $mu_f$, and target moat displacement $D$ is governed by a *single* dimensionless parameter:
$ mu := (mu_f R) / D. $
Physically, $mu_f R$ is the isolator's *sticking deadband*—the farthest offset at which friction alone can hold the superstructure motionless against gravity's pull back toward the bottom of the dish—so $mu$ is simply the ratio of deadband width to total displacement capacity $D$.

#figure(
  image("figures/fig1_fps_system_and_phases.svg", width: 96%),
  caption: [*Spherical friction-pendulum geometry and exact global minimum Arias energy (Theorems 2--6).* (a) Isolator dish of radius $R$, friction $mu_f$, and displacement capacity $D$ governed solely by $mu = mu_f R\/D$. (b) Exact global minimum Arias energy $cal(E)^*\(mu\)$ (navy) vs. 0-reversal monotonic floor $E_0\(mu\)$ (dashed), unconditional polar floor $4 mu$ (dotted), and Den Hartog equivalent linearization $8 mu\/pi$ matched at $A = 1$ (crimson). Six illustrative single-surface FPS scenarios straddle $mu_c = 0.37315$.],
)

Why does equivalent viscous linearization miss the exact minimum Arias intensity by a *factor of two*? Compare how dry friction and a Den Hartog equivalent viscous damper ($zeta_"eq" = 2 mu\/pi$) oppose an isolator ramping up from rest ($A = 0$) to full displacement ($A = 1$). Both dissipate the exact same energy per cycle once the isolator is *already* swinging at full amplitude $A = 1$ ($4 mu A = 2 pi zeta_"eq" A^2$ at $A = 1$). Along a transient buildup from rest, however, a viscous damper resists weakly at small amplitudes (its marginal $L^2$ ground-motion cost scales linearly as $8 zeta_"eq" A$, integrating via $integral_0^1 A dif A = 1\/2$ to $4 zeta_"eq" = 8 mu\/pi$). Dry Coulomb friction, by contrast, pushes back with the *full* force $mu_f W$ from the very first millimeter of sliding: its marginal $L^2$ excitation cost is a constant $16 mu\/pi$ per unit amplitude gain ($integral_0^1 1 dif A = 1$), *doubling* the exact minimum Arias energy to $16 mu\/pi$ (Theorem 6, Figure 2a)!

#figure(
  image("figures/fig2_phase_cascade_and_den_hartog.svg", width: 96%),
  caption: [*Factor-of-two Den Hartog breakdown and first-order reversal staircase (Proposition 1, Theorem 6).* (a) Normalized minimum Arias energy $cal(E)^*\(mu\)\/mu$ trapped inside the exact Theorem 6 sandwich (teal) converging to $16\/pi = 5.093$, exactly *$2.00 times$* above Den Hartog's $8\/pi = 2.546$ matched at $A = 1$ (crimson). (b) Optimal first-reversal amplitude $a_1^*\(mu\)$ jumping discontinuously at each threshold $mu_K$ ($mu_1 = 0.3732, mu_2 = 0.2106, mu_3 = 0.1475, dots$), always clearing the sticking deadband $a_1 > mu$.],
)

Equally striking is how the worst-case earthquake waveform changes with $mu$ (Figure 2b). Whenever $mu > mu_c = 0.37315$, the sticking deadband is wide enough that reversing direction wastes more frictional work than gravity-assisted return can recover: a monotone ($K = 0$) trajectory attains the global minimum and branch 0 is uniquely minimizing within the constructed branch family (Theorem 5). Below $mu_c$, the worst-case shaking flips discontinuously into a *reversal cascade*: a short seed pulse lifts the bearing past the deadband ($a_1^* > mu$), followed by $K^*$ synchronized half-period sine reversals (duration $T_"iso"\/2$ each) that use gravity's downhill assist to step the isolator in equal increments all the way to the moat rim $D$. As $mu$ drops across $mu_1 = 0.3732, mu_2 = 0.2106, mu_3 = 0.1475, dots$, the optimal reversal count $K^*$ climbs step-by-step through every integer $0 arrow.r 1 arrow.r 2 arrow.r 3 arrow.r dots$ (Proposition 1).

= 4. Worked Real-Unit Structural Example

We compare two illustrative single-surface FPS scenarios directly from Table 2 of the paper, straddling $mu_c = 0.37315$: a *base-isolated hospital* ($R = 2.2" m"$ [$86.6" in"$], $mu_f = 0.06$, moat clearance $D = 0.35" m"$ [$13.8" in"$]) and an *isolated LNG storage tank* ($R = 3.0" m"$ [$118" in"$], $mu_f = 0.03$, $D = 0.50" m"$ [$19.7" in"$]).

*Design 1 — Base-Isolated Hospital ($R = 2.2" m", mu_f = 0.06, D = 0.35" m"$).*

- *Basic parameters:* Pendulum frequency $omega_0 = sqrt(9.81\/2.2) = 2.112" rad/s"$ ($T_"iso" = 2.975" s"$), sticking deadband $mu_f R = 132" mm"$ ($5.20" in"$), and dimensionless friction ratio
  $ mu = (mu_f R) / D = (0.06 times 2.2) / 0.35 = 0.3771 > mu_c = 0.3732. $
- *Regime & exact Arias floor:* Because $mu > mu_c$, Theorem 5 certifies that a monotone ($K = 0$) trajectory attains the global minimum (and branch 0 is uniquely optimal within the constructed branch family): reversals cannot undercut a single directional push! Evaluating Theorem 2 gives $cal(E)^* = E_0 = 1.8907$, translating via $I_A = frac(pi omega_0^3 D^2, 2 g) cal(E)$ to *$I_A^* = I_(A,0) = 0.349" m/s"$* ($13.8" in/s"$), attained in optimal duration $T_0\/omega_0 = 1.145" s"$.
- *Den Hartog equivalent-linear contrast:* Den Hartog assigns $zeta_"eq" = 2 mu\/pi = 24.0%$ and $cal(E)_"DH" = 8 mu\/pi = 0.9604$, giving $I_(A,"DH") = 0.177" m/s"$ ($7.0" in/s"$)—underpredicting the true minimum Arias intensity by *$1.969 times$*!

*Design 2 — Isolated LNG Storage Tank ($R = 3.0" m", mu_f = 0.03, D = 0.50" m"$).*

- *Basic parameters:* Pendulum frequency $omega_0 = sqrt(9.81\/3.0) = 1.808" rad/s"$ ($T_"iso" = 3.475" s"$), deadband $mu_f R = 90" mm"$ ($3.54" in"$), and $mu = (0.03 times 3.0)\/0.50 = 0.1800$. Because $mu_3 = 0.1475 < 0.1800 < mu_2 = 0.2106$, Proposition 1 places the tank cleanly in the *$K^* = 2$ resonant reversal regime*.
- *Monotonic vs. resonant multi-reversal Arias floor:* A single monotonic push requires $I_(A,0) = 0.277" m/s"$ ($10.9" in/s"$). The exact $K^* = 2$ optimum (a $1.22" s"$ seed pulse lifting the tank to $a_1^* D = 157" mm" > 90" mm"$ deadband, followed by two synchronized $1.74" s"$ half-period sine reversals) reaches $D = 500" mm"$ at just *$I_A^* = 0.213" m/s"$* ($8.37" in/s"$)—*$23.1%$ lower* than a single monotonic pulse!
- *Den Hartog & closed-form formula check:* Den Hartog ($zeta_"eq" = 11.5%$) predicts $I_(A,"DH") = 0.108" m/s"$—underpredicting $I_A^*$ by *$1.960 times$*. Meanwhile the paper's one-line asymptotic formula gives $I_A^* approx (16 pi mu_f\/T_"iso") D = 0.217" m/s"$ (within $2%$), and Theorem 6's two-term lower bound ($16 mu\/pi - 0.5878 mu^2$) gives $0.2125" m/s"$ (accurate to $0.05%$!).

#captioned-table(breakable: false)[
  *Table 2.* Illustrative single-surface FPS scenarios straddling $mu_c = 0.37315$ (Den Hartog matched at $A = 1$; tall-building entry uses effective $R_"eff" = 4.0" m"$ from Table 2 of the companion paper; $I_A$ in $"m/s"$).
][
  #table(
    columns: (24%, 10%, 9%, 8%, 13%, 13%, 12%, 11%),
    align: (left, right, right, center, right, right, right, right),
    inset: (x: 3.3pt, y: 2.6pt),
    table.header(
      [*FPS Scenario ($R, mu_f, D$)*],
      [*$T_"iso"$ [s]*],
      [*$mu$*],
      [*$K^*$*],
      [*Exact $I_A^*$*],
      [*Mono. $I_(A,0)$*],
      [*DH $I_(A,"DH")$*],
      [*$I_A^*\/I_(A,"DH")$*],
    ),
    [Hospital ($2.2" m", 0.06, 0.35" m"$)], [$2.98$], [$0.377$], [$0$], [*$0.349$*], [$0.349$ ($0%$)], [$0.177$], [*$1.969 times$*],
    [Tall bldg ($4.0" m", 0.04, 0.60" m"$)], [$4.01$], [$0.267$], [$1$], [*$0.291$*], [$0.325$ ($-10.4%$)], [$0.150$], [*$1.939 times$*],
    [LNG tank ($3.0" m", 0.03, 0.50" m"$)], [$3.48$], [$0.180$], [$2$], [*$0.213$*], [$0.277$ ($-23.1%$)], [$0.108$], [*$1.960 times$*],
  )
]

= 5. Actionable Engineering Checklist & Model Limitations

== What Engineers Can Act On Today
- *Compute $mu = mu_f R\/D$ at the start of every FPS design:* Use the exact threshold *$mu_c = 0.373$* to identify the governing hazard—for $mu > 0.373$, single directional near-fault pulses dominate; for $mu < 0.373$, select long-duration and narrow-band records capable of delivering $K^*$ half-period reversals near $T_"iso"$.
- *Do not misread Den Hartog equivalent damping as a transient energy bound:* Equivalent viscous linearization (matched at $A = 1$) underpredicts minimum rim-impact Arias intensity by $1.90$--$1.97 times$ across all six illustrative single-surface FPS scenarios. Use nonlinear time-history analysis with explicit Coulomb stick--slip behavior for final moat-clearance checks.
- *Use the linear capacity law for moat-clearance trade-offs:* In the low-friction regime ($mu < 0.25$), $I_A^*\(D\) approx (16 pi mu_f\/T_"iso") D$ (and Theorem 6's two-term formula) gives instant accuracy within $0.1$--$2%$, showing that doubling $D$ or $mu_f$ doubles the minimum Arias barrier directly.
- *Respect the FPS vs. EPP energy-floor contrast:* Unlike FPS ($cal(E)^* >= 4 mu > 0$), an undamped EPP oscillator has zero Arias infimum beyond yield (Appendix Theorem A.1)—a model contrast reflecting both restoring (recentering vs. zero post-yield stiffness) and dissipation (always-active Coulomb friction vs. yield-surface plasticity) laws; uncentered yielding systems require supplemental damping ($zeta > 0$).

== Model Simplifications & Boundaries of Validity
- *Constant dry Coulomb friction:* Theorems assume constant $mu_f$ independent of sliding velocity, bearing contact pressure, and frictional PTFE heating; real bearings exhibit breakaway-to-sliding friction variation and cyclic thermal softening that lower effective $mu_f$ during prolonged shaking.
- *Small-angle dish linearization & rigid superstructure:* The model linearizes spherical restoring force ($sin theta approx x_"phys"\/R$, valid for $D\/R <= 0.17$ across the paper's benchmarks) and treats the superstructure as a rigid 1-DOF mass atop a single-concave FPS (multi-stage triple-FPS bearings introduce piecewise-changing $R$ and $mu_f$).
- *Unidirectional horizontal shaking & unconstrained duration:* Vertical ground acceleration (which modulates normal force and instantaneous friction $mu_f\(g + a_v\)$), bidirectional 2D circular friction coupling, and finite-duration earthquake envelopes are excluded; thus $I_A^*$ represents a rigorous lower-bound baseline against which 3D multi-component time-history models can be audited.

= 6. Notation & Physical Units

#captioned-table(breakable: false)[
  *Table 3.* Symbols, plain-English meanings, and consistent physical units (SI and US customary).
][
  #table(
    columns: (14%, 64%, 22%),
    align: (left, left, left),
    inset: (x: 3.8pt, y: 2.0pt),
    table.header(
      [*Symbol*],
      [*Plain-English Meaning*],
      [*Physical Units*],
    ),
    [$C_2$], [Exact second-order weak-friction sandwich constant ($0.587834dots$)], [Dimensionless],
    [$D$], [Target isolator horizontal displacement capacity / moat clearance], [$"m"$ or $"mm"$ ($"in"$)],
    [$E_0\(mu\), E_K\(mu\)$], [Minimum dimensionless $L^2$ energy for 0-reversal and $K$-reversal branches], [Dimensionless],
    [$cal(E)^*\(mu\), cal(E)_"DH"$], [Exact dimensionless minimum Arias energy and Den Hartog value ($8 mu\/pi$)], [Dimensionless],
    [$I_A^*, I_(A,0), I_(A,"DH")$], [Exact minimum, monotonic 0-reversal, and Den Hartog Arias intensities], [$"m/s"$ ($"in/s"$)],
    [$K, K^*$], [Number of velocity reversals and optimal reversal count], [Dimensionless],
    [$R$], [Effective radius of curvature of the spherical FPS sliding dish], [$"m"$ ($"in"$ or $"ft"$)],
    [$T_"iso"$], [Pendulum natural isolation period ($2 pi sqrt(R\/g)$)], [$"s"$],
    [$a_1^*$], [Dimensionless first-reversal amplitude ($a_1^* D$ in physical units; $> mu_f R$ for $K^* >= 1$)], [Dimensionless],
    [$a_g\(t\)$], [Horizontal ground acceleration time history], [$"m/s"^2$ ($g$)],
    [$g$], [Gravitational acceleration ($9.81" m/s"^2$, $32.2" ft/s"^2$)], [$"m/s"^2$ ($"ft/s"^2$)],
    [$u\(tau\)$], [Normalized ground acceleration ($-a_g\/(omega_0^2 D)$)], [Dimensionless],
    [$x\(tau\), x_"phys"\(t\)$], [Normalized ($x_"phys" \/ D$) and physical horizontal isolator displacement], [Dimless, $"m"$ ($"in"$)],
    [$zeta_"eq"$], [Den Hartog steady-state equivalent viscous damping ratio ($2 mu\/pi$)], [Dimensionless],
    [$mu, mu_c, mu_K$], [Dimensionless friction $mu_f R\/D$, monotonicity cutoff ($0.37315$), and $K$-th threshold], [Dimensionless],
    [$mu_f$], [Dry Coulomb sliding friction coefficient of the isolator interface], [Dimensionless],
    [$omega_0$], [Pendulum circular frequency ($sqrt(g\/R) = 2 pi\/T_"iso"$)], [$"rad/s"$],
  )
]

#remark-block("Companion Reference.")[
  For full proofs (Theorems 1--6, Proposition 1, Lemma 1, Appendix Theorem A.1), 41 selected public Lean 4 theorems (`FrictionIsolator/`: 118 public + 17 private decls, 0 `sorry`), 65-digit `mpmath.iv` branch-coexistence certificates (`code/certify_coexistence.py`, `code/certified_coexistence.json`), and RK4 verification (`code/verify_isolator.py`), consult `paper.pdf` in this directory.
]
