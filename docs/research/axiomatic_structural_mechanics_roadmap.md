# Axiomatic Structural Mechanics & Certified Design — Research Roadmap (2026-11-27)

Read with:
- high-leverage solver and product priorities: [`high_leverage_solver_and_product_plan.md`](high_leverage_solver_and_product_plan.md)
- prior Lean solver-core verification plan: [`lean_formal_verification.md`](lean_formal_verification.md)
- product execution and Soundness First ordering: [`PRODUCT_ROADMAP.md`](../roadmap/PRODUCT_ROADMAP.md)
- testing and formal-proof rules ("Proofs follow the code"): [`testing/ROADMAP.md`](../../testing/ROADMAP.md)
- existing Lean certificates and trusted base: [`CERTIFY.md`](../../testing/docs/CERTIFY.md), [`TRUSTED_BASE.md`](../../testing/docs/TRUSTED_BASE.md), [`DISCRETIZATION.md`](../../testing/docs/DISCRETIZATION.md), [`SYMBOLIC.md`](../../testing/docs/SYMBOLIC.md)
- research isolation rules: [`research/CLAUDE.md`](../../research/CLAUDE.md), [`research/DESIGN.md`](../../research/DESIGN.md)

---

## 1. Motivation and Honest Scope

Recent axiomatic reconstructions in physics (e.g., deriving quantum-mechanical and relativistic structures from a single inner product, checked end-to-end in Lean 4 with AI assistance) raise a natural question for civil and structural engineering:

> **How much of civil engineering can be compressed into a minimal axiomatic core proved in Lean 4, and which parts of that compression actually make engineering better?**

This roadmap separates **what is mathematically possible**, **what is genuinely useful for practicing engineers**, and **what is pure hype or low-ROI formalization**.

### The Three-Layer Split in Civil Engineering

Civil engineering is not like free-field quantum mechanics. Treating it as pure deduction from one axiom would fail immediately on real materials and codes. Any honest research program must keep three layers strictly separate:

| Layer | Examples | Can pure math force it? | Right mathematical role |
|---|---|---|---|
| **1. Rational Structural Mechanics** | Statics, kinematics, mechanisms, reciprocity, energy theorems, FEM error bounds, limit analysis, shakedown, linearized stability, optimal trusses | **Yes.** Almost all of it is forced by one dual pairing (virtual work) + $SE(3)$ invariance + convexity of energy/dissipation. | Formalize once in Lean 4; instantiate into executable checkers for real structures. |
| **2. Constitutive & Hazard Physics** | Concrete cracking/creep, soil friction/liquefaction, weld fatigue, ductility limits, wind/seismic ground motions | **No.** No inner product derives $f'_c$, soil cohesion $c$, or a 500-year return period. | Constrain admissibility (frame indifference, Clausius–Duhem, convexity) and pass empirical inputs as **explicit intervals / uncertainty sets**. |
| **3. Building Codes & Detailing** | CIRSOC 201/301, ACI 318, AISC 360, Eurocode 2/3, anchorage, shear detailing, partial safety factors | **No.** Codes mix exact mechanics, reliability targets ($\beta$), and empirical detailing clauses. | Simplify design via **convex limit analysis / stress fields** (Track 1) and eliminate transcription/report drift via **Executable Design-Code IR** (Wave 1 of [`high_leverage_solver_and_product_plan.md`](high_leverage_solver_and_product_plan.md)). |

### Utility Reality Check (Why Ordering Matters)

- **Practicing civil engineers are not blocked on unifying classical theorems in Lean.** Buildings fail from wrong load/soil assumptions, detailing mistakes, nonlinear buckling, mesh inadequacy, and modeling/software bugs—not from a lack of a 4-page proof uniting Castigliano and Maxwell–Calladine.
- **Unification *is* valuable, but in two very specific ways:**
  1. **Real engineering leverage (highest utility):** Turning the same duality/inner-product structure into **new certified engineering capabilities** that incumbent software lacks—specifically **certified convex limit-analysis/stress-field design** (concrete D-regions, slabs, walls, masonry, slopes) and **certified continuum discretization bounds (Prager–Synge)**.
  2. **Trusted-base closure & educational flagship (medium/strategic utility):** Moving beam-element mechanics out of the trusted base (`T7` in [`TRUSTED_BASE.md`](../../testing/docs/TRUSTED_BASE.md)), factoring shared scaffolding across [`verify/Certify/`](../../verify/Certify/EndToEnd.lean), and publishing a compact, honest, interactive 4-page Lean paper wired directly to Stabileo's browser solver.

