#import "../../_template/article.typ": *

#show: article.with(
  title: [Engineering Guide: Why Equal-Period Buildings Still Pound—Yield Asymmetry, Self-Centering Paradox, and Shear-Chain MDOF Results],
  short-title: "Engineering Guide: Inelastic Seismic Pounding",
  authors: [Federico Carrone#super[1,2,\*], Bautista Chesta#super[1,2], and Diego Kingston#super[1,2]],
  affiliations: (
    [#super[1]Facultad de Ingeniería, Universidad de Buenos Aires, Av. Paseo Colón 850, C1063ACV Buenos Aires, Argentina],
    [#super[2]Stabileo, Buenos Aires, Argentina · #super[\*]Corresponding author: `mail@fcarrone.com`],
  ),
  venue: [Engineering Practice Companion — Plain-Language Guide to the Research Paper],
)

#set text(size: 8.75pt)
#set par(leading: 0.47em, spacing: 0.46em)
#set list(indent: 0.72em, spacing: 0.22em)
#show heading.where(level: 1): it => block(above: 0.56em, below: 0.20em, sticky: true)[
  #set text(size: 10.1pt, weight: "bold", fill: navy)
  #it
]
#show heading.where(level: 2): it => block(above: 0.40em, below: 0.14em, sticky: true)[
  #set text(size: 9.1pt, weight: "bold", fill: accent)
  #it
]
#show figure.where(kind: image): set block(above: 0.26em, below: 0.26em, breakable: false)

= 1. Practical Applications

#callout("Practical Applications.")[
  Conventional seismic intuition says that two neighboring buildings with identical natural periods ($T_1 = T_2$) and identical damping ratios ($zeta_1 = zeta_2$) sway in lockstep—a linear fact holding under *every* ground motion for identical linear operators starting from rest, and extended in our companion study (Paper 17) to a flat-spectrum ($S_d (T) equiv D$) linear SRSS safe zone for dimensionless detuning $delta < 1.20$. *This Engineering Guide explains why inelastic yield asymmetry destroys equal-period cancellation* whenever strong shaking drives one neighbor substantially past yield while the other remains elastic or much stronger (weak shaking below yield still yields zero separation for identical elastic operators). Across 149 records from 21 historical earthquakes, four hysteretic models, and independent OpenSeesPy 3.8.0 tapered 1D shear-chain MDOF models, equal-period asymmetry $R = (1, 6)$ at $T_0 = 1.0" s"$ drives pre-impact separation demand past achieved-peak SRSS on *55.7%* (EPP), *61.1%* (Modified Clough RC), and *63.1%* (zero-static-residual SC-PT) of records (and *53.7%* for equal-period 4-story shear chains; *75.8%* at Floor 4 of an asymmetric 4-story vs. 8-story pair), while breaking Eurocode 8's `0.7-SRSS` rule on *98.0%–100%* of records. Replacing the weaker building with a *self-centering post-tensioned (SC-PT)* system eliminates its static residual drift—collapsing static signed Residual-Augmented SRSS identically to plain SRSS whenever both buildings have zero static offset (e.g., elastic + SC-PT)—yet stretches its conservative skeleton period strictly past $2 T_0$ ($approx 2.0165times T_0$ at $mu = 6, alpha = 0.05$). Conversely, strong *symmetric yielding* ($R_1 = R_2$) sharply cuts achieved-peak SRSS exceedance on well-separated $2:1$ pairs (relative to each pair's own SRSS; minor increases occur at $T_2/T_1 = 1.20$ for $R = 1.5, 2$).
]

= 2. Affected Code Provisions & Practice Impact

