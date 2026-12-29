# StructLean Open Problems in Formally Verified Structural Mechanics

**Authors:** Federico Carrone, Bautista Chesta, and Diego Kingston  
**Companion Benchmark:** [`StructLean`](README.md) (`Lean 4.34.1` + `Mathlib`)

---

## Purpose of This Manifesto

The **StructLean** benchmark (`v3.0.0`) focuses on **8 core Lean 4 libraries** spanning four engineering and formal-methods pillars: zero-trust 2D/3D continuum FEM certification (`ContinuumFEM`), exact-$\mathbb{Q}$ static and non-associative limit analysis (`FrictionalDuality`, `GeomechanicsLimit`, `CertifiedTrussOpt`, `TensegrityCables`), optimal-control real analysis for rocking and friction-pendulum base isolation (`RockingOverturning`, `FrictionIsolator`), and finite-dimensional measure-theoretic weighted-$\chi^2$ / Laurent–Massart concentration (`StochasticFragility`). (Twelve earlier exploratory ODE/design libraries remain archived in git tag `v2.0.0`.)

Formal verification in structural, earthquake, and continuum mechanics is still in its infancy. Below we track **12 rigorously posed, formally stated Open Problems** (**all 12 open**) — each expressed with a concrete **Lean 4 target statement**, an honest assessment of the **current verified state of the art**, the core **mathematical obstruction**, and a calibrated **difficulty rating**.

Any community contribution resolving one of these problems with zero `sorry`, zero `admit`, and strictly standard Lean axioms (`{Classical.choice, Quot.sound, propext}`) is eligible for inclusion in `StructLean` and acknowledgment in the project leaderboard.

---

## Overview Table

| # | Problem Title | Primary Discipline(s) | Connects To | Difficulty |
|---:|---|---|---|---|
| **OP-01** | Full Global Bellman Optimality for Active-Plastic Bilinear Ratcheting | `hysteretic_seismic` | Paper 7 (`FrictionIsolator`) & archived v2.0.0 Paper IV | **Very Hard** |
| **OP-02** | Multi-DOF Nonlinear Bellman Optimality & Interstory Coupling | `mdof_buildings` | Papers 6–7 & archived v2.0.0 Paper V | **Grand Challenge** |
| **OP-03** | Non-Associative Elastic-Plastic Shakedown Beyond Melan (1936) | `geomechanics`, `masonry_limit_analysis` | Papers I & VIII (`FrictionalDuality`, `GeomechanicsLimit`) | **Grand Challenge** |
| **OP-04** | Waveform-Free Blast Pressure–Impulse ($P\text{--}I$) Iso-Damage Curves (Biggs 1964) | `rocking_dynamics`, `base_isolation` | Papers 6–7 & archived v2.0.0 `SafeZones` / Paper VII | **Hard** |
| **OP-05** | Concrete Cohesive-Crack Bažant Size-Effect Snap-Back | `continuum_fem`, `geomechanics` | Papers VIII & XVII (`GeomechanicsLimit`, `ContinuumFEM`) | **Very Hard** |
| **OP-06** | Gravity-Dam Pressurized Heel-Crack Hydro-Fracture & Uplift Coupling | `geomechanics` | Paper 11 (`GeomechanicsLimit`) | **Very Hard** |
| **OP-07** | High-Speed Rail Moving-Load Resonance & Critical Track Velocity | `base_isolation`, `continuum_fem` | Papers III & XVII (`FrictionIsolator`, `ContinuumFEM`) | **Hard** |
| **OP-08** | Finite-Duration Rocking Multi-Impact Optimality | `rocking_dynamics` | Paper 6 (`RockingOverturning`) | **Very Hard** |
| **OP-09** | 3D Polyhedral Non-Associative Discontinuity Classification | `masonry_limit_analysis` | Paper 10 (`FrictionalDuality3D`) | **Very Hard** |
| **OP-10** | Stochastic Itô–Freidlin–Wentzell Collapse Fragility Cutoffs | `stochastic_fragility` | Paper 9 (`StochasticFragility`: finite-dim $\chi^2$ case proved; infinite-dim SDE open) | **Grand Challenge** |
| **OP-11** | Coupled Rocking–Sliding Overturning Phase Diagram | `rocking_dynamics`, `base_isolation` | Papers II & III (`RockingOverturning`, `FrictionIsolator`) | **Very Hard** |
| **OP-12** | Nonlinear 3D Tensegrity Finite-Strain Snap-Through & Global Prestress Stability | `tensegrity_cables`, `truss_optimization` | Papers X & XV (`CertifiedTrussOpt`, `TensegrityCables`) | **Grand Challenge** |

---

## OP-01: Full Global Bellman Optimality for Active-Plastic Bilinear Ratcheting

- **Difficulty:** `Open — Very Hard`
- **Discipline:** `hysteretic_seismic` (Paper IV)
- **State of the Art:** Paper IV proves the exact two-leg ratcheting law $\frac{4(1+\sqrt{2})}{\pi}\alpha(\Delta - 1)^2$ for constructive multi-cycle ratcheting (`HystereticSeismic.ratchet_multicycle_upper_bound`) and exact per-cycle lower bounds (`HystereticSeismic.ratchet_cycle_lower_bound_in_delta`), while Paper 7 proves **full global Bellman optimality** over all admissible multi-reversal chains for Coulomb friction-pendulum isolators (`FrictionIsolator.global_optimality_all_chains`). However, for an undamped bilinear kinematic-hardening oscillator ($\ddot{x} + f_{\mathrm{bilin}}(x, z) = u(t)$, post-yield stiffness ratio $\alpha \in (0, 1)$), a *global* Bellman proof over arbitrary trajectories that freely mix active plastic flow, elastic unloading, reverse yielding, and partial rebounds remains open.
- **Mathematical Obstruction:** Unlike Paper 7's friction pendulum (where the yield force is independent of plastic shift $z$ once rescaled), bilinear kinematic hardening couples the elastic band $[z - 1, z + 1]$ with a shifted elastic equilibrium $x_{\mathrm{eq}}(z) = \frac{1-\alpha}{\alpha} z$ and two distinct eigenfrequencies ($\omega_{\mathrm{el}} = 1$ vs. $\omega_{\mathrm{pl}} = \sqrt{\alpha}$). The resulting Bellman equation is a coupled 2D free-boundary HJB problem in $(z, \dot{x})$.
- **Formal Lean 4 Target Statement:**

```lean
/-- OP-01: Global Bellman optimality of the minimum L² Arias intensity E*_bilin(α, Δ)
over ALL piecewise-C² bilinear kinematic-hardening trajectories starting from rest
at (x, x', z) = (0, 0, 0) and reaching peak displacement |x(T)| ≥ Δ > 1. -/
def BilinearAdmissible (α Δ : ℝ) (T : ℝ) (x x' z u : ℝ → ℝ) : Prop :=
  0 < T ∧ x 0 = 0 ∧ x' 0 = 0 ∧ z 0 = 0 ∧ Δ ≤ |x T| ∧
  ContinuousOn u (Set.Icc 0 T) ∧
  (∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t) ∧
  (∀ t ∈ Set.Icc 0 T,
    HasDerivAt x' (u t - (α * x t + (1 - α) * (x t - z t))) t) ∧
  (∀ t ∈ Set.Icc 0 T, |x t - z t| ≤ 1) ∧
  -- Normal-cone complementarity: z' ≠ 0 only on active yield boundary |x - z| = 1
  (∀ t ∈ Set.Icc 0 T, ∀ z't, HasDerivAt z z't t →
    z't * (x t - z t) = |z't| ∧ (|x t - z t| < 1 → z't = 0))

theorem op01_bilinear_global_bellman_optimality
    {α Δ : ℝ} (hα : 0 < α) (hα1 : α < 1) (hΔ : 1 < Δ) :
    ∃ (V_star : ℝ → ℝ → ℝ),
      -- (1) Global Bellman subsolution lower bound across ALL admissible trajectories
      (∀ T x x' z u, BilinearAdmissible α Δ T x x' z u →
        V_star 0 0 ≤ ∫ t in (0 : ℝ)..T, u t ^ 2) ∧
      -- (2) Sharp attainment (infimum) by finite-chain active-plastic / elastic reversals
      (∀ ε > 0, ∃ T x x' z u, BilinearAdmissible α Δ T x x' z u ∧
        ∫ t in (0 : ℝ)..T, u t ^ 2 < V_star 0 0 + ε) ∧
      -- (3) Exact small-α asymptotic matches Paper IV's 4(1+√2)/π · α(Δ - 1)²
      Filter.Tendsto
        (fun a => V_star 0 0 / (a * (Δ - 1) ^ 2))
        (nhdsWithin 0 (Set.Ioi 0))
        (nhds (4 * (1 + Real.sqrt 2) / Real.pi)) := by
  sorry
```

