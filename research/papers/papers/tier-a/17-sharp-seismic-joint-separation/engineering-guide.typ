#import "../../_template/article.typ": *

#show: article.with(
  title: [Engineering Guide: When Building-Code Seismic Separation Rules Fail—and How Much Gap Adjacent Structures Really Need],
  short-title: "Engineering Guide: Seismic Joint Separation",
  authors: [Federico Carrone#super[1,2,\*], Bautista Chesta#super[1,2], and Diego Kingston#super[1,2]],
  affiliations: (
    [#super[1]Facultad de Ingeniería, Universidad de Buenos Aires, Av. Paseo Colón 850, C1063ACV Buenos Aires, Argentina],
    [#super[2]Stabileo, Buenos Aires, Argentina · #super[\*]Corresponding author: `mail@fcarrone.com`],
  ),
  venue: [Engineering Practice Companion — Plain-Language Guide to the Research Paper],
)

#set text(size: 8.85pt)
#set par(leading: 0.48em, spacing: 0.50em)
#set list(indent: 0.72em, spacing: 0.26em)
#show heading.where(level: 1): it => block(above: 0.62em, below: 0.22em, sticky: true)[
  #set text(size: 10.4pt, weight: "bold", fill: navy)
  #it
]
#show heading.where(level: 2): it => block(above: 0.44em, below: 0.16em, sticky: true)[
  #set text(size: 9.2pt, weight: "bold", fill: accent)
  #it
]
#show figure.where(kind: image): set block(above: 0.28em, below: 0.30em, breakable: false)

= 1. Practical Applications

#callout("Practical Applications.")[
  When two neighboring buildings sway out of phase during an earthquake, they can collide ("seismic pounding"), damaging columns, shear walls, and facades. Both ASCE/SEI 7-22 (§12.12.2) and Eurocode 8 (EN 1998-1:2004 §4.4.2.7) combine individual design displacements using the square-root-of-sum-of-squares (SRSS) formula $sqrt(D_1^2 + D_2^2)$—and Eurocode 8 permits a further 30% reduction to $0.7 sqrt(D_1^2 + D_2^2)$ whenever neighboring floor slabs align. Because both buildings share the same ground motion, it is natural to ask whether enforcing a full elastic design response spectrum across all periods prevents worst-case out-of-phase collisions. The companion paper shows the answer flips sharply across a damping-controlled detuning threshold. In the equal-ordinate slow-envelope limit, once dimensionless detuning $delta = abs(omega_2 - omega_1) / (2 zeta overline(omega))$ reaches $delta >= 1.24$ (an arithmetic-mean period difference of $12.4\%$ at $5\%$ damping), $M_(infinity)(delta)$ strictly exceeds SRSS—and at $(1.2, 0.6)" s"$ ($zeta = 5\%$), certified periodic steady-state witnesses obeying the four-branch EN 1998-1:2004 §3.2.2.2 Soil C constant-displacement continuation or two-period ASCE 7-22 §11.4.5.2 spectrum over all $T in (0, infinity)$ achieve $97.6\%$--$97.7\%$ of $D_1 + D_2$ ($1.310times$--$1.311times$ SRSS; $1.871times$--$1.872times$ EC8 $0.7$-SRSS). Across 149 real strong-motion records from 21 earthquakes, $61\%$--$73\%$ exceed their own SRSS across all five $2:1$ period pairs ($99\%$--$100\%$ exceed $0.7$-SRSS), whereas close-period pairs show only $3\%$ SRSS exceedances.
]

= 2. Affected Code Provisions & Practice Impact

