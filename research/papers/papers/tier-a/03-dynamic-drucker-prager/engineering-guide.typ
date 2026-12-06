#import "../../_template/article.typ": *

#show: article.with(
  title: [Engineering Guide: Dynamic Collapse-Mode Inversion — Why Base-Fuse Design Fails Under Elastic Flywheel Resonance],
  short-title: "Engineering Guide: Dynamic Collapse-Mode Inversion in Frames",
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
  Seismic capacity design teaches engineers to place a designated weak fuse at the base of a building so that yielding stays concentrated in ductile base members while upper stories remain protected. Similarly, nonlinear static pushover and classical rigid-plastic limit analysis predict that if the first story has the lowest lateral strength relative to the weight above it, collapse must stay locked in the first story regardless of how the ground shakes. This research proves that elastic flexibility overturns that intuition. Whenever lower stories remain elastic under dynamic shaking, their moving mass acts like an oscillating flywheel that pumps energy upward into a lighter, weaker upper story cycle after cycle. Even if the base is statically weaker than every upper story under uniform gravity loading, triangular pushover, or modern code lateral force profiles, dynamic resonance and broadband historical earthquakes frequently drive larger plastic drifts into the top story than into the base. For practicing structural engineers, aggressive strength tapering near the roof creates a hidden upper-story failure trap. Preventing unexpected roof-level damage requires checking dynamic upper-story shear demands directly rather than trusting static base-first yield ordering or rigid-plastic fuse assumptions.
]

= 2. Affected Code Provisions & Practice Impact

#captioned-table(breakable: false)[
  *Table 1.* Current capacity-design and pushover assumptions versus exact results proved in the companion paper.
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
    [AISC 341 / ACI 318 capacity design & base-fuse hierarchy: making Story 1 weakest under uniform load locks yielding at the base and shields upper stories.],
    [Base-Fuse Locking (Theorem 2b) holds strictly *only* in the rigid-plastic idealization ($K_e = oo$, mass-proportional damping); finite elastic stiffness breaks locking and permits exclusive top yielding.],
    [Finite-strength tapered frames ($N = 2$--$10$) exhibit *exclusive* top-story plastic flow ($0%$ lower slip) at up to *$6.53 times$* less Arias energy than Theorem 2b's locked base floor.],
    [Never assume a weak base fuse protects aggressively tapered upper stories; elastic lower stories transmit dynamic shear bypassing base yield.],
    [Classical Drucker--Prager--Greenberg limit analysis & rigid-plastic blast/impact screening: elastic stiffness does not affect collapse capacity.],
    [Under free-horizon $L^2$ (Arias-intensity) shaking, the elastic-to-rigid limit is *singular* (Theorem 4): finite base compliance $kappa k_1 < oo$ cuts minimum Arias energy by $(m_1 + m_2)\/m_2$ vs. $k_1 = oo$.],
    [Rigid-plastic models overpredict minimum Arias energy by *$10 times$* on a $9:1$ two-mass frame (proved), *$11.23 times$* on 15-story shear frames ($3.87 times$ sym.), and *$1.80 times$* / *$1.28 times$* on 2D walls.],
    [Do not treat rigid-plastic floors as conservative dynamic bounds when upper tiers or roof stories are lighter and weaker than lower tiers.],
    [ASCE 41 / triangular pushover ($k = 1$) & ASCE/SEI 7-22 ELF ($k = 1.75$--$2.0$): static base-first yielding indicates where inelastic drift concentrates.],
    [Across 149 real scaled earthquake records (21 events, symmetric yield), broadband shaking drives larger top than base plastic drift even when pushover and ELF are base-weak.],
    [10-story frame ($T_1 = 2" s"$): top drift beats base drift on *$69.8%$* ($73.2%$ at $mu_y^((1)) = 2.5$) when base-weak vs. pushover, and *$37.6%$* (*$61.1%$* at $mu_y^((1)) = 2.5$) below ASCE $k = 2.0$.],
    [Verify upper-story plastic drift via dynamic response-history analysis rather than static pushover, especially at moderate ductility ($mu_y approx 1.5$--$2.5$).],
    [Unbounded dynamic weakening under arbitrarily stiff bases or very short shocks.],
    [Theorem 1 proves a global passivity floor $4 S_"DP"\(Delta\)\/gamma_C$; Remark 3 proves fixed duration caps or input-rate ($H^1$) bandwidth limits eliminate the $kappa arrow.r oo$ jump.],
    [Stiffening the base alone cannot cure flywheel pumping unless fundamental modes leave the earthquake's passband or upper shear strength increases.],
    [Control upper-story inversion by limiting base-to-top strength taper $R = F_(y,1)\/F_(y,N)$ and reinforcing upper stories directly.],
  )
]

