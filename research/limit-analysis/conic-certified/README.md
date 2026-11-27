# Conic-Certified Structural Limit Analysis, Shakedown & Stress-Field Design

> **Research, not a design tool.** Isolated research prototype (`[workspace]`) evaluating Track 1 of [`docs/research/axiomatic_structural_mechanics_roadmap.md`](../../../docs/research/axiomatic_structural_mechanics_roadmap.md) and Wave 3.1 of [`docs/research/high_leverage_solver_and_product_plan.md`](../../../docs/research/high_leverage_solver_and_product_plan.md). Neither `engine/` nor `web/` imports this crate.

## Core Idea: One Lorentz-Cone Duality Kernel in Lean 4

A single self-dual Lorentz (second-order) cone inequality
$$t \ge 0 \;\land\; \sum_{j=1}^k v_j^2 \le t^2 \qquad\text{(no square roots, exact rationals)}$$
paired with exact linear equilibrium (Virtual Work) unifies five distinct civil-engineering safety and optimal-design problems under **one** Lean 4 soundness proof ([`verify/Certify/ConicSound.lean`](../../../verify/Certify/ConicSound.lean)) and **one** native executable checker ([`verify/Certify/ConicCheck.lean`](../../../verify/Certify/ConicCheck.lean), wired into `lake exe certcheck` as format `stabileo.conic-certificate.v1`):

1. **2D & 3D Frame Plastic Collapse with Coupled Axial–Bending Interaction** (exact parabolic $|M|/M_p + (N/N_p)^2 \le 1$ via rotated Lorentz cones and 3D $(N/N_p)^2 + (M_y/M_{py})^2 + (M_z/M_{pz})^2 \le 1$ ellipsoids) — directly addressing the bending-only limitation of `engine/src/certify/plastic_3d.rs`.
2. **Melan–Koiter Cyclic / Reversing-Load Shakedown** over a load-combination polytope (time-independent self-stress $\rho \in \ker B^*$).
3. **2D Reinforced-Concrete Continuum Stress Fields & Minimum-Rebar Design** (exact Nielsen no-tension $\sigma_1 \le 0$ + compression cap $\sigma_2 \ge -f_c$ for uncertain concrete strength $f_c \in [f_c^{\text{lo}}, f_c^{\text{hi}}]$, plus tension-only orthogonal steel).
4. **Unreinforced Masonry Arches** with Heyman no-tension, finite compressive crushing $|M| \le \frac{h}{2}N(1 - N/N_u)$ (exact rotated Lorentz cone), and Coulomb sliding friction $|V| \le \mu N$.
5. **Material Uncertainty Intervals** $\beta_q \in [\beta_q^{\text{lo}}, \beta_q^{\text{hi}}]$ built directly into the primal/dual sandwich theorem: `check d = true` proves $\text{obj}_{\text{lo}} \le \text{OPT}(\beta) \le \text{obj}_{\text{up}}$ simultaneously for **every** $\beta_q \in [\beta_q^{\text{lo}}, \beta_q^{\text{hi}}]$.

### Machine-Checked Lean 4 Theorems

In [`verify/Certify/ConicSound.lean`](../../../verify/Certify/ConicSound.lean) (Lean `v4.34.1`, verified by `verify/scripts/check-axioms.sh` with zero `sorry`, zero `native_decide`, zero extra axioms):

- `Certify.Conic.lorentz_self_dual`: Cauchy–Schwarz self-duality $s t + \sum_j w_j v_j \ge 0$ in $\mathbb{R}^{1+k}$ without square roots.
- `Certify.Conic.primal_sound`: primal certificate satisfies exact equilibrium and every cone for all $\beta \ge \beta^{\text{lo}}$, attaining $\ge \text{obj}_{\text{lo}}$.
- `Certify.Conic.dual_sound`: every admissible point has objective $\le \text{obj}_{\text{up}}$ for all $\beta \le \beta^{\text{hi}}$.
- `Certify.Conic.check_sound`: full sandwich theorem $\text{obj}_{\text{lo}} \le \text{optValue}(d, \beta) \le \text{obj}_{\text{up}}$.