#captioned-table(breakable: false)[
  *Table 1.* Current seismic-joint separation provisions versus exact common-spectrum mathematical bounds, zero-tolerance interval certificates, and 149-earthquake benchmark findings in the companion paper.
][
  #table(
    columns: (23%, 27%, 26%, 24%),
    align: (left, left, left, left),
    inset: (x: 3.4pt, y: 2.0pt),
    table.header(
      [*Code Provision / Assumption*],
      [*What the Paper Proves*],
      [*Quantitative Gap / Exceedance*],
      [*Engineering Action*],
    ),
    [Eurocode 8 §4.4.2.7 aligned-floor reduction: $G = 0.7 sqrt(D_1^2 + D_2^2)$.],
    [Already exceeded at $delta = 1$ by a single steady midpoint tone ($1.000 > 0.7 sqrt(2) approx 0.990$, Thm. 6); not a kinematic bound.],
    [Periodic $5\%$ EC8 const.-$S_d$ witness hits *$1.872times$* at $(1.2, 0.6)" s"$ ($1.816times$ at $(1.0, 0.5)" s"$); *148--149/149* real EQs exceed across all five $2:1$ pairs.],
    [Do *not* treat $0.7$-SRSS as a linear kinematic pounding bound; any justification lies outside displacement-combination bounding.],
    [ASCE 7-22 §12.12.2 & EC8 §4.4.2.7 unreduced SRSS: $G = sqrt(D_1^2 + D_2^2)$.],
    [Slow-envelope $M_(infinity) < "SRSS"$ below $delta_infinity^"SRSS" in (1.20, 1.24)$ and strictly $> "SRSS"$ for all $delta >= 1.24$ (Thms. 2, 6).],
    [Periodic $5\%$ witnesses at $(1.2, 0.6)" s"$ hit *$1.310times$--$1.311times$ SRSS* (*$97.6\%$--$97.7\%$ of $D_1 + D_2$*); *61%--73%* of 149 real EQs exceed across all five $2:1$ pairs (max $1.380times$).],
    [For separated pairs where linear contact is unacceptable, do not assume the spectrum enforces SRSS; use paired RHA or $D_1 + D_2$.],
    [Jeng--Kasai--Maison DDC / spectral difference correlation rule ($G_"DDC" <= "SRSS"$).],
    [In the narrowband limit, the exact two-oscillator worst case is *$sqrt(2)$ times* DDC: $M_2(delta) = sqrt(2) G_("DDC")(delta)$ (Thm. 2(4)).],
    [At $(1.0, 1.2)" s"$ ($5\%$), *40/149* real EQs exceed DDC vs. *5/149* exceeding SRSS; at $2:1$ pairs, *94--109/149* exceed DDC.],
    [Recognize DDC's stationary random-vibration equal-peak-factor premise; do not treat it as a deterministic upper bound.],
    [Narrowband spectral capping around $(T_1, T_2)$ only (excluding shorter periods).],
    [On $J = [0.9, 1.1]$, an off-band third harmonic clips peaks inside $J$ while canceling in $x_1 - x_2$, beating $M_infinity$ (Thm. 5A); half-line coverage eliminates odd harmonics (Thm. 5B).],
    [Fixed-band witness on $[0.9, 1.1]$ beats $B_3(1/4) >= M_(infinity)(1/4)$ by $+1\%$ via a $2\%$ third harmonic.],
    [Check shorter-period spectral ordinates (e.g. near $T/3$) when constraining motions on narrow windows around $(T_1, T_2)$.],
  )
]

= 3. The Core Mechanism in Plain Language

Why do two neighboring buildings with different natural periods collide across an SRSS gap—even when the *entire* earthquake spectrum stays inside the code envelope?

Think of two pendulums hanging side by side on the same shaking table, with natural periods $T_1$ and $T_2$ and damping ratio $zeta$ (typically $5\%$). Their frequency separation relative to damping bandwidth is captured by one dimensionless number, the *detuning ratio*:
#num-eq("1")[$
  delta = frac(|omega_2 - omega_1|, 2 zeta overline(omega)) approx frac(|T_1 - T_2|, zeta (T_1 + T_2)).
$]