= 3. How the Mechanism Works (Plain English)

In static limit analysis, elastic stiffness cancels out completely: a building's collapse load depends only on member strengths and collapse geometry. Under dynamic shaking, elastic compliance plays an active energy-gathering role that rigid-plastic theory erases.

#figure(
  image("figures/fig0a_flywheel_locking_and_discontinuity.png", width: 92%),
  caption: [*The elastic flywheel mechanism and stiffness discontinuity (Theorems 1, 2, and 4).* (a) In a rigid-plastic two-mass frame ($k_1 = oo$), the heavy lower mass $m_1$ is clamped motionless ($q_1 equiv 0$), so ground acceleration pushes only the small upper mass $m_2$, giving minimum Arias slope proportional to $F_y^+\/m_2$. Any finite base stiffness ($kappa k_1 < oo$) turns $m_1$ into an oscillating elastic flywheel harvesting ground-motion energy with total mass $m_1 + m_2$ and ratcheting the top slider at up to $(m_1 + m_2)\/m_2$ lower Arias energy. (b) Stiffening a 5-story frame $256 times$ ($kappa = 0.25 arrow.r 64$) still keeps dynamic energy $4 times$ below the rigid-plastic floor.],
)

Figure 1(a) distills the physics into two masses: a heavy lower tier $m_1$ on an elastic base spring $k_1$ and a lighter upper tier $m_2$ sliding on a yield interface $F_y^plus.minus$. If the base is idealized as perfectly rigid ($k_1 = oo$), the heavy mass $m_1$ never moves relative to the ground; only $m_2$ generates inertial force across the upper fuse, locking the minimum Arias energy per unit roof drift at $8 gamma_M F_y^+\/m_2$ (Theorem 2a). More generally, in any $N$-story rigid-plastic shear building weakest at Story 1 under uniform mass loading ($F_(y,1)\/M_"tot" <= F_(y,j)\/M_j^+$ for all $j >= 2$), Theorem 2b proves *Base-Fuse Locking*: every upper story remains rigidly frozen ($p_2 equiv dots.h equiv p_N equiv 0$) for *every* possible ground acceleration history.

Now restore finite elastic flexibility ($k_1 < oo$). Even if the base spring is very stiff, resonating the lower building near its natural frequency turns $m_1$ into an alternating-current (AC) *inertial flywheel*. On each half-cycle, the vibrating lower structure whips forward just past the top story's yield shear, nudging a small permanent plastic slip $Delta p_2$ in the upper story without ever yielding the stronger lower stories, then rebounds elastically while the ground input replenishes viscous damping loss. Because the *entire* participating mass $M_"eff,1"$ (or $m_1 + m_2$) harvests ground-motion work rather than just the tiny roof mass $m_N$, the required Arias intensity drops from the rigid-plastic floor $8 gamma_M F_(y,N)^+\/m_N$ down to $8 gamma_M F_(y,N)^+\/M_"eff,1"$ (Formal Computation 5.1) and, in the two-mass singular limit $kappa arrow.r oo$, all the way to Theorem 1's total-mass floor $8 gamma_M F_(y,N)^+\/(m_1 + m_2)$ (Theorem 4).

#figure(
  image("figures/fig5_real_eq_149_collapse_inversion.png", width: 92%),
  caption: [*Real-earthquake top-vs.-base plastic demand across 149 historical accelerograms (21 earthquakes, symmetric yield, roof target $|q_N|_"max" = 2.5 q_(N,y)^"top"$).* (a) Fraction of records where Story-$N$ peak plastic drift ($p_N^"max" > p_1^"max"$, blue) or true plastic work ($W_(p,N) > W_(p,1)$, amber) exceeds Story 1. Even on a 10-story frame weaker at the base than triangular pushover ($R = 5.0 < 5.5$) or ASCE 7-22 $k = 2.0$ ($R = 3.7 < 3.85$), top plastic drift exceeds base drift on $69.8%$ and $37.6%$ of records (rising to $73.2%$ and $61.1%$ at common first-yield ductility $mu_y^((1)) = 2.50$). (b) Empirical CDFs of top-to-base total interstory drift ratio $d_N\/d_1$.],
)

