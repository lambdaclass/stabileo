#import "../../_template/article.typ": *

#show: article.with(
  title: [Engineering Guide: Turning Unverified 3D Finite-Element Models into Guaranteed Error Brackets],
  short-title: "Engineering Guide: Guaranteed 3D FEM Error Brackets",
  authors: [Federico Carrone#super[1,2,\*], Bautista Chesta#super[1,2], and Diego Kingston#super[1,2]],
  affiliations: (
    [#super[1]Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina],
    [#super[2]Stabileo #h(0.8em) #super[\*]Corresponding author: `mail@fcarrone.com`],
  ),
  venue: [Engineering Practice Companion — Plain-Language Guide to the Research Paper],
)

= 1. Practical Applications

#callout("Practical Applications.")[
  Structural engineers routinely rely on three-dimensional finite-element software to check stresses and stiffness in bridge anchorage blocks, heavy equipment pedestals, concrete blockouts, and complex steel connections. Commercial programs return colorful stress contours and a single strain-energy value, yet they almost never guarantee how close that answer is to the true continuous solid. Visual mesh-refinement checks can miss sharp stress concentrations at re-entrant corners, silent force imbalances across element faces, or floating-point roundoff errors on stretched tetrahedra.

  This work gives practicing engineers an independent second check: pairing a conventional displacement model with a stress field that satisfies force balance everywhere, and auditing both through an automated proof checker via `certstruct`. Rather than trusting a black-box solver, the engineer obtains a mathematically guaranteed lower and upper bracket on true strain energy, a certified ceiling on total stress error, and an averaged stress field that halves that error bound. The workflow scales to quarter-million-unknown meshes in under a minute, pinpoints exactly which corner elements need refinement, and requires zero changes to the upstream commercial solver.
]

= 2. Affected Code Provisions & Practice Impact

ASCE 7-22 (rational analysis), Eurocode 2 (EN 1992-1-1, §5.7 continuum FEA), and ASME V&V 10 permit 3D FEA for anchorage zones and D-regions while leaving error verification to the engineer. Table~1 contrasts standard assumptions with what the paper proves.

#captioned-table(
  breakable: false,
  [*Table 1.* Code and practice assumptions versus formally verified 3D FEM results from the companion paper.],
  table(
    columns: (1.12fr, 1.30fr, 1.05fr, 1.13fr),
    align: (left, left, left, left),
    [*Current Code / Practice Assumption*],
    [*What the Paper Proves*],
    [*Quantitative Gap / Risk*],
    [*Engineering Takeaway*],
    [Displacement FEA checked visually by refinement is converged.],
    [Pairing $u_h$ with an exact-$QQ$ equilibrated stress $hat(sigma)$ certifies $L_"dual" <= Pi^* <= U_"primal"$ and error ceiling $eta$.],
    [Coarse 3D $P_2$ meshes carry certified primal error bounds of 51.4% on corners (`fichera_adapt_L0`) and 31.8% on cantilevers (`cant_384`).],
    [Compute a certified dual stress field instead of eyeing contours at re-entrant corners and anchorages.],
    [Floating-point global least-squares equilibration satisfies force balance.],
    [Floating-point solvers retain nonzero residuals; exact-$QQ$ Alfeld repair clears every residual to `0/1` over $QQ$ in Lean~4.],
    [Global FP leaves divergence up to $2.0 times 10^(-8)$ and jumps to $7.3 times 10^(-10)$ on 8:1 slivers (`thin_neck_sliver`).],
    [Audit critical models via `certstruct verify-fem-3d-p2 --instance`; solver drift cannot pass the checker.],
    [Unsplit tetrahedral affine stress recovery works on any 3D mesh.],
    [Unsplit macro-tets are *infeasible* at corners touching orthogonal faces with mismatched shear; 4-subtet Alfeld splits fix it.],
    [Unsplit macro-tets fail on *all* shear-loaded cantilevers and slivers, and degrade bounds 1.073×--1.707× where feasible.],
    [Use 4-child Alfeld stress spaces for 3D solids; never assume unsplit recovery exists at sheared corners.],
    [Extruded 2D plane-stress duals suffice for thick 3D plates.],
    [Shared-instance audits ($nu = 0.4$) prove extruded 2D duals stall under refinement while true 3D Alfeld duals converge.],
    [At 3,072 sub-tets, extruded plane-stress stalls at a 31.8% error bound (2.69× wider bracket) vs. 19.4% (9.7% mid bound) for 3D Alfeld.],
    [Do not certify thick 3D plates with 2D-extruded stresses when out-of-plane stresses ($sigma_(z z), sigma_(x z), sigma_(y z)$) act.],
  ),
)

= 3. How the Mechanism Works (Plain English)

