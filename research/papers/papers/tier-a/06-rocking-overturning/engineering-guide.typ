#import "../../_template/article.typ": *

#show: article.with(
  title: [Engineering Guide: Minimum Earthquake Energy to Overturn Unanchored Piers, Parapets, and Equipment],
  short-title: "Engineering Guide: Minimum Arias Intensity for Rocking Overturning",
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
  Unanchored industrial equipment, data-center racks, masonry parapets, historic stone columns, and tall bridge piers often rock rather than yield during earthquakes. Conventional seismic guidelines screen these objects against overturning by checking whether peak ground acceleration exceeds the static uplift threshold or by testing a single strong ground-motion pulse. This research proves that single-pulse screening can dangerously overpredict overturning resistance for slender structures. Every time a rocking block impacts its base and rebounds, energy is lost only according to its impact rebound factor. When that rebound factor stays at or below one half, repeated rocking cycles offer no energy shortcut and a single push governs. Once the rebound factor exceeds one half—as it does for nearly all slender stone, masonry, and concrete structures—synchronized multi-impact shaking can pump the block to overturning using far less total earthquake energy than a single pulse, and even at peak accelerations well below static uplift once rocking begins. For practicing engineers, the practical takeaway is twofold: multi-impact resonance can cut overturning energy severalfold for tall piers and columns, while installing compliant elastomeric base pads or dampers driving rebound below one half eliminates multi-cycle amplification completely.
]

= 2. Affected Code Provisions & Practice Impact

#captioned-table(breakable: false)[
  *Table 1.* Current rocking overturning screening assumptions versus exact theorems proved in the companion paper.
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
    [ASCE/SEI 7-22 Ch. 13 & FEMA E-74: unanchored components stay safe if peak acceleration stays below static uplift ($a_g < g tan alpha$) or single-pulse thresholds.],
    [Once rocking initiates, optimal multi-impact pumping requires peak acceleration strictly *below* static uplift ($u_"peak"\(r\) < 1$) whenever restitution $r > sqrt(3) - 1 approx 0.732$ (Theorem 4).],
    [On a tall bridge pier ($alpha = 0.245" rad", r = 0.912$), resonant pumping grows swings at just *$0.071 g$*—$29%$ of static uplift ($0.245 g$).],
    [Do not assume brief uplift followed by lower-amplitude shaking is benign; anchor slender racks and parapets or add base damping.],
    [EN 1998-3 / Housner single-pulse kinematic check (rectangular or half-sine pulse overturning).],
    [Zero-impact optimal overturning requires $cal(E)_0 = 2$ (Theorem 1), while multi-impact chains beat $2$ for *every* $r > r_c = 1\/2$ (Theorem 3), scaling as $C_"lim"\(1 - r\)$ as $r arrow.t 1$ (Theorem 5).],
    [Multi-impact pumping cuts overturning Arias intensity by *$>= 3.91 times$* on a $12" m"$ pier surrogate and *$>= 7.24 times$* on an illustrative Parthenon monolithic surrogate vs. $I_(A,0)$.],
    [Never rely on 0-impact pulse criteria alone for slender masonry or stone blocks ($r > 0.80$); evaluate multi-impact Arias brackets.],
    [Impact energy loss treated as a smooth gradual reduction with no sharp design threshold.],
    [Theorem 3 proves an *exact global phase transition* at restitution $r_c = 1\/2$: for all $r <= 1\/2$, $cal(E)^*\(r\) equiv 2$ over *all* excitations (including countable impacts).],
    [Reducing effective impact restitution from $r = 0.91$ to $r <= 0.50$ raises the certified overturning energy floor by up to *$3.9$--$7.2 times$* back to the single-push ceiling.],
    [Target $r <= 0.50$ via elastomeric bearing pads, lead/viscous base dampers, or energy-absorbing rock-seat interfaces to kill multi-impact resonance.],
    [Slenderness scaling assumed quadratic in $alpha$ ($I_(A,0) prop g alpha^2\/p$) as in single-pulse overturning.],
    [Combining $1 - r = frac(3, 2) sin^2 alpha$ with Theorem 5 ($C_"lim" approx 5.50302$) proves *quartic* slender scaling: $I_A^* tilde.op 12.966 g alpha^4\/p$.],
    [Halving slenderness angle $alpha$ at fixed size $R$ cuts single-pulse energy $4 times$, but slashes true multi-impact overturning energy by *$16 times$*!],
    [Slender unanchored objects lose overturning margin far faster than $alpha^2$; modest base widening yields dramatic ($alpha^4$) gains.],
  )
]

