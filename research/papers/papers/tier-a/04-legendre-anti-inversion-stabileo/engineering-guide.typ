#import "../../_template/article.typ": *

#show: article.with(
  title: [Engineering Guide: Preventing Upper-Story Collapse in Steel Moment Frames with the Legendre Story-Shear Envelope],
  short-title: "Engineering Guide: Legendre Shear Envelopes for Steel Moment Frames",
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
  Steel special moment frames proportioned by standard equivalent lateral force rules are widely assumed to distribute earthquake damage smoothly across height or concentrate yielding near the base. In reality, mid-rise and tall moment frames often suffer severe upper-story sidesway collapse long before lower stories exhaust their ductility. Because code lateral force profiles taper rapidly toward the roof, upper stories carry a thin strength margin precisely where whipping higher-mode shaking amplifies story shears most sharply. This research derives a closed-form upper-story shear envelope from the natural vibration shapes of a tapered building and tests it across four- to twenty-story steel moment frame archetypes over one hundred forty-nine real historical earthquakes. For practicing structural engineers, the payoff is striking: adding less than five percent bare-frame steel to strengthen the upper third eliminates governing top-story collapses completely in eight-, twelve-, and twenty-story frames while raising collapse capacity by nineteen to forty-eight percent under modal damping. At eight stories, pure vertical redistribution even cuts steel slightly while lifting collapse capacity by nearly one quarter. Equally important, the study openly documents tall bare-frame stability limits and omitted minimum base-shear clauses requiring full code-compliant verification.
]

= 2. Affected Code Provisions & Practice Impact

#captioned-table(breakable: false)[
  *Table 1.* Current ASCE/SEI 7-22 vertical story-shear rules versus findings from the companion research paper.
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
    [ASCE/SEI 7-22 §12.8.3 ELF vertical profile ($k in [1, 2]$): tapering story shear as $1 - z^(k+1)$ adequately protects upper stories.],
    [In a parabolic-taper shear continuum, exact odd-Legendre Modes 2 & 3 amplify roof-relative shear leverage by *$4 times$* and *$8 times$* as $z arrow.r 1^-$ (Theorem 2.1).],
    [Under 149 real EQs (5% modal), ELF localizes *$73.2%$* (8st, $108\/149$ at St. 8), *$55.0%$* (12st), and *$68.5%$* (20st) of collapses in the upper half.],
    [ELF shear tapers too steeply near the roof; check upper-story shear reserves even when strong-column/weak-beam ratios pass.],
    [Raising ELF exponent to ASCE 7-22's upper cap $k = 2.0$ cures higher-mode upper-story whip.],
    [Forcing $k = 2.0$ adds mid-height steel with limited top-story relief and hits exhaustion once $T_(1,"est") >= 2.5" s"$ ($k_"ELF" = 2.0$ identically at 20st).],
    [At 8st, $k = 2.0$ adds $+7.5%$ steel for only $+12.1%$ gain and leaves *$55.7%$* upper-half collapse; at 12st it *degrades* capacity by $-3.0%$.],
    [Do not rely on ASCE $k = 2.0$ to prevent roof localization; target upper-third shear directly via $Omega_"upper"\(z\)$.],
    [Preventing upper-story collapse requires heavy frame-wide steel tonnage increases.],
    [$Omega_"upper"$ ($+1.8$--$4.8%$ steel) cuts governing top-story collapse to *$0\/149$* across 8--20st; pure redistribution $Omega_"iso"$ at 8st cuts steel by $-1.3%$.],
    [Fixed-period modal gains: *$+48.1%$* (8st, $+60.3%$ Rayl.), *$+18.6%$* (12st), *$+38.7%$* (20st); 8st $Omega_"iso"$ gains *$+24.43%$* ($+24.4%$) at *$-1.34%$* steel.],
    [Modest upper-third member upgrades deliver high collapse return per tonne and cut record-to-record dispersion $beta_"RTR"$ by $13$--$20%$.],
    [Empirical inelastic distributions (Chao, Goel & Lee 2007) vs. tall-frame bare-frame stability ($theta_"max" = 0.10$, ASCE Eq. 12.8-6).],
    [$Omega_"upper"$ clearly beats CGL at 8st ($+3.67%$) & 12st ($+10.5%$, St. 12: $0$ vs. $33\/149$); at 20st the contrast is statistically unresolved while all bare frames exceed $theta_"max" = 0.10$.],
    [20-story bare frames omit Eq. 12.8-6 ($+82%$ base shear) and hit $theta_1 = 0.132$--$0.142 > 0.10$; 20st $Omega_"upper"$ vs. CGL 95% CIs cross zero in both damping models.],
    [Apply $Omega_"upper"$ confidently for mid-rise framing insights; for tall frames ($>= 12$--$20$st), enforce Eq. 12.8-6 and $theta <= 0.10$ with gravity-frame stiffness.],
  )
]