#captioned-table(breakable: false)[
  *Table 1.* Seismic-joint combination rules vs. exact inelastic bounds, 149-record (21-earthquake) SDOF benchmarks, and independent OpenSeesPy 3.8.0 tapered 1D shear-chain MDOF results (evaluated against achieved nonlinear peaks $(D_1, D_2)$).
][
  #table(
    columns: (22%, 27%, 28%, 23%),
    align: (left, left, left, left),
    inset: (x: 3.2pt, y: 1.9pt),
    table.header(
      [*Code / Rule Assumption*],
      [*What the Paper Proves*],
      [*Verified Benchmark Gap (149 rec., 21 EQs)*],
      [*Engineering Screening Action*],
    ),
    [Close-period SRSS safety ($T_1 approx T_2$, flat-spectrum linear $delta < 1.20$ safe zone).],
    [From a *prescribed* equal-peak zero-velocity release ($[t_0, infinity)$), elastic–EPP free rebound reaches $((1+gamma)/sqrt(2))(1 - 1/mu_2)$ SRSS without reverse yielding (Thm. 2); idealized thresholds $mu_(0.7) approx 2.15$, $mu_"SRSS" approx 4.21$.],
    [At $T_0 = 1.0" s", R=(1,6)$: *55.7%* (EPP), *61.1%* (Mod. Clough), *63.1%* (SC-PT) exceed SRSS (*98%–99%* > $0.7$-SRSS); 4-st vs 4-st OpenSees hits *53.7%* SRSS / *98.7%* $0.7$-SRSS.],
    [Screen *yield-strength disparity* alongside elastic period ratio $T_2 / T_1$ before trusting SRSS (benchmark $R_i$ is record-normalized, with $R_1=1$ an elastic sentinel).],
    [Eurocode 8 §4.4.2.7 same-property aligned-floor reduction ($0.7 sqrt(D_1^2 + D_2^2)$).],
    [Exceeded in prescribed free rebound above $mu_2 approx 2.15$ ($zeta = 5\%$) and by $1.83times$–$1.86times$ achieved-peak $0.7$-SRSS under grid-screened $delta = 0$ pulses (EC8 Annex A spectral-ordinate $G/"SRSS"_"env" = 0.220$–$0.432$ vs. ASCE $1.392$–$1.560$).],
    [Fails on *146–149/149* ($98\%$–$100\%$) equal-period $R=(1,6)$ EPP, Modified Clough, and SC-PT SDOF pairs (bilinear hardening $alpha = 0.02, 0.10, 0.25$ gives 145, 142, 135) and *147–149/149* $R=(1,6)$ asymmetric MDOF pairs (*106/149* for $R=(2,6)$).],
    [Avoid applying the $0.7$ reduction whenever neighboring buildings have markedly unequal yield strengths.],
    [Self-centering PT buildings & signed RA-SRSS ($|r_2 - r_1| + G_"SRSS"$).],
    [Unique zero-force equilibrium $x = 0$ (Thm. 4), so $G_"RA" equiv G_"SRSS"$ when both buildings have zero static offset; conservative skeleton period reaches $T_"sc" (6, 0.05) \/ T_0 approx 2.0165 > 2$.],
    [SC-PT breaks SRSS on *94/149 (63.1%)* at $1.0" s", R=(1,6)$ and *33/149 (22.1%)* at $R=(2,6)$ (vs. 83 and 19 for EPP); RA-SRSS fails on *94/149* (static zero offset) vs. *12/149* for EPP (frozen-branch offset).],
    [Do *not* rely on self-centering or residual-drift terms alone to prevent close-period pounding; verify with paired RHA or $D_1 + D_2$.],
    [Model-matched Kasai–Jagiasi–Jeng (1996) inelastic DDC ($G_"iDDC"$).],
    [Sum-of-squares proof: $0 < rho_"DDC" <= 1$ for *all* $r, z_1, z_2 > 0$, forcing $G_"iDDC" < "SRSS"$ strictly on the same positive pair $(D_1, D_2)$ (Thm. 5).],
    [Exceeded by two-sided $G$ on *97–143/149 (65.1%–96.0%)* across Table 1 asymmetric rows (within Kasai & Tran's $mu <= 6$ range, directional-average $G_"avg"$ is near-unbiased for EPP/Clough [medians $0.95$–$0.98$] while two-sided $G$ still exceeds raw iDDC on $80\%$–$91\%$ and SC-PT is underpredicted even on $G_"avg"$ [$1.15times$]).],
    [Never treat raw iDDC (a statistical directional-average estimator; Kasai & Tran Eq. 16 applies external multipliers) as a two-sided upper bound under yield asymmetry.],
  )
]

= 3. Two Hidden Mechanisms That Break Equal-Period Safety

Why can two buildings with the *exact same elastic period* ($T_1 = T_2 = 1.0" s"$) and damping ($zeta = 5\%$) reach up to $99\%$ of $D_1 + D_2$?

1. *Mechanism I — Prescribed Free-Rebound Benchmark (EPP; closely tracked qualitatively by Modified Clough RC):* Consider an idealized *prescribed* release state at $t_0$ in which both buildings sit momentarily at $+D$ with zero velocity, active positive yield in EPP Building 2, and zero subsequent ground motion on $[t_0, infinity)$ (a benchmark release rather than a state reachable from virgin monotone slip alone, since positive slip before $t_0$ shifts $x_2 - x_1 > 0$). Half a damped cycle later ($t_1 = t_0 + T_d / 2$), elastic Building 1 snaps back to $-0.854 D$, while EPP Building 2—whose mass-normalized restoring force is capped at $omega_0^2 u_y$—unloads elastically by only $(1 + gamma) u_y$ and stays stranded near $+D$. On the post-release interval $[t_0, infinity)$ (where $D$ is the peak amplitude), Theorem 2's zero-parameter formula $((1 + gamma)/sqrt(2))(1 - 1/mu_2) G_"SRSS"$ crosses $0.7$-SRSS at $mu_2 approx 2.15$ and full SRSS at $mu_2 approx 4.21$ (@fig-guide-1 a; real earthquakes exhibit scatter around these reference values).
2. *Mechanism II — Zero-Static-Residual Period Elongation (Self-Centering PT):* A post-tensioned flag-shaped frame returns to zero static offset ($x = 0$ at $f = 0$)—rendering static residual-drift terms useless whenever both buildings have zero static offset (e.g., elastic + SC-PT)—yet while traversing its soft post-activation branch, its conservative ($beta = 0, zeta = 0$) skeleton period stretches to *$approx 2.0165times T_0$* at $mu = 6$ ($alpha = 0.05$, crossing $2 T_0$ strictly below $mu = 6$, Theorem 4; @fig-guide-1 b–c). This elongated half-cycle duration provides a candidate mechanism consistent with the large opposite-sign separation observed in forced strong motion, reaching $1.371times$ SRSS on the selected 2011 Christchurch record and $1.281times$ achieved-peak SRSS under grid-screened $delta = 0$ pulses (including $1.392times$ spectral-ordinate SRSS under ASCE/SEI 7-22; Figure 2 of the research paper). (Paired across the 21 earthquakes at $1.0" s", R = (1, 6)$, SC-PT exceeds EPP in 11/21 events vs. 4/21 for EPP; EPP slightly exceeds SC-PT in pooled counts at $1.0" s", R=(1,8)$ and $0.4" s", R=(1,6)$.)

#figure(
  image("figures/fig1_equal_period_asymmetry.svg", width: 99%),
  caption: [*Equal-period breakdown ($delta = 0$, 149 records from 21 earthquakes).* (a) Theorem 2's conditional rebound curve tracks 149-record EPP medians ($mu_(0.7) approx 2.15$, $mu_"SRSS" approx 4.21$). (b) Exceedance rates vs. $R_2$ for SC-PT, Modified Clough RC, and EPP, plus bilinear hardening points at $R_2 = 6$. (c) Exact conservative-skeleton SC-PT period elongation crossing $2.0$ by $mu = 6$.],
) <fig-guide-1>

#figure(
  image("figures/fig3_phase_diagrams_and_rules.svg", width: 99%),
  caption: [*Asymmetric vs. symmetric EPP phase diagrams (149 records from 21 earthquakes, achieved-peak SRSS denominator).* (a) Asymmetric yielding ($R_1 = 1$) eliminates identical-twin cancellation and drives $55.7\%$--$74.5\%$ achieved-peak SRSS exceedance at $R_2 in {6, 8}$ (vs. $0\%$--$0.67\%$ at $R_2 = 2$) across sampled close-period ratios ($delta < 1.20$, $T_2/T_1 < 1.06/0.94 approx 1.128$ for $T_2 >= T_1$; compare Paper 17's flat-spectrum linear safe zone). (b) Symmetric yielding ($R_1 = R_2$) preserves $0\%$ across sampled $T_2/T_1 <= 1.10$ and cuts $2:1$ exceedance (relative to each pair's own SRSS) from $67.8\%$ to $20.8\%$ ($R=6$) and $20.1\%$ ($R=8$). (c) Exceedance audit using model-matched iDDC (bilinear for EPP, degrading for RC, bilinear extrapolation for SC-PT) and estimator-specific RA-SRSS (frozen-branch EPP, $12" s"$ endpoint RC, static zero SC-PT).],
) <fig-guide-2>

