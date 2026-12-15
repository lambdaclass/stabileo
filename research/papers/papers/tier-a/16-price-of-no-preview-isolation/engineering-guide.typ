#import "../../_template/article.typ": *

#show: article.with(
  title: [Engineering Guide: Why Active Base Isolators Cannot Replace Moat Clearance Without Seismic Preview],
  short-title: "Engineering Guide: No-Preview Seismic Isolation",
  authors: [Federico Carrone#super[1,2,\*], Bautista Chesta#super[1,2], and Diego Kingston#super[1,2]],
  affiliations: (
    [#super[1]Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina],
    [#super[2]Stabileo · #super[\*]Corresponding author: `mail@fcarrone.com`],
  ),
  venue: [Engineering Practice Companion — Plain-Language Guide to the Research Paper],
)

#set text(size: 8.85pt)
#set par(leading: 0.48em, spacing: 0.52em)
#set list(indent: 0.72em, spacing: 0.28em)
#show heading.where(level: 1): it => block(above: 0.66em, below: 0.24em, sticky: true)[
  #set text(size: 10.5pt, weight: "bold", fill: navy)
  #it
]
#show heading.where(level: 2): it => block(above: 0.46em, below: 0.18em, sticky: true)[
  #set text(size: 9.3pt, weight: "bold", fill: accent)
  #it
]
#show figure.where(kind: image): set block(above: 0.30em, below: 0.34em, breakable: false)

= 1. Practical Applications

#callout("Practical Applications.")[
  Base-isolated hospitals, data centers, and bridges rely on a physical seismic moat around the foundation to let the building slide freely without striking the retaining wall during major earthquakes. Engineers often hope that adding smart active or semi-active hydraulic actuators at the isolation level will allow them to shrink this costly moat clearance. This research proves that smart feedback alone cannot replace physical moat width unless the controller receives advance preview of the incoming ground-motion pulse. Without preview, an active system cannot tell whether an ongoing ground push will keep driving the building forward or reverse sharply, forcing it to hedge with far larger peak actuator forces or wider clearances than retrospective simulations suggest. Worse, even a brief sensing, processing, or valve latency creates a hard physical blind moat width below which wall pounding becomes mathematically unavoidable regardless of actuator strength, with required braking forces exploding sharply just above that threshold. Conversely, supplying just a quarter to half a second of advance ground-motion preview from upstream sensors or early-warning arrays eliminates observed wall impacts and slashes peak actuator forces dramatically across real historical earthquakes.
]

= 2. Affected Code Provisions & Practice Impact

