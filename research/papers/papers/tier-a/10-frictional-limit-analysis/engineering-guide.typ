#import "../../_template/article.typ": *

#show: article.with(
  title: [Engineering Guide: Safe Collapse Assessment of Dry-Joint Stone Masonry Piers, Walls, and Arches],
  short-title: "Engineering Guide: Certified Dry-Joint Masonry Collapse Bounds",
  authors: [Federico Carrone#super[1,2,\*], Bautista Chesta#super[1,2], and Diego Kingston#super[1,2]],
  affiliations: (
    [#super[1]Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina],
    [#super[2]Stabileo #h(0.8em) #super[\*]Corresponding author: `mail@fcarrone.com`],
  ),
  venue: [Engineering Practice Companion — Plain-Language Guide to the Research Paper],
)

= 1. Practical Applications

#callout("Practical Applications.")[
  Historic stone bridges, cathedral piers, dry-laid retaining walls, and unreinforced heritage façades resist earthquakes and lateral thrusts primarily through self-weight compression and dry sliding friction across stone joints. Evaluating how much lateral load these structures can safely carry before collapsing is notoriously tricky. Standard rigid-block limit-analysis software assumes that sliding blocks also push apart perpendicular to the joint, which artificially locks blocks together and can overestimate true collapse strength by twenty to sixty percent. Widely used iterative correction heuristics often stall at unsafe answers without warning, while traditional safe hand-calculation bounds can drop all the way to zero and trigger unnecessary, invasive retrofits on historic monuments.

  This paper uncovers a hidden trap in modern convex optimization software—where increasing joint friction can unexpectedly cause a computed safe lower bound to plunge downward—and delivers a simple, exact repair. Paired with an independent proof checker, engineers can now compute guaranteed safe collapse loads for dry-joint masonry piers, walls, and arches that match true physical failure within a tiny fraction of a percent, verified in milliseconds directly from block drawings.
]

= 2. Affected Code Provisions & Practice Impact

Assessment of existing unreinforced stone masonry under Eurocode 6 (EN 1996-1-1 / EN 1998-3) and the Italian Seismic Code (NTC 2018, §8.7.1 & Circular C8.7.1.2, kinematic limit analysis of local collapse mechanisms) relies on rigid-block equilibrium with dry Coulomb friction and zero tensile strength. When sliding accompanies rocking—as in buttressed piers, running-bond walls, and shallow arches—standard linear limit analysis and heuristic solvers systematically violate safety or lose tightness, as quantified in Table~1.

#captioned-table(
  breakable: false,
  [*Table 1.* Masonry assessment practice assumptions versus formally verified results from the companion research paper.],
  table(
    columns: (1.15fr, 1.25fr, 1.05fr, 1.15fr),
    align: (left, left, left, left),
    [*Current Code / Practice Assumption*],
    [*What the Paper Proves*],
    [*Quantitative Gap / Risk*],
    [*Engineering Takeaway*],
    [Associative (dilatant) rigid-block LP is used as a quick estimate of masonry collapse load.],
    [Associative kinematics enforce artificial normal opening during sliding, making $lambda_"assoc"$ an *upper bound* on true zero-dilation collapse strength $lambda^*$.],
    [Overshoots true physical strength by +17.9% to +75.7% across piers and walls (0.4571 vs. exact $4\/11 = 0.3636$ on the 10-block Ferris--Tin-Loi wall).],
    [Never treat an associative rigid-block LP multiplier as a safe design capacity whenever joint sliding participates in the mechanism.],
    [The iterative cohesive-LP heuristic (Gilbert--Casapulla--Ahmed 2006) reliably finds the true non-associative collapse load.],
    [Because non-associative collapse is non-convex, iterative cohesive-LP schemes lack any global lower-bound guarantee and can stall at unsafe local stationary points.],
    [Overshoots unsafely by +4.8% to +61.2% on piers and multi-block walls (+19.8% on the 10-block wall; +61.2% on the 5-block wall at $mu = 0.80$).],
    [Always bracket heuristic collapse estimates with a certified safe lower bound before signing off on seismic capacity.],
    [Classical safe lower bounds (Radenković frictionless / Casapulla minimum-normal-force) are tight enough for heritage retrofit decisions.],
    [Both classical bounds are proved formally safe, yet ignore load redistribution across joints and collapse to overly pessimistic values on walls and arches.],
    [Drops to 0.00 (100% loss) on the 10-block wall, 3-block flat arch, and rock wedges, and $-63.4\%$ below exact capacity on the buttressed pier at $mu = 0.80$.],
    [Replace classical minimum-normal bounds with exact Sign-Split RLT certificates to avoid condemning safe heritage stonework.],
    [Standard Level-1 convex RLT relaxation improves monotonically when stone joint friction $mu$ increases.],
    [When increasing $mu$ allows a joint to unload completely ($N_j = 0$) in two distinct equilibrium states, Base RLT admits zero-cost simultaneous opposing slip and plunges discontinuously.],
    [Plunges downward by $Delta L >= 0.3685$ right at $mu^* = 1\/sqrt(2) approx 0.7071$ on a 2-block pier ($-16.9\%$ drop at $mu = 0.80$).],
    [Branch once on slip direction ($s_j^+ = 0$ or $s_j^- = 0$) on unloadable contacts—requiring zero big-$M$ constants—and verify via Lean `certcheck`.],
  ),
)