= 3. How the Mechanism Works (Plain English)

A rigid rectangular block of half-width $b$ and half-height $h$ (half-diagonal $R = sqrt(b^2 + h^2)$, slenderness angle $alpha = arctan(b\/h)$, frequency parameter $p = sqrt(3 g\/(4 R))$) begins rocking whenever horizontal ground acceleration exceeds $g tan alpha$ ($approx g alpha$ for slender blocks). Unlike an elastic oscillator whose restoring force *grows* with displacement, a rocking block has *negative* tangent stiffness: the farther it tilts toward $theta = alpha$, the weaker gravity's restoring moment becomes. Each time the block slams back through $theta = 0$ and pivots onto the opposite corner, angular momentum conservation cuts its angular velocity by the restitution factor $r$ (for an ideal rectangular block on a rigid base, $r = 1 - frac(3, 2) sin^2 alpha$).

#figure(
  image("figures/fig1_rocking_phase_and_bounds.svg", width: 96%),
  caption: [*Exact restitution cutoff $r_c = 1\/2$ and weak-loss scaling (Theorems 3, 5, and 6).* (a) Dimensionless minimum overturning Arias energy $cal(E)^*\(r\)$: flat at $2$ for all $r <= 1\/2$, then dropping sharply inside certified brackets ($88.94%$--$97.75%$ tight across the seven tested $r$ values), well below seeded DeJong square waves ($1.34$--$1.56 times$ higher across the five tested $r$ values). Inset: Housner rocking geometry. (b) Weak-loss ratio $cal(E)\/(1 - r)$ converging to $C_"lim" approx 5.50302$, cross-checked against nonlinear Housner shooting ($N = 18$--$372$ impacts).],
)

To overturn the block in *zero* impacts (one monotonic push from rest), Theorem 1 proves that the exact minimum dimensionless Arias energy is $cal(E)_0 = 2$ (attained by an exponentially decaying pulse $u_0\(tau\) = 2 e^(-tau)$, whereas Housner's rectangular pulse needs $+22.8%$ more energy and a half-sine pulse needs $+26.5%$ more). Can rocking back and forth beat $cal(E)_0 = 2$? The answer hinges on a simple energy competition at each base impact: rocking builds momentum across successive swings, while each impact throws away a fraction $(1 - r^2)$ of kinetic energy.

Theorem 3 proves that this competition splits cleanly at the exact *universal restitution threshold $r_c = 1\/2$* (Figure 1a). Whenever $r <= 1\/2$, impact losses eat more kinetic energy than swing-to-swing pumping can ever save: *no* ground motion—no matter how long, how clever, or how many impacts it uses—can beat $cal(E)^* = 2$. The instant $r > 1\/2$, however, a single reverse-impact swing already beats $2$, and as $r$ approaches $1$ (the slender regime of real piers, parapets, and columns), synchronized multi-impact pumping drops the overturning energy linearly in $(1 - r)$ to the exact weak-loss limit $cal(E)^*\(r\) tilde.op C_"lim"\(1 - r\)$ with $C_"lim" approx 5.50302$ (Theorem 5, Figure 1b). Because ideal rectangular blocks lose $(1 - r) = frac(3, 2) sin^2 alpha approx frac(3, 2) alpha^2$ per impact, physical overturning Arias intensity $I_A^* = frac(pi g alpha^2, 2 p) cal(E)^*$ plunges as *$alpha^4$* ($I_A^* tilde.op 12.966 g alpha^4\/p$) rather than the classical single-pulse $alpha^2$ law!

#figure(
  image("figures/fig3_real_structures_arias.svg", width: 68%),
  caption: [*Certified overturning Arias intensity brackets across six illustrative rigid rectangular surrogates (Table 2 of paper).* Comparing the 0-impact floor $I_(A,0)$ (navy), Lean-certified lower bound $I_(A,"lin")$ (amber), and outward-rounded feasible multi-impact upper bound $I_(A,"feas")$ (teal). Multi-impact pumping cuts overturning energy by $>= 3.91 times$ on the $12" m"$ bridge pier and $>= 7.24 times$ on the illustrative Parthenon monolithic surrogate (ideal restitution). Daggers ($dagger$) flag stockier blocks outside the small-angle linear regime.],
)