---

## Algorithmic Finding: Exact Rational Certification of Interior-Point SOCPs

Clarabel (`0.11.1`, pure Rust, WASM-clean) solves all benchmark SOCPs in **0.07–2.9 ms**, returning `f64` primal-dual solutions with $\sim 10^{-10}$ residuals. Turning those into exact rational bundles accepted by Lean 4 `certcheck` exposed a clean structural dichotomy:

1. **Centered yield cones ($\alpha_q = 0$, e.g. 3D `N–My–Mz` ellipsoids, bending-only frames & shakedown):**
   - Exact rational equilibrium projection + exact homogeneous scaling yields exact primal certificates at $\delta = 0$.
   - Because $s_q$ does not appear in the dual virtual-work identity, projecting $(u, w)$ onto exact dual compatibility and setting $s_q = \lceil \|w_q\|_2 \rceil_{\mathbb{Q}}$ succeeds on the first pass with **relative duality gaps of $10^{-10}$ to $10^{-9}$**.
2. **Unilateral / inhomogeneous cones ($\alpha_q \neq 0$, e.g. 2D concrete no-tension $\sigma_1 \le 0$, parabolic `N–M`, masonry no-tension/friction, minimum-rebar design):**
   - Homogeneous scaling cannot repair a $10^{-10}$ violation on a boundary cone whose apex is at $0$.
   - Solving with a tiny inward cone margin $\delta \in [10^{-7}, 10^{-6}]$ on primal (and, when needed, on the explicit dual SOCP) places Clarabel's iterate strictly inside every boundary cone by $\sim 10^{-7} \gg 10^{-10}$ before exact rational Gauss–Jordan basis projection onto $A z = b$ and $D y = -c$.
   - This single general two-pass mechanism certifies **all 13 benchmarks** with relative gaps of **$10^{-7}$ to $10^{-4}$** (or the true physical material-interval width when $f_c$ uncertainty is active) and **0–2 ms** Lean `certcheck` verification time.

---

## Quantitative Benchmark Results (All Certified by Lean 4 `certcheck`)