#captioned-table(breakable: false)[
  *Table 1.* Conventional seismic isolation design assumptions versus exact continuous-time minimax theorems and empirical earthquake findings in the companion paper.
][
  #table(
    columns: (23%, 28%, 25%, 24%),
    align: (left, left, left, left),
    inset: (x: 3.5pt, y: 2.1pt),
    table.header(
      [*Current Code / Practice Assumption*],
      [*What the Paper Proves*],
      [*Quantitative Gap / Risk*],
      [*Engineering Takeaway*],
    ),
    [ASCE 7-22 Ch. 17 & EN 1998-1 moat clearance ($D_M$): active/semi-active dampers can trim moat width without ground-motion lookahead.],
    [Causality creates a strict Regime (A2) stroke gap $[D_"oracle", D_"caus")$ where offline control stays inside $D$ under $U_"max"$ yet every causal policy hits the wall (Theorems 2.4, 3.2--3.3).],
    [Pure-inertia pair ($U_"max" = 0.50" m/s"^2$): oracle needs 234 mm vs. *413 mm* causal (*+76.4%* more moat); zero-preview MPC (1/83) & semi-active (5/83) fail on held-out Test records at $D = 300$ mm.],
    [Size moat clearance $D_M$ directly for causal demand; never trade physical moat width for zero-preview active actuators.],
    [Active / semi-active actuator sizing: benchmark peak force against offline optimal time-history demand ($J^*$) or two extremal pulses.],
    [Multi-branch nonanticipativity strictly exceeds extreme-pair envelopes (Corollary 2.6, Theorem 3.2(3)), and zero-preview feedback multiplies real-record peak force far above $J^*$.],
    [One interior branch lifts pure-inertia ratio from $< 1.5958851times$ to *$> 1.911879times$* (*$>= +19.80\%$*). On 83 held-out Test records ($D = 300$ mm), zero-preview MPC hits *[8.58, 8.65]#sym.times* cond. (*[14.85, 15.04]#sym.times* paired).],
    [Never size zero-preview actuators from offline optimal force or two-pulse envelopes; expect multi-fold peak-force premiums.],
    [Sensor, controller & valve latency ($tau_d > 0$, digital ZOH step $Delta t$): treat 100--200 ms loop lag as negligible next to $T_"iso" = 2.5$ s.],
    [Any delay $tau_d > 0$ creates a hard blind moat $D_* = D_"blind" (tau_d)$ with unconditional Regime (A3) impact for $D <= D_*$ and $1\/delta$ blowup doubling from $v^2\/8$ to $v^2\/4$ across reversal times (Theorems 4.2--4.3, Remark 4.2).],
    [On Curve C ($T_"iso" = 2.5$ s, 5%, $tau_d = 0.15$ s), $D_* = 11.11$ mm and $v^2\/4 = 0.06631" m"^2"/s"^2$; at $delta = 2$ mm above $D_*$, continuum braking hits *338% $W$* (ratio $liminf >= 2.084times$ pair).],
    [Audit total sensing-to-force latency $tau_d$ and ZOH step $Delta t$; maintain generous physical clearance margin $delta = D - D_*$ above $D_*$.],
    [Seismic early-warning (EEW) & upstream arrays: dismiss 0.25--0.50 s lookahead as too brief to alter isolation forces.],
    [Minimax effort drops steeply with short preview $tau_p$ (Thms. 2.5, 3.2--3.3); Section 5 compares preview MPC configurations (horizon, continuation model & Dev tuning vary jointly with $tau_p$) on 83 held-out Test records (11 earthquakes).],
    [At $D = 300$ mm, 0.25--0.50 s preview yields *0/83* held-out Test impacts and cuts event-paired ratios *3.41#sym.times;--3.70#sym.times* at 0.50 s (*6.73#sym.times;--7.38#sym.times* at 2.0 s), slashing median active force *5.2#sym.times* (1.91 to 0.37 $"m/s"^2$).],
    [Where site geometry allows upstream borehole or seismic-array telemetry, 0.25--0.50 s preview outperforms brute-force actuator upsizing.],
  )
]

= 3. How the Mechanism Works (Plain English)

Consider a linear single-DOF base-isolated building of natural period $T_"iso" = 2 pi \/ omega_0$ and damping ratio $zeta$, governed in relative displacement $x(t)$ across a hard symmetric seismic moat $|x(t)| <= D$ by
$ dot.double(x)(t) + 2 zeta omega_0 dot(x)(t) + omega_0^2 x(t) = u(t) - w(t), wide x(0) = dot(x)(0) = 0, wide |x(t)| <= D, $
where $w(t) = a_g (t) = -f(t)$ is ground acceleration ($"m/s"^2$) and $u(t)$ is actuator force per unit isolated mass ($"m/s"^2$, peak demand $norm(u)_infinity = "ess" sup_t |u(t)|$). At time $t$, a controller with *information horizon* $tau_p$ sees ground motion only up to $alpha(t, tau_p) := min(T, max(0, t + tau_p))$ ($tau_p > 0$: preview; $tau_p = 0$: zero-preview causality; $tau_p = -tau_d < 0$: latency $tau_d > 0$). Any two ground motions sharing a prefix up to $alpha(t, tau_p)$ *must* receive identical control on $[0, t]$.

*Why an oracle beats zero-preview hedging—and why three pulses beat two (Figure 1).* A clairvoyant oracle pre-positions the building across $[-D, +D]$ *before* a pulse arrives to achieve minimum peak force $J^*(w; D)$. On the paper's equal-energy uncertain-reversal continuum $cal(W)_"usr"$—whose pulses share an identical prefix $[0, t_1]$ before reversing at an unknown time $r in [t_1, t_2]$—a zero-preview controller cannot tell early reversal ($w_(t_1)$) from late reversal ($w_(t_2)$). It must hedge across $[0, t_1]$ (switching at $theta approx 0.2375$ s on pure inertia at $D = 0.25$ m; Figure 1b) and brake hard afterward, paying *$gamma_2^* < 1.5958851times$* ($U_2^*\/J_+^* = 1.337times$). Worse, Corollary 2.6 proves the shared-prefix budget is pinned by the *smallest* oracle cost among indistinguishable branches: adding just one interior pulse $w_(0.8)$ proves in exact rational arithmetic that *$gamma_3^* > 1.911879times$* ($1.911879 > 1.5958851$, supporting *$>= +19.80\%$* above the worst two-pulse pair; Theorem 3.2(3)).

#figure(
  image("figures/fig1_isolation_and_usr_family.svg", width: 69%),
  caption: [*Stroke-limited isolation & zero-preview penalty (Theorem 3.2).* (a) Single-DOF isolated building with moat $plus.minus D$, actuator $u(t)$, ground acceleration $w(t) = a_g (t) = -f(t)$, and cutoff $alpha(t, tau_p)$. (b) Extreme USR pulses $f_(0.4), f_(1.2)$ (shared $[0, 0.4]$ s) and pure-inertia paths at $D = 0.25$ m: oracles ($gamma = 1$) vs. zero-preview ($gamma_2^* < 1.5958851times$; $gamma_3^* > 1.911879times$ with $w_(0.8)$).],
)

