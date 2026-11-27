# One Pairing, All of Structural Mechanics
### From Virtual Work and Lorentz Cones to Lean-Certified 3D Buildings and Reinforced Concrete Design

*Stabileo Research · 2026-11-27 · Machine-checked in Lean 4 (`v4.34.1`, Mathlib `v4.34.1`)*

> **Scope & integrity notice:** This paper formalizes the deductive core of **rational structural mechanics** and compiles its conic duality branch into an executable verifier checked on real 3D buildings and reinforced-concrete stress fields. It does **not** claim to derive empirical material laws, ductility limits, geotechnical hazards, or building-code clauses from pure mathematics; Section 4 states that boundary explicitly.

---

## 1. One Pairing and an Honest Boundary

A civil engineering curriculum teaches statics, kinematic indeterminacy, Betti–Maxwell reciprocity, minimum potential energy, finite-element discretization bounds, plastic collapse, cyclic shakedown, strut-and-tie design, masonry thrust lines, and elastic buckling as separate subjects. Mathematically, they are specializations of **one linear compatibility map, one dual pairing, and convex / Lorentz-cone geometry**:

1. **Compatibility & Rigid-Body Invariance ($SE(3)$):** a linear map $B : U \to E$ from displacements $u \in U$ to strains/deformations $\varepsilon \in E$, whose kernel $\ker B$ is the space of rigid-body motions.
2. **One Bilinear Pairing (Virtual Work):** forces $f$ and stresses $\sigma$ pair via
   $$\langle B u, \sigma \rangle_E = \langle u, B^* \sigma \rangle_U \qquad \forall u \in U,\ \sigma \in E^*.$$
3. **Positive Energy Metric & Self-Dual Lorentz Cones:** either a symmetric positive-definite compliance inner product $\langle \sigma, \tau \rangle_{\mathbb{C}^{-1}}$ (linear elasticity and continuum error bounds) or convex yield / capacity constraints built from the self-dual Lorentz (second-order) cone
   $$\mathcal{Q}_{1+k} = \Big\{(t, v) \in \mathbb{R} \times \mathbb{R}^k \;\Big|\; t \ge 0 \;\land\; \sum_{j=1}^k v_j^2 \le t^2\Big\}.$$

Crucially, civil engineering splits into **three layers** that must never be conflated:

| Layer | Examples | Forced by math? | Treatment here |
|---|---|---|---|
| **1. Rational Mechanics** | Equilibrium, Maxwell–Calladine, reciprocity, energy principles, Prager–Synge error bounds, limit analysis, shakedown, buckling | **Yes** | Proved in Lean 4 ([`DualCore.lean`](../../verify/Certify/DualCore.lean), [`ConicSound.lean`](../../verify/Certify/ConicSound.lean)) |
| **2. Empirical Matter & Hazards** | Concrete strength $f'_c$, cracking/ductility, steel yield $f_y$, soil friction $\phi$, wind/seismic ground motions | **No** | Enters explicitly as **material capacity intervals** $\beta_q \in [\beta_q^{\text{lo}}, \beta_q^{\text{hi}}]$ and non-certified empirical preconditions |
| **3. Building Codes** | CIRSOC 201/301, ACI 318, AISC 360, Eurocode 2/3, anchorage & detailing rules | **No** | Simplified via certified stress-field/limit-analysis design + Executable Design-Code IR ([`high_leverage_solver_and_product_plan.md`](high_leverage_solver_and_product_plan.md)) |

---

## 2. The Machine-Checked Theorem Spine (`DualCore.lean` & `ConicSound.lean`)

Every theorem below is machine-checked in Lean 4 (`v4.34.1`) with **zero `sorry`**, **zero `native_decide`**, **zero `@[implemented_by]`/`@[extern]`**, and depends **only** on Lean's three standard axioms (`propext`, `Classical.choice`, `Quot.sound`), audited automatically by [`verify/scripts/check-axioms.sh`](../../verify/scripts/check-axioms.sh) (`1162 Certify constants, 490 theorems`).

### Pillar A — Linear Statics, Mechanisms, Energy & Continuum Error (`verify/Certify/DualCore.lean`)

