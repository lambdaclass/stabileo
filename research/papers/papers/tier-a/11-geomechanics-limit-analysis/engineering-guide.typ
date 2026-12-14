#import "../../_template/article.typ": *

#show: article.with(
  title: [Engineering Guide: Non-Associated Slope, Retaining Wall, and Dam Stability Beyond Davis's Reduction],
  short-title: "Engineering Guide: Certified Non-Associated Geotechnical Stability",
  authors: [Federico Carrone#super[1,2,\*], Bautista Chesta#super[1,2], and Diego Kingston#super[1,2]],
  affiliations: (
    [#super[1]Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina],
    [#super[2]Stabileo #h(0.8em) #super[\*]Corresponding author: `mail@fcarrone.com`],
  ),
  venue: [Engineering Practice Companion — Plain-Language Guide to the Research Paper],
)

= 1. Practical Applications

#callout("Practical Applications.")[
  Geotechnical engineers checking soil slopes, gravity retaining walls, bridge abutments, shallow footings, and keyed rock dam foundations face an everyday modeling dilemma. Real dense sands, overconsolidated clays, and rough rock joints expand far less during shear than their friction angle implies. Standard limit-analysis software assumes full soil expansion during sliding, which creates artificial kinematic interlocking and systematically overpredicts collapse loads—sometimes by nearly thirty percent. To avoid running slow nonlinear simulations, practice widely adopts a reduced-strength shortcut known as Davis's reduction, feeding softened soil friction and cohesion into an ordinary linear stability program with the belief that the result is conservative.

  This paper proves that belief is wrong: on realistic multi-block slopes, buttressed walls, and anchored rock dams where sliding interacts with rocking, Davis's shortcut fails in both directions—it can overpredict collapse capacity unsafely across nearly sixty percent of the natural dilation range, while underpredicting other geometries by more than forty percent. Using an exact, independently checked certification tool (`certcheckgeo` via `certstruct`), engineers can now compute guaranteed safe lower bounds for arbitrary soil cohesion, friction, and dilation angles in milliseconds directly from wedge geometry.
]

= 2. Affected Code Provisions & Practice Impact

Eurocode 7 (EN 1997-1, ULS/GEO for slopes, walls, and spread foundations) and AASHTO LRFD Bridge Design Specifications (Sections 10 & 11) permit Mohr--Coulomb limit analysis using $(c', phi')$, where practice widely applies either associated plasticity ($psi = phi$) or Davis's (1968) proxy $(phi^*, c^*)$. Table~1 maps these assumptions against what Paper~11 proves.

#captioned-table(
  breakable: false,
  [*Table 1.* Geotechnical design assumptions versus formally verified results from the companion research paper.],
  table(
    columns: (1.12fr, 1.28fr, 1.07fr, 1.13fr),
    align: (left, left, left, left),
    [*Current Code / Practice Assumption*],
    [*What the Paper Proves*],
    [*Quantitative Gap / Risk*],
    [*Engineering Takeaway*],
    [Associated Mohr--Coulomb limit analysis ($psi = phi$) estimates collapse safely.],
    [Associative work minimization upper-bounds every physical non-associated collapse load ($lambda_"true" <= lambda_"assoc"$).],
    [Unsafe on 11/16 benchmarks: up to +27.8% on cohesive dipping slopes, +26.1% on footings, +26.0% on walls, +13.4% seismic.],
    [Never rely on associated ($psi = phi$) limit analysis alone when inter-block sliding and rotation interact.],
    [Davis's (1968) reduced proxy $(phi^*, c^*)$ in an associated solver is safely conservative.],
    [Because $tan phi^* > tan psi$ for $psi < phi$, Davis carries no lower-bound guarantee and breaks on *both* sides.],
    [Strictly *unsafe* over 59.5% of dipping-toe $psi in (9.16 degree, 22.62 degree]$ (up to +16.24% dry, +13.2% cohesive, +3.8% dam), yet $-44.0\%$ on footings.],
    [Stop treating Davis's proxy as automatically safe on dipping strata, buttressed walls, or dams; check via `certcheckgeo`.],
    [Radenković's reduced friction ($phi_"eff" = psi$) is a practical safe fallback.],
    [Proved safe for all $psi in [0, phi]$, yet collapses to infeasible or near-zero capacity when bedding dip exceeds $psi$.],
    [Infeasible on 6/16 cases (all dipping slopes and unanchored dams at $psi = 0$) and negative or $-89\%$ low on walls and footings.],
    [Replace $phi_"eff" = psi$ with exact-$QQ$ Sign-Split RLT certificates (0.00% gap on 15/16 benchmarks).],
    [Fixed-wedge discrete limit analysis certifies continuum bearing capacity $N_gamma$.],
    [A discrete certificate guarantees exact collapse of *that fixed wedge mesh*, not the free continuum slip surface.],
    [Refining a one-sided footing fan from $N = 4$ to 6 wedges cuts $N_gamma$ by $-8.5\%$ to $-13.0\%$ (17.79 to 16.29; 36.56 to 31.82).],
    [Run wedge-refinement checks on footings, or use continuum static certification (`certchecklimit`, Paper~8).],
  ),
)

= 3. How the Mechanism Works (Plain English)

When a granular soil or rough rock joint shears, interlocking grains force the two faces slightly apart at the *dilation angle* $psi$—typically $0 degree$ for loose sands or smooth clay slickensides, and $5 degree$--$20 degree$ for dense sands or rough rock joints—always well below the peak friction angle $phi$ ($25 degree$--$40 degree$). Standard associated plasticity forces $psi = phi$, making the sliding wedges push outward too violently; in a confined retaining wall, slope toe, or keyed dam, surrounding wedges resist that exaggerated expansion and generate fake stabilizing normal force.

To understand why *Davis's (1968) reduction*—setting $tan phi^* = beta tan phi$ and $c^* = beta c$ with $beta = (cos psi cos phi) \/ (1 - sin psi sin phi)$—fails on multi-block slopes and abutments, look at the physical *dissipation defect* proved in Theorem~1:
- On every sliding joint, real non-associated shear absorbs frictional work proportional to $(mu - eta) N = (tan phi - tan psi) N$.
- Davis derived $(phi^*, c^*)$ assuming straight coaxial velocity characteristics inside a uniform continuum. On a two-block dipping-toe abutment (@fig:guide-davis(a)), however, as long as the toe's dilation angle stays below the bedding dip ($psi <= alpha = 22.62 degree$), the downslope wedge slides cleanly down the dip while the upslope block rocks forward and *reverses* shear on the vertical joint between them.
- That physical mechanism has the exact same collapse thrust ($lambda_"true" = 31\/15$) for every dilation angle from $0 degree$ all the way to $22.62 degree$ (@fig:guide-davis(b), navy/teal line). Meanwhile, Davis's reduced friction $tan phi^*(psi)$ climbs smoothly with $psi$—starting *below* the true capacity ($-12.7\%$ safe at $psi = 0 degree$), crossing above it at $psi_"crit" = 9.16 degree$, and becoming strictly *unsafe* across the entire upper 59.5% of $[0, alpha]$ (reaching +16.24% unsafe right at $psi = 22.62 degree$)!

#figure(
  image("figures/fig1_mohr_coulomb_and_davis_gap.svg", width: 85%),
  caption: [*Why Davis's (1968) reduction breaks down on both sides.* (a) Canonical dipping-toe abutment/slope ($phi = 36.87 degree$, bedding dip $alpha = 22.62 degree$). (b) True non-associated collapse load (navy/teal) stays flat at $31\/15 approx 2.067$ across $psi in [0 degree, 22.62 degree]$ before jumping to $131\/51 approx 2.569$ above $psi = alpha$. Davis's curve (amber) underpredicts by $-12.7\%$ at $psi = 0 degree$ but overshoots unsafely across the entire amber-shaded band $psi in (9.16 degree, 22.62 degree]$ (59.5% of $[0, alpha]$), reaching +16.24% unsafe at $psi = alpha$.],
) <fig:guide-davis>

*How Cohesion and Dilation Help Computation.* Paper~11 also reveals good news for geotechnical solvers (Theorem~3): unlike completely dry cohesionless masonry (Paper~10), adding *any* positive cohesion ($c_j > 0$) or *any* positive dilation ($eta_j = tan psi_j > 0$) automatically prevents the infinite split-slip pathology in convex relaxations, even if a joint unloads to zero normal stress. Across 16 realistic slopes, retaining walls, shallow footings, and keyed dams (@fig:guide-geo-mechs), the compiled Lean~4 verifier `certcheckgeo` audits exact-$QQ$ safety certificates in 24--112 ms with zero gap on 15/16 cases (0.000012% on the 16th) while rejecting 4/4 tampered certificates.

#figure(
  image("figures/fig3_slope_and_retaining_wall_mechanisms.svg", width: 84%),
  caption: [*Certified geotechnical collapse mechanisms plotted from verified JSON certificates.* (a) 3-bench cohesive-frictional slope (`slope_3bench_coh_psi16`), certified exact in 36 ms. (b) Active seismic gravity retaining wall (`wall_active_seismic_psi0`), where associative plasticity overshoots +13.4% unsafely while Radenković fails negative. (c) Anchored keyed concrete gravity dam on dipping cohesive rock (`dam_keyed_anchored_psi16`), where *both* Davis (+3.8%) and associative plasticity (+9.7%) overshoot unsafely.],
) <fig:guide-geo-mechs>

= 4. Worked Real-Unit Geotechnical Example

*Structure and Ground Conditions.* Consider a bridge-abutment gravity block backed by a dipping jointed rock or dense granular toe wedge matching the exact geometry of @fig:guide-davis(a) with length scale $L_0 = 2.0 "m"$ (6.56 ft), unit weight $gamma = 25.0 " kN/m"^3$ (159.1 pcf), and force scale $F_0 = 100.0 "kN/m"$ (6.852 kip/ft) per meter of abutment width (stress/cohesion scale $F_0 \/ L_0 = 50.0 "kPa"$):
- *Upslope Abutment Block (Block 0):* $2.0 "m"$ wide $times 6.0 "m"$ tall ($6.56 "ft" times 19.69 "ft"$), self-weight $W_0 = 300.0 "kN/m"$ (20.56 kip/ft), loaded by a horizontal bridge/earth thrust $H$ at mid-height $3.0 "m"$ (9.84 ft).
- *Downslope Toe Wedge (Block 1):* Self-weight $W_1 = 500.0 "kN/m"$ (34.26 kip/ft), resting on a $5.20 "m"$ (17.06 ft) rock bedding seam dipping downslope at $alpha = arctan(5\/12) = 22.62 degree$.
- *Interface Strength:* Drained friction angle $phi = arctan(3\/4) = 36.87 degree$ ($tan phi = 0.75$) on all three discontinuities, checked both cohesionless ($c = 0$) and with light rock-seam cohesion $c = 12.5 "kPa"$ (261 psf, dimensionless $c = 0.25$).

Table~2 compares the allowable collapse thrust $H_"cap"$ predicted by standard practice against the Lean-certified exact value across realistic dilation angles $psi$.

#captioned-table(
  breakable: false,
  [*Table 2.* Collapse horizontal thrust $H_"cap"$ per unit width for the 6.0 m abutment on a $22.62 degree$ dipping toe ($phi = 36.87 degree$, $W_0 = 300 "kN/m"$, $W_1 = 500 "kN/m"$).],
  table(
    columns: (1.58fr, 0.85fr, 0.90fr, 0.82fr, 0.80fr, 1.00fr),
    align: (left, right, right, right, right, left),
    [*Soil / Seam Case & Method*],
    [*$H_"cap"$ (kN/m)*],
    [*$H_"cap"$ (kip/ft)*],
    [*Exact $H_"true"$*],
    [*Error*],
    [*Safety Verdict*],
    [Associative ($c=0$, $psi=phi=36.9 degree$)],
    [256.86],
    [17.60],
    [206.67],
    [*+24.29%*],
    [*UNSAFE* (+50.2 kN/m)],
    [Radenković ($c=0$, $psi < 22.6 degree$)],
    [Infeasible],
    [—],
    [206.67],
    [—],
    [Unusable (predicts 0)],
    [Davis (1968), $c=0, psi = 0 degree$],
    [180.41],
    [12.36],
    [206.67],
    [$-12.71\%$],
    [Safe, conservative],
    [Davis (1968), $c=0, psi = 16.26 degree$],
    [225.56],
    [15.46],
    [206.67],
    [*+9.14%*],
    [*UNSAFE* (+18.9 kN/m)],
    [Davis (1968), $c=0, psi = 22.62 degree$],
    [240.22],
    [16.46],
    [206.67],
    [*+16.24%*],
    [*UNSAFE* (+33.6 kN/m)],
    [*`certcheckgeo`, $c=0, psi in [0, 22.6 degree]$*],
    [*206.67*],
    [*14.16*],
    [*206.67*],
    [*0.00%*],
    [*CERTIFIED EXACT* (25--30 ms)],
    [Davis (1968), $c=12.5 "kPa", psi = 16.26 degree$],
    [293.47],
    [20.11],
    [259.28],
    [*+13.19%*],
    [*UNSAFE* (+34.2 kN/m)],
    [*`certcheckgeo`, $c=12.5 "kPa", psi = 16.26 degree$*],
    [*259.28*],
    [*17.77*],
    [*259.28*],
    [*0.00%*],
    [*CERTIFIED EXACT* (29 ms)],
  ),
)

For a medium-dense granular or rough-jointed toe with $psi = 16.26 degree$ and $c = 12.5 "kPa"$, an engineer relying on Davis's reduction counts on 293.5 kN/m (20.11 kip/ft), overshooting the true non-associated collapse thrust (259.3 kN/m / 17.77 kip/ft) by 34.2 kN/m (+13.2%)—enough to erode a significant share of a Eurocode~7 or AASHTO LRFD resistance factor—whereas `certcheckgeo` certifies exact 259.28 kN/m in 29 ms.

= 5. Actionable Engineering Checklist & Model Limitations

== What Engineers Can Act On Today
1. *Audit every Davis-reduced stability calculation on multi-wedge or dipping geometries:* Whenever a slope, retaining wall, or dam foundation combines downslope sliding with upslope block rotation or internal shear reversal (dipping seams, keyed bases, buttressed walls), check it with a certified non-associated lower bound via `certstruct verify` (`certcheckgeo`).
2. *Bracket the realistic soil dilation angle $psi$ cleanly:* Because collapse loads can jump across geometric dip thresholds ($psi = alpha$) and Davis errors swing from conservative to unsafe above $psi_"crit"$, estimate $psi$ from triaxial/direct-shear correlations (e.g., Bolton's dilatancy relation) and certify at the lower-bound $psi$.
3. *Account for cohesion's regularizing effect without over-crediting tension:* Even modest drained cohesion ($c > 0$) prevents zero-normal split-slip drops in convex limit analysis, while no-tension joint separation ($r_j^(plus.minus) >= 0$) protects against artificial tensile pull across rock cracks.
4. *Perform wedge-refinement studies for shallow foundations:* On strip footings modeled with discrete radial fans, refine wedge count ($N = 4 -> 6 -> 12$) to verify discretization convergence, or pair with continuum static lower bounds (`certchecklimit`, Paper~8) when associated continuum capacity applies.

== Exact Simplifying Assumptions & Scope Limitations
- *Planar 2D rigid-block wedge discretization:* `certcheckgeo` certifies the exact non-associated collapse load of the *chosen fixed* 2D block-and-joint geometry—not an arbitrary curved continuum slip surface (as quantified by the paper's $N$-wedge footing sensitivity study).
- *Quasi-static drained total-stress / dry parameters:* Coupled transient pore-water pressure generation, hydraulic uplift evolution during sliding, and liquefaction are not coupled inside `certcheckgeo` (static pore pressures can be applied explicitly as fixed dead/live wrenches).
- *Perfect rigid-plastic Mohr--Coulomb strength:* Strain softening from peak ($phi_p$) to residual ($phi_r$) friction during progressive failure is outside rigid-plastic limit analysis; certify progressive landslides using residual or critical-state parameters.
- *Solver scaling limit:* Dense RLT certificate generation scales quadratically with discontinuity count and is currently practical up to roughly 15 rigid wedges (roughly 30 discontinuities); larger multi-bench assemblies require sparse cut generation prior to exact-$QQ$ projection.

= 6. Notation & Physical Units

#captioned-table(
  breakable: false,
  [*Table 3.* Physical symbols and units used in this engineering guide.],
  table(
    columns: (0.72fr, 2.38fr, 0.90fr),
    align: (center, left, left),
    [*Symbol*], [*Plain-English Engineering Meaning*], [*Physical Units*],
    [$F_0, L_0$], [Reference force-per-width and length scale for real-site mapping], [kN/m (kip/ft); m (ft)],
    [$H, H_"cap", H_"true"$], [Applied thrust, predicted capacity, and exact non-associated thrust], [kN/m (kip/ft)],
    [$L_j, N_j, V_j$], [Discontinuity length ($L_j$), normal force ($N_j$), and shear force ($V_j$)], [m (ft); kN/m (kip/ft)],
    [$N_gamma$], [Dimensionless bearing-capacity factor for soil self-weight], [dimensionless],
    [$W_0, W_1$], [Dead self-weight per unit out-of-plane run of Block 0 and Block 1], [kN/m (kip/ft)],
    [$c, c^*$], [Mohr--Coulomb cohesion intercept ($c$) and Davis cohesion ($c^* = beta c$)], [kPa (psf)],
    [$s_j^+, s_j^-$], [Nonnegative positive and negative tangential slip rates on joint $j$], [m/s (virtual rate)],
    [$alpha$], [Downslope dip angle of rock bedding seam or toe sliding plane], [degrees],
    [$beta(phi, psi)$], [Davis (1968) coaxiality factor $(cos psi cos phi) \/ (1 - sin psi sin phi)$], [dimensionless],
    [$gamma$], [Unit weight of soil, rock, or gravity-wall concrete], [$"kN/m"^3$ (pcf)],
    [$eta_j, mu_j$], [Tangent of dilation ($eta_j = tan psi_j$) and friction ($mu_j = tan phi_j$)], [dimensionless],
    [$lambda_"true", lambda_"assoc", lambda_"Davis"$], [Exact non-associated, associated ($psi = phi$), and Davis multipliers], [dimensionless],
    [$phi, phi^*, psi$], [Friction ($phi$), Davis reduced friction ($phi^*$), and dilation ($psi in [0, phi]$)], [degrees],
  ),
)

#callout("Companion Reference.")[
  For full mathematical proofs (32 Lean~4 kernel-audited theorems in `GeomechanicsLimit`), the closed-form two-sided Davis breakdown theorem, cohesive-dilatant split-slip regularization, all 16 verified geotechnical benchmark certificates, the $N$-wedge footing refinement study, and tamper-audit scripts, see the full research paper (`paper.pdf`) and `certstruct verify` (`certcheckgeo`).
]