Does this inversion require artificial harmonic excitation or asymmetric strength? No. Figure 2 shows strictly symmetric-yield frames driven by 149 real historical strong-motion records from 21 earthquakes. In a 10-story frame ($T_1 = 2.0" s"$) whose base is statically weaker than linear triangular pushover ($R = 5.0 < 5.5$), Story 10 suffers larger plastic drift than Story 1 on *$69.8%$* of records under mass-proportional damping ($67.1%$ under Rayleigh damping), rising to *$73.2%$* at common first-yield ductility $mu_y^((1)) = 2.50$. Even when Story 1 is made weaker than *both* ASCE 7-22 $k = 1.75$ and $k = 2.0$ ($R = 3.70 < 3.85$), top-story plastic drift still exceeds Story 1 on *$61.1%$* of records at $mu_y^((1)) = 2.50$.

= 4. Worked Real-Unit Structural Example

Consider a regular 10-story shear building with equal floor masses $m_j = 300" t"$ ($661" kips"\/g$), total seismic weight $W = "29,430 kN"$ ($"6,616 kips"$, $M_"tot" = "3,000 t"$), story height $h_s = 3.6" m"$ ($11.8" ft"$, total height $H = 36" m"$), and code-tapered elastic stiffness giving a linear fundamental mode with first-mode effective mass $M_"eff,1" = frac(3 N(N + 1), 2(2 N + 1)) m_j = 7.857 times 300 = "2,357 t"$ ($78.6%$ of $M_"tot"$). Fix top-story yield shear capacity at $F_(y,10)^+ = "1,000 kN"$ ($225" kips"$, shear coefficient $0.340 g$).

*Part A — Static base-weakness boundaries ($T_1 = 2.0" s"$, $zeta_1 = 2%$, symmetric yield).* Let $R = F_(y,1)\/F_(y,10)$ be the base-to-top strength ratio. Different static criteria predict base-first yielding whenever $R$ lies below Eq. (43):
- *Uniform static limit analysis & Theorem 2b locking:* $R < N = 10.00$ ($F_(y,1) < "10,000 kN"$).
- *Linear Mode-1 triangular pushover ($k = 1.00$):* $R < (N + 1)\/2 = 5.500$ ($F_(y,1) < "5,500 kN"$).
- *ASCE/SEI 7-22 ELF ($T_1 = 2.0" s"$, $k = 1.75$ vs. upper bound $k = 2.00$):* $R < 4.151$ ($"4,151 kN"$) and $R < 3.850$ ($"3,850 kN"$).

*Part B — Arias-intensity collapse energy on the base-locked single-weakness frame ($R = 8.50$, $F_(y,1) = "8,500 kN"$, $F_(y,10)^+ = "1,000 kN"$, $F_(y,10)^- = "1,250 kN"$, $T_1 = 1.0" s"$, $zeta_1 = 1%$, $gamma_M = 0.06283" s"^(-1)$, target roof drift $Delta = 0.50" m"$ [$19.7" in"$]).* Because $lambda_(c,1) = 0.289 g < lambda_(c,10)^+ = 0.340 g$, Theorem 2b proves rigid-plastic analysis locks $100%$ of slip at Story 1 with minimum Arias intensity
$ I_(A,"RP") >= pi / (2 g) dot.op (8 gamma_M F_(y,1)) / M_"tot" Delta = pi / (2 times 9.81) dot.op (8 times 0.06283 times "8,500") / "3,000" times 0.50 = 0.1140" m/s" thick (4.49" in/s"). $
With finite elasticity, the Mode-1 flywheel reference (Formal Computation 5.1) drops to $I_(A,"M1") = 0.0171" m/s"$ ($6.68 times$ below rigid-plastic), and Table 3 of the paper achieves *exclusive* Story-10 plastic flow ($0" mm"$ slip in Stories 1--9, peak base shear $78.1%$ of $F_(y,1)$) at *$0.0175" m/s"$* ($0.69" in/s"$)—*$6.53 times$ lower* than Theorem 2b's locked floor, approaching Theorem 1's global passivity bound $I_(A,"DP") = 0.0134" m/s"$. On the canonical two-mass frame ($m_1 = "2,700 t"$ lower tier, $m_2 = 300" t"$ penthouse, $F_y^+ = "1,000 kN"$), rigid-plastic analysis demands $0.1341" m/s"$ while Theorem 4 proves finite base compliance lowers the $kappa arrow.r oo$ limit to $0.0134" m/s"$—an exact *$10.0 times$* stiffness jump.