1. **Equilibrium = Adjoint of Compatibility** (`virtual_work_iff_equilibrium`):
   $$\big(\forall u,\ \langle B u, \sigma \rangle = \langle u, f \rangle\big) \iff B^\top \sigma = f.$$
   Specializes Stabileo's production constrained-model virtual work theorem (`Certify.virtual_work` in [`EndToEnd.lean`](../../verify/Certify/EndToEnd.lean)).
2. **Global Equilibrium & Rigid-Body Nullspace** (`rigid_motion_equilibrium_necessary`, `stiffness_annihilates_rigid`):
   $$B \rho = 0 \;\land\; B^\top \sigma = f \implies \langle \rho, f \rangle = 0, \qquad B \rho = 0 \implies (B^\top C B)\rho = 0.$$
   Forces $\sum F = 0, \sum M = 0$ on admissible loads and rigid-body annihilation of every element and global stiffness matrix.
3. **Maxwell–Calladine Index Theorem** (`maxwell_calladine`):
   $$\dim(\ker B) + m = \dim(\ker B^\top) + n \quad\Longleftrightarrow\quad n_{\text{mechanisms}} - n_{\text{self-stress}} = n_{\text{DOF}} - n_{\text{members}}.$$
4. **Betti–Maxwell Reciprocity & Minimum Potential Energy** (`betti_reciprocity`, `min_potential_energy`):
   For symmetric $C \succeq 0$ and $K = B^\top C B$: if $K u_1 = f_1$ and $K u_2 = f_2$, then $\langle u_1, f_2 \rangle = \langle u_2, f_1 \rangle$; and for every displacement $u$,
   $$\Pi(u) = \Pi(u^*) + \tfrac{1}{2}\langle B(u - u^*), C B(u - u^*) \rangle \ge \Pi(u^*).$$
5. **Continuous / Hilbert-Space Prager–Synge Hypercircle & Combined Total Error** (`prager_synge_pythagoras`, `prager_synge_hypercircle_center`, `total_continuum_algebraic_bound`):
   In *any* real inner-product space $H$ (finite-dimensional **or** infinite-dimensional continuum stress space $L^2(\Omega; \mathbb{R}^{3\times 3}_{\text{sym}})$ with compliance dot product $\langle \sigma, \tau \rangle_{\mathbb{C}^{-1}}$), if the compatible error $\sigma^* - \sigma_h$ is orthogonal to the equilibrated error $\sigma^* - \hat\sigma$ (Virtual Work), then Pythagoras holds identically:
   $$\|\sigma^* - \sigma_h\|^2 + \|\sigma^* - \hat\sigma\|^2 = \|\sigma_h - \hat\sigma\|^2, \qquad \Big\|\sigma^* - \tfrac{1}{2}(\sigma_h + \hat\sigma)\Big\| = \tfrac{1}{2}\|\sigma_h - \hat\sigma\|.$$
   Combining with any certified algebraic solver bound $\|\sigma_h - \tilde\sigma\| \le \varepsilon_{\text{alg}}$ (from [`BundleSound.lean`](../../verify/Certify/BundleSound.lean) / [`EndToEnd.lean`](../../verify/Certify/EndToEnd.lean)) gives a strict **total error bound** $\|\sigma^* - \tilde\sigma\| \le \|\sigma_h - \hat\sigma\| + \varepsilon_{\text{alg}}$.

### Pillar B — Plastic Collapse, Cyclic Shakedown, Optimal Design & Buckling (`DualCore.lean` & `ConicSound.lean`)

6. **Abstract Limit Analysis & Melan–Koiter Cyclic Shakedown** (`limit_analysis_weak_duality`, `melan_le_koiter`):
   Over any yield set $Y$ and cyclic load vertices $\{\sigma_{\text{el}}(j)\}_{j=1}^k$, if a time-independent self-stress $\rho \in \ker B^\top$ satisfies $\rho + \lambda \sigma_{\text{el}}(j) \in Y$ for every vertex $j$, then for every compatible cyclic plastic mechanism $\sum_j \varepsilon_p(j) = B u$ with dissipation bounds $D_j$ and positive work $W = \sum_j \langle \varepsilon_p(j), \sigma_{\text{el}}(j) \rangle > 0$, Virtual Work annihilates $\rho$ and forces $\lambda \le (\sum_j D_j) / W$.