Accordingly, **Soundness First still governs**: nothing in this research roadmap preempts Wave 0 active soundness closure in [`PRODUCT_ROADMAP.md`](../roadmap/PRODUCT_ROADMAP.md). Inside this research program itself, tracks are ordered by **real engineering utility**, not aesthetic novelty.

---

## 2. The Minimal Deductive Core ("One Pairing, All of Structural Mechanics")

Almost an entire structural-mechanics curriculum collapses to one algebraic-variational kernel:

1. **Kinematics & $SE(3)$ Invariance:** A linear compatibility operator $B : U \to E$ mapping displacements $u \in U$ to deformations/strains $\varepsilon \in E$, whose kernel $\ker B$ contains the rigid-body motions.
2. **One Bilinear Pairing (Virtual Work / Tonti Duality):** Forces $f \in U^*$ and stresses $\sigma \in E^*$ satisfy
   $$\langle B u, \sigma \rangle_E = \langle u, B^* \sigma \rangle_U \qquad \forall u \in U,\ \sigma \in E^*.$$
3. **Convexity & Positive Energy Metric:** Either a positive definite compliance inner product $\langle \sigma, \tau \rangle_{\mathbb{C}^{-1}}$ (linear elasticity, defining the energy norm $\|\sigma\|_{\mathbb{C}^{-1}}$), or a convex stored energy $\Psi(\varepsilon)$ and convex yield set $\mathcal{Y}$ / dissipation potential $\Phi(\dot{\varepsilon})$ (plasticity and shakedown).

### Theorem Map: What Is Forced vs. What Stabileo Already Has

| Classical Theorem / Capability | Forced Mechanism in the Core | Current Status in Stabileo (`origin/main`) | Research Target |
|---|---|---|---|
| **Static Equilibrium & Virtual Work** | Adjoint $B^* \sigma = f$ | Proved for reduced frames in [`EndToEnd.lean`](../../verify/Certify/EndToEnd.lean) (`Certify.virtual_work`) | Generalize over abstract `(U, E, B)` |
| **Mechanisms & Static Indeterminacy** | **Maxwell–Calladine**: $\dim\ker B - \dim\ker B^* = \dim U - \dim E$ | Numerical SVD/rank diagnostics in Rust; no Lean theorem | Track 4 (unified kernel) |
| **Betti/Maxwell Reciprocity, Castigliano, Müller–Breslau, Min. Potential / Complementary Energy** | Symmetry of $B^* \mathbb{C} B$ + Fenchel conjugate $\Psi^*$ | Implicit in solver; no Lean theorems | Track 4 (unified kernel) |
| **Certified Algebraic Solver Error** | Coercivity $\sigma\|x\|^2 \le x^T K x$ via Gram + Gershgorin | Proved & executable in [`Gram.lean`](../../verify/Certify/Gram.lean), [`BundleSound.lean`](../../verify/Certify/BundleSound.lean) | Keep as instantiated backend |
| **Certified Continuum Mesh Error (Prager–Synge Hypercircle)** | **Pythagoras** in $\langle\cdot,\cdot\rangle_{\mathbb{C}^{-1}}$: $\|\sigma^* - \sigma_h\|^2 + \|\sigma^* - \hat\sigma\|^2 = \|\sigma_h - \hat\sigma\|^2$ | **Not certified** (`certified: false`, ZZ-SPR only; [`DISCRETIZATION.md`](../../testing/docs/DISCRETIZATION.md)) | **Track 2** (high utility) |
| **Plastic Collapse (Static Lower / Kinematic Upper / Uniqueness of $\lambda_c$)** | **Fenchel–Rockafellar / Conic Duality** over convex yield set $\mathcal{Y}$ | Proved for discretized 2D/3D bending only in [`PlasticSound.lean`](../../verify/Certify/PlasticSound.lean) | **Track 1** (generalize to SOCP: N–My–Mz–V–T, STM, DLO) |
| **Shakedown (Melan Static & Koiter Kinematic)** | Same convex duality over load polytope $\mathcal{L}$ + self-stress $\rho \in \ker B^*$ | Not implemented | Track 1 / Track 4 extension |
| **Optimal Trusses / Stress Fields (Michell, Maxwell Load-Path)** | Dual of $\ell_1$ / conic volume minimization | Not implemented (`fairclough-2026` tests Clarabel in `research/`) | **Track 1** (Strut-and-Tie & gridshells) |
| **Linearized Buckling & Rayleigh Enclosure** | Affine stability pencil $\delta^2\Pi(\lambda) = K - \lambda N \succ 0$ | Proved in [`Buckling.lean`](../../verify/Certify/Buckling.lean) | Specialize from unified kernel |
| **Modal Enclosures & Completeness** | Spectral invariance + Kahan block residual in $K$-inner product | Proved in [`Modal.lean`](../../verify/Certify/Modal.lean) & [`Kahan.lean`](../../verify/Certify/Kahan.lean) | Keep as instantiated backend |
| **Continuum Beam ODE $\to$ Exact $K_e$ & Fixed-End Forces** | Integration by parts on virtual work over Timoshenko / EB ODE | Checked in SymPy only ([`SYMBOLIC.md`](../../testing/docs/SYMBOLIC.md), `testing/symbolic/derive.py`); trusted in `T7` | **Track 3** (shrinks trusted base) |