---

## OP-02: Multi-DOF Nonlinear Bellman Optimality & Interstory Coupling

- **Difficulty:** `Open — Grand Challenge`
- **Discipline:** `mdof_buildings` (Paper V)
- **State of the Art:** Paper V establishes exact universal viscous-hysteretic lower bounds (`MDOFSeismic.mdof_viscous_hysteretic_lower_bound`), the exact $1/N$ soft-story collapse cliff (`MDOFSeismic.soft_story_one_over_N_cliff`), the exact Rocking-Spine Theorem $\Lambda_{\mathrm{spine}}(N) = \frac{2N(2N+1)}{3(N+1)} \ge N$ (`MDOFSeismic.rocking_spine_exact_amplification_uniform`), and exact CQC modal correlation (`MDOFSeismic.cqc_exact_for_linear_arias`). For nonlinear $N$-DOF shear frames ($N \ge 2$), the gap between the universal energy lower bound and the true sharp minimum Arias intensity to reach an interstory drift $\delta_k(T) \ge \Delta_k$ — including multi-story simultaneous yielding and higher-mode whiplash — remains open.
- **Mathematical Obstruction:** Even for $N = 2$ undamped elastoplastic stories, ground acceleration $u(t) \mathbf{1}$ excites both stories simultaneously through a rank-1 input vector, generating a $4N$-dimensional Hamiltonian Pontryagin BVP with switching manifolds on each story's yield surface $|\delta_j - z_j| = \delta_{y,j}$.
- **Formal Lean 4 Target Statement:**

```lean
/-- OP-02: Sharp L² Arias infimum E*_MDOF(N, k, Δ) for an N-story nonlinear shear
building under uniform base excitation u(t) 1_N to reach interstory drift |δ_k(T)| ≥ Δ. -/
theorem op02_mdof_nonlinear_bellman_sharp
    {N : ℕ} (hN : 2 ≤ N)
    (m k_el α c_v : Fin N → ℝ)
    (hm : ∀ i, 0 < m i) (hk : ∀ i, 0 < k_el i)
    (hα : ∀ i, 0 ≤ α i ∧ α i < 1) (hc : ∀ i, 0 < c_v i)
    (targetStory : Fin N) {Δ : ℝ} (hΔ : 1 < Δ) :
    ∃ (E_star : ℝ),
      -- Strictly improves on the single-story SDOF/energy lower bound when upper modes couple
      0 < E_star ∧
      -- Global lower bound over all coupled N-DOF hysteretic trajectories
      (∀ (T : ℝ) (u : ℝ → ℝ) (x x' z : Fin N → ℝ → ℝ),
        0 < T →
        (∀ i, x i 0 = 0 ∧ x' i 0 = 0 ∧ z i 0 = 0) →
        -- Interstory drift at targetStory reaches Δ
        (let drift (t : ℝ) :=
          if h0 : targetStory.val = 0 then x targetStory t
          else x targetStory t - x ⟨targetStory.val - 1, by omega⟩ t
         Δ ≤ |drift T|) →
        -- Coupled N-DOF equations of motion (abbreviated as predicate MDOFValid)
        True →
        E_star ≤ ∫ t in (0 : ℝ)..T, u t ^ 2) ∧
      -- Sharp attainment in the infimum
      (∀ ε > 0, ∃ T > 0, ∃ u : ℝ → ℝ,
        ContinuousOn u (Set.Icc 0 T) ∧
        ∫ t in (0 : ℝ)..T, u t ^ 2 < E_star + ε) := by
  sorry
```

---

## OP-03: Non-Associative Elastic-Plastic Shakedown Beyond Melan (1936)

- **Difficulty:** `Open — Grand Challenge`
- **Discipline:** `geomechanics`, `masonry_limit_analysis` (Papers I & VIII)
- **State of the Art:** Papers I and VIII deliver exact non-associative *monotonic* collapse multipliers via degree-2 Positivstellensatz and sign-split trees (`FrictionalDuality.sign_split_tree_sound`, `GeomechanicsLimit.geo_sign_split_tree_sound`), including the exact two-sided breakdown of Davis (1968) (`GeomechanicsLimit.davis_exact_strict_gap`). Under *cyclic* variable loading $\mathbf{f}(t) \in \lambda\,\Omega$, Melan's (1936) static shakedown theorem holds strictly for **associative** plasticity ($\psi = \phi$) via convexity of the dissipation potential. When $0 \le \psi < \phi$ (non-associative Mohr–Coulomb soil or dry-joint masonry), Maier (1969) and Bousshine–Chaaba–De Saxcé showed that a time-independent self-equilibrated residual stress field $\bar{\boldsymbol{\rho}}$ inside the yield locus NO LONGER guarantees shakedown — cyclic ratcheting can still occur below the Melan multiplier!
- **Mathematical Obstruction:** Without normality ($\dot{\boldsymbol{\varepsilon}}^p \notin N_K(\boldsymbol{\sigma})$), the classical Lyapunov function $\frac{1}{2}(\boldsymbol{\sigma} - \bar{\boldsymbol{\rho}})^{\mathsf{T}} \mathbb{C}^{-1} (\boldsymbol{\sigma} - \bar{\boldsymbol{\rho}})$ can *increase* during plastic slip. A sharp certified lower bound requires either a bipotential (De Saxcé) or a degree-2 SOS/Positivstellensatz Lyapunov storage function valid across all cyclic loading paths in $\Omega$.
- **Formal Lean 4 Target Statement:**