= 4. Worked Real-Unit Structural Example

Consider a *tall unreinforced concrete bridge pier* ($2 b = 3.00" m"$ [$9.84" ft"$] wide, $2 h = 12.00" m"$ [$39.4" ft"$] tall; half-dimensions $b = 1.50" m", h = 6.00" m"$, aspect ratio $h\/b = 4.0$) and contrast it with a geometrically identical but $10 times$ smaller *unreinforced masonry parapet* ($2 b = 0.30" m"$ [$11.8" in"$] thick, $2 h = 1.20" m"$ [$3.94" ft"$] tall; $b = 0.15" m", h = 0.60" m"$).

*Step 1 — Housner geometry and ideal restitution (Tall Bridge Pier).* Half-diagonal $R = sqrt(1.50^2 + 6.00^2) = 6.185" m"$ ($20.3" ft"$), slenderness angle $alpha = arctan(1.50\/6.00) = 0.2450" rad"$ ($14.04 degree$, static uplift PGA $= g tan alpha = 0.250 g$, linearized $0.245 g$), frequency parameter $p = sqrt(3 times 9.81\/(4 times 6.185)) = 1.0907" s"^(-1)$, and ideal rectangular restitution
$ r = 1 - (3 b^2) / (2(b^2 + h^2)) = 1 - 3 / 34 = 31 / 34 approx 0.9118. $
The Arias conversion scale is $frac(pi g alpha^2, 2 p) = 0.8479" m/s"$ ($33.4" in/s"$).

*Step 2 — Single-pulse (code) estimate vs. certified multi-impact theorems.*
- *Zero-impact overturning floor (Theorem 1):* $I_(A,0) = 2 times 0.8479 = 1.6958" m/s"$ ($66.8" in/s"$). A Housner rectangular pulse demands $+22.8%$ more ($2.082" m/s"$), and a physical half-sine pulse demands $+26.5%$ more ($2.144" m/s"$).
- *Multi-impact overturning bracket (Theorems 5--6 & Paper Table 2):* Because $r = 0.9118 gt.double r_c = 0.50$, the Lean-certified linear lower bound is $I_(A,"lin") = 0.3110" m/s"$ ($12.2" in/s"$), and an explicit 57-impact feasible waveform overturns the pier at *$I_(A,"feas") = 0.4336" m/s"$* ($17.1" in/s"$)—a certified *$>= 3.91 times$ reduction* below $I_(A,0)$! Even a short 5-impact sequence already cuts required Arias intensity more than in half ($0.8001" m/s"$, $2.12 times$ below $I_(A,0)$), and 10 impacts reaches $0.6032" m/s"$ ($2.81 times$ below). Theorem 5's closed-form weak-loss estimate gives $I_A^* approx C_"lim"\(1 - r\) frac(pi g alpha^2, 2 p) = 0.4117" m/s"$ (quartic formula $12.966 g alpha^4\/p = 0.4200" m/s"$), landing squarely inside $[0.3110, 0.4336]" m/s"$.
- *Sub-uplift pumping PGA (Theorem 4):* Because $r = 0.9118 > sqrt(3) - 1 approx 0.7321$, once rocking starts, optimal pumping requires peak acceleration $u_"peak"\(r\) = frac(3(1 - r), 1 - r + r^2) = 0.288$, or just *$0.288 times 0.245 g = 0.071 g$*—less than one-third of static uplift!
- *Base-damper retrofit leveraging $r_c = 1\/2$ (Theorem 3):* Installing compliant base pads or rocking dampers that drop effective restitution to $r <= 0.50$ restores the exact overturning floor all the way back to $I_A^* = I_(A,0) = 1.6958" m/s"$—a *$3.91 times$* guaranteed energy boost!