---

## 3. Prioritized Research Tracks (Ranked by Engineering Utility)

Each track connects directly to Stabileo's architecture and enforces [`testing/ROADMAP.md`](../../testing/ROADMAP.md) ("Proofs follow the code": never label a hand-written Lean copy as proving Rust without a correspondence proof or an executable Lean checker).

### Track 1 (Priority 1 — Highest Civil Engineering Utility): Certified Convex Limit Analysis & Stress-Field Design

**Why this matters most:** Where real civil engineering is genuinely bloated is not linear elasticity—it is reinforced concrete D-regions (deep beams, corbels, pile caps, transfer girders, wall openings), irregular slabs, shear walls, unreinforced masonry, and geotechnical stability, where codes accumulate dozens of fragile empirical clauses and nonlinear concrete FEM is notoriously mesh- and parameter-sensitive.

Convex limit analysis (Muttoni/Ruiz stress fields, Nielsen & Hoang plasticity, Gilbert/Smith Discontinuity Layout Optimization, Heyman masonry) collapses all of these under **one static lower-bound theorem**: *any stress + reinforcement field in exact equilibrium that stays inside the convex yield surface everywhere certifies a lower bound on collapse capacity* (paired with serviceability/ductility checks).

**Alignment with existing plans:** Directly advances Wave 3.1 (Sparse SOCP Core: Limit Analysis, Automated STM, DLO) of [`high_leverage_solver_and_product_plan.md`](high_leverage_solver_and_product_plan.md) and builds on [`PlasticSound.lean`](../../verify/Certify/PlasticSound.lean), [`PlasticCheck.lean`](../../verify/Certify/PlasticCheck.lean), and the WASM-clean Clarabel prototype in [`research/optimisation/fairclough-2026/`](../../research/optimisation/fairclough-2026/).

