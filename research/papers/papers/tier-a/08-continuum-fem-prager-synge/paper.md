# Exact-Rational Prager–Synge Error Certification for Unstructured 3D Linear Elasticity via Alfeld $H(\mathrm{div})$ Stress Reconstruction

**Federico Carrone¹˒², Bautista Chesta¹˒², and Diego Kingston¹˒²**

*¹ Facultad de Ingeniería, Universidad de Buenos Aires, Buenos Aires, Argentina*  
*² Stabileo*

---

## Abstract

We develop an exact-rational, Lean 4–certified Prager–Synge error-bounding framework for unstructured three-dimensional quadratic ($P_2$) tetrahedral elasticity that drives 6-level adaptive Rivara refinement on the 3D Fichera corner from `51.39%` down to `21.37%` relative primal error (midpoint `10.69%`, $168 \to 1{,}048$ sub-tetrahedra) and replays up to `50,400` unstructured 3D Alfeld sub-tetrahedra (`245,889` $P_2$ DOFs) in `33.930` s compiled verification time (`86.08` s end-to-end, `842.6` MB peak RSS). Decoupling untrusted floating-point computation from formal soundness, an external solver reconstructs strongly symmetric piecewise-affine $H(\mathrm{div})$ stresses on 4-subtetrahedron Alfeld splits via local vertex-patch equilibration and eliminates all equilibrium and traction-jump residuals to exact `0/1` over $\mathbb{Q}$ via an exact-rational Boundary-Reaction solve ($R q = -r$), additive BFS routing, and a Double-Piola reference inverse (denominator $\mathrm{LCM} = 8$). A machine-checked hybrid checker binds each certificate to an independent problem instance, audits exact-$\mathbb{Q}$ equilibrium, odd-permutation face-normal reversal ($\nu' = -\nu$), six-node corner/midpoint ID continuity, $O(m \cdot d_{\max})$ codimension-1 manifold incidence, and $6\times 6$ $LDL^\top$ compliance positive definiteness, and accumulates global energy enclosures in outward-rounded fixed-scale dyadic intervals (`FixIv`)—establishing guaranteed continuum error and strain-energy brackets conditional on external non-overlapping polyhedral realization and Sobolev/Korn lifting. In a head-to-head benchmark against an independent global compliance-weighted constrained least-squares 3D equilibrator on the exact frozen snapped $u_h$ and instances, our local Alfeld certified duals sit within numerical ratios $1.007\text{–}1.025\times$ of the global best-in-space optimum across Fichera ($1.0165\times$), cantilever ($1.0135\times$), thin-neck sliver ($1.0090\times$), and cubic Navier ($1.0249\times$), eliminate floating-point residuals ($10^{-14}\text{–}2.0\times 10^{-8}$) to exact zero, and beat global sparse direct LU in equilibration time above $\approx 1{,}400$ sub-tetrahedra (`1.36` s vs. `4.13` s and `48.8`M LU nonzeros at `3,072` sub-tets). Meanwhile, the unsplit macro-tet strongly symmetric space is algebraically infeasible on all shear-loaded cantilevers and the thin-neck sliver due to single-tet orthogonal-Neumann corner shear-symmetry contradictions (cross-checked numerically via Farkas left-nullspace witnesses $\|A^\top y\|_2 \le 2.5\times 10^{-13}$, $y^\top d > 0$) and degrades by $1.08\text{–}1.71\times$ (locking to $O(h^{1.24})$ on cubic Navier) even where feasible. Appendices document 2D $P_2$ / 3D $P_1$ baseline controls, the extruded plane-stress negative control and tamper suite, and a conditional mesh static limit-analysis reuse of the same $H(\mathrm{div})$ equilibrium kernel.

---

## Literature Positioning: 3D Alfeld Stress Spaces (96 Broken vs. 42 Conforming)

Piecewise-affine strongly symmetric $H(\mathrm{div})$ stress spaces on 3D Alfeld splits are well established in the literature (Christiansen–Gopalakrishnan–Guzmán–Hu 2024, `arXiv:2009.07744`; Gopalakrishnan–Guzmán–Lee 2025, `arXiv:2403.13189`; Ern–Vohralík 2015, 2020 `arXiv:1701.02161`; Ern–Guzmán–Potu–Vohralík 2026). On a single macro-tetrahedron $K^{\mathrm{Alfeld}}$, the 4-child broken affine symmetric representation has **96 raw coefficients** ($4 \times 4 \times 6$), while enforcing the 54 linearly independent normal-traction continuity rows across the 6 internal Alfeld faces cuts out the classical **42-dimensional internally conforming local Alfeld stress space** ($96 - 54 = 42$). Our contribution is not inventing a new 3D finite element, but turning this known 3D strongly symmetric Alfeld stress space into exact-$\mathbb{Q}$, instance-bound, independently machine-checkable Prager–Synge error bounds under explicit continuum hypotheses, backed by a deterministic exact-$\mathbb{Q}$ repair algorithm and head-to-head global/unsplit-macro benchmarking.

---

## Unified Acceptance Theorem, Korn Coercivity, and Exact Lean Audit Map

- **Korn coercivity vs. load compatibility:** On pure-Neumann ($\Gamma_D = \emptyset$, rank 0) or roller-symmetry (rank 5) domains, Korn coercivity of $B(u,v) = a(Au, Av)$ on the quotient Hilbert space $V = H^1_D(\Omega;\mathbb{R}^3)/\mathrm{RM}_D$ is a geometric/functional property of $(\Omega, \Gamma_D)$ independent of the load $\ell$, whereas rigid-body load compatibility ($\ell(w) = 0\ \forall w \in \mathrm{RM}_D$) is the necessary and sufficient condition for $\ell$ to descend uniquely to $V^*$.
- **Unified End-to-End 3D $P_2$ Acceptance Theorem (`checkFEM3DP2WithInstance_sound`):** Accepting $(\mathcal{I}, \mathcal{C})$ guarantees inside Lean 4's kernel (`{Classical.choice, Quot.sound, propext}` only, 96 core theorems, zero `sorry`): (1) propositional binding $\mathcal{C}.\mathrm{toInstance} = \mathcal{I}$ and `meshMatchesInstance` $\mathcal{I}$ $M$, SPD $6\times 6$ $LDL^\top$ compliance ($CS = I_6$), $V_6 > 0$, $2 m_e = v_i + v_j$, odd-permutation interior face pairings ($\nu' = -\nu$) with matching global corner **and** edge-midpoint IDs, strict codimension-1 manifold incidence (`ValidFaceIncidence3DP2`: boundary mult. 1, interior mult. 2), kinematic admissibility, and exact-$\mathbb{Q}$ zero-residual equilibrium/jump/Neumann BCs; (2) outward-rounded `FixIv` ($S = 44$) discrete energy enclosures $L_{\mathrm{dual}} \le \Pi_{\mathrm{dual}}$, $\Pi_h \le U_{\mathrm{primal}}$, $\eta^2 \le \bar{\eta}^2$; (3) guaranteed continuum brackets $L_{\mathrm{dual}} \le \Pi^* \le U_{\mathrm{primal}}$, $\|\sigma^* - \iota\sigma_h\|_{C^{-1}}^2 \le \bar{\eta}^2$, $\|\sigma^* - \iota\hat{\sigma}\|_{C^{-1}}^2 \le \bar{\eta}^2$, and $\|\sigma^* - \frac{1}{2}\iota(\sigma_h + \hat{\sigma})\|_{C^{-1}} \le \frac{1}{2}\sqrt{\bar{\eta}^2}$ conditionally on external non-overlapping polyhedral realization and Korn/Sobolev lifting; and (4) fixed dyadic denominator $2^S$ prevents global LCM blowup but does not theoretically bound total bit complexity (audited empirically), while compiled CLI execution trusts the Lean 4 compiler/runtime, GMP, JSON parser, and formatter.