7. **Universal Self-Dual Lorentz-Cone Checker with Material Uncertainty** (`Certify.Conic.lorentz_self_dual`, `primal_sound`, `dual_sound`, `check_sound` in [`ConicSound.lean`](../../verify/Certify/ConicSound.lean)):
   Given linear objective $c^\top z$, exact equilibrium rows $A z = b$, and Lorentz cones $(t_q(z, \beta_q), v_q(z)) \in \mathcal{Q}_{1+k_q}$ with uncertain capacity intercepts $\beta_q \in [\beta_q^{\text{lo}}, \beta_q^{\text{hi}}]$, self-duality of $\mathcal{Q}_{1+k}$ requires **zero square roots**:
   $$\Big(t \ge 0 \;\land\; s \ge 0 \;\land\; \|v\|_2^2 \le t^2 \;\land\; \|w\|_2^2 \le s^2\Big) \implies 0 \le s t + w \cdot v.$$
   If the native exact-rational checker [`ConicCheck.lean`](../../verify/Certify/ConicCheck.lean) (`lake exe certcheck`, core Lean only, no Mathlib at runtime) returns `true`, then **for every real $\beta_q \in [\beta_q^{\text{lo}}, \beta_q^{\text{hi}}]$**:
   - the primal stress/design vector $z$ is strictly admissible with $c^\top z \ge \text{obj}_{\text{lo}}$,
   - every admissible $z'$ satisfies $c^\top z' \le \text{obj}_{\text{up}}$, and
   - $\text{obj}_{\text{lo}} \le \text{OPT}(\beta) \le \text{obj}_{\text{up}}$.
8. **Linearized Stability / Buckling** (`buckling_segment_of_endpoints` $\to$ [`Buckling.lean`](../../verify/Certify/Buckling.lean)):
   Affine positivity of the second variation $\delta^2 \Pi(\lambda) = K - \lambda N$ on $[0, \lambda_{\text{lo}}]$ plus Rayleigh upper bound encloses $\lambda_{\text{cr}} \in [\lambda_{\text{lo}}, \lambda_{\text{up}}]$.

---

## 3. From Theorems to a 10-Story 3D Building and Reinforced Concrete Design

To prove that the unification compiles into fast, practically useful engineering verification—not abstract theater—we built an isolated Rust + **Clarabel (`0.11.1`, pure Rust, WASM-clean)** SOCP prototype in [`research/limit-analysis/conic-certified/`](../../research/limit-analysis/conic-certified/README.md) targeting `stabileo.conic-certificate.v1`.

### Untrusted Solver $\longrightarrow$ Sparse Exact Rational Projection $\longrightarrow$ Lean `certcheck`

1. **Untrusted floating-point search:** Clarabel solves the SOCP in `f64` (`0.07 ms`–`1.61 s`). Its solution is never trusted.
2. **Exact rational projection (Sparse Markowitz + Singleton Peeling):** A two-stage sparse Markowitz solver ([`exact.rs`](../../research/limit-analysis/conic-certified/src/exact.rs)) peels degree-1 rows and columns (automatically discovering spanning trees on 3D frames with zero fill-in), rounds non-basic variables to compact rationals, and solves the square basis block in exact `BigRational` (`36×` faster than dense Gauss–Jordan at `eq = 230`, scaling linearly to `eq = 5,040`).
3. **Boundary-cone margin discovery:** Centered cones ($\alpha_q = 0$, e.g. 3D `N–My–Mz` ellipsoids) certify at $\delta = 0$ via exact scaling + `sqrt_up` on dual heads. Unilateral/inhomogeneous cones ($\alpha_q \neq 0$, e.g. concrete no-tension $\sigma_1 \le 0$, parabolic `N–M`, masonry no-tension/friction) cannot be repaired by homogeneous scaling; solving Clarabel with a tiny inward margin $\delta \in [10^{-7}, 10^{-6}]$ places the candidate strictly inside every cone before exact rational equilibrium projection.
4. **Independent Lean 4 verification:** Every bundle is verified by the natively compiled `verify/.lake/build/bin/certcheck` binary. **All 21 valid bundles are ACCEPTED (`0–39 ms`); all 12 tampered bundles are REJECTED (exit code 1).**

### Table 1 — Four Civil Engineering Domains Unified Under One Lean 4 Checker