*Why any short delay $tau_d > 0$ creates a hard blind moat and doubles the force blowup.* At zero delay ($tau_p = 0$), matched cancellation ($u = w$) holds $x equiv 0$ with finite force $norm(w)_infinity$ (Proposition 4.1), so finite-cap failures are purely cap-induced (Regime (A2)). With *any* sensing or actuation delay $tau_d > 0$ inside the positive-slope window $h'(s) > 0$ ($tau_d < 0.606$ s for $T_"iso" = 2.5$ s, $zeta = 5\%$), branches diverging at $t_1$ stay indistinguishable until $t_d = t_1 + tau_d$. Identical blind control cancels from their difference, leaving unavoidable drift $Delta x(t_d) = 2 D_*$ and velocity split $v = Delta v(t_d) > 0$. Below *$D_* := D_"blind" (tau_d) = (1\/2) Delta x(t_d)$*, wall pounding is *mathematically unavoidable* at any finite force (Regime (A3), $Pi_"feas" = emptyset$). Above $D_*$ ($D = D_* + delta$), braking effort blows up as $1\/delta$: symmetric velocity splitting ($plus.minus v\/2$) on the extreme pair gives *$delta U_2^* -> v^2\/8$* (Theorem 4.2), whereas sliding reversal times on the continuum under short delay ($tau_d <= d_r + d_(h,"min")$) pin the unreversed path at near-zero speed so reversing branches arrive at *full* speed $v$, *doubling* the constant *exactly* to *$delta U^* -> v^2\/4$* (continuum ratio $liminf >= 2.028times$--$2.084times$ pair across Curves A--C; Theorem 4.3). Physical input lag and ZOH sampling ($Delta t$) inherit the same $1\/delta$ lower bound (Remark 4.2).

*How 0.25--2.0 s preview collapses real-earthquake actuator force (Figure 2).* Across *83 held-out Test records from 11 earthquakes* (149-record, 21-earthquake processed FOH catalog; 10 disjoint Dev events), Section 5 tests $T_"iso" = 2.5$ s, $zeta = 5\%$ at $D = 300$ mm across preview MPC configurations (prediction horizon, continuation model, and Dev tuning vary jointly with supplied preview $tau_p$). Zero-preview MPC suffers 1 held-out Test impact (Passive: 1; Semi-Active: 5) with strong ratios *[8.58, 8.65]#sym.times* conditionally ($n = 9$) and descriptively *[14.85, 15.04]#sym.times* on the shared feasible strong cohort ($n = 4$, 2 events). Supplying *0.25--0.50 s* preview yields *0/83* held-out Test impacts ($tau_p >= 0.25$ s) and cuts strong ratios to *[3.25, 3.29]#sym.times* (cond.) / *[3.72, 3.76]#sym.times* (paired) at $0.50$ s, reaching *[1.53, 1.56]#sym.times* ($n = 10$) / *[1.87, 1.90]#sym.times* at $2.0$ s. Event-paired bootstraps across 8 active events (and 7-cluster pooling of both Feb. 2023 Kahramanmaraş mainshocks) confirm *3.41#sym.times;--3.70#sym.times* drops at $0.50$ s and *6.73#sym.times;--7.38#sym.times* at $2.0$ s, while staying quiet ($<= 10^(-6)" m/s"^2$) on 81%--84% of zero-cost records (Passive/Semi-Active: 0%).