#### Research Questions
1. **Conic duality checker in Lean (`ConicPlasticCheck.lean` / `ConicPlasticSound.lean`):** Can we generalize `PlasticCheck` / `PlasticSound` from rational bending-only ellipses to **exact second-order cone (SOC) certificates** covering full 3D `N–My–Mz–V–T` frame interaction, 2D plane-stress concrete/rebar stress fields (Mohr–Coulomb / modified Tresca compression + tension ties), and DLO yield lines?
2. **Exact-arithmetic certification of interior-point outputs:** Interior-point solvers (Clarabel) return floating-point primal-dual solutions with `~1e-8` residuals. What is the cleanest rational/dyadic **post-projection + exact scaling** procedure (mirroring `PlasticCheck`'s Bernstein scaling) so that `certcheck` certifies exact equilibrium and exact conic feasibility with zero floating-point trust and `<1e-6` loss in collapse factor $\lambda_{\text{lo}}$?
3. **Ductility & serviceability honesty boundary:** The static theorem requires adequate plastic rotation capacity and valid anchorage/node bearing. What explicit **non-certified empirical preconditions** (e.g., minimum reinforcement ratios, nodal compression limits per ACI 318 Ch. 23 / CIRSOC 201 / EC2 §6.5, crack-width/deflection checks) must be displayed alongside every lower-bound certificate so the tool never overclaims?
4. **Shakedown extension (Melan/Koiter):** Does adding a time-independent self-stress vector $\rho \in \ker B^*$ over a finite load-combination polytope fit inside the exact same SOCP + Lean checker with minimal extra code?

#### Concrete Deliverables
- **Phase 1A (Lean Core):** `ConicLimit.lean` proving weak duality, static lower bound, kinematic upper bound, and $\lambda_{\text{lo}} \le \lambda_c \le \lambda_{\text{up}}$ for general finite-dimensional SOC yield sets (including `N–My–Mz` and 2D concrete/steel yield criteria).
- **Phase 1B (Prototype Solver in `research/`):** Isolated research crate using Clarabel on two concrete benchmark problems:
  1. 3D frame plastic collapse with `N–My–Mz` interaction (lifting the 100-member / bending-only limit of `plastic_3d.rs`), and
  2. 2D deep beam / corbel automated Strut-and-Tie & stress-field synthesis exporting a Lean-checkable lower-bound equilibrium + yield certificate.
- **Phase 1C (Validation):** Comparison against published analytical and experimental benchmarks (e.g., Horne portals with axial interaction, Schlaich / Muttoni deep-beam & corbel examples, Nielsen slab yield-line benchmarks) with double-entry specs per `testing/ROADMAP.md`.

---

### Track 2 (Priority 2 — Highest FEM-Trust Utility): Certified Continuum Discretization Error via Prager–Synge

**Why this matters:** Every FEM user asks *"is my mesh fine enough?"* Right now [`DISCRETIZATION.md`](../../testing/docs/DISCRETIZATION.md) honestly states that discretization error is only *estimated* (ZZ-SPR / Richardson, `certified: false`), while algebraic error is certified to $10^{-12}$. A coarse mesh can pass algebraic certification to 12 digits and still be off by 30% from the continuum PDE.

Prager–Synge is literally **the Pythagorean theorem of a single dot product** (the complementary energy inner product): for any compatible stress field $\sigma_h = \mathbb{C}\varepsilon(u_h)$ and any statically admissible stress field $\hat\sigma$ satisfying $-\nabla\cdot\hat\sigma = b$ and traction BCs exactly,
$$\|\sigma^* - \sigma_h\|_{\mathbb{C}^{-1}}^2 + \|\sigma^* - \hat\sigma\|_{\mathbb{C}^{-1}}^2 = \|\sigma_h - \hat\sigma\|_{\mathbb{C}^{-1}}^2 \implies \|\sigma^* - \sigma_h\|_{\mathbb{C}^{-1}} \le \|\sigma_h - \hat\sigma\|_{\mathbb{C}^{-1}}.$$

**Alignment with existing plans:** Directly de-risks Wave 3.6 of [`high_leverage_solver_and_product_plan.md`](high_leverage_solver_and_product_plan.md).

#### Critical Honesty Guardrail (Conforming vs. Variational-Crime Elements)
Per [`high_leverage_solver_and_product_plan.md`](high_leverage_solver_and_product_plan.md), **Prager–Synge gives a guaranteed bound only when compatibility and equilibrium both hold in the exact continuum model**:
- **In scope for strict certification:** Conforming linear elasticity (2D plane stress/strain, 3D solids, conforming Kirchhoff/Reissner–Mindlin formulations) and exact beam/truss ODEs.
- **Must remain `certified: false` unless consistency error is also bounded:** Non-conforming / assumed-strain / reduced-integration shell elements (`MITC4`, `MITC9`, `DKT`, `SHB8`) commit variational crimes (modified shear strain $\tilde\gamma \neq \nabla w - \theta$). Either prove an explicit consistency-residual bound for the assumed-strain projector, or scope certified continuum bounds strictly to conforming formulations and keep shell estimates explicitly labelled as estimates.

#### Research Questions
1. **Lean 4 formalization of continuous Prager–Synge:** Formalize the Hilbert/inner-product hypercircle theorem in Lean 4 (`PragerSynge.lean`) cleanly—separating the abstract inner-product orthogonality lemma (10 lines) from the Sobolev/weak-form instantiation (integration by parts on conforming $H^1$ displacements and $H(\mathrm{div})$ equilibrated fluxes) and from algebraic residual combination (triangle inequality combining algebraic error `CERTIFY.md` + continuum error!).
2. **Local vertex-patch equilibrated flux reconstruction (Braess–Schöberl / Ern–Vohralík):** How fast and tight (effectivity index $\theta = \eta / \|e\|_E$) is local patch equilibration in Rust on Stabileo's 2D plane-stress/plate benchmarks (e.g., Navier plate, L-shaped domain, Cook's membrane)?
3. **Exact verification of equilibrated flux:** Can the patch-equilibrated stress polynomial $\hat\sigma$ be verified in exact rational/interval arithmetic (checking elementwise divergence $-\nabla\cdot\hat\sigma = b$, normal traction continuity across edges, and boundary tractions) so the upper bound on continuum error is itself machine-certified?
4. **MITC4 / DKT variational-crime gap:** Can we bound the MITC4 shear-interpolation consistency term analytically on flat plates, or is it better to target conforming elements first and keep MITC4 on ZZ-SPR?