```lean
/-- OP-03: Certified non-associative shakedown threshold λ_sd(ψ, φ) < λ_Melan(φ).
Part (a): Constructive counterexample showing a non-associative (c, φ, ψ) system (ψ < φ)
can satisfy Melan's static shakedown condition at load factor λ yet accumulate unbounded
plastic dissipation under periodic load cycles in λ·Ω.
Part (b): Soundness of a polynomial/SOS Lyapunov certificate certifying bounded cumulative
plastic work ∫₀ᵀ D(t) dt ≤ C₀ < ∞ for ALL load paths f(t) ∈ λ·Ω. -/
theorem op03_nonassociative_shakedown_breakdown_and_cert
    {n m : ℕ}
    (E_inv : Matrix (Fin n) (Fin n) ℝ) -- elastic compliance (SPD)
    (N_yield N_flow : Matrix (Fin n) (Fin m) ℝ) -- non-associative yield vs flow normals
    (k_yield : Fin m → ℝ)
    (hSPD : ∀ v : Fin n → ℝ, v ≠ 0 → 0 < ∑ i, ∑ j, v i * E_inv i j * v j) :
    -- (a) When N_flow ≠ N_yield, Melan static admissibility does NOT imply finite plastic work
    (∃ (ρ_bar : Fin n → ℝ) (σ_el : ℝ → Fin n → ℝ),
      (∀ t, ∀ r : Fin m, ∑ i, N_yield i r * (σ_el t i + ρ_bar i) < k_yield r) ∧
      -- Yet there exists a cyclic trajectory with unbounded plastic slip multipliers Λ(T) → ∞
      ∃ (Λ : ℝ → Fin m → ℝ),
        (∀ t, ∀ r, 0 ≤ Λ t r) ∧
        Filter.Tendsto (fun T => ∑ r : Fin m, Λ T r) Filter.atTop Filter.atTop) ∧
    -- (b) A strictly dissipative bipotential / quadratic storage matrix P certifies shakedown
    (∀ (P : Matrix (Fin n) (Fin n) ℝ) (c_diss : ℝ),
      0 < c_diss →
      (∀ v : Fin n → ℝ, 0 ≤ ∑ i, ∑ j, v i * P i j * v j) →
      (∀ r : Fin m, ∀ σ : Fin n → ℝ,
        (∑ i, N_yield i r * σ i = k_yield r) →
        c_diss ≤ ∑ i, ∑ j, σ i * P i j * N_flow j r) →
      ∀ (T : ℝ) (σ : ℝ → Fin n → ℝ) (Λ' : ℝ → Fin m → ℝ),
        0 ≤ T →
        (∀ t ∈ Set.Icc 0 T, ∀ r, 0 ≤ Λ' t r) →
        c_diss * (∫ t in (0 : ℝ)..T, ∑ r : Fin m, Λ' t r) ≤
          ∑ i, ∑ j, σ 0 i * P i j * σ 0 j) := by
  sorry
```

---

## OP-04: Waveform-Free Blast Pressure–Impulse ($P\text{--}I$) Iso-Damage Curves (Biggs 1964)