- *When $delta < 1.20$ (very close periods or high damping):* Both buildings sit inside the same resonant bandwidth. Any ground motion that pushes Building 1 hard must simultaneously push Building 2 almost in phase, because the intermediate frequencies between them are also capped by the response spectrum. Our certified dual bound proves that *no* motion obeying a flat common spectrum can ever reach SRSS when $delta <= 1.20$—and across 149 real earthquakes at $(1.0, 1.2)" s"$ with $zeta = 10\%$ ($delta = 0.91$), *zero* records ($0/149$) exceeded SRSS.
- *The intermediate-spectrum shift ($delta_2^"SRSS" = 1$ vs. $delta_infinity^"SRSS" in (1.20, 1.24)$):* If you only cap the two buildings themselves, a steady midpoint sine wave hits SRSS at $delta = 1$—but that midpoint wave violates the design spectrum right between the two buildings by $sqrt(2) approx 1.414times$. Enforcing the full design spectrum pushes the exact SRSS crossing rightward to $delta_infinity^"SRSS" in (1.20, 1.24)$ and locks the optimum exponentially close ($Theta(delta^2 e^(-pi/(2 delta)))$) to the single midpoint tone at small $delta$.
- *When $delta >= 1.24$ (moderately to well-separated periods, e.g. a 6-story building next to a 12-story building):* The two buildings sit in distinct frequency windows. A broadband or multi-harmonic excitation can excite both resonant windows with opposite terminal phases without violating the response spectrum anywhere between them. At $(1.2, 0.6)" s"$ ($delta = 6.67$ at $5\%$ damping), a certified periodic steady-state 12-harmonic witness ($T_"per" = 4.8" s"$) strictly inside the four-branch EN 1998-1:2004 §3.2.2.2 Soil C constant-displacement continuation (or two-period ASCE 7-22 §11.4.5.2 spectrum) across all $T in (0, infinity)$ achieves *$97.6\%$--$97.7\%$ of $D_1 + D_2$* ($97.2\%$ at $(1.0, 0.5)" s"$).

#figure(
  image("figures/fig1_slow_envelope_hierarchy.svg", width: 96%),
  caption: [*Left:* Exact slow-envelope separation curves versus detuning $delta$, showing why the full-spectrum constraint shifts the SRSS crossing from $delta = 1$ to $delta_infinity^"SRSS" in (1.20, 1.24)$, while Eurocode 8's $0.7$-SRSS threshold is already breached at $delta = 1$. *Right:* Exponentially small gap between the full-spectrum optimum and the single midpoint tone as $delta arrow.b 0^+$.],
)

#figure(
  image("figures/fig2_unequal_and_witnesses.svg", width: 96%),
  caption: [*Left:* Exact unequal-ordinate two-oscillator curves $(M_2(delta; d_+, d_-)) / "SRSS"$ across displacement ratios $rho = d_- / d_+$, showing the exact AM--GM SRSS crossing $delta_2^"SRSS" = (1 + rho^2)/(2 rho)$. *Right:* Certified periodic steady-state $T in (0, infinity)$ 12-harmonic witness ($T_"per" = 4.8" s"$) riding strictly below the four-branch EN 1998-1:2004 §3.2.2.2 Soil C constant-displacement continuation ($zeta = 5\%$) while achieving $1.311times$ SRSS ($1.872times$ EC8 $0.7$-SRSS, $97.7\%$ of $D_1 + D_2$) at $(1.2" s", 0.6" s")$.],
)

= 4. Real-Earthquake Reality Check (149 Records, 21 Earthquakes)

Are these theoretical bounds merely mathematical worst cases, or do real historical earthquakes routinely breach SRSS? We integrated 149 real horizontal accelerograms from 21 major earthquakes (including 1999 Izmit and Chi-Chi, 2009 L'Aquila, 2011 Christchurch, 2016 Norcia and Kaikoura, and 2023 Kahramanmaras) using exact continuous-time piecewise-linear integration with interior peak tracking and full free-vibration ringdown:

#figure(
  image("figures/fig4_earthquake_benchmark.svg", width: 98%),
  caption: [*Left:* Full 45-pair period grid at $5\%$ damping: upper triangle gives the percentage of 149 real records exceeding their own SRSS; lower triangle gives the peak recorded $G_k / "SRSS"_k$. *Right:* Medians and maxima across close, moderate, and $2:1$ period pairs (both two-sided and preassigned one-sided facade gap), Eurocode 8 7-record suites, and our certified $1.311times$ EC8 full-line witness.],
)