| Case | Problem | `nv / eq / cones` | Clarabel `f64` | Lean-Certified Interval `[lo, up]` | Rel. Gap | Clarabel | Lean `certcheck` |
|---|---|---:|---:|---:|---:|---:|---:|
| `01` | 2D Horne portal, bending-only | `17 / 13 / 8` | `6.000000` | `[6.000000, 6.000000]` | `0.00e0` | `0.14 ms` | `0 ms` |
| `02` | 2D portal, parabolic `N–M` (light axial) | `17 / 13 / 16` | `5.873457` | `[5.873457, 5.873461]` | `5.95e-7` | `0.15 ms` | `0 ms` |
| `03` | 2D portal, parabolic `N–M` (heavy col. gravity) | `17 / 13 / 16` | `4.843721` | `[4.843721, 4.843724]` | `7.11e-7` | `0.15 ms` | `0 ms` |
| `04` | 3D space portal, bending-only ellipse | `73 / 48 / 16` | `3.123475` | `[3.123475, 3.123475]` | `6.18e-10` | `0.39 ms` | `0 ms` |
| `05` | 3D space portal, coupled `N–My–Mz` ellipsoid | `73 / 48 / 16` | `2.923231` | `[2.923231, 2.923231]` | `1.46e-9` | `0.46 ms` | `0 ms` |
| `06` | 2D portal cyclic shakedown (bending, exact `100/19`) | `17 / 13 / 32` | `5.263158` | `[5.263158, 5.263158]` | `7.38e-9` | `0.16 ms` | `0 ms` |
| `07` | 2D portal cyclic shakedown (coupled `N–M`) | `17 / 13 / 64` | `4.589884` | `[4.589884, 4.589897]` | `2.79e-6` | `0.63 ms` | `1 ms` |
| `08` | 2D RC deep beam (`L/H=2`, `p=6`, `fc ∈ [19.5,20.5]`) | `320 / 203 / 257` | `-5.250000` | `[-5.250000, -5.249729]` | `5.18e-5` | `2.59 ms` | `2 ms` |
| `08b` | 2D RC beam (`L/H=4`, `p=4`, `fc ∈ [19.5,20.5]`) | `360 / 230 / 289` | `-12.847440` | `[-12.847440, -12.847123]` | `2.46e-5` | `2.82 ms` | `2 ms` |
| `08c` | 2D RC beam (`L/H=4`, `p=9.5`, crushing active) | `360 / 230 / 289` | `-32.629818` | `[-32.629817, -32.034837]` | `1.86e-2`* | `2.83 ms` | `2 ms` |
| `09` | Masonry arch (`R=5, h=1`), Heyman rocking | `40 / 36 / 26` | `22.685857` | `[22.685856, 22.687189]` | `5.87e-5` | `0.34 ms` | `0 ms` |
| `10` | Masonry arch, finite crushing (`Nu=250`) | `40 / 36 / 39` | `8.537569` | `[8.537568, 8.538404]` | `9.78e-5` | `0.43 ms` | `0 ms` |
| `11` | Masonry arch, Coulomb friction (`μ=0.35`) | `40 / 36 / 39` | `2.450966` | `[2.450964, 2.450992]` | `1.14e-5` | `0.37 ms` | `0 ms` |

*\*In `08c`, the 1.86% interval width is the true physical sensitivity of minimum steel volume to concrete strength uncertainty $f_c \in [19.5, 20.5]\text{ MPa}$ when concrete crushing is active (primal certified safe at $f_c = 19.5$, dual optimality bound valid for all $f_c \le 20.5$).*

### Key Engineering Findings

1. **Bending-only plastic collapse is materially unconservative under column gravity:** Ignoring axial force overestimates the 2D portal collapse factor by **23.9%** (`6.000` vs `4.844`) and the 3D space portal by **6.9%** (`3.123` vs `2.923`). Clarabel solves the coupled 3D conic problem in **0.46 ms** (orders of magnitude faster than dense Kelley cutting-plane LP).
2. **Cyclic reversing sway cuts capacity below static collapse:** Melan–Koiter shakedown drops the 2D portal from $\lambda_c = 6.000$ to exact $\lambda_{\text{sd}} = 100/19 \approx 5.263$ (**−12.3%** bending-only) and to `4.590` with coupled `N–M` (**−23.5%** below naive static bending-only).
3. **Continuum concrete stress fields automatically discover arch-and-tie vs. Mörsch stirrup truss action:**
   - For the $L/H = 2$ deep beam (`08`), exact continuum equilibrium + two Nielsen concrete Lorentz cones automatically produces a pure $45^\circ$ compression arch + bottom horizontal tension tie (**0% vertical stirrups**, exact steel force-volume `5.250 MN·m/m`).
   - For the slenderer $L/H = 4$ beam (`08b`–`08c`), the exact same solver automatically synthesizes **18.9% vertical shear stirrups** (`6.18 MN·m/m`). At `p = 9.5 MPa`, concrete crushing deepens the compression zone and increases minimum steel **+6.9% above linear scaling**, with the $f_c \in [19.5, 20.5]\text{ MPa}$ uncertainty interval rigorously bracketed (`[32.035, 32.630]`).
4. **Idealized Heyman arch bounds can severely overestimate arches with crushing or low friction:** On the 12-voussoir semicircular arch (`09`–`11`), finite crushing (`Nu=250`) cuts capacity by **62.4%** (`22.69 → 8.54`), and Coulomb sliding (`μ=0.35`) triggers springing sliding at `180°`, cutting capacity by **89.2%** (`22.69 → 2.45`).