#figure(
  image("figures/fig4_earthquake_benchmark.svg", width: 69%),
  caption: [*Real-earthquake preview payoff on 83 held-out Test records from 11 earthquakes ($T_"iso" = 2.5$ s, $zeta = 5\%$; Section 5).* (a) Median effort ratios $norm(u)_infinity \/ J^*$ vs. preview $tau_p$ across $D in {200, 300, 400}$ mm (conditional strong, paired $D = 300$ mm, RK4 Passive/Semi-Active). (b) Per-event median ratios at $D = 300$ mm across 8 active events (3 zero-cost-only) with 8-cluster 95% CIs.],
)

#pagebreak()

= 4. Worked Real-Unit Structural Example

Consider a *base-isolated essential hospital* with seismic weight $W =$ 40,000 kN (8,992 kips), mass $m = W\/g =$ 4,077 t ($g = 9.81" m/s"^2$), isolation period $T_"iso" = 2.5$ s ($omega_0 = 2.513" rad/s"$, stiffness $K_"iso" = m omega_0^2 = 25.76" MN/m"$), and damping $zeta = 5\%$ ($c_"iso" =$ 1,025 $"kN"dot.op"s/m"$). Each $1.00" m/s"^2$ of normalized actuator effort equals *10.19% $W$* or *4,077 kN* (917 kips). We compare a standard *300 mm (11.8 in)* moat against a tightened *250 mm (9.8 in)* moat, with every number Python-verified against `code/verified_w3_data.json` (Theorems 3.2--3.3, 4.2--4.3, Tables 5.1--5.3) and compiled in Table 2.

*Step 1 — Oracle vs. zero-preview causal demand (Theorems 3.2 & 3.3).*
- *Pure-inertia reference ($T_"iso" -> infinity$, PGA $= 1.5" m/s"^2 = 0.153g$):* At $D = 250$ mm, dominant oracle $J_+^* = 0.4865" m/s"^2$ (4.96% $W$, 1,984 kN / 446 kips) jumps +33.7% under zero preview to $U_2^* = 0.6507" m/s"^2$ (6.63% $W$, 2,653 kN / 596 kips; $gamma_2^* < 1.5958851$), and adding one interior pulse $w_(0.8)$ proves *$gamma_3^* > 1.911879$* ($1.911879 > 1.5958851$, *$>= +19.80\%$* over the pair). At $D = 300$ mm, $J_+^* = 0.4450" m/s"^2$ (4.54% $W$, 1,814 kN) rises to $U_2^* = 0.5993" m/s"^2$ (6.11% $W$, 2,444 kN; $gamma_2^* = 1.5629$). Under a fixed cap $U_"max" = 0.50" m/s"^2$ (5.10% $W$, 2,039 kN; Table 3.2), the oracle fits inside *234 mm (9.2 in)* whereas zero-preview control strictly requires *413 mm (16.3 in)*—*+76.4%* (+179 mm) wider moat!
- *Damped hospital isolator ($T_"iso" = 2.5$ s, $zeta = 5\%$, stronger pulse PGA $= 4.5" m/s"^2 = 0.459g$):* At $D = 300$ mm, certified dominant oracle $J_+^* in [1.22564, 1.22570]" m/s"^2$ (*12.5% $W$*, 4,998 kN / 1,124 kips) rises under zero preview to $U_2^* in [1.37547, 1.37574]" m/s"^2$ (*14.0% $W$*, 5,609 kN / 1,261 kips; $gamma_2^* in [1.17062, 1.17091]$). Tightening the moat to $D = 250$ mm raises $J_+^* in [1.39567, 1.39577]" m/s"^2$ (14.2% $W$, 5,691 kN) and pushes zero-preview demand to $U_2^* in [1.59626, 1.59650]" m/s"^2$ (*16.3% $W$*, 6,509 kN / 1,463 kips; $gamma_2^* in [1.19141, 1.19165]$, climbing to $gamma_9^* approx 1.3553$ on 9 branches)—adding *+900 kN (+202 kips, +16.0%)* just on two known pulses, whereas *0.20 s* preview restores $U_2^* = J_+^*$.