#### Concrete Deliverables
- **Phase 2A (Lean Core):** `PragerSynge.lean` proving:
  - abstract hypercircle / Pythagoras in an inner-product space,
  - combined **total error theorem**: $\|\sigma^* - \tilde\sigma_h\|_{\mathbb{C}^{-1}} \le \|\sigma_h - \hat\sigma\|_{\mathbb{C}^{-1}} + \text{algebraic bound}$ (bridging continuum PDE error and [`BundleSound.lean`](../../verify/Certify/BundleSound.lean)!),
  - constitutive uncertainty extension (when $\mathbb{C}$ lies in an interval $[\mathbb{C}_{\min}, \mathbb{C}_{\max}]$).
- **Phase 2B (2D Conforming Prototype in `research/`):** Local vertex-patch equilibrated flux recovery on 2D linear-elastic triangles/quads (and flat Kirchhoff/Mindlin benchmark plates), measuring effectivity index $\theta \in [1.0, 1.5]$ and runtime vs. ZZ-SPR.
- **Phase 2C (MITC Feasibility Memo):** Written pass/fail verdict on whether MITC4 flat plates admit a practical certified consistency residual bound.

---

### Track 3 (Priority 3 — Trusted-Base Closure): Lean-Derived Frame Continuum Mechanics (Closing `T7`)