#captioned-table(breakable: false)[
  *Table 2.* Certified slender-model overturning Arias intensity $I_A$ ($"m/s"$) for illustrative rigid rectangular surrogates with ideal restitution (80-digit `mpmath.iv` bounds, Paper Table 2; $dagger.double$monolithic surrogate—not multi-drum).
][
  #table(
    columns: (27%, 10%, 10%, 13.5%, 13.5%, 14%, 12%),
    align: (left, right, right, right, right, right, right),
    inset: (x: 3.4pt, y: 2.6pt),
    table.header(
      [*Surrogate ($b times h$, m)*],
      [*$alpha$ [rad]*],
      [*$r$*],
      [*0-Imp. $I_(A,0)$*],
      [*LB $I_(A,"lin")$*],
      [*Feas. $I_(A,"feas")$ ($N_w$)*],
      [*$I_(A,0)\/I_(A,"feas")$*],
    ),
    [Tall bridge pier ($1.50 times 6.00$)], [$0.245$], [$0.9118$], [$1.6958$], [$0.3110$], [*$0.4336$* ($57$)], [*$>= 3.91 times$*],
    [Masonry parapet ($0.15 times 0.60$)], [$0.245$], [$0.9118$], [$0.5363$], [$0.0983$], [*$0.1372$* ($57$)], [*$>= 3.90 times$*],
    [Parthenon surrogate$dagger.double$ ($0.95 times 5.20$)], [$0.181$], [$0.9516$], [$0.8530$], [$0.0845$], [*$0.1178$* ($124$)], [*$>= 7.24 times$*],
  )
]

*Size-effect takeaway:* Because the parapet is $10 times$ smaller than the geometrically identical pier, $p = 3.449" s"^(-1)$ is $sqrt(10) = 3.16 times$ larger, cutting every overturning $I_A$ by $3.16 times$ ($I_(A,"feas") = 0.1372" m/s"$ [$5.4" in/s"$], reachable in moderate regional earthquakes). For the illustrative Parthenon monolithic rectangular surrogate with ideal restitution ($alpha = 0.181" rad", r = 0.9516$; multi-drum stone columns need not obey ideal restitution), multi-impact pumping cuts $I_A$ by at least *$7.24 times$* ($0.8530 arrow.r 0.1178" m/s"$).

= 5. Actionable Engineering Checklist & Model Limitations

== What Engineers Can Act On Today
- *Use the quartic formula for rapid slender-block screening:* For slender blocks ($alpha lt.tilde 0.25" rad"$, $h\/b >= 4$), estimate the worst-case multi-impact overturning Arias floor via $I_A^* approx 12.97 g alpha^4\/p$ (and verify against the strict Lean lower bound $I_(A,"lin")$ from Theorem 6).
- *Design rocking-seat damping to target $r <= 0.50$:* Whenever base pads, unbonded post-tensioning with energy dissipators, or supplemental impact dampers can lower effective rebound below $r_c = 1\/2$, multi-impact resonance is mathematically eliminated and single-pulse capacity $I_(A,0)$ governs.
- *Beware sub-uplift pumping on high-restitution blocks ($r > 0.732$):* For unanchored concrete, stone, or stiff steel cabinets with $r > 0.732$, do not assume safety merely because sustained shaking PGA falls below $g tan alpha$ after an initial spike triggers uplift.
- *Prioritize small slender elements first:* At equal aspect ratio $h\/b$, smaller components (parapets, switchgear, server racks) overturn at $sqrt(R_"large"\/R_"small")$ lower Arias intensity than large piers—positive mechanical anchorage remains the primary defense under ASCE 7 Ch. 13 and FEMA E-74.