*Step 2 — Delay-induced blind moat & $1\/delta$ force blowup at $tau_d = 0.15$ s (Theorems 4.2 & 4.3, Curve C).* With total sensing/valve latency $tau_d = 0.15$ s on the $T_"iso" = 2.5$ s, $zeta = 5\%$ hospital ($tau_d < 0.606$ s and $tau_d <= d_r + d_(h,"min") = 0.30$ s), exact 80-digit primitives give blind moat *$D_* = 11.11$ mm* (0.44 in), velocity split *$v = 0.515" m/s"$*, pair constant *$v^2\/8 = 0.03316" m"^2"/s"^2$*, and doubled continuum constant *$v^2\/4 = 0.06631" m"^2"/s"^2$* (continuum ratio $liminf >= 2.084times$ pair limit). Below $11.11$ mm, wall impact is unavoidable. Above $D_*$, leading braking effort $v^2\/(8 delta)$ (pair) vs. $v^2\/(4 delta)$ (continuum) explodes across margins $delta = 10, 5, 2$ mm (Table 2A): at *$delta = 10$ mm* ($D = 21.11$ mm), continuum thrust hits *67.6% $W$* (27,038 kN / 6,078 kips; archived full Phase I--IV bound at $D\/D_* = 2.0$, $delta = 11.11$ mm, is $10.47" m/s"^2 =$ 107% $W$ including $O(1)$ forcing); at *$delta = 5$ mm* ($16.11$ mm), *135.2% $W$* (54,076 kN); and at *$delta = 2$ mm* ($13.11$ mm), *338.0% $W$* (135,190 kN / 30,392 kips)—more than three times the hospital's entire weight!

*Step 3 — Real-earthquake preview payoff & $T_"iso" = 3.0$ s sensitivity at $D = 300$ mm (Tables 5.1--5.3).* On the 83 held-out Test records ($T_"iso" = 2.5$ s, Table 2B; where MPC prediction horizon, continuation model, and Dev tuning vary jointly with supplied preview $tau_p$), zero-preview MPC requires median active peak force *1.91 $"m/s"^2$* (*19.5% $W$*, 7,800 kN / 1,754 kips)—virtually equal to a passive damper (1.94 $"m/s"^2$, 7,916 kN)—while still suffering 1 held-out Test wall impact (Semi-Active: 5). Adding *0.25 s* preview halves force to *0.96 $"m/s"^2$* (3,915 kN) with *0/83* held-out Test impacts; *0.50 s* preview cuts force *2.59#sym.times* to *0.74 $"m/s"^2$* (7.5% $W$, 3,015 kN; 3.41#sym.times;--3.70#sym.times event-paired ratio drop); and *2.00 s* preview slashes force *5.18#sym.times* to *0.37 $"m/s"^2$* (*3.8% $W$*, 1,505 kN / 338 kips; 6.73#sym.times;--7.38#sym.times event-paired drop). On a softer *$T_"iso" = 3.0$ s* bearing ($zeta = 5\%$, $D = 300$ mm; Table 5.3), *0/83* held-out Test impacts occur across all four preview levels as strong ratios fall from *[7.99, 8.04]* ($tau_p = 0$, median active peak *2.60 $"m/s"^2$* = 26.5% $W$, 10,585 kN) to *[3.10, 3.12]* at $0.50$ s (*0.71 $"m/s"^2$* = 7.2% $W$, 2,879 kN, $-72.8\%$) and *[2.48, 2.51]* at $1.00$ s (*0.56 $"m/s"^2$* = 5.7% $W$, 2,288 kN, $-78.4\%$; non-overlapping 8-cluster 95% CIs `[16.99, 36.21]` vs. `[4.15, 8.23]`).