| Case | Structural Problem | `nv / eq / cones` | Lean-Certified Interval `[lo, up]` | Rel. Gap | Clarabel | Certify | Lean `certcheck` |
|---|---|---:|---:|---:|---:|---:|---:|
| `01` | 2D Horne portal, bending-only (exact `6`) | `17 / 13 / 8` | `[6.000000, 6.000000]` | `1.8e-10` | `0.12 ms` | `0.38 ms` | `0 ms` |
| `03` | 2D portal + col. gravity, exact parabolic `N–M` | `17 / 13 / 16` | `[4.843721, 4.843724]` | `7.1e-7` | `0.12 ms` | `1.56 ms` | `0 ms` |
| `04` | 3D space portal, bending-only ellipse | `73 / 48 / 16` | `[3.123475, 3.123475]` | `6.4e-11` | `0.27 ms` | `1.17 ms` | `0 ms` |
| `05` | 3D space portal, coupled `N–My–Mz` ellipsoid | `73 / 48 / 16` | `[2.923231, 2.923231]` | `8.6e-10` | `0.37 ms` | `2.07 ms` | `0 ms` |
| `06` | 2D portal Melan–Koiter shakedown (exact `100/19`) | `17 / 13 / 32` | `[5.263158, 5.263158]` | `1.2e-9` | `0.14 ms` | `1.06 ms` | `0 ms` |
| `07` | 2D portal Melan–Koiter shakedown, coupled `N–M` | `17 / 13 / 64` | `[4.589884, 4.589897]` | `2.8e-6` | `0.57 ms` | `5.35 ms` | `1 ms` |
| `08` | 2D RC deep beam (`L/H=2`, `p=6`, `fc∈[19.5,20.5]`) | `320 / 203 / 257` | `[-5.250000, -5.249729]` | `5.2e-5` | `2.64 ms` | `21.29 ms` | `2 ms` |
| `08c` | 2D RC beam (`L/H=4`, `p=9.5`, crushing active) | `360 / 230 / 289` | `[-32.629817, -32.034838]` | `1.86e-2`* | `2.78 ms` | `32.58 ms` | `2 ms` |
| `09` | Masonry arch (`R=5, h=1`), Heyman rocking | `40 / 36 / 26` | `[22.685857, 22.687189]` | `5.9e-5` | `0.27 ms` | `4.76 ms` | `0 ms` |
| `10` | Masonry arch, exact parabolic crushing (`Nu=250`) | `40 / 36 / 39` | `[8.537568, 8.538404]` | `9.8e-5` | `0.38 ms` | `7.44 ms` | `0 ms` |
| `11` | Masonry arch, Coulomb friction (`μ=0.35`) | `40 / 36 / 39` | `[2.450964, 2.450992]` | `1.1e-5` | `0.31 ms` | `7.50 ms` | `0 ms` |

*\*Physical sensitivity band of minimum steel volume across uncertain concrete strength $f_c \in [19.5, 20.5]\text{ MPa}$ when concrete crushing is active.*

### Table 2 — Multi-Story 3D Building & Fine RC Mesh Scaling (Up to 960 Members)

| Case | Structure | `nv / eq / cones` | Certified Interval `[lo, up]` | Clarabel | Sparse Certify | Lean `certcheck` | Bundle |
|---|---|---:|---:|---:|---:|---:|---:|
| `12` | 4-story `2×2×4` 3D frame (**84 members**, `N–My–Mz`) | `757 / 468 / 168` | `[8.11798, 8.11804]` | `10.2 ms` | `27.2 ms` | `4 ms` | — |
| `14` | 6-story `3×3×6` 3D frame (**240 members**, `N–My–Mz`) | `2161 / 1296 / 480` | `[6.22706, 6.22737]` | `53.2 ms` | `95.3 ms` | `10 ms` | — |
| `15` | 8-story `4×4×8` 3D frame (**520 members**, bending) | `4681 / 2760 / 1040` | `[5.50196, 5.50196]` | `86.7 ms` | `192.5 ms` | `16 ms` | — |
| `16` | 8-story `4×4×8` 3D frame (**520 members**, `N–My–Mz`) | `4681 / 2760 / 1040` | `[5.26321, 5.26568]` | `288.0 ms` | `268.3 ms` | `21 ms` | `1.6 MB` |
| `18` | 10-story `5×5×10` 3D frame (**960 members**, `N–My–Mz`) | `8641 / 5040 / 1920` | `[4.81243, 4.81988]` | `1612.2 ms` | `783.2 ms` | `39 ms` | `3.0 MB` |
| `17` | 2D RC deep beam (`8×4` cells = **128 triangles**) | `640 / 403 / 513` | `[-24.88153, -24.88097]` | `5.6 ms` | `48.7 ms` | `4 ms` | `379 KB` |