== Model Simplifications & Boundaries of Validity
- *Linearized small-angle Housner equations:* All global theorems (Theorems 1--6) govern the linearized pure-rocking model ($alpha lt.double 1$). Direct numerical shooting on the exact nonlinear Housner ODE shows $+0.90%$ discrepancy at $alpha = 0.10" rad"$ ($+0.22%$ under $tan^2 alpha$ normalization), widening to $+10.59%$ at $alpha = 0.35" rad"$; stocky geometries such as dry nuclear casks ($alpha = 0.540" rad"$) lie outside the small-angle linear regime and are explicitly flagged as extrapolations.
- *Independent $r$ vs. ideal rectangular $r\(alpha\)$:* Under ideal rectangular restitution $r = 1 - frac(3, 2) sin^2 alpha$, $r = 1\/2$ occurs at $alpha approx 0.616" rad"$ (stocky block); thus Theorem 3 ($r_c = 1\/2$) applies directly to blocks with added base damping or independently reduced restitution, whereas Theorem 5 governs undamped slender blocks.
- *Pure 2D rocking without sliding, bouncing, or vertical shaking:* Models assume infinite base friction (no sliding), zero bounce/uplift separation, rigid flat foundation support (no rocking-edge crushing or soil compliance), unidirectional horizontal shaking, and unconstrained earthquake duration (geometric weak-loss chains scale as $O(log(1\/delta)\/delta)$ impacts with $delta = 1 - r$, using $57$--$124$ impacts at $r > 0.90$, though $5$--$10$ impacts already achieve over half the reduction).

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
    [$C_"lim"$], [Exact weak-loss asymptotic constant ($approx 5.503022588721188$, 15-dec. rounded)], [Dimensionless],
    [$cal(E)^*\(r\)$], [Dimensionless minimum overturning $L^2$ input energy ($frac(2 p, pi g alpha^2) I_A^*$)], [Dimensionless],
    [$I_A, I_(A,0), I_A^*$], [Physical Arias intensity, 0-impact floor, and global minimum overturning Arias intensity], [$"m/s"$ ($"in/s"$)],
    [$I_(A,"lin"), I_(A,"feas")$], [Lean-certified linear lower bound and outward-rounded feasible upper bound], [$"m/s"$ ($"in/s"$)],
    [$N_w$], [Number of base impacts in the certified feasible overturning witness], [Dimensionless],
    [$R$], [Block half-diagonal from pivot corner to center of mass ($sqrt(b^2 + h^2)$)], [$"m"$ ($"ft"$)],
    [$a_g\(t\)$], [Horizontal ground acceleration time history], [$"m/s"^2$ ($g$)],
    [$b, h$], [Block half-width and half-height (total dimensions $2 b times 2 h$)], [$"m"$ ($"ft"$)],
    [$g$], [Gravitational acceleration ($9.81" m/s"^2$, $32.2" ft/s"^2$)], [$"m/s"^2$ ($"ft/s"^2$)],
    [$p$], [Housner rocking frequency parameter ($sqrt(3 g\/(4 R))$)], [$"s"^(-1)$],
    [$r, r_c$], [Impact angular-velocity restitution coefficient and exact cutoff ($r_c = 1\/2$)], [Dimensionless],
    [$u\(tau\), u_"peak"\(r\)$], [Normalized ground acceleration ($-a_g\/(g alpha)$) and optimal local pumping peak], [Dimensionless],
    [$alpha$], [Block slenderness angle ($arctan(b\/h)$); static uplift threshold is $g tan alpha$], [$"rad"$ (or $"deg"$)],
    [$theta\(t\), phi\(tau\)$], [Rocking tilt angle and normalized rotation ($theta\/alpha$; overturns at $|phi| = 1$)], [$"rad"$, dimless],
    [$tau$], [Dimensionless rocking time ($p t$)], [Dimensionless],
  )
]

#remark-block("Companion Reference.")[
  For full analytical proofs (Theorems 1--6, Proposition 1), 35 mapped Lean 4 theorems (`RockingOverturning/`: 33 in `check-axioms.sh`, 115 public + 1 private decls, 0 `sorry`), 60/80-digit `mpmath.iv` outward-rounded witness certificates (`code/certify_outward_bounds.py`, `code/certified_witnesses.json`), and nonlinear Housner shooting checks (`code/verify_nonlinear_multi.py`), consult `paper.pdf` in this directory.
]