#captioned-table(breakable: false)[
  *Table 2.* Peak base-actuator force demands for the 40,000 kN ($m =$ 4,077 t) hospital ($T_"iso" = 2.5$ s, $zeta = 5\%$, except sensitivity row at $T_"iso" = 3.0$ s), verified directly in Python against `code/verified_w3_data.json` (Theorems 3.2--3.3, 4.2--4.3, and Tables 5.1--5.3).
][
  #table(
    columns: (27%, 11%, 10%, 23%, 29%),
    align: (left, right, right, right, right),
    inset: (x: 2.5pt, y: 2.6pt),
    table.header(
      [*Regime / Controller*],
      [*Peak [$"m/s"^2$]*],
      [*% $W$*],
      [*Force [kN (kips)]*],
      [*Ratio vs. Oracle / Note*],
    ),
    table.cell(colspan: 5, align: left, fill: tint)[*A. Synthetic $C^2$ Pulses (Theorems 3.2--3.3) & Delay Blowup Curve C ($tau_d = 0.15$ s, $D_* = 11.11$ mm; Theorems 4.2--4.3)*],
    [Pure inertia, 250 mm: $J_+^*$ / $U_2^*(0)$], [0.49 / 0.65], [5.0 / 6.6%], [1,984 / 2,653 (446 / 596)], [$gamma_2^* < 1.5958851$; *$gamma_3^* > 1.911879$*],
    [Damped 2.5 s, 300 mm: $J_+^*$ / $U_2^*(0)$], [1.23 / 1.38], [12.5 / 14.0%], [4,998 / 5,609 (1.12k / 1.26k)], [$gamma_2^* approx 1.171$; 0.2 s $= J_+^*$],
    [Damped 2.5 s, 250 mm: $J_+^*$ / $U_2^*(0)$], [1.40 / 1.60], [14.2 / 16.3%], [5,691 / 6,509 (1.28k / 1.46k)], [$gamma_2^* approx 1.192$; $gamma_9^* approx 1.355$],
    [Delay 0.15 s: $delta = 10$ mm (pair/cont.)], [3.32 / 6.63], [33.8 / 67.6%], [13,519 / 27,038 (3.04k/6.08k)], [Exact *2#sym.times* continuum blowup],
    [Delay 0.15 s: $delta = 5$ mm (pair/cont.)], [6.63 / 13.26], [67.6 / 135%], [27,038 / 54,076 (6.08k/12.2k)], [Exceeds building weight $W$],
    [Delay 0.15 s: $delta = 2$ mm (pair/cont.)], [16.58 / 33.16], [169 / 338%], [67,595 / 135,190 (15.2k/30.4k)], [Unbuildable; $D <= D_*$ infeasible],
    table.hline(stroke: 0.45pt + slate-rule),
    table.cell(colspan: 5, align: left, fill: tint)[*B. Real Earthquakes: 83 Held-Out Test Records, 11 Earthquakes ($D = 300$ mm; MPC horizon, continuation & Dev tuning vary jointly with $tau_p$)*],
    [Passive damper (RK4; 1 imp.)], [1.94], [19.8%], [7,916 (1,780)], [Cond. [5.39, 5.43]; Pair [6.75, 6.81]],
    [Semi-active barrier (RK4; 5 imp.)], [1.73], [17.6%], [7,056 (1,586)], [Cond. [7.84, 7.95]; Pair [8.37, 8.49]],
    [MPC $tau_p = 0.00$ s (1 impact)], [1.91], [19.5%], [7,800 (1,754)], [Cond. *[8.58, 8.65]*; Pair *[14.85, 15.04]*],
    [MPC $tau_p = 0.25$ s (*0/83* imp.)], [0.96], [9.8%], [3,915 (880)], [Cond. [4.61, 4.66]; Pair [5.29, 5.34]],
    [*MPC $tau_p = 0.50$ s (0/83 imp.)*], [*0.74*], [*7.5%*], [*3,015 (678)*], [Cond. *[3.25, 3.29]*; 3.41--3.70#sym.times drop],
    [*MPC $tau_p = 2.00$ s (0/83 imp.)*], [*0.37*], [*3.8%*], [*1,505 (338)*], [Cond. *[1.53, 1.56]*; Pair *[1.87, 1.90]*],
    [Sens. $T_"iso" = 3.0$ s: $0 -> 1.0$ s (0 imp.)], [2.60 #sym.arrow.r 0.56], [26.5 #sym.arrow.r 5.7%], [10,585 #sym.arrow.r 2,288 (2.38k #sym.arrow.r 514)], [Strong *[7.99, 8.04]* #sym.arrow.r *[2.48, 2.51]*],
  )
]

#pagebreak()

= 5. Actionable Engineering Checklist & Model Limitations

== What Engineers Can Act On Today
- *Preserve physical moat clearance $D_M$ without seismic preview:* Never trim ASCE 7-22 Ch. 17 or EN 1998-1 moat widths by crediting zero-preview active or semi-active dampers unless causal ensembles prove zero wall contact under realistic actuator caps $U_"max"$ (avoiding Regime (A2) stroke-gap traps).
- *Budget moat margin well above latency-induced blind drift $D_* (tau_d)$:* Measure end-to-end delay $tau_d$ (sensor filtering, telemetry, computation, valve lag, and digital ZOH step $Delta t$), compute $D_*$ for credible near-fault pulses, and keep wide margin $delta = D - D_*$ away from the $v^2\/(4 delta)$ continuum blowup zone.
- *Distinguish near-fault zero-preview sites from upstream-array preview sites:* Directly atop a fault where P- and S-waves coincide, design strictly as zero-preview (relying on moat $D_M$ and passive/semi-active damping). For critical sites 10--80 km from major faults or with upstream borehole arrays offering 0.25--0.50 s lookahead, invest in preview control before oversizing hydraulic actuators.
- *Audit controllers on paired strong cohorts and zero-cost quietness:* Report shared feasible record cohorts alongside conditional medians to prevent survivorship bias, include event-clustered CIs, and verify deadband logic avoids needless actuation on routine tremors ($J^* = 0$).

== Model Simplifications & Boundaries of Validity
- *1-DOF linear isolation plant without impact mechanics:* Theorems analyze the linear base-isolation equation (2.4) inside hard walls $|x(t)| <= D$, omitting multi-story superstructure flexibility, floor-acceleration limits, bearing nonlinearity (lead-rubber yielding, friction-pendulum uplift), and post-contact pounding dynamics.
- *Exact noiseless preview and branch identification:* Section 3 assumes noiseless pulse-reversal detection, and Section 5 supplies *exact* future waveform acceleration over $[t, t + tau_p]$ without modeling upstream array propagation errors, site mismatch, or telemetry loss; practical preview control requires robust tubes.
- *Offline-processed FOH earthquake waveforms:* The 149-record benchmark uses archived processed records (offline zero-phase bandpass filtering on FDSN records and piecewise-linear FOH interpolation). Field deployment requires real-time causal filtering, whose phase lag adds to effective latency $tau_d$.
- *Delayed disturbance observation vs. physical input lag & ZOH sampling:* Exact matching $1\/delta$ constants ($v^2\/8$ and $v^2\/4$) are proved for delayed disturbance observation (Theorems 4.2--4.3). Under physical input delay ($u equiv 0$ on $[0, tau_d)$) or ZOH step $Delta t$, every threshold and blowup constant remains a rigorous *lower bound* (Remark 4.2).

= 6. Notation & Physical Units

#captioned-table(breakable: false)[
  *Table 3.* Symbols, plain-English meanings, and consistent physical units (SI and US customary).
][
  #table(
    columns: (19%, 58%, 23%),
    align: (left, left, left),
    inset: (x: 3.3pt, y: 1.9pt),
    table.header(
      [*Symbol*],
      [*Plain-English Meaning*],
      [*Physical Units*],
    ),
    [$A_1, A_2$], [Positive plateau and negative reversal amplitudes of the $C^2$ USR pulse family], [$"m/s"^2$ ($g$)],
    [$D, D_M$], [Allowable seismic moat clearance half-width (hard symmetric corridor $|x(t)| <= D$)], [m or mm (in)],
    [$D_*, D_"blind" (tau_d)$], [Delay-induced blind-divergence moat threshold ($(1\/2) Delta x(t_d)$)], [m or mm (in)],
    [$D_"oracle", D_"caus"$], [Minimum oracle and causal moat clearances feasible under actuator cap $U_"max"$], [m or mm (in)],
    [$E_0$], [Squared-acceleration pulse energy ($integral_0^T w(t)^2 dif t$; proportional to Arias intensity)], [$"m"^2"/s"^3$],
    [$J^*(w; D), J_(plus.minus)^*(D)$], [Noncausal oracle minimum peak effort for $w$ and extreme branches $w_(t_1), w_(t_2)$], [$"m/s"^2$ (% $W$)],
    [$K_"iso", c_"iso"$], [Effective linear isolation stiffness ($m omega_0^2$) and viscous damping ($2 zeta omega_0 m$)], [kN/m, $"kN"dot.op"s/m"$],
    [$T, T_"iso"$], [Finite event horizon and effective base-isolation fundamental period ($2 pi \/ omega_0$)], [s],
    [$U^*, U_2^*, U_"max"$], [Worst-case causal peak effort (full class, extreme pair) and physical actuator cap], [$"m/s"^2$ (% $W$, kN)],
    [$W, m$], [Isolated superstructure seismic weight and mass ($m = W\/g$)], [kN (kips), t],
    [$cal(W), cal(W)_"usr"$], [Disturbance class and $C^2$ equal-energy uncertain-reversal pulse continuum], [Function space],
    [$d, t_d, t_1, t_2$], [Causal ($t_1 - tau_p$) and blind ($t_1 + tau_d$) divergence times; reversal window $[t_1, t_2]$], [s],
    [$d_r, d_(h,"min")$], [Pulse reversal transition width and minimum negative plateau duration], [s],
    [$f_r (t), w_r (t), a_g (t)$], [Inertial forcing ($f_r = -w_r$) and horizontal ground acceleration for reversal time $r$], [$"m/s"^2$ ($g$)],
    [$h(t)$], [Linear base-isolator impulse response ($t$ for pure inertia; damped sine)], [s],
    [$u(t), norm(u)_infinity, tilde(u)_"act"$], [Actuator effort per mass, peak $L^infinity$ norm, and median active held-out peak effort], [$"m/s"^2$ (% $W$)],
    [$v = Delta v(t_d)$], [Open-loop blind velocity separation between extreme branches at $t_d = t_1 + tau_d$], [m/s (in/s)],
    [$x(t), dot(x)(t)$], [Base isolator relative displacement and velocity across the seismic moat], [m or mm (in), m/s],
    [$alpha(t, tau_p)$], [Unified information-cutoff function ($min(T, max(0, t + tau_p))$)], [s],
    [$gamma^*, gamma_2^*, gamma_3^*$], [Minimax competitive ratio ($norm(u)_infinity \/ J^*$) on $cal(W)$, extreme pair, and 3 branches], [Dimensionless],
    [$Delta t, Delta t_c$], [Zero-order-hold (ZOH) sampling step and MPC discrete control step ($0.05$ s)], [s],
    [$delta$], [Moat clearance margin above the blind-divergence threshold ($delta = D - D_* > 0$)], [m or mm (in)],
    [$zeta, theta$], [Linear isolation damping ratio ($5\%$ baseline) and optimal prefix switching time], [dimless (%), s],
    [$tau_d, tau_p$], [Latency ($tau_d > 0$) and info. horizon ($tau_p > 0$ preview, $0$ causal, $-tau_d$ delay)], [s],
    [$omega_0$], [Effective isolation circular natural frequency ($2 pi \/ T_"iso"$)], [rad/s],
  )
]

#remark-block("Companion Reference.")[
  For full mathematical proofs (Theorems 2.3--2.5, 3.2--3.3, 4.2--4.3, Corollary 2.6, Proposition 4.1, and Appendix A), our 6-suite standalone verifier (no generator imports; `code/independent_verifier.py`, passing in 18.1 s) and archived datasets (`code/verified_w3_data.json`, `code/theorem2b_witnesses.json`, `code/benchmark_149_manifest.json`), plus the machine-checked Lean 4 library `NoPreviewIsolation/` (`76` audited theorems, `0 sorry`), consult `paper.pdf` (32 pp., prepared for submission to the *SIAM Journal on Control and Optimization*) in this directory.
]