= 3. How the Mechanism Works (Plain English)

In a typical moment frame proportioned for first-mode earthquake forces, story stiffness tapers roughly in proportion to the first-mode story shear, $k\(z\) = k_0 (1 - z^2)$ along normalized height $z = y\/H in [0, 1]$. Unlike a uniform shear beam (which overpredicts period separation at $omega_2\/omega_1 = 3.0$), this parabolic-taper shear continuum solves in exact closed form via odd Legendre polynomials $P_(2 n - 1)\(z\)$, giving natural frequency ratios $omega_2\/omega_1 = sqrt(6) approx 2.45$ and $omega_3\/omega_1 = sqrt(15) approx 3.87$—closely matching the finite-element $T_1\/T_2 = 2.51$--$2.69$ of real AISC steel moment frames—and capturing $90.23%$ of total mass in just three modes ($75.00%, 10.94%, 4.30%$).

#figure(
  image("figures/fig0_legendre_mechanism_and_headline.png", width: 96%),
  caption: [*Legendre roof-shear leverage and 4--20 story anti-inversion performance.* (a) Exact odd-Legendre story-shear leverage $|v_n\(z\)\/v_1\(z\)|\/v_n\(0\)$ reaches *$4 times$* (Mode 2) and *$8 times$* (Mode 3) at the roof ($z arrow.r 1^-$). (b) On the 8-story SMF (149 records, 5% modal damping), ASCE 7-22 ELF concentrates $108\/149$ collapses at Story 8, whereas $Omega_"iso"$ ($-1.3%$ steel) and $Omega_"upper"$ ($+4.8%$ steel) cut governing Story-8 collapse to *$0\/149$*. (c) Cross-height fixed-period capacity gains with 21-event clustered 95% CIs.],
)

The hidden trap lies in the three exact modal story-shear polynomials normalized to Mode-1 base shear:
$ v_1\(z\) = 1 - z^2, quad v_2\(z\) = 7/48 (1 - z^2)(1 - 5 z^2), quad v_3\(z\) = 11/192 (1 - z^2)(21 z^4 - 14 z^2 + 1). $
Near the base ($z = 0$), Modes 2 and 3 carry modest shears ($v_2\(0\) = 0.146$, $v_3\(0\) = 0.057$). Near the roof ($z arrow.r 1^-$), however, $(1 - 5 z^2) arrow.r -4$ and $(21 z^4 - 14 z^2 + 1) arrow.r +8$, so Modes 2 and 3 amplify their roof-to-Mode-1 shear leverage by exact factors of *$4 times$* and *$8 times$* relative to their base contributions (Theorem 2.1, Figure 1a). When intense shaking excites higher modes—which experience far less inelastic reduction than Mode 1, and in 4 of 6 traced baseline collapses actually yield the roof *before* the base—the rapidly tapering ELF shear capacity $1 - z^(k+1)$ is overwhelmed.

Combining the three weighted modal shears by SRSS (verified within $2.9$--$3.7%$ of CQC) with spectral weights $g_2, g_3$ ($eta = 2.5, T_s = 0.6" s", kappa_2 = 1.07837$) defines the closed-form *Legendre envelope multiplier* $Omega_"upper"\(z\)$ (Eq. 12), while rescaling discrete shears to conserve total story-shear sum (overturning moment) gives the *redistribution benchmark* $Omega_"iso"\(z\)$ (Eq. 15). Crucially, engineers evaluate $Omega_"upper"$ at finite story-base elevations $z_j = j\/N$, not the singular roof limit $z arrow.r 1^-$: thus continuum roof limits of $2.33$--$2.74 times$ translate into practical discrete top-story design multipliers of *$1.15 times$ (4st), $1.76 times$ (8st), $1.92 times$ (12st), and $2.13 times$ (20st)* (Table 2 of the paper), with Mode 4 causing *zero* AISC section changes through 12 stories.