A conventional displacement-based finite-element model enforces *compatibility* (adjacent elements stretch together without tearing or overlapping) but satisfies force equilibrium only in an averaged, weak sense. Because restricting the structure to piecewise-polynomial shapes makes the model artificially stiff, its computed strain energy $E_"low"$ always underestimates the true strain energy $E^*$ of the real continuous solid (for zero support settlement).

To obtain the opposite side of the bracket, the engineer constructs a *statically admissible* stress field $hat(sigma)$ that obeys Newton's force balance point-by-point inside every element ($op("div") hat(sigma) + b = 0$), matches every applied surface traction exactly ($hat(sigma) n = overline(t)$), and transmits equal-and-opposite traction across every internal shared element face—without forcing strains to fit together smoothly. Because relaxing compatibility makes the model artificially flexible, its complementary strain energy $E_"high"$ always overestimates the true energy $E^*$.

@fig:guide-hypercircle illustrates the resulting *Prager--Synge hypercircle* geometry. Measuring stress distance in strain-energy units, the compatibility-based stress $sigma_h$ and the equilibrium-based stress $hat(sigma)$ sit on opposite ends of a diameter $eta = sqrt(2(E_"high" - E_"low"))$, and the exact unknown continuum stress $sigma^*$ is mathematically guaranteed to lie on the sphere between them. Consequently:
- The raw FEM stress error is guaranteed not to exceed $eta$.
- The *midpoint stress* $sigma_m = frac(1, 2)(sigma_h + hat(sigma))$ sits at the center of the sphere, *automatically cutting the guaranteed error bound in half* to $eta_m = eta \/ 2$.
- Each element's local contribution $eta_K^2$ pinpoints exactly where stress error lives, steering adaptive mesh refinement right into re-entrant corners.

#figure(
  image("figures/fig1_prager_synge_hypercircle_geometry.svg", width: 84%),
  caption: [*Plain-English geometry of guaranteed error bracketing.* (a) The exact continuum stress $sigma^*$ must lie on the sphere spanned between the stiff displacement-FEM stress $sigma_h$ and the flexible equilibrated stress $hat(sigma)$. Averaging them to $sigma_m$ moves to the sphere center and halves the guaranteed error radius from $eta$ to $eta\/2$. (b) Area-weighted rational face normals eliminate square roots so an independent verifier checks exact force balance across every face without floating-point drift.],
) <fig:guide-hypercircle>

Why was this rarely done in 3D practice before? First, building an equilibrated symmetric stress tensor on ordinary unsplit tetrahedra hits a geometric brick wall at sheared corners: a single tetrahedron touching two perpendicular exterior faces cannot hold incompatible shear tractions simultaneously. Subdividing each tetrahedron into four internal sub-tetrahedra around its centroid (an *Alfeld split*) adds oblique internal faces that cleanly absorb shear transitions. Second, solving one giant single-threaded global stress-equilibration matrix crosses above 16-worker local equilibration around 1,400 sub-tetrahedra on the unsmoothed cantilever family, whereas solving small overlapping vertex patches locally and repairing floating-point residuals in exact rational arithmetic scales cleanly (@fig:guide-scaling) while sitting within 1.007×--1.025× of the floating-point global numerical comparator on principal smoothed examples (1.073×--1.088× on controls). Compiling the verifier from Lean~4 (`certcheckfem3d_p2`, via `certstruct`) means the engineer trusts only the lightweight checker bound to the physical instance—not the mesh generator, sparse solver, or Python scripts.

#figure(
  image("figures/fig5_3d_global_comparison_and_scaling.svg", width: 86%),
  caption: [*Accuracy and scaling in real 3D models.* (a) Local Alfeld certification (solid) tracks the floating-point global numerical comparator (hollow), whereas unsplit tets ($times$) fail on cantilevers and extruded 2D duals ($star$) stall. (b) Adaptive 3D Fichera refinement (168 to 1,048 sub-tets) stays within 1.007×--1.018× of the numerical comparator (10.7% certified midpoint error bound). (c) On the unsmoothed cantilever family, single-threaded global sparse LU crosses above 16-worker local equilibration near $approx 1,400$ sub-tets (48.8M nonzeros at 3,072), while local Alfeld scales smoothly to 50,400 sub-tets (245,889 DOFs, 6.05% midpoint error bound, 33.9 s check).],
) <fig:guide-scaling>

= 4. Worked Real-Unit Structural Example