### Exact Lean Checker-to-Lemma Traceability (`ContinuumFEM/HybridVerifier3D.lean` & `Tet3DP2.lean`)

| Checker Predicate (`HybridVerifier3D.lean`) | Exact Audit Condition | Discharged Proof Obligation |
|---|---|---|
| `checkCompliance3DRat` | $S = L \mathrm{diag}(d) L^\top$, $d_k > 0$, $C S = I_6$ | `compliance3d_ldlt_pd` |
| `checkTetValidHybrid3D` (L220–233) | Bounds, $V_6 > 0$, exact midpoints $2 m_e = v_i + v_j$ | `vol_pos`, `mid_geom` in `TetMesh3DP2` |
| `checkTetEquilHybrid3D` (L250–258) | $\sum_k \hat{\sigma}_t^{(k)} \nu_k = V_6 b_t$ over $\mathbb{Q}$ | `elem_div` $\to$ `tet_p2_divergence_identity` |
| `checkHalfFaceHybrid3D` (L262–320) | Odd perm, **6-node corner+mid ID eq.** (L289–294), $t+t'=0$, BCs | `cross3D_odd_perm_neg`, `mesh3d_p2_interelement_traction_cancellation` |
| `checkValidFaceIncidenceHybrid3D` (L354–375) | Vertex-bucketed mult. 1 (bnd) / 2 (int), $O(m \cdot d_{\max})$ | `ValidFaceIncidence3DP2`, `NoHiddenInteriorFaces3D` |
| `compEnergiesHybrid3D` (L539–595) | Local exact-$\mathbb{Q}$ $\sigma_h - \hat{\sigma}$, outward `FixIv` ($S = 44$) | `compEnergiesHybrid3D_sound` |
| `checkFEM3DP2WithInstance` (L622–623) | `cert.toInstance == inst` + all above | `checkFEM3DP2WithInstance_sound` |