**Why this matters:** Today [`TRUSTED_BASE.md`](../../testing/docs/TRUSTED_BASE.md) lists `T7` (element stiffness matrices, fixed-end forces, transformations, assembly) as **not certified in Lean**—only cross-checked symbolically in Python/SymPy ([`SYMBOLIC.md`](../../testing/docs/SYMBOLIC.md)) and independently re-assembled in Rust ([`CERTIFY.md`](../../testing/docs/CERTIFY.md#L136-L244)). Meanwhile [`DISCRETIZATION.md`](../../testing/docs/DISCRETIZATION.md#L23-L41) relies on the claim that frame elements have **zero discretization error** because their stiffness and fixed-end forces are exact solutions of the Euler–Bernoulli and Timoshenko ODEs.

Proving that continuum-to-discrete theorem directly in Lean 4 closes the loop between continuous beam theory and [`EndToEnd.lean`](../../verify/Certify/EndToEnd.lean).

#### Research Questions
1. **Lean 4 derivation of exact EB & Timoshenko stiffness (`BeamODE.lean`):** Starting from the continuous beam virtual-work integral $\int_0^L (EI\,\psi'^2 + GA_s(v' - \psi)^2)\,dx$ and ODEs $(GA_s\gamma)' = -q$, $EI\psi'' + GA_s\gamma = 0$, prove in Lean 4 that:
   - the interdependent shape functions are the exact homogeneous solutions,
   - the exact $4\times 4$ bending block (and $12\times 12$ 3D frame matrix) is forced uniquely,
   - rigid-body motions lie in $\ker K_e$ identically ($K_e \rho = 0$),
   - static condensation of end hinges equals setting boundary moments to zero in the ODE,
   - consistent nodal loads equal negated exact fixed-end reactions (Betti reciprocity, zero discretization error for polynomial/point/thermal loads).
2. **Closing the Lean $\leftrightarrow$ Rust gap (per `testing/ROADMAP.md`):** Can we either:
   - execute the Lean-proved exact rational/dyadic element formulas inside `certcheck` for end-to-end frame bundle checking (zero Rust trust for frames!), **or**
   - generate exact rational test vectors / Rust kernel equivalence checks directly from Lean (replacing or cross-checking `testing/symbolic/gen.py`)?
3. **DOF indexing and assembly invariants:** Fold in the highest-ROI unproved items from [`lean_formal_verification.md`](lean_formal_verification.md) (scatter-add assembly preserves symmetry and $SE(3)$ nullspace; free/restrained partition is total and disjoint).

#### Concrete Deliverables
- **Phase 3A:** `verify/Certify/BeamMechanics.lean` proving exact 2D/3D Euler–Bernoulli and Timoshenko stiffness, rigid-body nullspace, hinge condensation, and fixed-end-force exactness directly from continuous polynomial/piecewise-polynomial calculus in Mathlib (`v4.34.1`).
- **Phase 3B:** End-to-end executable Lean frame bundle checker (`certcheck` reading raw frame JSON geometry + materials + loads directly, removing `T7` from the trusted base for linear static frames).

---

### Track 4 (Priority 4 — Strictly Time-Boxed Flagship & Education): The 4-Page Paper & Unified Lean Kernel

**Honest positioning:** This track is **not** justified as a solver feature—its ROI is **intellectual authority, university adoption (FIUBA and global structures courses), contributor attraction, and clean consolidation of `verify/Certify/`**. Therefore it is **strictly time-boxed (1–2 weeks after Tracks 1–3 produce at least one concrete continuum or conic theorem)** and governed by anti-theater rules.

#### Anti-Theater Acceptance Criteria (All Five Required to Publish)
1. **Not a detached toy:** The abstract kernel (`DualSystem`: `U`, `E`, `B`, `SE(3)`, `Ψ`, `Y`) lives in `verify/` (or a cleanly extracted sibling library) and **actually instantiates** Stabileo's production soundness theorems ([`EndToEnd.lean`](../../verify/Certify/EndToEnd.lean), [`PlasticSound.lean`](../../verify/Certify/PlasticSound.lean), [`Buckling.lean`](../../verify/Certify/Buckling.lean))—zero duplicated math.
2. **At least one genuine continuum theorem included:** Includes either Track 2's Prager–Synge continuum error theorem or Track 3's continuous beam ODE $\to$ exact $K_e$ theorem (so the paper is never "just finite-dimensional linear algebra").
3. **Zero `sorry`, zero extra axioms:** Passes `verify/scripts/check-axioms.sh` and `AxiomScan.lean` (only `propext`, `Classical.choice`, `Quot.sound`; no `native_decide`, `axiom`, `implemented_by`, `extern`).
4. **Live executable companion in Stabileo:** Every major theorem in the 4-page paper links to an interactive Stabileo browser model where the user edits loads/geometry/supports and sees the exact theorem from the paper certify that structure live.
5. **Explicit "Boundary of Deduction" section:** Dedicated half-page stating bluntly what virtual work and convexity *cannot* derive (constitutive curves, cracking, ductility, soils, imperfections, hazard probabilities) and how Stabileo isolates them as explicit intervals and empirical design checks.

#### Target 4-Page Paper Outline (*"One Pairing, All of Structural Mechanics"*)
- **Page 1:** The single axiom (Virtual Work adjointness $\langle Bu, \sigma \rangle = \langle u, B^*\sigma \rangle$ + $SE(3)$ invariance + convexity) and the exact three-layer boundary (Forced Mechanics vs. Empirical Materials vs. Codes).
- **Page 2:** Linear & Continuum Pillar — Maxwell–Calladine index theorem, Betti/Castigliano/energy principles, continuous beam ODE exactness, and Prager–Synge hypercircle (Pythagoras $\implies$ certified continuum + algebraic error bound).
- **Page 3:** Nonlinear & Design Pillar — Conic Fenchel–Rockafellar limit analysis (static/kinematic collapse & uniqueness), Melan–Koiter shakedown, and affine second-variation buckling stability.
- **Page 4:** From Theorems to Buildings — Compilation into `certcheck` running on real 3D structures in Stabileo (timings, trusted computing base audit, planted-bug catch rates, and what remains empirical).

---

## 4. AI + Lean Research Methodology (How to Execute Without Hallucination)

Stabileo's core AI principle (*"The AI proposes; the solver decides"*) upgrades naturally for formal-mechanics research:

> **The AI proposes (proof tactics, lemma decompositions, equilibrated stress fields, strut-and-tie layouts, collapse mechanisms); Lean and exact checkers certify.**

### Working Rules for AI-Assisted Proofs and Prototypes
1. **Human-owned theorem statements first.** Before letting LLMs/swarms search for Lean proofs, humans write and audit the exact definitions and theorem statements (`Admissible`, `Stable`, `PragerSynge`, `ExactBeamODE`). An AI can trivially "prove" a vacuous or mis-stated definition.
2. **Mandatory axiom & soundness CI gate.** Every Lean experiment runs `verify/scripts/check-axioms.sh` (`AxiomScan.lean`, no `sorry`, no `native_decide`, no extra `axiom`) on every commit.
3. **Strict isolation from production.** Prototype solvers (Clarabel SOCP stress fields, Prager–Synge equilibration) live in isolated crates under `research/` per [`research/CLAUDE.md`](../../research/CLAUDE.md) until they pass Stabileo's experimental-to-production promotion gates (two independent references, convergence studies, invariance tests, mutant tests, explicit refusals).
4. **No inflated claims in prose.** Never say "proved for Rust" unless the Rust code is machine-linked to Lean or replaced by an executable Lean checker (`certcheck`). Always distinguish *algebraic error*, *continuum discretization error*, and *modeling/constitutive error*.

---

## 5. Phased Execution Plan, Timeboxes & Kill Criteria

| Phase | Track(s) | Scope & Concrete Deliverable | Timebox | Depends On | Go / Kill Criterion |
|---|---|---|---|---|---|
| **Phase 0: Audit & Kernel Sketch** | All | Audit `verify/Certify/*.lean` to extract the minimal shared `DualSystem` signature; verify `lake build` in worktree; pick Track 1 vs. Track 2 as first deep spike. | 2–3 days | Lean `v4.34.1` toolchain | **Go:** `DualSystem` cleanly covers `EndToEnd`, `Buckling`, and `PlasticSound` in `<150` lines without breaking `certcheck` performance. |
| **Phase 1: Conic Limit Analysis Spike** | Track 1 | Lean `ConicLimit.lean` (weak duality + exact SOC checker soundness) + isolated `research/` Clarabel prototype on 3D `N–My–Mz` frame + 2D deep beam STM exporting certified lower-bound bundles. | 2–3 weeks | Wave 0 soundness unaffected; `fairclough-2026` Clarabel setup | **Go:** Exact rational/dyadic certificate passes `certcheck` within `1e-5` of Clarabel optimum on 20+ benchmark frames & D-regions in `<1 s`. **Kill/Pause:** Rational post-projection blows up bit-length or fails to converge reliably on ill-conditioned cones. |
| **Phase 2: Prager–Synge Continuum Bound Spike** | Track 2 | Lean `PragerSynge.lean` (hypercircle + combined algebraic+continuum bound) + 2D conforming elastic equilibrated-flux prototype + written MITC4 consistency-bound feasibility audit. | 2–3 weeks | Phase 0 | **Go:** Effectivity index $\theta \in [1.0, 2.0]$ on Navier plate & 2D elasticity benchmarks with exact verified equilibration. **Scope cut:** If MITC4 consistency residual cannot be bounded tightly, ship certified bounds strictly for conforming elements and keep MITC4 on ZZ-SPR (`certified: false`). |
| **Phase 3: Beam ODE $\to$ Exact Element in Lean** | Track 3 | Lean `BeamMechanics.lean` proving exact 2D/3D EB & Timoshenko stiffness, $K_e\rho = 0$, hinge condensation, and exact FEF from ODE virtual work; prototype raw-model frame `certcheck`. | 1–2 weeks | Phase 0 | **Go:** Zero `sorry`, reproduces every formula in `testing/symbolic/derive.py` and `engine/src/certify/reassembly/element.rs`, shrinks `T7` for frames. |
| **Phase 4: 4-Page Paper & Unified Interactive Showcase** | Track 4 | Refactor `verify/Certify/` onto the shared `DualSystem` core (without regressing `certcheck` timings), typeset the 4-page paper (`make paper.pdf` / Tectonic), and wire interactive Stabileo demo models. | 1–2 weeks | Phase 0 + at least one of Phase 1, 2, or 3 green | **Go:** All 5 anti-theater criteria met. **Kill/Pause:** Never publish a finite-dimensional-only version detached from Stabileo's real certificates. |

---

## 6. Immediate Next Steps (First Working Session on This Branch)

To turn this roadmap into running code and evidence without wasting cycles:

1. **Confirm primary deep spike** (Track 1 Conic Limit Analysis / STM vs. Track 2 Prager–Synge vs. Track 3 Beam ODEs).
2. **Run a 1-day Lean audit of `verify/Certify/`** to map the exact common abstractions shared by [`EndToEnd.lean`](../../verify/Certify/EndToEnd.lean), [`PlasticSound.lean`](../../verify/Certify/PlasticSound.lean), [`Buckling.lean`](../../verify/Certify/Buckling.lean), and [`Modal.lean`](../../verify/Certify/Modal.lean).
3. **Draft the 60-line `DualSystem` Lean skeleton** (zero implementation, statements only) and verify it compiles under `lake build` (`leanprover/lean4:v4.34.1`) with `scripts/check-axioms.sh` green.
4. **Pick 3 canonical validation problems** for the chosen spike (with exact published analytical references) before writing solver code:
   - Track 1: Horne 3D portal with axial-moment interaction + Schlaich/Muttoni deep beam + Heyman masonry arch.
   - Track 2: 2D L-shaped plane-stress elasticity + simply-supported conforming plate (Navier exact energy).
   - Track 3: Cantilever & propped Timoshenko beam under uniform, triangular, point, couple, and thermal loads (matching `testing/symbolic/derive.py`).
5. **Open a draft PR** once Phase 0 lands so the roadmap and initial Lean skeleton get early review before committing multi-week proof work.

---

## 7. Completed Results on This Branch (2026-11-27)

Both **Track 1 (including building-scale scaling)** and **Track 4 (the unifying Lean 4 core + 4-page paper)** have been completed and verified end to end:

- **Lean 4 unifying core & conic checker:** [`verify/Certify/DualCore.lean`](../../verify/Certify/DualCore.lean) derives eight structural-mechanics pillars (virtual work/adjoint equilibrium, $SE(3)$ rigid-body invariance, Maxwell–Calladine index theorem, Betti–Maxwell reciprocity, minimum potential energy, infinite-dimensional Hilbert-space Prager–Synge hypercircle + combined continuum/algebraic error bound, abstract limit-analysis & Melan–Koiter shakedown duality, and linearized buckling) alongside [`verify/Certify/ConicCheck.lean`](../../verify/Certify/ConicCheck.lean) and [`verify/Certify/ConicSound.lean`](../../verify/Certify/ConicSound.lean) (format `stabileo.conic-certificate.v1`, wired into `lake exe certcheck`). Passes `verify/scripts/check-axioms.sh` (`1162 Certify constants, 490 theorems`, zero `sorry`, zero `native_decide`, standard three axioms only).
- **Building-scale Clarabel SOCP + sparse Markowitz rational certification:** [`research/limit-analysis/conic-certified/`](../../research/limit-analysis/conic-certified/README.md) certifies 21 benchmarks across 2D/3D coupled `N–My–Mz` frames, Melan–Koiter shakedown, 2D RC minimum-rebar stress fields (uncertain $f_c$), masonry arches, and multi-story 3D buildings up to **960 members** (`8,641` vars, `5,040` eq rows, `1,920` Lorentz cones — **8×** Stabileo's 120-member cap: Clarabel `1.61 s`, sparse rational certification `783 ms`, Lean `certcheck` **`39 ms`**). Sparse Markowitz + singleton peeling delivered a **36×** speedup on the 2D RC continuum mesh (`1,167 ms → 32.6 ms`) and certifies a 128-triangle RC beam in `48.7 ms` (`4 ms` Lean `certcheck`).
- **4-page paper:** [`one_pairing_structural_mechanics.md`](one_pairing_structural_mechanics.md) synthesizes the Lean theorems, measured building-scale tables, engineering findings, and honest empirical boundaries.
- **Next open track:** Track 2 (implementing Rust local equilibrated-flux Prager–Synge recovery for conforming 2D elasticity/plates to instantiate `DualCore.total_continuum_algebraic_bound`).