#figure(
  image("figures/fig3_height_scaling_pareto.png", width: 84%),
  caption: [*Steel-versus-capacity Pareto frontiers and tall-frame behavior across 4--20 stories.* (a) Modeled steel mass change vs. common fixed-period collapse gain: 8-story $Omega_"iso"$ sits inside the zero-extra-steel zone ($-1.34%$ steel, $+24.43%$ gain), while $Omega_"upper"$ leads at 8 and 12 stories. (b) Upper-half collapse fraction across heights. (c) Modal vs. committed-tangent Rayleigh gains. (d) 20-story collapse story distribution (note: all 20-story bare-frame archetypes exceed $theta_"max" = 0.10$ and omit ASCE Eq. 12.8-6).],
)

= 4. Worked Real-Unit Structural Example

Consider the paper's benchmark *8-story, 3-bay ASTM A992 steel Special Moment Frame* ($F_y = 345" MPa"$ [$50" ksi"$], $E = 200" GPa"$ [$"29,000 ksi"$], bay width $L_b = 7.2" m"$ [$23.6" ft"$], story height $h_s = 3.6" m"$ [$11.8" ft"$], total height $H = 28.8" m"$ [$94.5" ft"$], floor seismic mass $m_"fl" = 240" t"$, gravity load $P_"fl" = "2,353.6 kN"$ [$529" kips"$], total seismic weight $W = "18,829 kN"$ [$"4,233 kips"$], Site Class D $S_(D S) = 1.0 g, S_(D 1) = 0.6 g, R = 8$, bare-frame sizing multiplier $Omega_"size" = 3.2$).

*Step 1 — ASCE 7-22 ELF baseline shear.* Approximate period $T_(1,"est") = 1.4 times 0.0724 times 28.8^0.8 = 1.491" s"$, giving $k_"ELF" = 1.0 + 0.5(1.491 - 0.5) = 1.495$, $C_(s,"eff") = 3.2 times 0.6\/(8 times 1.491) = 0.1610$, and base shear $V_"base" = "3,031.5 kN"$ ($681.5" kips"$). Under ELF, Story-7 shear drops to $"1,482.2 kN"$ ($48.9%$ of base) and Story-8 shear plunges to $814.8" kN"$ ($26.9%$ of base), sizing light roof beams (W16×26) and columns (W14×43 / W14×68).

*Step 2 — Evaluate the closed-form Legendre multipliers at each story base $z_j = j\/8$.* With $T_(1,"est")\/T_s = 2.485$, Eq. (11) gives $g_2 = 2.5 times sqrt(6) times 1.07837 = 6.604$, $g_3 = 2.5 times 2.485 = 6.211$, and $D_0 = 1.4332$ (continuum limit $Omega_"roof" = 2.736$). Evaluating Eq. (12) at $z_j = 0, 1\/8, dots, 7\/8$ leaves Stories 1--6 *completely unchanged* ($Omega_"upper" = 1.000$), while boosting Story 7 ($z_6 = 0.750$) by *$1.200 times$* ($"1,482.2" arrow.r "1,778.4 kN"$) and Story 8 ($z_7 = 0.875$) by *$1.757 times$* ($814.8 arrow.r "1,431.5 kN"$)! Applying Eq. (15)'s shear-sum factor ($0.9526$) yields $Omega_"iso"$: Story 1 drops $-4.7%$ ($"3,031.5" arrow.r "2,887.8 kN"$, shifting Floor 1--2 beams W27×114 $arrow.r$ W27×102), while Story 7 rises to $"1,694.1 kN"$ (W21×57 $arrow.r$ W24×68) and Story 8 rises to $"1,363.7 kN"$ (W16×26 $arrow.r$ W18×40).