---

## Main 3D Results: Head-to-Head Global vs. Local Alfeld vs. Unsplit Macro (`v4_3d_global_comparison.json`)

All runs below compare on the **exact frozen snapped $u_h$ and serialized instance** (`inst_sha256`, `uh_sha256`); shared primal FEM solve time $T_{\mathrm{FEM}}$ is reported separately, and $T_{\mathrm{cert}} = T_{\mathrm{Af,fp}} + T_{\mathrm{proj}} + T_{\mathrm{ser}} + T_{\mathrm{Lean}}$.

| 3D Benchmark | $m$ (sub) | $T_{\mathrm{FEM}}$ | $\eta_{\mathrm{global}}$ | $T_{\mathrm{gl,fp}}$ | FP Res (div / jmp) | $\eta_{\mathrm{Alfeld}}$ | $\eta_{\mathrm{Af}}/\eta_{\mathrm{gl}}$ | $T_{\mathrm{Af,fp}}$ | $T_{\mathrm{proj}}+T_{\mathrm{Ln}}$ | $T_{\mathrm{cert}}$ | Unsplit Macro ($M=m/4$) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `fichera_adapt_L0` | 168 | 0.02 s | 1.3205 | 0.046 s | 1e-13 / 3e-14 | 1.3293 | **1.0067×** | 0.40 s | 0.11+0.12 s | 0.63 s | $\eta=1.5720$ (`1.190×`, 0.03 s) |
| `fichera_adapt_L5` | 1,048 | 0.06 s | 0.5645 | 0.581 s | 3e-13 / 3e-14 | 0.5738 | **1.0165×** | 2.52 s | 0.72+0.63 s | 3.88 s | $\eta=0.6074$ (`1.076×`, 0.19 s) |
| `cubic_navier_192` | 192 | 0.02 s | 0.3946 | 0.070 s | 5e-14 / 8e-15 | 0.3982 | **1.0092×** | 0.55 s | 0.14+0.15 s | 0.84 s | $\eta=0.4769$ (`1.209×`, 0.04 s) |
| `cubic_navier_1536` | 1,536 | 0.10 s | 0.1186 | 2.042 s | 8e-14 / 4e-15 | 0.1215 | **1.0249×** | 4.52 s | 1.22+1.06 s | 6.82 s | $\eta=0.2024$ (**`1.707×`**, 1.76 s) |
| `cantilever_1296` ($n_{\mathrm{sm}}=2$) | 1,296 | 0.07 s | 2.7653 | 1.419 s | 1e-11 / 8e-13 | 2.8027 | **1.0135×** | 3.34 s | 1.09+0.96 s | 5.41 s | **INFEAS** ($\|A^\top y\|=3\text{e-}15$, 6 crn) |
| `thin_neck_sliver` | 768 | 0.04 s | 47.871 | 1.037 s | **2e-08 / 7e-10** | 48.301 | **1.0090×** | 1.81 s | 0.53+0.52 s | 2.87 s | **INFEAS** ($\|A^\top y\|=3\text{e-}13$, 4 crn) |
| `negctrl_L1_384` | 384 | 0.03 s | 0.6254 | 0.207 s | 4e-12 / 3e-13 | 0.6712 | 1.0732× | 0.99 s | 0.26+0.26 s | 1.51 s | $\eta=0.6733$ (`1.077×`); Ext `1.307×` |
| `negctrl_L2_3072` | 3,072 | 0.21 s | 0.3877 | **8.339 s** | 2e-11 / 8e-13 | 0.4216 | 1.0876× | **8.28 s** | 2.18+1.80 s | 12.28 s | $\eta=0.4158$ (`1.073×`); Ext `1.783×` |
| `cant_scale_384` ($n_{\mathrm{sm}}=0$) | 384 | 0.03 s | 4.0553 | 0.118 s | 1e-11 / 1e-12 | 5.8267 | 1.4368× | 0.50 s | 0.28+0.29 s | 1.07 s | **INFEAS** ($\|A^\top y\|=4\text{e-}15$, 4 crn) |
| `cant_scale_1296` ($n_{\mathrm{sm}}=0$) | 1,296 | 0.07 s | 2.7653 | 0.712 s | 1e-11 / 8e-13 | 4.0193 | 1.4535× | 0.76 s | 1.05+0.95 s | 2.77 s | **INFEAS** ($\|A^\top y\|=3\text{e-}15$, 6 crn) |
| `cant_scale_3072` ($n_{\mathrm{sm}}=0$) | 3,072 | 0.22 s | 2.2033 | **4.134 s** | 2e-11 / 8e-13 | 3.1726 | 1.4399× | **1.36 s** | 2.52+2.17 s | 6.09 s | **INFEAS** ($\|A^\top y\|=3\text{e-}15$, 8 crn) |
| `pure_neumann_rank0` | 24 | 0.01 s | 0.0000 | 0.010 s | 5e-16 / 2e-16 | 0.0000 | **1.0000×** | 0.06 s | 0.01+0.04 s | 0.11 s | FEAS: $\eta=0.0000$ (0.01 s) |