*Structure and Loading.* Consider a monolithic Type 304 stainless-steel cantilevered bridge-bearing anchorage corbel projecting $L = 4.0 "m"$ (13.12 ft) from a rigid pier wall ($x = 0$), with square cross-section $b = 2.0 "m"$ wide by $h = 2.0 "m"$ deep ($6.56 "ft" times 6.56 "ft"$). The steel has linear-elastic properties $E = 192.0 "GPa"$ (27,850 ksi), shear modulus $G = 72.0 "GPa"$ (10,440 ksi), Poisson's ratio $nu = 1\/3$, and unit weight $gamma = 78.4 " kN/m"^3$ (499 pcf). Under self-weight gravity ($b_z = -78.4 " kN/m"^3$, total dead weight $W = 1,254.4 "kN" = 282.0 "kips"$) combined with a uniform transverse service shear traction $overline(t)_y = -39.2 "kPa"$ ($-5.69 "psi"$) on the $4.0 " m"^2$ free end face (total lateral shear $V_y = 156.8 "kN" = 35.25 "kips"$), the corbel maps by exact linear-elastic dimensional similitude ($L_0 = 2.0 "m"$, stress scale $q_0 = 39.2 "kPa"$, stiffness scale $G = 72.0 "GPa"$, energy scale $U_"scale" = (q_0^2 \/ G) L_0^3 = 0.170738 "J"$) directly onto the paper's verified unstructured 3D $P_2$ cantilever suite (`cantilever_3d_p2_*`).

*Standard Practice vs. Certified `certstruct` Workflow.* A conventional engineer runs a quadratic tetrahedral ($P_2$) displacement FEA at 1,296 sub-tetrahedra (6,771 DOFs) and obtains a single strain energy $E_"low" = 14.356 "J"$ ($10.59 "ft" dot "lbf"$). Without a certified dual stress field, the engineer has no proof whether the global stress error is 2% or 25%. Attempting stress recovery on the 324 unsplit parent macro-tetrahedra fails completely because 6 corner edges along the free end carry incompatible shear boundary conditions ($sigma_(x y) = -39.2 "kPa"$ vs. $sigma_(y x) = 0$). Running the Alfeld exact-$QQ$ pipeline and auditing via `certstruct verify-fem-3d-p2 --instance` yields the certified progression in Table~2.

#captioned-table(
  breakable: false,
  [*Table 2.* Certified strain-energy brackets and relative global stress error bounds for the $4.0 "m" times 2.0 "m" times 2.0 "m"$ stainless-steel cantilever corbel ($E = 192 "GPa"$, $nu = 1\/3$, $W = 1,254.4 "kN"$, $V_y = 156.8 "kN"$).],
  table(
    columns: (1.55fr, 0.72fr, 0.90fr, 0.90fr, 0.75fr, 0.75fr, 0.78fr),
    align: (left, right, right, right, right, right, right),
    [*3D Mesh / Method*],
    [*$P_2$ DOFs*],
    [*Primal $E_"low"$ (J)*],
    [*Dual $E_"high"$ (J)*],
    [*Primal Bnd.*],
    [*Midpt. Bnd.*],
    [*Lean Check*],
    [Coarse 48 sub-tets (smoothed)],
    [315],
    [12.715],
    [20.080],
    [76.11%],
    [38.05%],
    [0.05 s],
    [Medium 384 sub-tets (smoothed)],
    [2,115],
    [14.051],
    [15.470],
    [31.77%],
    [15.89%],
    [0.29 s],
    [Design 1,296 sub-tets (smoothed)],
    [6,771],
    [14.356],
    [15.026],
    [21.61%],
    [*10.81%*],
    [0.96 s],
    [Fine 50,400 sub-tets ($n_"sm"=0$)],
    [245,889],
    [14.617],
    [14.831],
    [12.10%],
    [*6.05%*],
    [33.93 s],
    [Unsplit macro-tets (any mesh)],
    [—],
    [—],
    [*Infeasible*],
    [—],
    [—],
    [Rejected],
  ),
)

At the fine 50,400-sub-tet mesh, the true continuum strain energy is mathematically trapped inside $E^* in [14.617, 14.831] "J"$ (bracket half-width 0.73%), and using the midpoint stress field $sigma_m$ guarantees a global energy-norm stress error of at most *6.05%* with exact `0/1` equilibrium and traction balance across all 50,400 elements (842.6 MB peak RAM). Similarly, on a 4.0 m cube re-entrant notched blockout (2.0 m corner cutout, 940.8 kN top load + self-weight; `fichera_3d_adaptive_L0..L5`), six rounds of indicator-driven adaptive refinement cut the certified midpoint stress error bound from 25.69% to *10.69%* ($E^* in [2.461, 2.574] "J"$) using just 1,048 sub-tets (0.63 s check).

= 5. Actionable Engineering Checklist & Model Limitations