#captioned-table(breakable: false)[
  *Table 2.* Worked 8-story 3-bay AISC SMF ($H = 28.8" m", V_"base" = "3,031.5 kN"$, 149 historical EQs, 5% modal & committed-tangent Rayleigh damping, independently cross-verified in OpenSeesPy 3.8.0).
][
  #table(
    columns: (20%, 15%, 14%, 18%, 17%, 16%),
    align: (left, right, right, right, right, right),
    inset: (x: 3.6pt, y: 2.6pt),
    table.header(
      [*Vertical Shear Law*],
      [*Bare Steel ($Delta %$)*],
      [*St. 8 Shear ($V_8$)*],
      [*Fixed $Delta S_a$ Modal (Rayl.)*],
      [*Upper-Half / St. 8 (Modal)*],
      [*1st-Order Drift $k\(T_1\)$ ($theta_1$)*],
    ),
    [ASCE 7-22 ELF (base)], [$44.84" t"$ ($0.0%$)], [$814.8" kN"$], [$+0.0%$ ($+0.0%$)], [$73.2%$ ($108\/149$)], [*$2.004%$* ($0.059$)],
    [ASCE 7-22 $k = 2.0$], [$48.21" t"$ ($+7.5%$)], [$951.0" kN"$], [$+12.1%$ ($+14.6%$)], [$55.7%$ ($83\/149$)], [$1.723%$ ($0.058$)],
    [Chao--Goel--Lee (2007)], [$46.00" t"$ ($+2.6%$)], [$"1,070 kN"$], [$+42.9%$ ($+53.6%$)], [$6.0%$ ($4\/149$)], [$1.633%$ ($0.059$)],
    [*Legendre $Omega_"iso"$*], [*$44.24" t"$ ($-1.3%$)*], [$"1,364 kN"$], [*$+24.43%$* ($+35.6%$)], [*$3.4%$ ($0\/149$)*], [$1.694%$ ($0.066$)],
    [*Legendre $Omega_"upper"$*], [*$46.97" t"$ ($+4.8%$)*], [$"1,432 kN"$], [*$+48.1%$* ($+60.3%$)], [*$7.4%$ ($0\/149$)*], [$1.623%$ ($0.058$)],
  )
]

*Engineering contrast & honest tall-frame caveats:* At 8 stories, $Omega_"iso"$ cuts bare steel by *$-1.34%$* ($-8.2%$ vs. ASCE $k = 2$) while raising fixed-period collapse capacity by *$+24.43%$* ($+24.4%$ rounded, 95% CI $[+14.3, +35.2]%$; $+35.6%$ Rayleigh), cutting upper-half collapse $21.8$-fold ($73.2% arrow.r 3.4%$), and bringing elastic drift safely below $2.0%$. Keeping base capacity intact via $Omega_"upper"$ ($+4.76%$ steel) achieves *$+48.1%$* modal ($+60.3%$ Rayleigh), $0\/149$ Story-8 collapses, and cuts dispersion $beta_"RTR"$ by $16.1%$ ($0.488 arrow.r 0.409$). However, *two tall-frame caveats are essential*: (1) at 12 stories, base thinning in $Omega_"iso"$ yields a non-significant $+3.6%$ modal gain (making $Omega_"upper"$, at $+18.6%$ modal and $+10.5%$ over CGL, the robust choice); and (2) at 20 stories, *all* bare-frame archetypes omit ASCE Eq. 12.8-6 (which would raise base shear by $82%$) and exceed $theta_"max" = 0.10$ ($theta_1 = 0.132$--$0.142$), and the $Omega_"upper"$ vs. CGL ranking is statistically unresolved ($+2.20%$ $[-0.04, +4.76]%$ modal, $-1.18%$ $[-3.25, +0.63]%$ Rayleigh, with $Omega_"upper"$ using $+3.73%$ more steel).

= 5. Actionable Engineering Checklist & Model Limitations

== What Engineers Can Act On Today
- *Evaluate $Omega_"upper"\(z_j\)$ as a quick upper-third check:* In 4--12 story regular steel SMFs sized by ELF, compute Eq. (12) at the top two to three stories ($z_j = j\/N$)—a 5-minute spreadsheet calculation—to check whether top-story beams and columns are under-proportioned against higher-mode whip.
- *Prefer $Omega_"upper"$ over $Omega_"iso"$ in real designs:* While 8-story $Omega_"iso"$ proves pure vertical redistribution can boost capacity at negative net steel, trimming lower-story strength creates a base-capacity trade-off at 12 stories; $Omega_"upper"$ preserves base strength and adds only $1.8$--$4.8%$ bare-frame steel.
- *Do not assume ASCE $k = 2.0$ prevents roof collapse:* At 8--20 stories, ELF $k = 2.0$ leaves $55$--$69%$ upper-half collapses and adds more steel than $Omega_"upper"$ at 4 and 8 stories for a fraction of the collapse gain.
- *Audit OpenSees transformation constraints:* If verifying concentrated-hinge SMF models in OpenSees, never chain rigid-diaphragm equal-DOF ties with hinge equal-DOF ties under the `Transformation` handler (which silently stiffens $T_1$ by $-11.86%$); use flexurally uncoupled stiff axial diaphragm trusses or Lagrange/Penalty handlers.