= 4. OpenSeesPy 3.8.0 Shear-Chain MDOF Verification

Independent *OpenSeesPy 3.8.0* simulations across 149 records from 21 earthquakes—modeling tapered 4-story and 8-story uniform-mass 1D shear chains (`-ndm 1 -ndf 1`, `Steel01 b = 0.02`, explicit `-doRayleigh 1` verified live at $4.999\%$ initial elastic modal damping in Modes 1--2, `1,341` histories forming `894` paired comparisons)—confirm the SDOF contrast (@fig-guide-3):
- *Equal-height 4-story vs. 4-story ($T_1 = T_2 = 0.80" s"$):* Asymmetric $R = (1, 6)$ breaks achieved-peak SRSS on *80/149 (53.7%, 19/21 events)* and $0.7$-SRSS on *147/149 (98.7%)*, with separate per-configuration maxima of *$1.35times$ SRSS* and *$95\%$ ABS*. Moderate asymmetry $R = (2, 6)$ gives *20/149 (13.4%)* SRSS and *106/149 (71.1%)* $0.7$-SRSS, while close-period symmetric $R = (6, 6)$ (0.80/0.88 s) gives *0/149* SRSS and *1/149* $0.7$-SRSS.
- *Unequal-height 4-story vs. 8-story at Floor 4:* Symmetric $R=(6,6)$ cuts linear SRSS exceedance from *62.4%* down to *8.1%*—whereas *asymmetric $R=(1,6)$* pushes exceedance relative to each pair's own SRSS up to *113/149 (75.8%, 20/21 events)*, *149/149 (100%)* > $0.7$-SRSS, and separate maxima of *$1.40times$ SRSS* and *$99.0\%$ ABS*!