= 3. How the Mechanism Works (Plain English)

Real dry stone joints obey *zero-dilation Coulomb friction*: two stones slide past each other along the joint plane without lifting apart (unless they rock open around a corner), and the shear force cannot exceed $mu N$, where $N$ is the compressive force pressing the joint closed. In a standard linear program (associative limit analysis), mathematics forces every unit of sliding to open the joint by $mu$ units perpendicular to the bed. That phantom wedging action generates fictitious interlocking resistance against surrounding stones, which is why associative LP overpredicts real capacity.

To find a guaranteed *safe lower bound* on true zero-dilation collapse without solving an intractable non-convex problem directly, optimization engineers relax the bilinear friction equations into a larger linear program called *Level-1 RLT*, splitting tangential slip at each joint into a rightward part $s_j^+ >= 0$ and a leftward part $s_j^- >= 0$. Physically, a stone joint cannot slide left and right at the same instant, so at least one of $s_j^+$ or $s_j^-$ must be zero.

@fig:guide-pier reveals what goes wrong when a joint can lose all its compression ($N_j = 0$). As long as a joint stays strictly compressed under every valid load path ($N_("min", j) > 0$), the paper proves (Theorem~1) that opposing slips $s_j^+ + s_j^-$ stay bounded because every millimeter of slip burns real frictional energy $mu N_("min", j)$. The moment higher friction lets an adjacent buttress carry all the dead weight—unloading the pier's base joint to $N_0 = 0$, which happens at exactly $mu^* = 1\/sqrt(2) approx 0.7071$ on the two-block pier—the convex relaxation exploits a mathematical loophole: it adds huge equal-and-opposite fake slips ($+p$ right and $+p$ left, net motion zero) on the unloaded joint at *zero energy cost*, blending two incompatible collapse modes together and causing the computed safe bound to plummet discontinuously by more than 0.3685!

#figure(
  image("figures/fig1_pier_discontinuity.svg", width: 92%),
  caption: [*The Unloadable-Contact Split-Slip Paradox and its 2-leaf exact repair.* (a) Two-block dry-stone buttressed pier where the pier base (Joint~0, red) can fully unload ($N_0 = 0$) once friction exceeds $mu^* = 1\/sqrt(2) approx 0.7071$. (b) True physical collapse strength $lambda^*(mu)$ (navy) rises smoothly with friction, while associative/Gilbert solvers (crimson) overshoot unsafely, Base RLT (amber) plunges discontinuously at $mu^*$, and a single big-$M$-free slip-sign split verified by `certcheck` (teal markers) recovers the exact curve with zero gap.],
) <fig:guide-pier>

*The Exact Cure.* Simply testing two separate subproblems on any unloadable contact—Case A: joint cannot slip left ($s_0^- = 0$); Case B: joint cannot slip right ($s_0^+ = 0$)—and taking the smaller safe bound completely closes the loophole without guessing arbitrary velocity limits ("big-$M$" constants). The compiled Lean~4 verifier `certcheck` then audits the resulting exact-rational certificate directly from the raw stone coordinates in 33--292 ms, matching exact physical collapse across 19 planar masonry benchmarks (@fig:guide-wall-arch) with zero gap on 16/19 cases and safe 0.016%--0.026% downward rounding margins on the three curved stone arches.

#figure(
  image("figures/fig2_ferris_wall_and_arch.svg", width: 92%),
  caption: [*Verified heritage masonry geometries.* (a) 10-block running-bond stone wall ($mu = 0.65$) under horizontal seismic inertia: `certcheck` certifies exact collapse at $lambda = 4\/11 approx 0.3636g$ in 207 ms, while Gilbert--Casapulla--Ahmed stalls +19.8% high (unsafe) at $0.4358g$. (b) 12-voussoir semicircular stone arch ($mu = 0.35$) certified at 0.07573 vs. exact physical collapse witness 0.07575 (0.026% safe margin).],
) <fig:guide-wall-arch>