---

### Building-Scale & Fine-Mesh Scaling (Sparse Markowitz Exact Projection)

Replacing dense Gauss–Jordan with two-stage sparse Markowitz + singleton peeling ([`src/exact.rs`](src/exact.rs)) cut `08c` (`eq = 230`) certification time **36×** (`1,167 ms → 32.6 ms`) and scales cleanly to 10-story 3D buildings (**8×** larger than Stabileo's 120-member cap in `plastic_3d.rs`):

| Case | Structure | `nv / eq / cones` | Certified `[lo, up]` | Clarabel | Sparse Certify | Lean `certcheck` | Bundle |
|---|---|---:|---:|---:|---:|---:|---:|
| `12` | 4-story `2×2×4` 3D building (**84 members**, `N–My–Mz`) | `757 / 468 / 168` | `[8.11798, 8.11804]` | `10.2 ms` | `27.2 ms` | `4 ms` | — |
| `14` | 6-story `3×3×6` 3D building (**240 members**, `N–My–Mz`) | `2161 / 1296 / 480` | `[6.22706, 6.22737]` | `53.2 ms` | `95.3 ms` | `10 ms` | — |
| `15` | 8-story `4×4×8` 3D building (**520 members**, bending) | `4681 / 2760 / 1040` | `[5.50196, 5.50196]` | `86.7 ms` | `192.5 ms` | `16 ms` | — |
| `16` | 8-story `4×4×8` 3D building (**520 members**, `N–My–Mz`) | `4681 / 2760 / 1040` | `[5.26321, 5.26568]` | `288.0 ms` | `268.3 ms` | `21 ms` | `1.6 MB` |
| `18` | 10-story `5×5×10` 3D building (**960 members**, `N–My–Mz`) | `8641 / 5040 / 1920` | `[4.81243, 4.81988]` | `1612.2 ms` | `783.2 ms` | `39 ms` | `3.0 MB` |
| `17` | 2D RC deep beam (`8×4` cells = **128 triangles**) | `640 / 403 / 513` | `[-24.88153, -24.88097]` | `5.6 ms` | `48.7 ms` | `4 ms` | `379 KB` |

## Honest Limitations (What This Does *Not* Certify)

- **Rigid–perfectly-plastic mechanics only:** No second-order ($P\text{–}\Delta$) buckling, no concrete ductility/rotation-capacity check, no bar anchorage/development length, and no serviceability (cracking/deflection) verification. In real RC design, lower-bound stress-field certificates must be paired with detailing, minimum-rebar, and ductility/anchorage checks.
- **Discrete sections for frames:** In this prototype, frame yield is checked at member ends (exact for nodal loads, matching unloaded straight members). Distributed member loads require piecewise polynomial Bernstein envelopes as in `PlasticSound.lean`.
- **Large 2D continuum meshes:** Sparse Markowitz certifies 128-triangle 2D continuum meshes (`eq = 403`) in `48.7 ms` and 960-member 3D frames (`eq = 5,040`) in `783 ms`. Very dense 2D continuum meshes ($> 1000$ triangles) would benefit further from an Airy stress-function parameterization eliminating interior-edge equilibrium rows by construction.

---

## Reproduction

```bash
# 1. Build Lean proofs, certcheck binary, and run the full axiom gate
cd verify
lake build Certify certcheck
bash scripts/check-axioms.sh

# 2. Run Rust benchmarks, unit/integration tests, and verify all valid + tampered bundles with Lean certcheck
cd ../research/limit-analysis/conic-certified
cargo run --release --offline
cargo test --release --offline
../../../verify/.lake/build/bin/certcheck $(ls bundles/*.json | grep -v tampered)
for f in bundles/*.tampered-*.json; do
  ../../../verify/.lake/build/bin/certcheck "$f" && exit 1 || true
done
```