== Model Simplifications & Boundaries of Validity
- *Idealized research baselines (not full code-compliant designs):* All archetypes omit ASCE 7-22 Eq. 12.8-6 ($C_(s,"min") = 0.044$, which would boost 12st and 20st base shears by $21.0%$ and $82.0%$), use nominal SCWB $1.20$ without AISC 341-22 §E3.4a $P_u$ or $R_y$ adjustments, and omit compactness, lateral bracing, panel zones, and gravity-load combinations; all 20-story bare frames exceed $theta_"max" = 0.10$.
- *2D planar bare-frame idealization:* Models omit 3D torsion, bidirectional shaking, composite floor slabs, and interior gravity framing (which adds real lateral backup stiffness and lowers $theta_1$).
- *Concentrated plasticity & IDA scaling limits:* Hinges use uniform generic IMKBilin parameters (not section-specific Lignos--Krawinkler regressions) without column $P$--$M$ interaction; linear IDA scaling ignores spectral-shape ($epsilon$) adjustment and defines collapse via a 2D story-drift threshold ($"IDR" >= 10%$).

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
    [$C_(s,"eff"), C_(s,"min")$], [Effective bare-frame design base-shear coefficient and ASCE Eq. 12.8-6 minimum], [Dimensionless],
    [$H, L_b$], [Total frame height and typical bay span], [$"m"$ ($"ft"$)],
    [$"IDR"$], [Interstory drift ratio ($Delta u_x\/h_s$); physical collapse threshold at $10%$], [Dimensionless ($%$)],
    [$N$], [Number of stories ($4, 8, 12, 20$)], [Dimensionless],
    [$P_"fl", P_(2n-1)\(z\)$], [Gravity floor load and odd Legendre eigenmode of order $n$ on $z in [0, 1]$], [$"kN"$ ($"kips"$), dimless],
    [$S_a^"GM"\(T\)$], [Geometric-mean collapse spectral acceleration at period $T$ (5% damped)], [$g$ ($"m/s"^2$)],
    [$T_1, T_(1,"est"), T_s$], [Finite-element fundamental period, ASCE approximate period, and corner period ($0.6" s"$)], [$"s"$],
    [$V_"base", V_j, W$], [Design base shear, Story-$j$ lateral shear, and total building seismic weight], [$"kN"$ ($"kips"$)],
    [$g_2, g_3$], [Higher-mode inelastic spectral weighting factors (Eq. 11)], [Dimensionless],
    [$h_s$], [Typical story height ($3.6" m"$ / $11.8" ft"$)], [$"m"$ ($"ft"$)],
    [$k_"ELF"$], [ASCE/SEI 7-22 §12.8.3 vertical distribution exponent ($k in [1, 2]$)], [Dimensionless],
    [$v_n\(z\)$], [Exact Mode-$n$ inertial story-shear polynomial normalized by Mode-1 base shear], [Dimensionless],
    [$z, z_j$], [Normalized building height $y\/H in [0, 1]$ and Story-$j$ base elevation $j\/N$], [Dimensionless],
    [$beta_"RTR"$], [Record-to-record lognormal collapse fragility dispersion], [Dimensionless],
    [$eta$], [Inelastic higher-mode amplification factor (nominal $2.5$)], [Dimensionless],
    [$theta_1, theta_"max"$], [First-order $P$--$Delta$ stability coefficient and ASCE §12.8.7 limit ($0.10$)], [Dimensionless],
    [$kappa_2$], [Empirical Mode-2 flexural-shear stiffness factor ($1.07837$, ablated at $1.0$)], [Dimensionless],
    [$Omega_"upper", Omega_"iso"$], [Legendre upper-story shear multiplier (Eq. 12) and shear-sum-normalized profile (Eq. 15)], [Dimensionless],
  )
]

#remark-block("Companion Reference.")[
  For complete analytical proofs (Theorems 2.1 & 3.1), all 72 unique 149-record IDA suites, Stabileo Rust banded-Woodbury solver verification, OpenSeesPy 3.8.0 12-suite cross-checks, and reproducible datasets (`code/flagship_c_summary.json`, `code/verify_flagship_c.py`), consult `paper.pdf` in this directory.
]