### Quantitative Engineering Findings

1. **Bending-only plastic collapse is materially unconservative under column gravity:** Ignoring axial force overestimates collapse capacity by **23.9%** on the 2D portal (`6.000` vs `4.844`), **6.9%** on the 3D space portal (`3.123` vs `2.923`), and **4.5%** on the 8-story 520-member building (`5.502` vs `5.266`). Meanwhile, sparse Clarabel + Markowitz certification scales to **960 coupled 3D members** (**8×** Stabileo's current 120-member cap in `plastic_3d.rs`), verified by Lean in **39 ms**.
2. **Cyclic reversing loads reduce capacity below static collapse:** Melan–Koiter shakedown drops the 2D portal from static $\lambda_c = 6.000$ to exact $\lambda_{\text{sd}} = 100/19 \approx 5.263$ (**−12.3%**) and to `4.590` with coupled `N–M` (**−23.5%** below naive static bending-only).
3. **Continuum stress fields automatically discover arch-and-tie vs. stirrup truss action:** On the exact 2D continuum triangular mesh, the $L/H = 2$ deep beam (`08`) synthesizes a pure $45^\circ$ compression arch and bottom tie (**0% vertical stirrups**, exact `5.250 MN·m/m`), while the $L/H = 4$ beam (`08c`) automatically synthesizes **18.9% vertical stirrups** (`6.18 MN·m/m`) and shows **+6.9% extra steel** from concrete crushing and lever-arm shrinkage, bracketing $f_c \in [19.5, 20.5]\text{ MPa}$ in **2 ms** of Lean checking.
4. **Masonry arches drop sharply under finite crushing and low friction:** On the 12-voussoir arch, finite crushing cuts Heyman's rocking bound by **62.4%** (`22.69 → 8.54`), and friction $\mu = 0.35$ triggers springing sliding at `180°`, cutting capacity by **89.2%** (`22.69 → 2.45`).

---

## 4. Trusted Computing Base, Limitations, and Next Steps

### What Lean Proves vs. What Remains Trusted or Empirical

| Layer | Proved in Lean 4? | What remains outside the proof |
|---|---|---|
| Duality, equilibrium & cone arithmetic (`ConicCheck` / `ConicSound`, `DualCore`) | **Yes** (zero `sorry`, standard 3 axioms only) | Lean compiler + GMP runtime, JSON decoder (`BundleParse.lean`), and the problem-builder mapping from structure geometry to `rows`/`cones` |
| Physical realism of rigid–perfectly-plastic limit analysis | **No** (empirical modeling boundary) | Ductility / plastic rotation capacity, bar anchorage & lap splices, concrete cracking/deflection (SLS), second-order $P\text{–}\Delta$ instability, local plate/rebar buckling, and code reliability factors ($\phi, \gamma$) |
| Continuum FEM mesh error (`prager_synge_pythagoras`, `total_continuum_algebraic_bound`) | **Abstract Hilbert-space theorem proved** | Next research track ([Track 2](axiomatic_structural_mechanics_roadmap.md#track-2-priority-2--highest-fem-trust-utility-certified-continuum-discretization-error-via-prager-synge)): Rust local equilibrated-flux recovery for conforming 2D elasticity/plates and consistency-bound audit for non-conforming `MITC4`/`MITC9` shells |

### Reproduction

```bash
# 1. Verify all Lean 4 proofs (DualCore, ConicSound, existing Certify modules) and build certcheck
cd verify && lake build Certify certcheck && bash scripts/check-axioms.sh
bash scripts/check-bundles.sh --no-generate samples

# 2. Run all 21 Clarabel benchmarks (including 520- and 960-member 3D buildings), tests, and Lean certcheck
cd ../research/limit-analysis/conic-certified
cargo run --release --offline
cargo test --release --offline
../../../verify/.lake/build/bin/certcheck $(ls bundles/*.json | grep -v tampered)
```