= 4. Worked Real-Unit Structural Example

*Structure and Loading.* Consider a heritage dry-joint ashlar limestone buttressed pier matching the exact proportions of @fig:guide-pier(a) with length scale $L_0 = 2.0 "m"$ (6.56 ft), uniform out-of-plane thickness $t = 1.0 "m"$ (3.28 ft), and limestone unit weight $gamma = 24.0 " kN/m"^3$ (152.8 pcf):
- *Main Pier (Block 0):* $2.0 "m"$ wide $times 6.0 "m"$ tall $times 1.0 "m"$ thick ($6.56 "ft" times 19.69 "ft" times 3.28 "ft"$), volume $12.0 " m"^3$, self-weight $W_0 = 288.0 "kN"$ (64.75 kips), pushed horizontally by a seismic or arch-thrust load $H$ applied at mid-height $3.0 "m"$ (9.84 ft).
- *Side Buttress (Block 1):* $4.0 "m"$ wide $times 3.0 "m"$ tall $times 1.0 "m"$ thick ($13.12 "ft" times 9.84 "ft" times 3.28 "ft"$), volume $12.0 " m"^3$, self-weight $W_1 = 288.0 "kN"$ (64.75 kips).
- *Joints:* Dry rough-dressed stone beds and vertical head joint with zero mortar tension ($c = 0$) and measured friction coefficient $mu = 0.80$ ($phi = 38.7 degree$, just above the $mu^* = 0.7071$ unloading threshold).

By exact static scaling ($F_0 = W_0 \/ 3 = 96.0 "kN" = 21.58 "kips"$ per unit dimensionless multiplier $lambda$), Table~2 contrasts every standard assessment method against the certified `certcheck` solution for horizontal lateral capacity $H_"cap" = lambda F_0$.

#captioned-table(
  breakable: false,
  [*Table 2.* Lateral collapse capacity $H_"cap"$ of the 6.0 m tall dry-stone buttressed limestone pier ($W_0 = W_1 = 288.0 "kN"$, $mu = 0.80$) across assessment methods.],
  table(
    columns: (1.55fr, 0.78fr, 0.90fr, 0.88fr, 0.85fr, 0.95fr),
    align: (left, right, right, right, right, left),
    [*Assessment Method*],
    [*Multiplier $lambda$*],
    [*$H_"cap"$ (kN)*],
    [*$H_"cap"$ (kips)*],
    [*Error vs. Exact*],
    [*Safety Verdict*],
    [Associative LP / Gilbert (2006)],
    [4.8000],
    [460.80],
    [103.59],
    [*+20.00%*],
    [*UNSAFE* (+76.8 kN phantom)],
    [Casapulla (2001) safe LB],
    [1.4634],
    [140.49],
    [31.58],
    [$-63.41\%$],
    [Safe, severely conservative],
    [Base Level-1 RLT (no split)],
    [3.3255],
    [319.25],
    [71.77],
    [$-16.86\%$],
    [Safe, hurt by split-slip jump],
    [*2-Leaf Split-RLT + `certcheck`*],
    [*4.0000* ($4\/1$)],
    [*384.00*],
    [*86.33*],
    [*0.00%*],
    [*CERTIFIED EXACT* (48.2 ms)],
  ),
)

Notice the stark engineering consequence: an engineer using Gilbert--Casapulla--Ahmed~(2006) or associative LP signs off on 460.8 kN (103.6 kips), overestimating true capacity by 76.8 kN (+20%), whereas Casapulla's safe bound predicts only 140.5 kN (31.6 kips), potentially triggering costly tie-rods or grouting on a sound pier that actually resists 384.0 kN (86.3 kips). Had joint friction been just past $mu^* = 0.7071$, Base RLT would drop suddenly by $Delta H >= 35.4 "kN"$ (7.95 kips). Similarly, for a 10-block running-bond limestone façade wall (`ferris_tin_loi_4x2`, $mu = 0.65$) under horizontal seismic ground acceleration $a_g \/ g = lambda$, `certcheck` proves exact collapse at $0.3636g$ ($4\/11$) in 207 ms, exposing Gilbert's $0.4358g$ (+19.8% unsafe) and Casapulla's useless $0.00g$.

= 5. Actionable Engineering Checklist & Model Limitations