### Adaptive 3D Fichera (`L0..L5`) & 50,400-Sub-Tet Scaling (`v4_3d_verified_results.json`, `v4_3d_scaling_results.json`)

| 3D $P_2$ Benchmark | Sub-Tets | $P_2$ DOFs | Bits (N/D) | Primal $\eta$ | Mid $\eta_m$ | FEM | Equil | Proj | Check | RSS |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `quad_analytic_exact` | 48 | 315 | 6 / 3 | **0.00%** | **0.00%** | 0.00 s | 0.00 s | 0.00 s | 0.052 s | 82 MB |
| `quad_solved_48` | 48 | 315 | 41 / 38 | 0.41% | **0.20%** | 0.01 s | 0.12 s | 0.06 s | 0.057 s | 82 MB |
| `roller_sym_rank5` | 192 | 1,095 | 2 / 1 | **0.0000%** | **0.0000%** | 0.02 s | 0.46 s | 0.10 s | 0.105 s | 86 MB |
| `fichera_adapt_L0` | 168 | 981 | 38 / 38 | 51.39% | 25.69% | 0.02 s | 0.40 s | 0.11 s | 0.124 s | 86 MB |
| `fichera_adapt_L2` | 320 | 1,752 | 40 / 41 | 34.34% | 17.17% | 0.02 s | 0.73 s | 0.21 s | 0.210 s | 89 MB |
| `fichera_adapt_L4` | 752 | 3,930 | 41 / 42 | 25.39% | 12.69% | 0.04 s | 1.80 s | 0.50 s | 0.463 s | 92 MB |
| `fichera_adapt_L5` | **1,048** | 5,484 | **43 / 44** | 21.37% | **10.69%** | 0.06 s | 2.52 s | 0.72 s | **0.630 s** | 95 MB |
| `cant_scale_384` | 384 | 2,115 | 95 / 91 | 45.42% | 22.71% | 0.03 s | 0.50 s | 0.28 s | 0.288 s | 86 MB |
| `cant_scale_1296` | 1,296 | 6,771 | 121 / 119 | 30.99% | 15.50% | 0.07 s | 0.76 s | 1.05 s | 0.950 s | 101 MB |
| `cant_scale_3072` | 3,072 | 15,651 | 114 / 115 | 24.37% | 12.19% | 0.22 s | 1.36 s | 2.52 s | 2.174 s | 137 MB |
| `cant_scale_10368` | **10,368** | 51,555 | **104 / 100** | 17.97% | **8.99%** | 0.73 s | 3.82 s | 8.66 s | **7.181 s** | 257 MB |
| `cant_scale_50400` | **50,400** | **245,889** | **101 / 98** | 12.10% | **6.05%** | 6.09 s | 17.45 s | 28.12 s | **33.930 s** | 843 MB |