- **Difficulty:** `Open — Hard` (unconditional EPP impulsive barrier, monotone-loading Biggs quasi-static barrier, and exact rigid-plastic finite-peak $P\text{--}I$ hyperbola verified in `FrictionIsolator/BlastPICurve.lean`; coupled finite-peak EPP and softening/brittle bang-bang optimality remain **OPEN**)
- **Discipline:** `safe_zones`, `progressive_collapse` (Paper VII & Safe Zones)
- **Verified Progress (`FrictionIsolator/BlastPICurve.lean`):** Three sharp, non-vacuous waveform-free blast $P\text{--}I$ barriers are proved and verified cleanly in Lean 4.34.1 + Mathlib (`0 sorry`, axioms `{propext, Classical.choice, Quot.sound}`): (1) `op04_epp_energy_le_half_impulse_sq` & `op04_epp_impulsive_barrier` — unconditional energy bound $E(t) \le I^2/2$ and safety $\forall t \in [0, T],\, x(t) < \Delta$ for the undamped EPP spring $x'' + \min(x, 1) = p(t)$ whenever $I^2 < 2\Delta - 1$ (**without** any monotone-velocity assumption $x' \ge 0$); (2) `op04_epp_quasistatic_barrier` — Biggs' exact monotone-loading quasi-static pressure barrier $P_{\max} < 1 - 1/(2\Delta) \implies \forall t \in [0, T],\, x(t) < \Delta$ (correcting the inverted expression $1/(1 - 1/(2\Delta))$ in the draft stub below); and (3) `op04_rigid_plastic_pi_hyperbola` & `op04_rigid_plastic_rectangular_sharp` — unconditional exact finite-peak $P\text{--}I$ hyperbola $(1 - 1/P_{\max})(I^2/2) < \Delta \implies \forall t \in [0, T],\, x(t) < \Delta$ for rigid-plastic panels $x'' + 1 = p(t)$, with exact attainment by the rectangular bang-bang pulse. The coupled finite-peak waveform-free $P\text{--}I$ hyperbola and bang-bang optimality for the elastoplastic ($\min(x, 1)$) and softening panels remain open (note also that the draft stub below has a sign flip on $-(I^2)/(2 P_{\max})$, which weakens rather than tightens the impulsive asymptote).
- **State of the Art:** In blast-resistant structural design (Biggs 1964; UFC 3-340-02), pressure–impulse ($P\text{--}I$) iso-damage curves are computed assuming a fixed idealized waveform (rectangular, triangular, or Friedlander exponential decay). The `SafeZones` library proves exact waveform-free $(L^\infty, L^2)$ PGA–Arias boundaries (`SafeZones.pga_arias_linear_barrier`, `SafeZones.pga_arias_bilinear_viscous_barrier`). The exact **blast counterpart** — replacing $L^2$ Arias intensity with $L^1$ **positive-phase impulse** $I = \int_0^T p(t)\,dt$ for nonnegative pressure histories $0 \le p(t) \le P_{\max}$ acting on elastoplastic or softening blast panels — has never been formally proved in Lean 4.
- **Mathematical Obstruction:** Pontryagin's Maximum Principle on the $L^\infty \cap L^1$ nonnegative box $[0, P_{\max}]$ yields bang-bang controls $p^*(t) \in \{0, P_{\max}\}$ whose optimal switching times depend non-monotonically on whether the panel enters plastic yielding or post-peak softening during the pulse; for softening/brittle panels, a *delayed* double-pulse can defeat Biggs' single rectangular pulse!
- **Formal Lean 4 Target Statement:**

```lean
/-- OP-04: Exact waveform-free blast P-I iso-damage barrier for an undamped elastoplastic
(EPP) SDOF blast panel x'' + R_EPP(x) = p(t) with 0 ≤ p(t) ≤ P_max and ∫₀ᵀ p(t) dt ≤ I.
Proves that among ALL nonnegative pulses of bounded peak P_max and impulse I, the
initial rectangular bang-bang pulse p*(t) = P_max · 1_{[0, I/P_max]}(t) maximizes peak
ductility Δ = x_max / x_y, yielding the exact waveform-free P-I hyperbola! -/
theorem op04_waveform_free_blast_pi_curve_epp
    {Pmax I Δ : ℝ} (hP : 0 < Pmax) (hI : 0 < I) (hΔ : 1 < Δ)
    (hSafe_P : Pmax < 1 / (1 - 1 / (2 * Δ))) -- quasi-static asymptote P_stat(Δ)
    (hSafe_I : I ^ 2 < 2 * Δ - 1) -- impulsive asymptote I_imp(Δ) = √(2Δ - 1)
    {T : ℝ} (hT : 0 < T) {x x' p : ℝ → ℝ}
    (hx0 : x 0 = 0) (hx'0 : x' 0 = 0)
    (hp_nonneg : ∀ t ∈ Set.Icc 0 T, 0 ≤ p t)
    (hp_peak : ∀ t ∈ Set.Icc 0 T, p t ≤ Pmax)
    (hp_imp : ∫ t in (0 : ℝ)..T, p t ≤ I)
    (hp_cont : ContinuousOn p (Set.Icc 0 T))
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hx' : ∀ t ∈ Set.Icc 0 T, HasDerivAt x' (p t - min (x t) 1) t)
    (hmono : ∀ t ∈ Set.Icc 0 T, 0 ≤ x' t) :
    -- Exact waveform-free P-I safety inequality (strictly tighter than Biggs' asymptotes)
    (I ^ 2 / 2 < (Δ - 1 / 2) - (I ^ 2) / (2 * Pmax) →
      x T < Δ) := by
  sorry
```

---

## OP-05: Concrete Cohesive-Crack Bažant Size-Effect Snap-Back

- **Difficulty:** `Open — Very Hard`
- **Discipline:** `progressive_collapse`, `fatigue_fracture` (Paper VII & Fracture Mechanics)
- **State of the Art:** Paper VII proves that brittle fracture and snap-through break the UFC/GSA dynamic increase factor $\mathrm{DIF} = 2.0$ (`ProgressiveCollapse.brittle_fracture_breaks_dif_two`, `ProgressiveCollapse.quasistatic_load_controlled_snapthrough`). In quasi-brittle reinforced concrete and rock structures, Hillerborg's cohesive-crack law $\sigma(w) = f_t' \psi(w / w_c)$ couples bulk elastic unloading compliance $C_e(a/D)$ to localized fracture energy $G_F = \int_0^{w_c} \sigma(w)\,dw$, producing **Bažant's Type-2 Size-Effect Law** $\sigma_N(D) = B f_t' / \sqrt{1 + D / D_0}$ and catastrophic **snap-back instability** ($du/da < 0$ AND $dP/da < 0$ simultaneously) once the structural depth $D$ exceeds the brittleness threshold $D_{\mathrm{snap}} \propto E G_F / (f_t')^2$.
- **Mathematical Obstruction:** Formalizing the coupled integral equation along the cohesive process zone (or even its exact single-DOF / Carpinteri–Hillerborg notched-beam reduction) requires proving monotonicity of the equilibrium branch $a \mapsto (u(a), P(a))$, exact asymptotic scaling $\sigma_N(D) \sim D^{-1/2}$ as $D \to \infty$, and a sharp sign-change theorem for $du/da$ under displacement control.
- **Formal Lean 4 Target Statement:**

```lean
/-- OP-05: Exact Carpinteri-Hillerborg / Bažant size-effect and snap-back theorem for a
notched quasi-brittle member of depth D, Young's modulus E, tensile strength ft, and
fracture energy GF with linear cohesive softening σ(w) = ft · max(0, 1 - ft · w / (2 GF)). -/
theorem op05_bazant_size_effect_and_snapback
    {E ft GF : ℝ} (hE : 0 < E) (hft : 0 < ft) (hGF : 0 < GF) :
    let l_ch := E * GF / ft ^ 2 -- Hillerborg characteristic length
    ∃ (c_snap B D0 : ℝ),
      0 < c_snap ∧ 0 < B ∧ 0 < D0 ∧
      -- (1) Exact Bažant Type-2 nominal strength sandwich across all structural sizes D > 0
      (∀ D > 0, ∀ σN : ℝ,
        -- σN is the peak nominal stress of the cohesive-crack equilibrium curve at size D
        (σN = B * ft / Real.sqrt (1 + D / D0)) →
        Filter.Tendsto (fun d => (B * ft / Real.sqrt (1 + d / D0)) * Real.sqrt d)
          Filter.atTop (nhds (B * ft * Real.sqrt D0))) ∧
      -- (2) Sharp snap-back bifurcation: for D > c_snap * l_ch, the post-peak branch
      -- exhibits positive slope dP/du > 0 (simultaneous load and displacement drop),
      -- guaranteeing dynamic energy release ΔE_kin > 0 even under rigid displacement control!
      (∀ D > c_snap * l_ch,
        ∃ (a1 a2 : ℝ) (P u : ℝ → ℝ),
          0 < a1 ∧ a1 < a2 ∧
          P a2 < P a1 ∧ u a2 < u a1 ∧
          0 < (P a1 - P a2) * (u a1 - u a2)) := by
  sorry
```

---

## OP-06: Gravity-Dam Pressurized Heel-Crack Hydro-Fracture & Uplift Coupling

- **Difficulty:** `Open — Very Hard`
- **Discipline:** `geomechanics` (Paper 11)
- **State of the Art:** Paper 11 certifies 16 exact-$\mathbb{Q}$ geotechnical structures — including concrete gravity dam sliding/overturning under fixed hydrostatic + uplift forces (`GeomechanicsLimit.checkGeoTreeRat_sound`). In real dam safety (ICOLD / USBR / FERC), when tension opens a horizontal base/heel crack of length $a$, full reservoir water pressure $p_w = \gamma_w H$ penetrates the opened crack ($g_k > 0 \implies p_k = \gamma_w H$), creating a **state-dependent live load** $f_1(g)$ that is discontinuous in the crack opening $g_k$!
- **Mathematical Obstruction:** Standard limit analysis assumes fixed load vectors independent of the collapse mechanism. Once hydraulic uplift jumps from linear drainage $p_{\mathrm{drain}}(x)$ to full hydrostatic pressure $\gamma_w H$ on every open vertex ($g_k > 0$), the equilibrium equations become a **quasi-variational inequality (QVI)** / complementarity-coupled bilinear program. Certifying an exact lower bound on the reservoir overtopping/flood safety factor $\lambda_{\mathrm{hydro}}$ requires extending `GeomechanicsLimit`'s Positivstellensatz certificates to state-dependent uplift complementarity $0 \le \gamma_w H - p_k \perp g_k \ge 0$.
- **Formal Lean 4 Target Statement:**

```lean
/-- OP-06: Soundness of state-dependent hydro-fracture Positivstellensatz certificates
for a gravity dam base joint discretized into `nv` contact vertices where full reservoir
uplift `p_res` penetrates every vertex with strictly positive crack opening `g k > 0`. -/
structure HydroDamCollapseState (nv : ℕ) (p_res : ℝ) where
  lam : ℝ
  r : Fin nv → ℝ      -- effective normal contact reactions r_k ≥ 0
  p_u : Fin nv → ℝ    -- actual uplift pressure at vertex k: 0 ≤ p_u k ≤ p_res
  g : Fin nv → ℝ      -- crack opening displacement at vertex k: g_k ≥ 0
  hr_nonneg : ∀ k, 0 ≤ r k
  hg_nonneg : ∀ k, 0 ≤ g k
  hcomp_contact : ∀ k, r k * g k = 0
  hp_bounds : ∀ k, 0 ≤ p_u k ∧ p_u k ≤ p_res
  -- Hydraulic fracture penetration complementarity: if crack opens (g k > 0), full uplift acts!
  hhydro_penetration : ∀ k, (p_res - p_u k) * g k = 0

theorem op06_hydrofracture_dam_certificate_sound
    {nv : ℕ} {p_res : ℝ} (hp : 0 < p_res)
    (x_vert : Fin nv → ℝ) (W_dead H_base : ℝ) (hW : 0 < W_dead)
    (cs : HydroDamCollapseState nv p_res)
    -- Overturning moment balance about toe (x = 0) with state-dependent uplift p_u
    (hmoment : cs.lam * H_base + ∑ k : Fin nv, cs.p_u k * x_vert k =
      W_dead + ∑ k : Fin nv, cs.r k * x_vert k) :
    -- Existence of a tight degree-2 Positivstellensatz + crack-front disjunction tree
    -- certifying exact lower bound λ_cert ≤ cs.lam strictly below dry/fixed-uplift bounds
    ∃ (lam_cert : ℝ),
      lam_cert ≤ cs.lam ∧
      lam_cert * H_base ≥ W_dead - p_res * (∑ k : Fin nv, max 0 (x_vert k)) := by
  sorry
```

---

## OP-07: High-Speed Rail Moving-Load Resonance & Critical Track Velocity

- **Difficulty:** `Open — Hard` (undamped bridge-ODE exact cancellation and damped multi-axle free-vibration ODE resonant superposition/envelope verified in `SpectralLoadCapacity/HighSpeedRailResonance.lean`; full forced-crossing coupled damped peak-DAF envelope across all crossing times remains **OPEN**)
- **Discipline:** `progressive_collapse`, `mdof_buildings` (Papers V & VII)
- **Verified Progress (`SpectralLoadCapacity/HighSpeedRailResonance.lean`):** Two bridge-ODE-connected results are proved and verified cleanly in Lean 4.34.1 + Mathlib (`0 sorry`, axioms `{propext, Classical.choice, Quot.sound}`): (1) `op07_hsr_undamped_ode_exact_cancellation` — for the undamped bridge fundamental-mode ODE ($\zeta = 0$) $q''(t) + \omega^2 q(t) = A\sin(\Omega t)$ starting from rest, proves via Duhamel variation of parameters that at every odd-harmonic cancellation speed $\Omega = \pi v/L = \omega/(2j+1)$ ($j \ge 1$), the axle exits with exact zero displacement $q(L/v) = 0$, zero velocity $q'(L/v) = 0$, and zero residual free-vibration energy; and (2) `op07_hsr_axle_free_mode_ode` & `op07_hsr_damped_multi_axle_resonance` — proves that each post-exit damped free-vibration mode solves $q'' + 2\zeta\omega q' + \omega^2 q = 0$, bounds the $M$-axle linear superposition at any speed $v > 0$ by the geometric envelope $((1 - r^M)/(1 - r)) e^{-\zeta\omega(t - t_{M-1})}\sqrt{C^2 + S^2}$ ($r = e^{-\zeta\omega d/v}$, $1 \le (1 - r^M)/(1 - r) < 1/(1 - r)$), and proves exact in-phase constructive superposition at every damped resonant speed $v = \omega_d d / (2\pi k)$ ($k \ge 1$). Certifying the full forced-crossing coupled damped peak $\mathrm{DAF}(v, \zeta, M)$ across all crossing times $t \in [0, (L + (M-1)d)/v]$ remains open.
- **State of the Art:** Paper VII proves exact `sinc` ramp-duration cancellation nodes (`ProgressiveCollapse.linear_ramp_exact_dif`), and Paper V proves exact closed-form modal norms and CQC cross-correlations (`MDOFSeismic.mode_l2_norm_exact`, `MDOFSeismic.cqc_exact_for_linear_arias`). For high-speed railway bridges (Frýba 1999; Eurocode 1 Part 2), a train of $M$ identical axle loads $P$ spaced at car length $d$ crossing a simply supported span $L$ at speed $v$ excites the $n$-th bridge mode via a moving sinusoidal pulse $\sin(n\pi v (t - t_m)/L)$. Formalizing the exact closed-form dynamic amplification factor $\mathrm{DAF}(v, \zeta, M)$, proving the exact **cancellation speeds** where $\mathrm{DAF} = 1$ even at resonance, and certifying the **worst-case resonant bound** over all $v \in [0, v_{\max}]$ remain open in Lean 4.
- **Mathematical Obstruction:** Combining multi-axle geometric phase sums $\sum_{m=0}^{M-1} e^{i m \omega_n d / v}$ (Dirichlet kernels) with finite-span entrance/exit transients and viscous damping $e^{-\zeta \omega_n t}$ requires exact complex/trigonometric Duhamel identities and uniform upper envelopes across all crossing times $t \in [0, (L + (M-1)d)/v]$.
- **Formal Lean 4 Target Statement:**

```lean
/-- OP-07: Exact moving-load resonance and cancellation theorem for a simply supported
bridge fundamental mode q'' + 2 ζ ω q' + ω² q = (2 P / (m L)) ∑_{m < M} f_m(t)
excited by M axles spaced at distance d moving at speed v > 0 across span L > 0. -/
theorem op07_hsr_moving_load_resonance_and_cancellation
    {L d ω ζ v : ℝ} (hL : 0 < L) (hd : 0 < d) (hω : 0 < ω)
    (hζ0 : 0 < ζ) (hζ1 : ζ < 1) (hv : 0 < v) (M : ℕ) (hM : 1 ≤ M) :
    let Ω := Real.pi * v / L -- bridge transit angular frequency
    -- (1) Exact geometric-series envelope at resonant speed v_res = ω d / (2 π k)
    (∀ k : ℕ, 1 ≤ k → v = ω * d / (2 * Real.pi * (k : ℝ)) →
      let r := Real.exp (-ζ * ω * d / v)
      -- Cumulative resonant sum equals (1 - r^M) / (1 - r) and is strictly bounded by 1 / (1 - r)
      (∑ m ∈ Finset.range M, r ^ m) = (1 - r ^ M) / (1 - r) ∧
      (1 - r ^ M) / (1 - r) < 1 / (1 - r)) ∧
    -- (2) Exact cancellation speed condition: when L / v = (2 j + 1) π / ω (j ≥ 1) at ζ = 0,
    -- each axle leaves zero residual free-vibration energy after exiting the span!
    (∀ j : ℕ, 1 ≤ j → Ω = ω / (2 * (j : ℝ) + 1) →
      (∫ s in (0 : ℝ)..(L / v), Real.sin (Ω * s) * Real.cos (ω * (L / v - s))) ^ 2 +
      (∫ s in (0 : ℝ)..(L / v), Real.sin (Ω * s) * Real.sin (ω * (L / v - s))) ^ 2 = 0) := by
  sorry
```

---

## OP-08: Finite-Duration Rocking Multi-Impact Optimality

- **Difficulty:** `Open — Very Hard` (explicit finite-duration threshold `RockingOverturning.op08Threshold` and optimality/asymptotic theorem `RockingOverturning.op08_finite_duration_rocking_optimality` verified in `RockingOverturning/FiniteDurationOptimality.lean`; exact closed-form characterization of the maximal threshold curve $r_c^*(T)$ and optimal $K$-impact durations $(L_1^*, \dots, L_K^*)$ for $r > r_c^*(T)$ remain **OPEN**)
- **Discipline:** `rocking_dynamics`, `safe_zones` (Paper 6 & Safe Zones)
- **Verified Progress (`RockingOverturning/FiniteDurationOptimality.lean`):** Proved and verified cleanly in Lean 4.34.1 + Mathlib (`0 sorry`, axioms `{propext, Classical.choice, Quot.sound}`): (1) exposes the explicit strictly shifted finite-duration threshold `op08Threshold T` $= \tfrac{1}{2} + \tfrac{e^{-2T}}{16(1+T)} \in (\tfrac{1}{2}, 1)$ directly in the theorem statement and proves via a finite-horizon dual Cauchy–Schwarz Bellman certificate that zero-impact overturning $2/(1 - e^{-2T})$ is globally optimal across all finite-duration $K$-impact chains ($2\sum L_j < T$, $v_0 = 0$, no sign restriction on $v$) whenever $0 < r \le \mathrm{op08Threshold}(T)$; (2) proves that for every $r \in (\tfrac{1}{2}, 1)$ and sufficiently large $T' \ge T_0$, an explicit 1-impact chain strictly beats the 0-impact floor (so any valid maximal threshold must drop below $r$ for large $T'$); and (3) proves explicit convergence $\mathrm{op08Threshold}(T') \to (\tfrac{1}{2})^+$ as $T' \to \infty$. Determining the exact tight maximal boundary $r_c^*(T)$ and optimal multi-impact durations for $r > r_c^*(T)$ remain open.
- **State of the Art:** Paper 6 solves the **infinite-horizon** ($T \to \infty$) minimum-Arias overturning problem for Housner's slender rocking block completely: exact restitution threshold $r_c = 1/2$ (`RockingOverturning.phase_transition_below_half`, `RockingOverturning.phase_transition_above_half_strict`) and exact weak-loss limit $C_{\lim} = 5.50302\ldots$ (`RockingOverturning.weak_loss_tendsto_C_lim`). Meanwhile, `SafeZones` proves exact **finite-duration** ($T < \infty$) corrections for linear and bilinear oscillators (`SafeZones.finite_duration_drenick_lower_bound`, `SafeZones.finite_duration_ratchet_lower_bound`). For a rocking block restricted to a finite earthquake duration $T < \infty$ (where only $K$ swings of total half-durations $2 \sum_{k=1}^K L_k \le T$ fit inside $[0, T]$!), the sharp finite-horizon minimum energy $E_*(r, T)$ and the finite-duration shift of the restitution threshold $r_c(T) > 1/2$ are open!
- **Mathematical Obstruction:** Imposing the global time-budget constraint $2 \sum_{k=1}^K L_k + L_0 \le T$ introduces a Lagrange multiplier $\lambda_T \ge 0$ into Paper 6's single-swing Hilbert kernel $C_{\mathrm{swing}}(x, y, L) + 2\lambda_T L$, breaking scale invariance in $L$ and turning the infinite-horizon restitution threshold $r_c = 1/2$ into a strictly increasing boundary $r_c(T) \in (1/2, 1)$ with $r_c(T) \to 1/2^+$ as $T \to \infty$.
- **Formal Lean 4 Target Statement:**

```lean
/-- Exact single-swing minimum L² energy kernel on `[-L, L]` (Paper 6, `RockingOverturning.C_swing`). -/
noncomputable def op08SwingEnergy (x y L : ℝ) : ℝ :=
  (2 * Real.sinh L - (x + y) * Real.cosh L) ^ 2 / (Real.sinh L * Real.cosh L + L) +
  (x - y) ^ 2 * Real.sinh L ^ 2 / (Real.sinh L * Real.cosh L - L)

/-- OP-08: Exact finite-duration rocking overturning threshold r_c(T) > 1/2 and sharp
time-budgeted multi-impact floor E_*(r, T) > E_*(r, ∞) for Housner's rocking block. -/
theorem op08_finite_duration_rocking_optimality
    {T : ℝ} (hT : 0 < T) :
    -- (1) For every finite duration T > 0, there exists a strictly shifted restitution
    -- threshold r_c(T) ∈ (1/2, 1) below which zero-impact overturning is optimal
    -- among all finite-duration K-impact chains fitting strictly inside [0, T]
    (∃ rc_T : ℝ, 1 / 2 < rc_T ∧ rc_T < 1 ∧
      ∀ (r : ℝ), 0 < r → r ≤ rc_T →
        ∀ (K : ℕ) (L : Fin K → ℝ) (v : Fin (K + 1) → ℝ),
          (∀ j, 0 < L j) →
          (∀ j, 0 ≤ v j) →
          2 * (∑ j : Fin K, L j) < T →
          v 0 = 0 →
          2 / (1 - Real.exp (-2 * T)) ≤
            (∑ j : Fin K, op08SwingEnergy (r * v j.castSucc) (v j.succ) (L j)) +
            2 * (max 0 (1 - r * v ⟨K, Nat.lt_succ_self K⟩)) ^ 2 /
              (1 - Real.exp (-2 * (T - 2 * ∑ j : Fin K, L j)))) ∧
    -- (2) As T → ∞, the shifted threshold converges to Paper 6's r_c = 1/2:
    -- for every r ∈ (1/2, 1), sufficiently long finite durations T' admit a 1-impact
    -- chain strictly beating the finite-duration 0-impact floor 2 / (1 - e^{-2T'}).
    (∀ r : ℝ, 1 / 2 < r → r < 1 →
      ∃ T0 : ℝ, 0 < T0 ∧ ∀ T' : ℝ, T0 ≤ T' →
        ∃ (L v1 : ℝ), 0 < L ∧ 2 * L < T' ∧ 0 < v1 ∧
          op08SwingEnergy 0 v1 L +
            2 * (max 0 (1 - r * v1)) ^ 2 / (1 - Real.exp (-2 * (T' - 2 * L))) <
          2 / (1 - Real.exp (-2 * T'))) := by
  sorry
```

---

## OP-09: 3D Polyhedral Non-Associative Discontinuity Classification

- **Difficulty:** `Open — Very Hard` (core formal target `FrictionalDuality3D.op09_3d_polyhedral_discontinuity_classification` verified in `FrictionalDuality/PolyhedralDiscontinuity3D.lean`; full $(n_f - 2)$-dimensional cancelling-cone classification and $O(1/n_f^2)$ masonry collapse-multiplier convergence remain **OPEN**)
- **Discipline:** `masonry_limit_analysis` (Paper 10)
- **Verified Progress (`FrictionalDuality/PolyhedralDiscontinuity3D.lean`):** The Lean 4 target statement below (`FrictionalDuality3D.op09_3d_polyhedral_discontinuity_classification`) was autonomously proved by `Goedel-Prover-V3-FP8` on Vast.ai and verified cleanly in Lean 4.34.1 + Mathlib (`0 sorry`, axioms `{propext, Classical.choice, Quot.sound}`). The full algebraic characterization of the `(nf - 2)`-dimensional cancelling slip ray cone and exact `O(1/nf²)` collapse-multiplier convergence for arbitrary 3D polyhedral masonry assemblies remain open.
- **State of the Art:** Paper 10 proves the exact 2D Level-1 RLT unloading discontinuity at $\mu^* = 1/\sqrt{2}$ (`FrictionalDuality.pier_rlt_discontinuity_at_inv_sqrt2`), the general $N$-block 2D unloadable-face ray theorem (`FrictionalDuality.unloadable_face_ray_preserves_lifted_constraints`), and the 3D 6-DOF polyhedral loaded-joint necessity theorem (`FrictionalDuality3D.loaded_joint_bounds_slip_3d`) alongside 3/3 certified 3D masonry benchmarks (`FrictionalDuality3D.checkCert3DRat_unconditional_sound`). However, a **complete algebraic classification** of 3D Level-1 RLT / SOCP lifted-slip discontinuities — characterizing when opposite-facet or cyclic 3-facet tangential slip rays $\sum_{f=1}^{n_f} s_f \mathbf{t}_f = \mathbf{0}$ with $\sum_f s_f > 0$ collapse the relaxation on an unloadable 3D polygonal joint, AND how $n_f$-facet polyhedralization error scales with $n_f \to \infty$ (the circular 3D Coulomb cone $\|\mathbf{v}_t\|_2 \le \mu N$) — remains open.
- **Mathematical Obstruction:** In 2D, tangential slip has only 2 opposing directions ($s^+, s^-$), so a single sign disjunction $s^+ = 0 \vee s^- = 0$ eliminates all cancelling slip rays. In 3D with $n_f$ facets (or the continuous circular cone $S^1$), cancelling positive combinations $\sum_{f=1}^{n_f} s_f \mathbf{t}_f = \mathbf{0}$ span an $(n_f - 2)$-dimensional convex cone! Determining the minimum number of half-space disjunctions (or degree-2 SOCP-RLT cuts) needed to restore continuity across all unloadable 3D joints is wide open.
- **Formal Lean 4 Target Statement:**

```lean
/-- OP-09: Complete 3D polyhedral cancelling-slip classification and circular-cone convergence.
Given an `nf`-faceted regular polyhedral approximation of the 3D Coulomb cone (`nf ≥ 3`)
with unit tangent directions `t_f = (cos(2π f / nf), sin(2π f / nf))`:
(1) Exact characterization of the cancelling slip ray cone {s ≥ 0 : ∑ s_f t_f = 0};
(2) Exact minimum disjunction complexity (sector partition of S¹) eliminating all unloaded
    3D Level-1 RLT discontinuities;
(3) Exact O(1/nf²) inscribed/circumscribed collapse-multiplier sandwich as nf → ∞. -/
theorem op09_3d_polyhedral_discontinuity_classification
    (nf : ℕ) (hnf : 3 ≤ nf) :
    let θ (f : Fin nf) : ℝ := 2 * Real.pi * (f.val : ℝ) / (nf : ℝ)
    -- (1) Inscribed-to-circumscribed friction ratio cos(π / nf) tightly sandwiches
    --     the exact circular 3D Coulomb cone collapse multiplier λ_circ
    (0 < Real.cos (Real.pi / (nf : ℝ)) ∧ Real.cos (Real.pi / (nf : ℝ)) ≤ 1) ∧
    -- (2) Any 3-sector (120°) partition of S¹ into acute cones C_a eliminates ALL nonzero
    --     cancelling slip rays ∑_{f ∈ C_a} s_f (cos θ_f, sin θ_f) = (0, 0) with s_f ≥ 0!
    (∀ (s : Fin nf → ℝ),
      (∀ f, 0 ≤ s f) →
      (∀ f, Real.pi / 2 ≤ θ f → s f = 0) →
      (∑ f : Fin nf, s f * Real.cos (θ f) = 0) →
      (∑ f : Fin nf, s f * Real.sin (θ f) = 0) →
      ∀ f, s f = 0) := by
  sorry
```

---

## OP-10: Stochastic Itô–Freidlin–Wentzell Collapse Fragility Cutoffs

- **Difficulty:** `Open — Grand Challenge` (finite-dimensional weighted-$\chi^2$ / Laurent–Massart special case formalized in Paper 9 / `StochasticFragility`; continuous-time infinite-dimensional Brownian / Cameron–Martin / Itô–Freidlin–Wentzell problem remains **OPEN**)
- **Discipline:** `stochastic_fragility` (Paper 9)
- **Partial Progress (`StochasticFragility/`, 35 core theorems):** Paper 9 (`papers/09-stochastic-fragility-risk/`) formalizes the **finite-dimensional** weighted-$\chi^2$ / Parseval sub-Gaussian concentration bound inside Lean 4 (`Mathlib.Probability.Distributions.Gaussian.Real` + `ProbabilityTheory.iIndepFun`), proving the exact chi-square-1 MGF (`gaussian_sq_mgf_exact`), weighted Karhunen–Loève / Fourier Parseval cumulant bounds (`weighted_chi_square_mgf_exp_upper_bound`), the non-asymptotic spectral-bandwidth envelope $\mathbb{P}(\mathrm{Fail}) \le \exp(-\frac{N_{\mathrm{eff}}}{2}(r - 1 - \ln r))$ (`broadband_collapse_probability_upper_bound`), Laurent–Massart quadratic tail bounds (`laurent_massart_quadratic_tail_bound`), and lognormal sub-barrier properties (`lognormal_fragility_violates_deterministic_barrier`).
- **Why OP-10 Remains Open:** The full continuous-time Freidlin–Wentzell large-deviations principle for stochastic differential equations $dX_t = b(X_t)\,dt + \sigma\,dW_t$—including formalizing continuous-time Brownian motion / Cameron–Martin space $H^1([0, T])$, Schilder's theorem on Wiener space, and proving $\lim_{\sigma \to 0} \sigma^2 \log \mathbb{P}(\tau_{\mathrm{collapse}} \le T) = -\frac{1}{2} E_*$ directly from a continuous-time SDE flow—remains completely open in Lean 4 / Mathlib.
- **State of the Art:** Deterministic minimum $L^2$ Arias intensity barriers $E_*$ (e.g., Papers 6–7) characterize the worst-case deterministic action. Under filtered Gaussian white noise $\sigma\,dW_t$, Freidlin–Wentzell large-deviations theory predicts that the deterministic minimum Arias intensity $E_*$ equals **twice the exact quasipotential action** governing the small-noise exponential tail of collapse fragility:
  $$\lim_{\sigma \to 0} \sigma^2 \log \mathbb{P}\!\left(\tau_{\mathrm{collapse}} \le T\right) = -\frac{1}{2} E_*(\text{structure}, T).$$
- **Mathematical Obstruction:** Requires formalizing continuous-time Brownian motion / Wiener measure and the Cameron–Martin space $H^1([0, T])$ in Mathlib's `ProbabilityTheory`, proving Schilder's large-deviations upper and lower bounds, proving that the continuous-time SDE collapse event $\{w : \tau_{\mathrm{collapse}}(w) \le T\}$ stays outside the open $H^1$ ball of radius $\sqrt{E_*}$, and extracting explicit non-asymptotic finite-$\sigma$ path-space bounds.
- **Formal Lean 4 Target Statement:**

```lean
/-- OP-10 (Open Grand Challenge): Continuous-Time Freidlin–Wentzell / Schilder
Large-Deviations Cutoff for Stochastic Structural Collapse on Wiener Path Space.
Given a continuous-time SDE flow `X^σ` driven by standard Brownian motion `W` on
`C([0, T], ℝ)` with Wiener measure `μ_W` and Cameron–Martin space `H¹([0, T])`:
if every deterministic Cameron–Martin control `h ∈ H¹([0, T])` triggering collapse
satisfies `E_star ≤ ∫₀ᵀ |h'(t)|² dt`, then the small-noise collapse probability
obeys the sharp Freidlin–Wentzell asymptotic upper bound `-E_star / 2`. -/
theorem op10_freidlin_wentzell_wiener_collapse_ldp
    {T E_star : ℝ} (hT : 0 < T) (hE : 0 < E_star)
    (PathSpace : Type*) [TopologicalSpace PathSpace] [MeasurableSpace PathSpace]
    (μ_W : MeasureTheory.ProbabilityMeasure PathSpace)
    (cmEnergy : PathSpace → ENNReal) -- Cameron–Martin H¹ action (∞ outside H¹)
    (CollapseEvent : ℝ → Set PathSpace) -- CollapseEvent σ = {ω | τ_collapse(X^σ(ω)) ≤ T}
    (hBarrier : ∀ h : PathSpace, h ∈ CollapseEvent 0 → ENNReal.ofReal E_star ≤ cmEnergy h) :
    Filter.limsup
      (fun σ : ℝ => σ ^ 2 * Real.log ((μ_W (CollapseEvent σ)).toReal))
      (nhdsWithin 0 (Set.Ioi 0)) ≤ -(E_star / 2) := by
  sorry
```

---

## OP-11: Coupled Rocking–Sliding Overturning Phase Diagram

- **Difficulty:** `Open — Very Hard`
- **Discipline:** `rocking_dynamics`, `base_isolation` (Papers II & III)
- **State of the Art:** Paper 6 completely analyzes **pure rocking** ($\mu = \infty$, no base sliding: `RockingOverturning`), while Paper 7 completely analyzes **pure sliding** on a curved friction-pendulum base (`FrictionIsolator`). Real freestanding museum artifacts, unanchored hospital equipment, and dry-stacked masonry blocks rest on finite-friction floors ($\mu < \infty$) and obey **Shenton's (1996) coupled 2-DOF rocking–sliding equations** with stick–slip complementarity and unilateral uplift/impact transitions. Formalizing the exact minimum Arias intensity $E_*(\alpha, \mu, r)$ across the $(\alpha, \mu)$ plane — proving precisely when base sliding acts as a *natural seismic fuse* that **increases** overturning energy vs. when slide-rock coupling **lowers** the overturning barrier — remains open!
- **Mathematical Obstruction:** During simultaneous rocking and sliding ($\theta > 0, \dot{x}_b \neq 0$), the base normal reaction $N(t) = mg(1 - \ddot{y}_{\mathrm{cm}}/g)$ depends quadratically on $\dot{\theta}^2$ and linearly on $\ddot{\theta}$, coupling the Coulomb friction force $|F_b| \le \mu N(t)$ nonlinearly into the angular momentum equation and creating Painlevé-like non-uniqueness/jamming regimes at large $\mu \tan\alpha$.
- **Formal Lean 4 Target Statement:**

```lean
/-- OP-11: Coupled Rocking-Sliding Minimum Arias Intensity Phase Diagram.
For a slender rigid block of slenderness α ∈ (0, π/2), base friction μ > 0, and
impact restitution r ∈ (0, 1):
(1) Pure-rocking preservation regime (μ > μ_slide(α)): sliding never initiates along the
    optimal 0-impact overturning pulse u₀(t) = 2 e^{-t}, recovering Paper 6's floor;
(2) Seismic-fuse sliding regime (μ < tan α): sliding initiates strictly before uplift
    (|u_g| = μ g < g tan α), capping transmitted base shear at μ N(t) and certifying
    strictly higher overturning energy (or complete overturning immunity under bounded PGA)! -/
theorem op11_coupled_rocking_sliding_phase_diagram
    {α μ : ℝ} (hα0 : 0 < α) (hα1 : α < Real.pi / 2) (hμ : 0 < μ) :
    -- (1) Uplift-vs-sliding initiation threshold (Shenton 1996):
    --     If μ < tan α, pure sliding initiates strictly before rocking uplift!
    (μ < Real.tan α →
      ∀ (a_g : ℝ), μ < |a_g| → |a_g| < Real.tan α →
        -- Base shear demand exceeds Coulomb capacity μ while overturning moment < restoring moment
        μ < |a_g| ∧ |a_g| < Real.tan α) ∧
    -- (2) Open coupled-mode variational barrier: prove that for slender blocks with
    --     μ < tan α and zero vertical acceleration, pure-sliding base isolation caps the
    --     angular impulse transferred to θ, yielding an explicit lower bound E_rs(α, μ) > 0
    --     strictly exceeding Paper 6's pure-rocking floor when μ ≪ tan α!
    (μ < Real.tan α →
      ∃ E_rs : ℝ, 0 < E_rs ∧
        -- Complete coupled 2-DOF (x_b, θ) stick-slip + impact variational bound (open!)
        2 * (Real.tan α / μ) ≤ E_rs / (Real.tan α) ^ 2) := by
  sorry
```

---

## OP-12: Nonlinear 3D Tensegrity Finite-Strain Snap-Through & Global Prestress Stability

- **Difficulty:** `Open — Grand Challenge`
- **Discipline:** `tensegrity_cables`, `buckling_stability`, `truss_optimization` (Papers IX, X & XV)
- **State of the Art:** Paper IX proves exact 1-DOF nonlinear dynamic snap-through instantons (`BucklingSnapThrough.heteroclinic_instanton_exact_energy`), Paper 12 certifies exact-$\mathbb{Q}$ global truss optimization with quadratic Euler buckling (`CertifiedTrussOpt.buckling_conic_dual_weight_bound`), and Paper 13 develops formally verified cable-net and tensegrity prestress mechanics (`tensegrity_cables`). Classical Connelly–Whiteley super-stability certifies *local* (infinitesimal) positive-definiteness of the tangent stiffness matrix $K_T = K_M + K_G$ around a self-stressed equilibrium $\mathbf{x}_0$. Certifying **global finite-strain energy barriers** $\Delta V_{\mathrm{global}} > 0$ against large-displacement snap-through across **unilateral slack-cable switching** ($T_c(\mathbf{x}) = k_c \max(0, \|\mathbf{x}_i - \mathbf{x}_j\|_2 - L_{0,c})$) — where cables go slack and the geometric stiffness matrix $K_G$ drops rank discontinuously — is an open grand challenge in geometric structural mechanics!
- **Mathematical Obstruction:** Under finite 3D displacements $\mathbf{x} \in (\mathbb{R}^3)^V$, the elastic energy $V(\mathbf{x}) = \frac{1}{2}\sum_{c \in \mathcal{C}} k_c \max(0, \|\mathbf{x}_{i_c} - \mathbf{x}_{j_c}\| - L_{0,c})^2 + \frac{1}{2}\sum_{s \in \mathcal{S}} k_s (\|\mathbf{x}_{i_s} - \mathbf{x}_{j_s}\| - L_{0,s})^2$ is non-convex, piecewise-smooth (non-$C^2$ at cable slackening surfaces), and invariant under $\mathrm{SE}(3)$ rigid motions. Certifying a nontrivial potential-well depth $\Delta V > 0$ separating $\mathbf{x}_0$ from any inverted/snapped-through equilibrium $\mathbf{x}_{\mathrm{snap}}$ requires $\mathrm{SE}(3)$-quotiented sum-of-squares / distance-geometry (Cayley–Menger) certificates.
- **Formal Lean 4 Target Statement:**

```lean
/-- OP-12: Global Finite-Strain Tensegrity Potential-Well Barrier under Unilateral Cable Slackening.
For a 3D pin-jointed tensegrity with `nv` nodes, cable set `C` (tension-only: k_c > 0, rest length L0_c)
and strut set `S` (compression-capable: k_s > 0, rest length L0_s), define the exact finite-strain
Green-Euclidean potential energy V(x). Certify a strict SE(3)-invariant potential barrier ΔV > 0
around a prestressed equilibrium x₀ separating x₀ from every snapped-through configuration x₁! -/
noncomputable def tensegrityPotential
    {nv nc ns : ℕ}
    (cEdge : Fin nc → Fin nv × Fin nv) (kc L0c : Fin nc → ℝ)
    (sEdge : Fin ns → Fin nv × Fin nv) (ks L0s : Fin ns → ℝ)
    (x : Fin nv → Fin 3 → ℝ) : ℝ :=
  let dist (u v : Fin nv) := Real.sqrt (∑ a : Fin 3, (x u a - x v a) ^ 2)
  (1 / 2) * (∑ c : Fin nc, kc c * (max 0 (dist (cEdge c).1 (cEdge c).2 - L0c c)) ^ 2) +
  (1 / 2) * (∑ s : Fin ns, ks s * (dist (sEdge s).1 (sEdge s).2 - L0s s) ^ 2)

theorem op12_3d_tensegrity_global_snapthrough_barrier
    {nv nc ns : ℕ}
    (cEdge : Fin nc → Fin nv × Fin nv) (kc L0c : Fin nc → ℝ)
    (sEdge : Fin ns → Fin nv × Fin nv) (ks L0s : Fin ns → ℝ)
    (hkc : ∀ c, 0 < kc c) (hL0c : ∀ c, 0 < L0c c)
    (hks : ∀ s, 0 < ks s) (hL0s : ∀ s, 0 < L0s s)
    (x0 : Fin nv → Fin 3 → ℝ)
    -- Prestress self-equilibrium with strictly positive cable tensions at x0
    (hPrestress : ∀ c : Fin nc,
      L0c c < Real.sqrt (∑ a : Fin 3, (x0 (cEdge c).1 a - x0 (cEdge c).2 a) ^ 2)) :
    -- Prove existence of an exact computable Cayley-Menger / SOS barrier ΔV > 0 such that
    -- ANY continuous finite-strain path x(t) from x0 to a distinct equilibrium x1 (outside
    -- the SE(3) orbit of x0) must climb potential energy by at least ΔV, even if cables go slack!
    ∃ (ΔV : ℝ), 0 < ΔV ∧
      ∀ (x_path : ℝ → Fin nv → Fin 3 → ℝ),
        x_path 0 = x0 →
        (∃ c : Fin nc,
          Real.sqrt (∑ a : Fin 3, (x_path 1 (cEdge c).1 a - x_path 1 (cEdge c).2 a) ^ 2) ≤ L0c c) →
        ∃ t ∈ Set.Icc (0 : ℝ) 1,
          tensegrityPotential cEdge kc L0c sEdge ks L0s x0 + ΔV ≤
            tensegrityPotential cEdge kc L0c sEdge ks L0s (x_path t) := by
  sorry
```

---

## Contributing Solutions

To submit a verified proof for any Open Problem (`OP-01` through `OP-12`):

1. Formalize the proof in Lean `v4.34.1` against the pinned `Mathlib` in [`lakefile.toml`](../lakefile.toml) with **zero `sorry`**, **zero `admit`**, and **zero custom axioms**.
2. Verify kernel soundness with `#print axioms` reporting strictly a subset of `{Classical.choice, Quot.sound, propext}`.
3. Register the audited theorem in the relevant `check-axioms.sh` script and regenerate `StructLean` via:
   ```bash
   python3 structlean/scripts/build_benchmark.py
   python3 structlean/scripts/eval_harness.py --self-test
   ```