== What Engineers Can Act On Today
1. *Pre-screen for unloadable joints before running convex limit analysis:* Solve one fast linear check per joint ($min N_j$ over statically admissible equilibrium states). Any joint with $N_("min", j) = 0$ is a potential split-slip hazard where Base RLT can underpredict sharply.
2. *Reject uncertified associative or iterative heuristic numbers on sliding masonry:* Whenever horizontal bed-joint sliding or head-joint friction governs (piers, stepped running-bond walls, shallow voussoir arches), pair any upper-bound collapse mechanism with a certified lower bound via `certstruct verify` (`certcheck`).
3. *Use big-$M$-free sign branching ($s_j^+ = 0$ or $s_j^- = 0$) on unloadable joints:* Do not insert arbitrary numerical velocity caps (big-$M$ limits) into MILP/MPEC masonry solvers; exact slip-sign branching eliminates split-slip pathologies cleanly with zero tuning parameters.
4. *Audit certificates directly from raw block coordinates:* Validate safety-critical heritage assessment models against the raw stone geometry JSON (`frictional-cert.v1`) so transcription errors, altered stone weights, or solver tolerance bugs are caught with exit code 1.

== Exact Simplifying Assumptions & Scope Limitations
- *Rigid blocks with infinite compressive strength:* Stones are idealized as infinitely rigid and strong in compression—local toe crushing, spalling, or mortar softening at extreme corners must be checked separately (e.g., via effective reduced joint length or material crushing checks per EN 1996 / NTC 2018).
- *Quasi-static small-displacement collapse:* The certified multiplier gives the onset of collapse under proportional static loads; large-displacement dynamic rocking, impact restitution, and seismic ground-motion duration are outside this static limit-analysis model.
- *Dry no-tension Coulomb friction ($c = 0, psi = 0$):* Paper~10 models cohesionless zero-dilation joints (cohesive mortar and nonzero joint dilation $psi in [0, phi]$ are handled in the companion geomechanics guide, Paper~11).
- *Planar 2D solver scale vs. 3D extension:* The automated Rust sign-split solver targets 2D assemblies up to roughly 25 blocks (dense RLT grows quadratically in block/joint count); full 3D 6-DOF polyhedral verification (`certcheck3d`) is formalized and demonstrated on 3 canonical 3D benchmarks (31--50 ms), while large-scale automated 3D branching remains future work.

= 6. Notation & Physical Units

#captioned-table(
  breakable: false,
  [*Table 3.* Physical symbols and units used in this engineering guide.],
  table(
    columns: (0.72fr, 2.35fr, 0.95fr),
    align: (center, left, left),
    [*Symbol*], [*Plain-English Engineering Meaning*], [*Physical Units*],
    [$F_0, L_0$], [Reference force scale and length scale mapping dimensionless benchmark to real stone geometry], [kN (kips); m (ft)],
    [$H, H_"cap"$], [Applied horizontal thrust and horizontal collapse capacity], [kN (kips)],
    [$L_"RLT", Delta L$], [Base Level-1 RLT lower bound and its discontinuous downward plunge at $mu^*$], [dimensionless],
    [$N_j, N_("min", j)$], [Compressive normal force on joint $j$ and its minimum statically admissible value], [kN (kips)],
    [$U_"feas"$], [Verified exact feasible upper-bound collapse multiplier (physical failure mechanism)], [dimensionless],
    [$V_j$], [Tangential shear force transferred across stone joint $j$], [kN (kips)],
    [$W_0, W_1$], [Dead self-weight of main pier (Block 0) and side buttress (Block 1)], [kN (kips)],
    [$n_b, n_j$], [Number of rigid masonry blocks and number of dry contact joints], [—],
    [$s_j^+, s_j^-$], [Nonnegative positive (rightward) and negative (leftward) split slip rates on joint $j$], [m/s (virtual rate)],
    [$gamma$], [Unit weight of stone masonry], [$"kN/m"^3$ (pcf)],
    [$lambda, lambda^*, lambda_"assoc"$], [Load multiplier, exact zero-dilation collapse load, and unsafe associative LP load], [dimensionless (or $g$)],
    [$mu, mu^*$], [Dry Coulomb friction coefficient ($tan phi$) and unloading threshold ($1\/sqrt(2)$)], [dimensionless],
    [$phi$], [Stone-to-stone joint friction angle ($arctan mu$)], [degrees],
  ),
)

#callout("Companion Reference.")[
  For full mathematical proofs (24 Lean~4 kernel-audited theorems in `FrictionalDuality` and `FrictionalDuality3D`), the symbolic $QQ(sqrt(2))$ discontinuity proof, all 19 planar and 3 three-dimensional exact-$QQ$ benchmark certificates, and tamper-audit scripts, see the full research paper (`paper.pdf`), the Rust exact-$QQ$ solver (`solver/`), and `certstruct verify` (`certcheck` / `certcheck3d`).
]