### Validation Audits

- **Cubic Navier analytic fidelity:** Body load $b \equiv 0$ matches the harmonic divergence-free cubic Navier PDE identically (`max|b| = 0`), and every boundary corner and midpoint matches $u^*(x) = (x^3 - 3xy^2, y^3 - 3yz^2, z^3 - 3zx^2)$ exactly (`0.0`); because `FEMInstance3DP2` represents boundary traces in piecewise-quadratic $P_2$, the serialized Dirichlet datum is the exact rational nodal $P_2$ interpolant of $u^*$ (boundary-face centroid gap relative to the $P_3$ trace decays as $O(h^3)$: $9.26\times 10^{-2} \to 1.16\times 10^{-2} \to 1.45\times 10^{-3}$), and Theorem 1 holds exactly for that serialized $P_2$ boundary datum.
- **Live six-node duplicate-midpoint-ID tamper regression test:** Cloning interior midpoint node `29` (exact coords `(1/2, 1, 1)`) of `cantilever_3d_p2_48` to node `105` with identical coordinates and rewiring only tet `0` face `1` (opposite mate tet `1` face `0`, `perm = [0, 2, 1]`) consistently in **both** certificate and instance bypasses `cert.toInstance == inst`, `checkTetValidHybrid3D`, `checkValidFaceIncidenceHybrid3D`, and `checkTetEquilHybrid3D`, yet `.lake/build/bin/certcheckfem3d_p2 --instance` rejects both the identical-$u_h$ and perturbed-$u_h$ variants with exit code `1` via `checkHalfFaceHybrid3D` (lines 292–294).

---

## Appendices A–C (Baselines, Extruded Control & Tamper Suite, Conditional Limit Analysis)

- **Appendix A (2D $P_2$ & 3D $P_1$ controls):** Exact-$\mathbb{Q}$ 2D $P_2$ recovers `0.00%` on the Irons patch test and `8.25%` midpoint on Cook's membrane (`36.6–67.3` ms); dyadic FVS Airy 2D $P_2$ ($S=32$, `36–38` bits) scales to `16,384` tris (`0.42%` cantilever midpoint in `52.25` s) and `12,288` tris (`2.90%` L-bracket midpoint in `35.16` s); extruded 3D $P_1$ ($S=28$) reaches `6,144` tets in `187.49` s ($\approx 30.5$ ms/tet).
- **Appendix B (Extruded control & tamper suite):** On shared 3,072-sub-tet `negctrl_L2`, true 3D Alfeld cuts bracket width $2.69\times$ over extruded plane stress (`19.41%` vs. `31.82%`; global Alfeld optimum `17.85%`). `scripts/verify-certs-fem.sh` replays 36/36 committed certificates, rejects 36/36 adversarial tampers (exit 1), and accepts 2/2 opposite-sheet compression controls (exit 0), complemented by the duplicate-midpoint-ID regression test.
- **Appendix C (Conditional mesh static limit analysis):** Reusing `MeshEquilibrated`/`Mesh3DEquilibrated` with square-root-free convex yield cones (`certchecklimit --instance`) certifies six conditional bounded-box mesh static lower bounds (`unit_cube_3d_vm` `1.000000`, 2D vM `5.084157`, 2D MC `16.939779`, 2D gravity MC `17.510131`, 3D 768-tet vM `4.027329`, 3D 768-tet DP `9.278875`, static lower bounds only, valid under associated normality only and not non-associated $\psi < \phi$ or semi-infinite half-spaces) in `0.054–0.382` s.

---

## Deterministic Reproducibility

- Axiom audit & committed replay: `lake build ContinuumFEM certcheckfem certcheckfem_fast certcheckfem3d certcheckfem3d_p2 certchecklimit`, then `papers/08-continuum-fem-prager-synge/scripts/check-axioms.sh` and `scripts/verify-certs-fem.sh`.
- Core/scaling 3D Alfeld suites: `python3 papers/08-continuum-fem-prager-synge/code/generate_v4_3d_benchmarks.py core|scaling`.
- Independent global 3D comparator, unsplit-macro audit, cubic Navier audit, and duplicate-midpoint regression test: `python3 papers/08-continuum-fem-prager-synge/code/benchmark_3d_global_equil.py` (writes `code/v4_3d_global_comparison.json`).