- *Close periods ($delta = 1.82$, e.g. $1.0" s"$ vs. $1.2" s"$ at $5\%$):* Only *$5/149$ ($3.4\%$)* of records exceed SRSS (and *$0/149$* at $10\%$ damping where $delta = 0.91 < 1.20$), confirming that SRSS works well in the tightly coupled regime. Yet *$117/149$ ($78.5\%$)* already exceed Eurocode 8's $0.7$-SRSS gap!
- *Moderate separation ($delta = 2.22$--$2.86$, e.g. $0.8" s"$ vs. $1.0" s"$ or $1.5" s"$ vs. $2.0" s"$):* *$25\%$--$30\%$* of real earthquakes exceed SRSS (up to $1.224times$), and *$91\%$--$93\%$* exceed $0.7$-SRSS.
- *Separated $2:1$ buildings ($delta = 6.67$, all five $2:1$ pairs on the grid):* *$91$--$108$ of $149$ records ($61.1\%$--$72.5\%$)* exceed their own unreduced SRSS (reaching *$1.380times$ SRSS* at $(1.5, 3.0)" s"$ and *$1.354times$ SRSS* = *$99.4\%$ of $D_1 + D_2$* at $(1.0, 2.0)" s"$), and *$148$--$149$ of $149$ ($99.3\%$--$100\%$)* exceed $0.7$-SRSS. Under pooled signed one-sided gaps ($G_k^+$ / $G_k^-$), *$52$--$74/149$ ($35\%$--$50\%$)* exceed SRSS and *$143$--$146/149$* exceed $0.7$-SRSS.
- *Sampled-grid scaled records & code-inspired suites:* Scaling single historical records below the target spectrum on a 105-period grid $cal(G) subset [0.05, 4.0]" s"$ (plus PGA) still yields SRSS exceedances (`chichi1999_A_C080_HNN` hits $1.011times$ SRSS at $(0.5, 1.0)" s"$ under both targets; `pazarcik2023_TK_3138_HNE` hits $1.050times$ SRSS at $(1.0, 2.0)" s"$ under ASCE 7-22). Across 200 code-inspired 7-record EC8-floor suites at $(0.6, 1.2)" s"$ (achieved mean ordinates $1.18, 1.13$), the across-suite mean gap is *$1.264times$ target SRSS* ($97.5\%$ of suites $> "SRSS"$; $100\%$ $> 0.7 "SRSS"$), and 11-pair RotD100-floor suites average *$1.110times$ target SRSS* on the stronger component ($85\%$ $> "SRSS"$).

= 5. Practical Design Decision Table & Workflow

Structural engineers designing seismic joints between adjacent buildings (or independent wings of hospitals, schools, and podium-tower complexes) can apply the paper's exact detuning law in four quick steps:

+ *Compute individual design displacements $D_1, D_2$* at the highest potential contact elevation (using applicable code inelastic/amplified displacements $delta_M$ or $d_s$ and effective secant periods $T_1, T_2$ and damping $zeta$).
+ *Compute the detuning parameter* $delta = abs(T_1 - T_2) / (zeta (T_1 + T_2))$ and ordinate ratio $rho = min(D_1, D_2) / max(D_1, D_2)$.
+ *Check the three regimes in Table 2* to decide whether SRSS is mathematically defensible, whether a conservative envelope formula is warranted, or whether full $D_1 + D_2$ separation (or nonlinear response-history verification) is required.
+ *If running response-history verification (EC8 §3.2.3.1.3 / ASCE 7-22 Ch. 16):* Run both adjacent buildings simultaneously under the *same* accelerogram component and time origin, check *both* positive and negative polarities for one-sided joint closure, verify that the ground-motion suite controls spectral ordinates across shorter periods down to $T_"short" / 3$ (preventing narrowband harmonic artifacts), and account for inelastic period elongation.

#captioned-table(breakable: false)[
  *Table 2.* Practical seismic-joint sizing guidance by detuning regime (elastic benchmark basis; apply to applicable code design displacements $D_1, D_2$ and check inelastic period shift where yielding governs).
][
  #table(
    columns: (20%, 22%, 28%, 30%),
    align: (left, center, left, left),
    inset: (x: 3.4pt, y: 2.0pt),
    table.header(
      [*Detuning Regime*], [*Example at $zeta = 5\%$*], [*Theoretical & Empirical Behavior*], [*Recommended Gap Basis*],
    ),
    [Tightly coupled: $delta <= 1.20$], [$abs(T_1 - T_2) / overline(T) <= 12\%$ (e.g. $1.0" s"$ vs. $1.1" s"$)], [Certified $M_(infinity)(delta) < "SRSS"$ (equal ordinates); $< 1\%$--$3\%$ real-EQ SRSS exceedances.], [Unreduced SRSS $sqrt(D_1^2 + D_2^2)$ is conservative for elastic phasing; avoid $0.7$-SRSS if no contact is allowed.],
    [Transition zone: $1.20 < delta <= 3.0$], [$12\%$--$30\%$ period gap (e.g. $1.0" s"$ vs. $1.25" s"$)], [Full-spectrum optimum crosses SRSS in $(1.20, 1.24)$; $17\%$--$30\%$ of real EQs exceed SRSS (up to $1.22times$).], [Use $min(D_1 + D_2, thick M_2(delta; D_1, D_2))$ from Theorem 2 (closed form) or run paired response-history checks.],
    [Well-separated: $delta > 3.0$], [$> 30\%$ period gap (e.g. $0.6" s"$ vs. $1.2" s"$)], [Periodic const.-$S_d$ witnesses hit $97.2\%$--$97.7\%$ of $D_1 + D_2$ ($1.271times$--$1.311times$ SRSS); $61\%$--$73\%$ of real EQs exceed SRSS.], [Use $D_1 + D_2$ as universal deterministic bound, or test the selected ground-motion suite with paired response-history analysis.],
  )
]