#captioned-table(breakable: false)[
  *Table 2.* Worked 10-story frame ($M_"tot" = "3,000 t", F_(y,10)^+ = "1,000 kN"$) across three base-to-top strength ratios $R = F_(y,1)\/F_(y,10)$: static prediction versus dynamic reality.
][
  #table(
    columns: (24%, 21%, 27%, 28%),
    align: (left, left, left, left),
    inset: (x: 3.8pt, y: 2.7pt),
    table.header(
      [*10-Story Design ($R = F_(y,1)\/F_(y,10)$)*],
      [*Static Prediction*],
      [*Dynamic Mechanism / 149-EQ Evidence*],
      [*Quantitative Gap vs. Static Rule*],
    ),
    [*Single-weakness* ($R = 8.50$, $F_(y,1) = "8,500 kN"$, $T_1 = 1" s"$)], [Thm. 2b rigid-plastic locks $100%$ in Story 1 ($I_(A,"RP") >= 0.114" m/s"$).], [Exclusive Story-10 flow ($0%$ slip Stories 1--9) at $I_A = 0.0175" m/s"$; $99.3%$ top drift dominance in 149 EQs.], [*$6.53 times$* below proved RP Arias floor; median $d_10\/d_1 = 7.31 times$ across 149 records.],
    [*Base-weak vs. Tri-Push* ($R = 5.00$, $F_(y,1) = "5,000 kN"$, $T_1 = 2" s"$)], [Uniform DP ($< 10$) & triangular pushover ($< 5.5$) predict base-first yield.], [149 real EQs (symmetric yield): Story 10 beats Story 1 drift on *$69.8%$* ($|q_10| = 2.5$) and *$73.2%$* ($mu_y^((1)) = 2.5$).], [Top drift beats base drift on nearly three-quarters of records (mass & Rayleigh; med. $d_10\/d_1 = 1.80 times$).],
    [*Base-weak vs. ASCE 7-22* ($R = 3.70$, $F_(y,1) = "3,700 kN"$, $T_1 = 2" s"$)], [Base-weak even below ASCE 7-22 $k = 1.75$ ($4.15$) and $k = 2.0$ ($3.85$).], [149 real EQs (symmetric yield): Story 10 beats Story 1 drift on *$37.6%$* ($|q_10| = 2.5$) and *$61.1%$* ($mu_y^((1)) = 2.5$).], [Even designing base weaker than ASCE $k = 2.0$ leaves top drift dominant on $61%$ of records at $mu_y^((1)) = 2.5$ (med. $1.29 times$).],
  )
]

= 5. Actionable Engineering Checklist & Model Limitations

== What Engineers Can Act On Today
- *Check base-to-top strength taper $R = F_(y,1)\/F_(y,N)$ explicitly:* Aggressive upper-story strength tapering lets elastic lower stories pump dynamic drift into the roof tier without ever yielding the base fuse.
- *Do not rely on static pushover to rule out roof-level hinging:* Even when triangular pushover and ASCE 7-22 $k = 2.0$ both show base-first yielding, run dynamic response-history analysis—especially at moderate inelasticity ($mu_y approx 1.5$--$2.5$), where lower stories stay largely elastic.
- *Audit roof penthouses, setbacks, and stepped walls for flywheel amplification:* Any light upper tier perched atop a stiff, massive elastic substructure matches Theorem 4 directly; rigid-plastic screening can be unconservative by roughly $(m_1 + m_2)\/m_2$.
- *Use Theorem 1 as an energy floor, not rigid-plastic sliding:* For quick energy screening of a top-story mechanism, divide by participating mass $M_"eff,1"$ (or $M_"tot"$ for a strict lower bound), never just local roof mass $m_N$.
- *Reinforce upper-story strength rather than only stiffening the base:* Raising $F_(y,N)$ lifts the true dynamic lower bound proportionally, whereas stiffening the base alone leaves the flywheel ratio intact across broad frequency bands.