== What Engineers Can Act On Today
1. *Audit critical 3D solid FEA models with a dual stress bracket:* Export geometry, compliance, BCs, and displacements to `.instance.json` and run `certstruct verify-fem-3d-p2 --instance` for a solver-independent energy bracket and stress-error ceiling.
2. *Use the midpoint stress field $sigma_m = frac(1,2)(sigma_h + hat(sigma))$ for design checks:* It immediately halves the certified energy-norm error bound relative to raw primal FEM stress without refining the mesh.
3. *Drive adaptive refinement with local indicators $eta_K^2$ at re-entrant corners:* Concentrate mesh density where local compatibility--equilibrium mismatch peaks rather than uniformly refining the whole 3D solid.
4. *Check bounded-domain static limit loads with `certchecklimit`:* For associated plastic collapse (`certstruct verify-limit --instance`), exact-$QQ$ post-projected SOCP stresses certify zero-residual static lower bounds (98.9% of Prandtl on 2D von Mises; 96.3% on 2D Mohr--Coulomb).
5. *Verify rigid-body equilibrium on roller or free-body submodels:* Ensure loads perform zero net work against unconstrained rigid modes; the exact-$QQ$ boundary-reaction stage flags any imbalance explicitly.

== Exact Simplifying Assumptions & Scope Limitations
- *Small-strain linear elasticity:* Primary Prager--Synge brackets apply to linear-elastic solids with small displacements—not buckling, contact separation, cracking, or yielding (aside from the separate static limit checker in Appendix C).
- *Global energy norm, not pointwise peak stress:* The bound $eta$ controls global compliance energy error $norm(sigma^* - sigma_h)_(C^(-1))$, not infinite pointwise stress at a sharp corner; local quantities of interest require an adjoint dual solve.
- *External geometric realization & Korn coercivity:* Lean~4 proves every discrete algebra and variational theorem unconditionally; lifting the mesh bracket to the continuous 3D solid assumes a valid non-overlapping polyhedral domain satisfying Korn's inequality.
- *Compiled runtime & limit-analysis scope:* Executing `certcheckfem3d_p2` trusts the Lean~4 runtime, GMP, and JSON wrapper (96 audited core theorems out of 137 public + 76 private decls, 0 `sorry`, standard axioms only). Separately, `certchecklimit` certifies static lower bounds on finite boxes under *associated* flow ($psi = phi$), not non-associated soils ($psi < phi$, Paper~11) or semi-infinite half-spaces.

= 6. Notation & Physical Units

#captioned-table(
  breakable: false,
  [*Table 3.* Physical symbols and units used in this engineering guide.],
  table(
    columns: (0.76fr, 2.34fr, 0.90fr),
    align: (center, left, left),
    [*Symbol*], [*Plain-English Engineering Meaning*], [*Physical Units*],
    [$C, S$], [Elastic stiffness tensor ($C$) and compliance tensor ($S = C^(-1)$)], [Pa (psi); $"Pa"^(-1)$],
    [$E, G, E_"low", E_"high"$], [Young's/shear moduli ($E, G$) and certified strain-energy bounds], [GPa (ksi); J ($"ft" dot "lbf"$)],
    [$L, L_0, L_"dual", U_"primal"$], [Span/scale lengths ($L, L_0$) and potential-energy bounds ($L_"dual", U_"primal"$)], [m (ft); J ($"ft" dot "lbf"$)],
    [$P_2$], [Quadratic 10-node tetrahedral finite element (4 corners + 6 midpoints)], [—],
    [$V_y, W$], [Total transverse end shear force and total dead self-weight], [kN (kips)],
    [$b, h, b_z, overline(t)$], [Section width/depth ($b, h$), body force density ($b_z$), and surface traction ($overline(t)$)], [m; $"kN/m"^3$; kPa],
    [$m, n_"sm"$], [Count of 4-child Alfeld sub-tetrahedra ($m$) and smoothing passes ($n_"sm"$)], [—],
    [$u_h, u^*$], [Displacement-FEM approximation and exact continuum displacement field], [m (in.)],
    [$gamma$], [Material unit weight], [$"kN/m"^3$ (pcf)],
    [$eta, eta_m$], [Prager--Synge energy-norm error bound ($eta$) and midpoint bound ($eta\/2$)], [$"J"^(1\/2)$ (or %)],
    [$lambda, mu, nu$], [Lamé constants ($lambda, mu = G$) and Poisson's ratio ($nu$)], [GPa (ksi); —],
    [$sigma_h, hat(sigma), sigma_m, sigma^*$], [Primal FEM, equilibrated dual, midpoint, and exact continuum stresses], [MPa (ksi)],
  ),
)

#callout("Companion Reference.")[
  For full mathematical proofs (96 audited core Lean~4 theorems out of 137 public + 76 private decls in `ContinuumFEM`, 0 `sorry`), exact 10-node $P_2$ polynomial Green identities, the 22-benchmark numerical-comparator vs. Alfeld vs. unsplit-macro comparison, 36/36 tamper-rejection audits, and the associated continuum static limit-analysis extension, see the full research paper (`paper.pdf`) and the zero-trust CLI/SDK `certstruct` (`certcheckfem3d_p2`, `certchecklimit`).
]