#figure(
  image("figures/fig4_mdof_opensees_validation.svg", width: 99%),
  caption: [*Independent OpenSeesPy 3.8.0 1D shear-chain MDOF validation (149 records from 21 earthquakes, verified 5.0% initial elastic Rayleigh modal damping).* Asymmetric yielding drives $53.7\%$ SRSS / $98.7\%$ $0.7$-SRSS failure in equal-period 4-story pairs and $75.8\%$ SRSS / $100\%$ $0.7$-SRSS failure ($99\%$ ABS) at Floor 4 of 4-story vs. 8-story pairs, while symmetric yielding strongly suppresses exceedance.],
) <fig-guide-3>

= 5. Tested Benchmark Summary & Screening Guidance

#captioned-table(breakable: false)[
  *Table 2.* Observed exceedance rates across representative tested configurations (149 records from 21 earthquakes; equal-damping detuning $delta = frac(|T_1 - T_2|, zeta (T_1 + T_2))$) and resulting engineering screening guidance.
][
  #table(
    columns: (28%, 27%, 22%, 23%),
    align: (left, left, left, left),
    inset: (x: 3.1pt, y: 2.0pt),
    table.header(
      [*Tested Configuration Regime*],
      [*Observed Exceedance (149 rec.)*],
      [*Rule Status*],
      [*Screening Guidance*],
    ),
    [*Close periods ($max(T_1, T_2) \/ min(T_1, T_2) in {1.00, 1.05, 1.10}$, $zeta=5\%$, $delta < 1.20$), symmetric EPP $R_1 = R_2$*],
    [EPP SDOF: *0%* > SRSS; 4-st/4-st MDOF (0.80/0.88 s, $R=(6,6)$): *0%* > SRSS, *0.7%* > $0.7$-SRSS. (At 1.0/1.2 s, $zeta=10\%, delta=0.91$: *0.7%–1.3%* > SRSS.)],
    [0/149 exceedance in sampled close-period symmetric cases; identical operators, damping, internal states, and excitation guarantee cancellation.],
    [SRSS $sqrt(D_1^2 + D_2^2)$ performed reliably on sampled matched symmetric pairs (relative to each pair's own SRSS; verify detuned or unequal-strength pairs by RHA).],
    [*Equal/close periods ($delta < 1.20$), asymmetric $R = (2, 6)$ to $(1, 6)$*],
    [SDOF $R=(2,6)$: *12.8%* EPP / *22.1%* SC > SRSS (*73%–88%* > $0.7$). SDOF $R=(1,6)$: *27.5%* ($alpha=0.25$) to *72.5%* ($0.4" s"$ Clough) > SRSS; 4-st MDOF: *13.4%* ($2,6$) / *53.7%* ($1,6$).],
    [$0.7$-SRSS and iDDC fail broadly; full SRSS fails frequently at strong asymmetry; RA-SRSS fails for SC-PT.],
    [Avoid $0.7$-SRSS and iDDC; perform paired nonlinear RHA or bound conservatively with $D_1 + D_2$.],
    [*Separated 2:1 periods ($delta >= 1.24$), symmetric ductile $R = (6, 6)$*],
    [1.2/0.6 s SDOF: *1.3%* Clough, *18.1%* SC, *24.2%* EPP > SRSS (*44%–82%* > $0.7$). 4-st/8-st MDOF: *8.1%* > SRSS (*56.4%* > $0.7$).],
    [Strongly reduced vs. linear (*62%–72%* > SRSS), yet $0.7$-SRSS still fails widely.],
    [Avoid $0.7$-SRSS; verify full SRSS via paired nonlinear RHA if contact is unacceptable.],
    [*Separated 2:1 periods ($delta >= 1.24$), asymmetric $R = (1, 6)$*],
    [SDOF EPP: *60.4%* (1.0/0.5 s), *61.7%* (1.2/0.6 s), *78.5%* (1.5/3.0 s) > SRSS (*98.7%–100%* > $0.7$). 4-st/8-st MDOF: *75.8%* > SRSS, *100%* > $0.7$, max *99% ABS*.],
    [High failure rates for both SRSS and iDDC; exceeds linear rate on 1.5/3.0 s SDOF and 4-st/8-st MDOF.],
    [Use paired nonlinear MDOF RHA or adopt the kinematic ceiling $G <= D_1 + D_2$.],
  )
]

= 6. Reproducibility, Scope & Verification Summary

All 43 core analytical declarations in the companion paper are machine-checked with zero `sorry` in Lean 4 (`NonlinearPounding/`, passing strict allow-list `{propext, Classical.choice, Quot.sound}` verification with zero build warnings; see Table 5 of the research paper for formalization boundaries). Separately, our numerical simulations flag 0/2,384 Study 1 ($16 times 149$) and 0/1,043 Study 2 ($7 times 149$) record--configuration pair violations of the running play ($10^(-11)$ tol.) and Duhamel-$L^1$ ($10^(-6)$ tol.; max Duhamel-branch ratio $0.391$) bounds, with 0/149 SRSS flips under $4times$ substep refinement (32 vs. 8 substeps/sample). Independent OpenSeesPy 3.8.0 cross-checks confirm 12-record SDOF parity (`Steel01` gap `<= 1.01e-8%`, `SelfCentering` `0.06%` mean / `0.21%` max gap, `1.15%` max displacement) plus `1,341` 1D shear-chain MDOF histories forming `894` pairs (free decay verified on the $0.80" s"$ 4-story and $1.20" s"$ 8-story exemplars). Scope note: results represent uncoupled pre-impact two-sided demands under uniform excitation and record-normalized $R_i$ on planar SDOF / 1D shear-chain models (omitting 3D torsion, SSI, and impact elements; Modified Clough SDOF has no external material oracle). All code, JSON outputs, and Lean proofs are openly archived at `https://github.com/unbalancedparentheses/research-structural-engineering/tree/v8.0.0/papers/tier-a/19-nonlinear-seismic-pounding`.