== Model Simplifications & Boundaries of Validity
- *Small-strain ideal plasticity (no cyclic degradation or $P$--$Delta$):* Theorems assume rate-independent associative perfect plasticity (plus linear kinematic hardening in Corollary 1b) without cyclic deterioration, panel-zone flexibility, or geometric $P$--$Delta$ negative stiffness.
- *Fixed directional yield asymmetry in Theorem 4:* Theorem 4's exact constructive proof uses fixed asymmetry ($F_y^- > F_y^+$) on a two-mass hybrid frame ($k_2 = oo$); strictly symmetric yield still undercuts rigid-plastic bounds numerically by $1.68$--$3.87 times$ (and $1.28$--$1.80 times$ in 2D walls), while general $N$-DOF finite-$k_N$ and symmetric-yield optimality proofs remain open.
- *Free-horizon, unconstrained-bandwidth $L^2$ limit:* Remark 3 proves that the strict jump at $k_1 = oo$ uses frequencies $O(sqrt(kappa))$ and durations $O(kappa)$; a fixed duration cap or input-rate ($H^1$) bandwidth cutoff removes the $kappa arrow.r oo$ jump once modes exit the ground-motion passband.
- *Damping & planar idealizations:* Base-Fuse Locking (Theorem 2b) assumes mass-proportional damping $C = 2 gamma_M M$; stiffness-proportional damping can weaken locking, though the 149-record Rayleigh check confirms upper-story drift dominance ($73.2%$ at $mu_y^((1)) = 2.50$). All models are planar 2D without 3D torsion or soil--structure interaction.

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
    [$C, K_e, M$], [System damping, elastic stiffness, and mass matrices], [$"kN" dot.op "s/m"$, $"kN/m"$, $"t"$],
    [$cal(E)^*\(Delta\)$], [Minimum $L^2$ ground-acceleration energy to reach displacement $Delta$], [$"m"^2\/"s"^3$],
    [$F_(y,j)^plus.minus$], [Positive ($+$) and negative ($-$) lateral shear yield capacity of Story $j$], [$"kN"$ ($"kips"$)],
    [$I_A$], [Arias intensity of ground acceleration ($frac(pi, 2g) integral u(t)^2 dif t$)], [$"m/s"$ ($"in/s"$)],
    [$M_"eff,1", M_"tot"$], [Fundamental-mode effective mass and total building seismic mass], [$"t"$ ($"kips"\/g$)],
    [$N, R$], [Number of building stories and base-to-top strength ratio ($F_(y,1)\/F_(y,N)$)], [Dimensionless],
    [$T_1$], [Fundamental elastic vibration period of the building], [$"s"$],
    [$W_(p,j)$], [Cumulative true plastic work dissipated in Story $j$], [$"kJ"$ ($"kip" dot.op "ft"$)],
    [$d_j, p_j, q_j$], [Story-$j$ peak total drift, plastic interstory drift, and Floor-$j$ displacement], [$"mm"$ or $"m"$ ($"in"$)],
    [$k, m_j$], [ASCE 7-22 vertical distribution exponent ($[1, 2]$) and Floor-$j$ seismic mass], [Dimless, $"t"$ ($"kips"\/g$)],
    [$u(t)$], [Horizontal base ground acceleration time history], [$"m/s"^2$ ($g$)],
    [$gamma_M$], [Mass-proportional viscous decay rate ($gamma_M = zeta_1 omega_1$)], [$"s"^(-1)$],
    [$Delta$], [Target peak roof horizontal displacement], [$"m"$ ($"in"$)],
    [$zeta_1, kappa$], [Fundamental viscous damping ratio and uniform stiffness multiplier ($K_e arrow.r kappa K_e$)], [Dimensionless],
    [$lambda_(c,j)$], [Story-$j$ static collapse acceleration factor under mass above ($F_(y,j)\/M_j^+$)], [$"m/s"^2$ ($g$)],
    [$mu_y^((1)), omega_1$], [Mode-1 first-yield roof ductility and fundamental circular frequency ($2 pi\/T_1$)], [Dimless, $"rad/s"$],
  )
]

#remark-block("Companion Reference.")[
  For full analytical proofs (Theorems 1--4, Corollaries 1a--3a, Appendix A), exact piecewise-analytic 2-story event-driven certification, $QQ(sqrt(3))$ 2D Q4 $J_2$ wall stress certification, and verification scripts (`code/generate_level_s_v2.py`, `code/real_eq_149_per_record.csv`), consult the companion research paper `paper.pdf` in this directory.
]