= 6. Worked Numerical Comparison: Adjacent 6-Story vs. 12-Story Buildings

To make the code gap concrete, consider two adjacent reinforced-concrete frame buildings on Soil C ($zeta = 5\%$, constant-velocity branch $D prop T$) sharing a property seismic joint at the 6th-floor roof elevation:
- *Building A (12-story):* fundamental period $T_1 = 1.20" s"$, design-level displacement at contact height $D_1 = 120" mm"$.
- *Building B (6-story):* fundamental period $T_2 = 0.60" s"$, design-level displacement at contact height $D_2 = 60" mm"$.

*Step 1 — Detuning check:* $delta = abs(1.20 - 0.60) / (0.05 dot (1.20 + 0.60)) = 6.67 >> 3.0$ (well-separated regime).

*Step 2 — Compare required separation gaps:*
- *Eurocode 8 §4.4.2.7 aligned-floor rule ($0.7$-SRSS):* $0.7 sqrt(120^2 + 60^2) = 93.9" mm"$ — undersized by *82 mm* against the certified spectrum-compatible motion (*148/149* real earthquakes exceed this gap).
- *ASCE 7-22 §12.12.2 / EC8 unreduced SRSS:* $sqrt(120^2 + 60^2) = 134.2" mm"$ — undersized by *42 mm* against the certified spectrum-compatible motion (*103/149* real earthquakes exceed this gap; EC8 7-record suites average *170 mm*).
- *Certified periodic steady-state EC8 const.-$S_d$ / ASCE 7-22 witness (Package 4, $T_"per" = 4.8" s"$):* $1.311 times 134.2 = 175.8" mm"$ (*97.7%* of $D_1 + D_2 = 180.0" mm"$).
- *Recommended pounding-prevention gap:* *180 mm* (universal deterministic bound $D_1 + D_2$), or evaluate explicit paired nonlinear response-history suites (noting suites test the selected motions rather than every admissible spectrum-compatible input).

*Contrast with a closely coupled pair:* If Building B instead has $T_2 = 1.10" s"$ and $D_2 = 110" mm"$ ($delta = 0.87 < 1.20$), our certified full-spectrum dual proves that *no* equal-ordinate spectrum-compatible motion can exceed SRSS ($sqrt(120^2 + 110^2) = 162.8" mm"$), and empirical SRSS exceedances vanish toward zero—showing why a single detuning check $delta$ cleanly separates safe SRSS joints from vulnerable separated joints.

#callout("Caveat & Verification Summary.", fill-color: callout-tint, border-color: slate)[
  All mathematical bounds apply directly to linear SDOF elastic oscillators (and Package 4 certifies periodic steady-state witnesses under the four-branch EN 1998-1:2004 §3.2.2.2 constant-displacement continuation without Annex A and two-period ASCE 7-22 §11.4.5.2); real buildings additionally experience inelastic softening, higher modes, torsion, and soil--structure interaction. Fifty core analytical `theorem` declarations (+ 67 helper `lemma`s) are formally verified with zero `sorry` in Lean 4 (`SeismicJointSeparation/`), all four numerical certificate packages pass independent zero-tolerance interval verification (`python3 -O code/verify_seismic_joint.py --check-release`, `mpmath.iv`), and the 149-record benchmark is reproducible via `code/run_earthquake_study.py`.
]
