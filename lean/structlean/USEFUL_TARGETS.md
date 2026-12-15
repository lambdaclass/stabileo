# Stabileo Curated Useful-Theorem Target Pack (`USEFUL_TARGETS.md`)

**Purpose:** High-value, non-vacuous, decomposed Lean 4.34.1 + Mathlib target theorems designed for automated proving (`Goedel-Prover-V3-FP8` on Vast.ai or local/OpenRouter provers) where every verified proof directly upgrades Stabileo's production solver certificates (`verify/Certify/`), solves publishable structural mechanics sub-problems (`StructLean`), or closes unproved building-code audit witnesses (`CodeContradictions`).

Every target in this pack is:
1. **Non-vacuous** (zero `→ True` / `∧ True` placeholders),
2. **Mathematically verified** before GPU spend (numerically and symbolically cross-checked),
3. **Self-contained top-level Lean 4** (compatible with `lean/tools/autoresearch`'s zero-trust verifier gate, `autoImplicit = false`, standard axioms `{propext, Classical.choice, Quot.sound}` only), and
4. **Commit-worthy** into `verify/Certify/`, `lean/StructLean/`, or `lean/CodeContradictions/` once kernel-verified.

---

## Overview Table

| ID | Track | Theorem Name | Connects To | Difficulty |
|---|---|---|---|---|
| **CERT-01** | Solver Certificates | `pdelta_amplification_coercivity_bound` | `engine/src/certify/buckling.rs`, `pdelta.rs` | **Medium** |
| **CERT-02** | Solver Certificates | `pdelta_coercive_jacobian_norm_bound` | `engine/src/certify/pdelta.rs` (`‖J⁻¹‖ ≤ 1/μ`) | **Medium** |
| **CERT-03** | Solver Certificates | `pdelta_newton_kantorovich_quadratic_contraction` | `engine/src/certify/pdelta.rs` (`4γη < 1`) | **Medium-Hard** |
| **CERT-04** | Solver Certificates | `pdelta_exact_solution_stability_margin` | `engine/src/certify/pdelta.rs` (`μ_A - βr > 0`) | **Medium** |
| **CERT-05** | Solver Certificates | `newmark_avg_accel_mdof_energy_identity` | `engine/src/certify/dynamics.rs` (`EnergyReport`) | **Medium-Hard** |
| **CERT-06** | Solver Certificates | `newmark_unconditional_and_conditional_stability` | `engine/src/certify/dynamics.rs` (`scheme_stability`) | **Medium-Hard** |
| **CERT-07** | Solver Certificates | `newmark_rayleigh_damping_energy_decay` | `engine/src/certify/dynamics.rs` (Rayleigh damping) | **Medium** |
| **CERT-08** | Solver Certificates | `hht_alpha_unconditional_routh_hurwitz` | `engine/src/certify/dynamics.rs` (`hht_stability`) | **Hard** |
| **BLAST-01** | Structural Mechanics | `blast_epp_energy_work_identity` | `OP-04` (Biggs 1964 EPP blast work-energy) | **Medium-Hard** |
| **BLAST-02** | Structural Mechanics | `blast_epp_waveform_free_impulsive_and_quasistatic_barriers` | `OP-04` (waveform-free $P\text{--}I$ asymptotes) | **Hard** |
| **BLAST-03** | Structural Mechanics | `blast_rigid_plastic_waveform_free_pi_hyperbola` | `OP-04` (exact rigid-plastic $P\text{--}I$ hyperbola) | **Hard** |
| **BLAST-04** | Structural Mechanics | `blast_rigid_plastic_rectangular_pulse_sharpness` | `OP-04` (rectangular pulse exact attainment) | **Medium-Hard** |
| **HSR-01** | Structural Mechanics | `hsr_odd_harmonic_cancellation_integrals_zero` | `OP-07` (Frýba moving-load cancellation) | **Hard** |
| **HSR-02** | Structural Mechanics | `hsr_multiaxle_damped_geometric_envelope` | `OP-07` (multi-axle resonant geometric envelope) | **Medium** |
| **DAM-01** | Structural Mechanics | `dam_hydrofracture_overturning_lower_bound` | `OP-06` (gravity-dam hydro-fracture floor) | **Medium** |
| **DAM-02** | Structural Mechanics | `dam_hydrofracture_crack_front_uplift_monotonicity` | `OP-06` (state-dependent uplift penalty) | **Medium-Hard** |
| **CODE-01** | Building-Code Audits | `aci318_19_universal_shear_cliff_at_fc_crit` | `Aci31819Shear.lean` (51.9% universal drop) | **Medium-Hard** |
| **CODE-02** | Building-Code Audits | `aci318_25_exact_three_eighths_residual_shear_cliff` | `Aci31819Shear.lean` (exact 37.5% = 3/8 drop) | **Medium-Hard** |
| **CODE-03** | Building-Code Audits | `aisc360_cirsoc301_e3_rpow_transition_gap` | CIRSOC 301 §E.3 / AISC 360-22 §E3 (`rpow`) | **Medium-Hard** |
| **CODE-04** | Building-Code Audits | `aisc360_e3_471_vs_15pi_slenderness_gap` | AISC 360-22 §E3 ($4.71$ vs $1.5\pi$ band) | **Hard** |

---

## Track A: Stabileo Production Solver Certificates (`verify/Certify/`)

## CERT-01: P–Δ Second-Order Stiffness Coercivity & Amplification Bound

- **Difficulty:** `Open — Medium`
- **Track:** `solver_certificates` (`engine/src/certify/buckling.rs`, `pdelta.rs`)
- **Engineering Meaning:** Proves the fundamental AISC/Eurocode $B_2 = 1/(1 - \lambda/\lambda_{\mathrm{cr}})$ second-order stiffness retention inequality: whenever $K \succ 0$, geometric load matrix $N \succeq 0$, and $K - \lambda_{\mathrm{cr}} N \succeq 0$, every load factor $\lambda \in [0, \lambda_{\mathrm{cr}})$ preserves at least a fraction $(1 - \lambda / \lambda_{\mathrm{cr}})$ of the first-order elastic strain energy.

```lean
/-- CERT-01: Second-order P-Delta stiffness retention and strict positive-definiteness
for any load factor `lam ∈ [0, lam_cr)` below a certified critical load factor `lam_cr`. -/
theorem pdelta_amplification_coercivity_bound
    {n : ℕ} (K N : Matrix (Fin n) (Fin n) ℝ) {lam lam_cr : ℝ}
    (hcr : 0 < lam_cr) (hlam0 : 0 ≤ lam) (hlam : lam < lam_cr)
    (hK : ∀ x : Fin n → ℝ, x ≠ 0 → 0 < x ⬝ᵥ Matrix.mulVec K x)
    (hN : ∀ x : Fin n → ℝ, 0 ≤ x ⬝ᵥ Matrix.mulVec N x)
    (hcrit : ∀ x : Fin n → ℝ, 0 ≤ x ⬝ᵥ Matrix.mulVec (K - lam_cr • N) x) :
    ∀ x : Fin n → ℝ, x ≠ 0 →
      (1 - lam / lam_cr) * (x ⬝ᵥ Matrix.mulVec K x) ≤ x ⬝ᵥ Matrix.mulVec (K - lam • N) x ∧
      0 < x ⬝ᵥ Matrix.mulVec (K - lam • N) x := by
  sorry
```

---

## CERT-02: Coercive P–Δ Jacobian Inverse Norm & Newton-Step Residual Bound

- **Difficulty:** `Open — Medium`
- **Track:** `solver_certificates` (`engine/src/certify/pdelta.rs`, lines 16–18)
- **Engineering Meaning:** Justifies `pdelta.rs`'s a posteriori Newton-step norm enclosure $\|J^{-1} r\|_2 \le \|d\|_2 + \|r - J d\|_2 / \mu$ from the Gram/Gershgorin coercivity certificate $x^\top J x \ge \mu \|x\|_2^2$ (even for a non-symmetric P–Δ tangent Jacobian $J$).

```lean
/-- CERT-02: Coercivity `xᵀ J x ≥ μ ‖x‖₂²` (with `μ > 0`, no symmetry required)
implies both `‖J x‖₂ ≥ μ ‖x‖₂` and the a posteriori Newton-step bound
`‖x‖₂ ≤ ‖d‖₂ + ‖r - J d‖₂ / μ` whenever `J x = r`. -/
theorem pdelta_coercive_jacobian_norm_bound
    {n : ℕ} (J : Matrix (Fin n) (Fin n) ℝ) {μ : ℝ} (hμ : 0 < μ)
    (hcoerc : ∀ x : Fin n → ℝ, μ * (x ⬝ᵥ x) ≤ x ⬝ᵥ Matrix.mulVec J x) :
    (∀ x : Fin n → ℝ, μ ^ 2 * (x ⬝ᵥ x) ≤ Matrix.mulVec J x ⬝ᵥ Matrix.mulVec J x) ∧
    (∀ x d r : Fin n → ℝ, Matrix.mulVec J x = r →
      Real.sqrt (x ⬝ᵥ x) ≤
        Real.sqrt (d ⬝ᵥ d) +
        Real.sqrt ((r - Matrix.mulVec J d) ⬝ᵥ (r - Matrix.mulVec J d)) / μ) := by
  sorry
```

---

## CERT-03: Quadratic Newton–Kantorovich Contraction & Uniqueness Radius

- **Difficulty:** `Open — Medium-Hard`
- **Track:** `solver_certificates` (`engine/src/certify/pdelta.rs`, lines 22–23)
- **Engineering Meaning:** Formalizes the exact scalar fixed-point equation, contraction factor $2 \gamma r < 1$, and uniqueness radius $1 / (2\gamma)$ that `pdelta.rs` uses to certify existence and uniqueness of the exact second-order P–Δ displacement $u^*$ within radius $r = \frac{2\eta}{1 + \sqrt{1 - 4\gamma\eta}}$.

```lean
/-- CERT-03: Quadratic Newton-Kantorovich scalar fixed-point, strict contraction,
and uniqueness radius for `engine/src/certify/pdelta.rs`. -/
theorem pdelta_newton_kantorovich_quadratic_contraction
    {μ β η : ℝ} (hμ : 0 < μ) (hβ : 0 < β) (hη : 0 < η)
    (hNK : 4 * (β / μ) * η < 1) :
    let γ := β / μ
    let r := 2 * η / (1 + Real.sqrt (1 - 4 * γ * η))
    (0 < r ∧ r < 1 / (2 * γ)) ∧
    (η + γ * r ^ 2 = r) ∧
    (2 * γ * r < 1) ∧
    (∀ s : ℝ, 0 ≤ s → s < 1 / (2 * γ) → η + γ * s ^ 2 = s → s = r) := by
  sorry
```

---

## CERT-04: Certified Second-Order Stability Margin at the Exact P–Δ Solution

- **Difficulty:** `Open — Medium`
- **Track:** `solver_certificates` (`engine/src/certify/pdelta.rs`, lines 24–25)
- **Engineering Meaning:** Justifies `pdelta.rs`'s `stability_margin = μ_A - β r`: if the tangent stiffness $A_0 = K + K_G(\tilde u)$ at the computed iterate is $\mu_A$-coercive and the exact solution perturbation satisfies $\|\Delta A \, x\|_2 \le \beta r \|x\|_2$ with $\mu_A - \beta r > 0$, then the exact second-order stiffness $K + K_G(u^*) = A_0 + \Delta A$ is strictly positive definite with coercivity margin at least $\mu_A - \beta r$.

```lean
/-- CERT-04: Stability-margin perturbation theorem for `engine/src/certify/pdelta.rs`:
`A₀` coercivity `μ_A` minus operator-norm perturbation bound `β r` certifies
strict positive-definiteness of the exact second-order state `A₀ + dA`. -/
theorem pdelta_exact_solution_stability_margin
    {n : ℕ} (A0 dA : Matrix (Fin n) (Fin n) ℝ) {μA β r : ℝ}
    (hμA : 0 < μA) (hβ : 0 ≤ β) (hr : 0 ≤ r) (hmargin : 0 < μA - β * r)
    (hA0 : ∀ x : Fin n → ℝ, μA * (x ⬝ᵥ x) ≤ x ⬝ᵥ Matrix.mulVec A0 x)
    (hdA : ∀ x : Fin n → ℝ, Matrix.mulVec dA x ⬝ᵥ Matrix.mulVec dA x ≤ (β * r) ^ 2 * (x ⬝ᵥ x)) :
    (∀ x : Fin n → ℝ, (μA - β * r) * (x ⬝ᵥ x) ≤ x ⬝ᵥ Matrix.mulVec (A0 + dA) x) ∧
    (∀ x : Fin n → ℝ, x ≠ 0 → 0 < x ⬝ᵥ Matrix.mulVec (A0 + dA) x) := by
  sorry
```

---

## CERT-05: Exact MDOF Discrete Energy Identity for Average-Acceleration Newmark

- **Difficulty:** `Open — Medium-Hard`
- **Track:** `solver_certificates` (`engine/src/certify/dynamics.rs`, `EnergyReport`, lines 102–118)
- **Engineering Meaning:** Proves for arbitrary $n$-DOF linear structural models (with symmetric $M, K$ and arbitrary damping $C$) that the average-acceleration Newmark scheme ($\beta = 1/4, \gamma = 1/2$) satisfies the exact one-step discrete energy balance checked in `dynamics.rs` with zero algorithmic imbalance.

```lean
/-- CERT-05: Exact n-DOF one-step discrete energy identity for average-acceleration
Newmark (β = 1/4, γ = 1/2), matching `EnergyReport` in `engine/src/certify/dynamics.rs`. -/
theorem newmark_avg_accel_mdof_energy_identity
    {n : ℕ} (M C K : Matrix (Fin n) (Fin n) ℝ)
    (hM : M.transpose = M) (hK : K.transpose = K)
    {dt : ℝ} (hdt : 0 < dt)
    (u0 v0 a0 f0 u1 v1 a1 f1 : Fin n → ℝ)
    (heq0 : Matrix.mulVec M a0 + Matrix.mulVec C v0 + Matrix.mulVec K u0 = f0)
    (heq1 : Matrix.mulVec M a1 + Matrix.mulVec C v1 + Matrix.mulVec K u1 = f1)
    (hu : u1 = u0 + dt • v0 + (dt ^ 2 / 4) • (a0 + a1))
    (hv : v1 = v0 + (dt / 2) • (a0 + a1)) :
    let vbar : Fin n → ℝ := (1 / 2 : ℝ) • (v0 + v1)
    ((1 / 2 : ℝ) * (v1 ⬝ᵥ Matrix.mulVec M v1) + (1 / 2 : ℝ) * (u1 ⬝ᵥ Matrix.mulVec K u1)) -
    ((1 / 2 : ℝ) * (v0 ⬝ᵥ Matrix.mulVec M v0) + (1 / 2 : ℝ) * (u0 ⬝ᵥ Matrix.mulVec K u0)) +
    dt * (vbar ⬝ᵥ Matrix.mulVec C vbar) =
      (1 / 2 : ℝ) * ((f0 + f1) ⬝ᵥ (u1 - u0)) := by
  sorry
```

---

## CERT-06: Newmark-$(\beta, \gamma)$ Unconditional, High-Frequency, and Conditional Stability

- **Difficulty:** `Open — Medium-Hard`
- **Track:** `solver_certificates` (`engine/src/certify/dynamics.rs`, `scheme_stability`, lines 67–82)
- **Engineering Meaning:** Directly certifies all three branches of `scheme_stability(beta, gamma)` in `dynamics.rs` from the $2 \times 2$ Newmark amplification matrix $A(\Omega^2)$ via the exact Jury/Schur spectral-radius inequalities ($\det A \le 1$, $1 - \operatorname{tr} A + \det A \ge 0$, $1 + \operatorname{tr} A + \det A \ge 0$) and complex-root discriminant ($\operatorname{tr}^2 A \le 4 \det A$).

```lean
/-- CERT-06: Exact Jury/Schur stability characterization of the Newmark(β, γ)
amplification matrix for all `Ω² = (ω Δt)² ≥ 0`, justifying `scheme_stability`
in `engine/src/certify/dynamics.rs`. -/
theorem newmark_unconditional_and_conditional_stability
    {β γ O2 : ℝ} (hβ : 0 ≤ β) (hO2 : 0 ≤ O2) :
    let D := 1 + β * O2
    let A00 := (1 - (1 / 2 - β) * O2) / D
    let A01 := 1 / D
    let A10 := -(1 - γ) * O2 - γ * O2 * A00
    let A11 := 1 - γ * O2 * A01
    let tr := A00 + A11
    let det := A00 * A11 - A01 * A10
    -- (1) Unconditional stability: γ ≥ 1/2 and 2β ≥ γ
    (1 / 2 ≤ γ → γ ≤ 2 * β →
      det ≤ 1 ∧ 0 ≤ 1 - tr + det ∧ 0 ≤ 1 + tr + det) ∧
    -- (2) High-frequency complex conjugate branch: γ ≥ 1/2 and 16β ≥ (2γ + 1)²
    (1 / 2 ≤ γ → (2 * γ + 1) ^ 2 ≤ 16 * β →
      tr ^ 2 ≤ 4 * det) ∧
    -- (3) Conditional stability: γ ≥ 1/2, 2β < γ, and Ω² ≤ 1 / (γ/2 - β)
    (1 / 2 ≤ γ → 2 * β < γ → O2 ≤ 1 / (γ / 2 - β) →
      det ≤ 1 ∧ 0 ≤ 1 - tr + det ∧ 0 ≤ 1 + tr + det) := by
  sorry
```

---

## CERT-07: Rayleigh-Damped Free-Vibration Energy Decay for Average-Acceleration Newmark

- **Difficulty:** `Open — Medium`
- **Track:** `solver_certificates` (`engine/src/certify/dynamics.rs`, lines 5–13 & 108–114)
- **Engineering Meaning:** Proves that for any $n$-DOF free-vibration model with symmetric positive-semidefinite $M, K$ and Rayleigh damping $C = a_0 M + a_1 K$ ($a_0, a_1 \ge 0$), every step of average-acceleration Newmark is strictly energy-non-increasing regardless of step size $\Delta t > 0$.

```lean
/-- CERT-07: Unconditional discrete mechanical energy decay for Rayleigh-damped
free vibration under average-acceleration Newmark (β = 1/4, γ = 1/2). -/
theorem newmark_rayleigh_damping_energy_decay
    {n : ℕ} (M K : Matrix (Fin n) (Fin n) ℝ)
    (hM_sym : M.transpose = M) (hK_sym : K.transpose = K)
    (hM_psd : ∀ x : Fin n → ℝ, 0 ≤ x ⬝ᵥ Matrix.mulVec M x)
    (hK_psd : ∀ x : Fin n → ℝ, 0 ≤ x ⬝ᵥ Matrix.mulVec K x)
    {a0_ray a1_ray dt : ℝ} (ha0 : 0 ≤ a0_ray) (ha1 : 0 ≤ a1_ray) (hdt : 0 < dt)
    (u0 v0 a0 u1 v1 a1 : Fin n → ℝ)
    (heq0 : Matrix.mulVec M a0 + Matrix.mulVec (a0_ray • M + a1_ray • K) v0 + Matrix.mulVec K u0 = 0)
    (heq1 : Matrix.mulVec M a1 + Matrix.mulVec (a0_ray • M + a1_ray • K) v1 + Matrix.mulVec K u1 = 0)
    (hu : u1 = u0 + dt • v0 + (dt ^ 2 / 4) • (a0 + a1))
    (hv : v1 = v0 + (dt / 2) • (a0 + a1)) :
    (1 / 2 : ℝ) * (v1 ⬝ᵥ Matrix.mulVec M v1) + (1 / 2 : ℝ) * (u1 ⬝ᵥ Matrix.mulVec K u1) ≤
      (1 / 2 : ℝ) * (v0 ⬝ᵥ Matrix.mulVec M v0) + (1 / 2 : ℝ) * (u0 ⬝ᵥ Matrix.mulVec K u0) := by
  sorry
```

---

## CERT-08: HHT-$\alpha$ Unconditional Routh–Hurwitz Stability (Chung & Hulbert 1993)

- **Difficulty:** `Open — Hard`
- **Track:** `solver_certificates` (`engine/src/certify/dynamics.rs`, `hht_stability`, lines 54–65)
- **Engineering Meaning:** Directly proves the exact Chung–Hulbert / Hilber–Hughes–Taylor unconditional stability criterion implemented in `dynamics.rs::hht_stability`: when $\gamma = 1/2 - \alpha$, $-1/2 \le \alpha \le 0$, and $\beta \ge 1/4 - \alpha/2$, the bilinear-transformed characteristic cubic of the $3 \times 3$ HHT-$\alpha$ amplification matrix satisfies all Routh–Hurwitz inequalities for every $\Omega^2 \ge 0$.

```lean
/-- CERT-08: Exact Routh-Hurwitz unconditional stability certificate for the 3x3
HHT-α amplification matrix, justifying `hht_stability` in `engine/src/certify/dynamics.rs`. -/
theorem hht_alpha_unconditional_routh_hurwitz
    {α β γ O2 : ℝ}
    (hγ : γ = 1 / 2 - α) (hα_lo : -(1 / 2 : ℝ) ≤ α) (hα_hi : α ≤ 0)
    (hβ : 1 / 4 - α / 2 ≤ β) (hO2 : 0 ≤ O2) :
    let D := 1 + (1 + α) * β * O2
    let A00 := (1 + α * β * O2) / D
    let A01 := 1 / D
    let A02 := (1 / 2 - β) / D
    let A10 := -(γ * O2) / D
    let A11 := (D - (1 + α) * γ * O2) / D
    let A12 := (D * (1 - γ) - (1 + α) * γ * O2 * (1 / 2 - β)) / D
    let A20 := -(O2 / D)
    let A21 := -((1 + α) * O2) / D
    let A22 := -((1 + α) * O2 * (1 / 2 - β)) / D
    let c2 := -(A00 + A11 + A22)
    let c1 := (A00 * A11 - A01 * A10) + (A00 * A22 - A02 * A20) + (A11 * A22 - A12 * A21)
    let c0 := -(A00 * (A11 * A22 - A12 * A21) -
                A01 * (A10 * A22 - A12 * A20) +
                A02 * (A10 * A21 - A11 * A20))
    let B0 := D * (1 + c2 + c1 + c0)
    let B1 := D * (3 + c2 - c1 - 3 * c0)
    let B2 := D * (3 - c2 - c1 + 3 * c0)
    let B3 := D * (1 - c2 + c1 - c0)
    0 < D ∧ 0 ≤ B0 ∧ 0 ≤ B1 ∧ 0 < B2 ∧ 0 < B3 ∧ 0 ≤ B1 * B2 - B0 * B3 := by
  sorry
```

---

## Track B: Decomposed Structural Mechanics (`OP-04`, `OP-06`, `OP-07`)

## BLAST-01: Elastoplastic SDOF Blast Work–Energy Identity Across the Yield Kink

- **Difficulty:** `Open — Medium-Hard`
- **Track:** `structural_mechanics` (`OP-04`, Biggs 1964)
- **Engineering Meaning:** Proves the exact elastoplastic work–energy identity across the $C^1$ (non-$C^2$) elastic–plastic yield transition $x = 1$ for an undamped blast panel $\ddot{x} + \min(x, 1) = p(t)$, foundational to every waveform-free $P\text{--}I$ barrier.

```lean
/-- Elastoplastic potential energy `U_EPP(x)` with continuous derivative `min x 1`. -/
noncomputable def eppPotential (x : ℝ) : ℝ :=
  if x ≤ 1 then x ^ 2 / 2 else x - 1 / 2

/-- BLAST-01: Exact work-energy identity for an undamped elastoplastic SDOF blast panel
`x'' + min(x, 1) = p(t)` starting from rest. -/
theorem blast_epp_energy_work_identity
    {T : ℝ} (hT : 0 < T) {x x' p : ℝ → ℝ}
    (hx0 : x 0 = 0) (hx'0 : x' 0 = 0)
    (hp_cont : ContinuousOn p (Set.Icc 0 T))
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hx' : ∀ t ∈ Set.Icc 0 T, HasDerivAt x' (p t - min (x t) 1) t) :
    (1 / 2 : ℝ) * (x' T) ^ 2 + eppPotential (x T) =
      ∫ t in (0 : ℝ)..T, p t * x' t := by
  sorry
```

---

## BLAST-02: Waveform-Free Impulsive & Quasi-Static Blast $P\text{--}I$ Barriers (EPP)

- **Difficulty:** `Open — Hard`
- **Track:** `structural_mechanics` (`OP-04`, Biggs 1964)
- **Engineering Meaning:** Proves both exact waveform-free $P\text{--}I$ safety asymptotes for an elastoplastic SDOF blast panel under *any* continuous nonnegative blast pressure history $0 \le p(t) \le P_{\max}$ with impulse $\int_0^T p \le I$: the impulsive asymptote $I^2 < 2\Delta - 1 \implies x(T) < \Delta$ and the quasi-static asymptote $P_{\max} < 1 - 1/(2\Delta) \implies x(T) < \Delta$.

```lean
/-- Elastoplastic potential energy `U_EPP(x)` with continuous derivative `min x 1`. -/
noncomputable def eppPotential (x : ℝ) : ℝ :=
  if x ≤ 1 then x ^ 2 / 2 else x - 1 / 2

/-- BLAST-02: Waveform-free impulsive and quasi-static P-I safety barriers for an
undamped elastoplastic SDOF blast panel `x'' + min(x, 1) = p(t)`. -/
theorem blast_epp_waveform_free_impulsive_and_quasistatic_barriers
    {Pmax I Δ T : ℝ} (hP : 0 < Pmax) (hI : 0 < I) (hΔ : 1 < Δ) (hT : 0 < T)
    {x x' p : ℝ → ℝ}
    (hx0 : x 0 = 0) (hx'0 : x' 0 = 0)
    (hp_nonneg : ∀ t ∈ Set.Icc 0 T, 0 ≤ p t)
    (hp_peak : ∀ t ∈ Set.Icc 0 T, p t ≤ Pmax)
    (hp_imp : ∫ t in (0 : ℝ)..T, p t ≤ I)
    (hp_cont : ContinuousOn p (Set.Icc 0 T))
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hx' : ∀ t ∈ Set.Icc 0 T, HasDerivAt x' (p t - min (x t) 1) t)
    (hmono : ∀ t ∈ Set.Icc 0 T, 0 ≤ x' t) :
    ((1 / 2 : ℝ) * (x' T) ^ 2 + eppPotential (x T) ≤ I ^ 2 / 2) ∧
    (eppPotential (x T) ≤ Pmax * x T) ∧
    (I ^ 2 < 2 * Δ - 1 → x T < Δ) ∧
    (Pmax < 1 - 1 / (2 * Δ) → x T < Δ) := by
  sorry
```

---

## BLAST-03: Exact Waveform-Free Rigid-Plastic Blast $P\text{--}I$ Hyperbola (Biggs 1964)

- **Difficulty:** `Open — Hard`
- **Track:** `structural_mechanics` (`OP-04`, Biggs 1964)
- **Engineering Meaning:** Proves the exact, waveform-free $P\text{--}I$ hyperbola $x(T) + \frac{1}{2} (x'(T))^2 \le \frac{I^2}{2}(1 - 1/P_{\max})$ for a rigid-plastic blast panel $\ddot{x} + 1 = p(t)$ over *all* nonnegative continuous waveforms $0 \le p(t) \le P_{\max}$ of impulse $\le I$ (rectangular, triangular, Friedlander, or multi-pulse). Combined with `BLAST-04`, this completely solves the rigid-plastic waveform-free Biggs $P\text{--}I$ problem.

```lean
/-- BLAST-03: Exact waveform-free P-I hyperbola for a rigid-plastic blast panel
`x'' + 1 = p(t)` over ALL nonnegative continuous pulses `0 ≤ p(t) ≤ Pmax` with
total impulse `∫₀ᵀ p(t) dt ≤ I`. -/
theorem blast_rigid_plastic_waveform_free_pi_hyperbola
    {Pmax I T : ℝ} (hP : 1 < Pmax) (hI : 0 < I) (hT : 0 < T)
    {x x' p : ℝ → ℝ}
    (hx0 : x 0 = 0) (hx'0 : x' 0 = 0)
    (hp_nonneg : ∀ t ∈ Set.Icc 0 T, 0 ≤ p t)
    (hp_peak : ∀ t ∈ Set.Icc 0 T, p t ≤ Pmax)
    (hp_imp : ∫ t in (0 : ℝ)..T, p t ≤ I)
    (hp_cont : ContinuousOn p (Set.Icc 0 T))
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hx' : ∀ t ∈ Set.Icc 0 T, HasDerivAt x' (p t - 1) t)
    (hmono : ∀ t ∈ Set.Icc 0 T, 0 ≤ x' t) :
    x T + (1 / 2 : ℝ) * (x' T) ^ 2 ≤ (I ^ 2 / 2) * (1 - 1 / Pmax) := by
  sorry
```

---

## BLAST-04: Exact Sharpness of the Rectangular Bang-Bang Blast Pulse

- **Difficulty:** `Open — Medium-Hard`
- **Track:** `structural_mechanics` (`OP-04`, Biggs 1964)
- **Engineering Meaning:** Proves that the initial rectangular blast pulse $p^*(t) = P_{\max}\mathbf{1}_{[0, I/P_{\max}]}(t)$ attains **exact equality** $x(I) = \frac{I^2}{2}(1 - 1/P_{\max})$ in `BLAST-03` with $C^1$ response $x$, zero initial state, nonnegative velocity on $[0, I]$, and arrest $x'(I) = 0$.

```lean
/-- BLAST-04: Exact attainment of the rigid-plastic waveform-free P-I hyperbola
by the initial rectangular bang-bang pulse of peak `Pmax > 1` and duration `I / Pmax`. -/
theorem blast_rigid_plastic_rectangular_pulse_sharpness
    {Pmax I : ℝ} (hP : 1 < Pmax) (hI : 0 < I) :
    let td := I / Pmax
    let x (t : ℝ) : ℝ :=
      if t ≤ td then (Pmax - 1) * t ^ 2 / 2
      else (Pmax - 1) * td ^ 2 / 2 + (Pmax - 1) * td * (t - td) - (t - td) ^ 2 / 2
    let x' (t : ℝ) : ℝ :=
      if t ≤ td then (Pmax - 1) * t
      else (Pmax - 1) * td - (t - td)
    x 0 = 0 ∧
    x' 0 = 0 ∧
    x' I = 0 ∧
    (∀ t ∈ Set.Icc 0 I, 0 ≤ x' t) ∧
    (∀ t ∈ Set.Icc 0 I, HasDerivAt x (x' t) t) ∧
    x I = (I ^ 2 / 2) * (1 - 1 / Pmax) := by
  sorry
```

---

## HSR-01: High-Speed Rail Odd-Harmonic Moving-Load Cancellation Integrals

- **Difficulty:** `Open — Hard`
- **Track:** `structural_mechanics` (`OP-07`, Frýba 1999 / Eurocode 1 Part 2)
- **Engineering Meaning:** Proves the exact non-vacuous Duhamel cancellation theorem of `OP-07`: at every odd harmonic transit speed $\omega = (2j + 1)\pi v / L$ with $j \ge 1$ ($k = 3, 5, 7, \dots$), both sine and cosine exit Duhamel integrals vanish identically, leaving zero residual free-vibration energy after an axle clears the bridge span.

```lean
/-- HSR-01: Exact moving-load free-vibration cancellation integrals for a simply
supported railway bridge at odd-harmonic transit speeds `ω = (2j + 1) Ω` (`j ≥ 1`). -/
theorem hsr_odd_harmonic_cancellation_integrals_zero
    {L v ω : ℝ} (hL : 0 < L) (hv : 0 < v) (hω : 0 < ω)
    (j : ℕ) (hj : 1 ≤ j) (hcancel : ω = (2 * (j : ℝ) + 1) * (Real.pi * v / L)) :
    let Ω := Real.pi * v / L
    (∫ s in (0 : ℝ)..(L / v), Real.sin (Ω * s) * Real.cos (ω * (L / v - s))) = 0 ∧
    (∫ s in (0 : ℝ)..(L / v), Real.sin (Ω * s) * Real.sin (ω * (L / v - s))) = 0 := by
  sorry
```

---

## HSR-02: Multi-Axle Damped Resonant Geometric Envelope & Asymptotic Deficit

- **Difficulty:** `Open — Medium`
- **Track:** `structural_mechanics` (`OP-07`, Frýba 1999 / Eurocode 1 Part 2)
- **Engineering Meaning:** Proves the exact closed-form $M$-axle resonant amplification sum $\sum_{m=0}^{M-1} r^m = (1 - r^M)/(1 - r)$ with damping decay factor $r = e^{-\zeta \omega d / v} \in (0, 1)$, its exact finite-train deficit $r^M / (1 - r)$, and strict infinite-train upper bound $1 / (1 - r)$.

```lean
/-- HSR-02: Exact closed-form M-axle damped resonant geometric sum, infinite-train
asymptotic deficit, and strict resonant upper bound. -/
theorem hsr_multiaxle_damped_geometric_envelope
    {d ω ζ v : ℝ} (hd : 0 < d) (hω : 0 < ω) (hζ0 : 0 < ζ) (hv : 0 < v)
    (M : ℕ) (hM : 1 ≤ M) :
    let r := Real.exp (-ζ * ω * d / v)
    (0 < r ∧ r < 1) ∧
    ((∑ m ∈ Finset.range M, r ^ m) = (1 - r ^ M) / (1 - r)) ∧
    (1 / (1 - r) - (∑ m ∈ Finset.range M, r ^ m) = r ^ M / (1 - r)) ∧
    ((∑ m ∈ Finset.range M, r ^ m) < 1 / (1 - r)) := by
  sorry
```

---

## DAM-01: Gravity-Dam Pressurized Heel-Crack Complementarity & Overturning Floor

- **Difficulty:** `Open — Medium`
- **Track:** `structural_mechanics` (`OP-06`, ICOLD / USBR / Paper 11)
- **Engineering Meaning:** Establishes the core complementarity consequences and universal overturning lower bound for `OP-06`'s `HydroDamCollapseState`: any open base crack vertex (`g k > 0`) forces simultaneous contact loss (`r k = 0`) and full reservoir hydrostatic penetration (`p_u k = p_res`), and bounds the overturning factor from below by dead weight minus full-base uplift moment.

```lean
/-- State-dependent hydro-fracture contact and uplift state for a gravity dam base joint. -/
structure HydroDamCollapseState (nv : ℕ) (p_res : ℝ) where
  lam : ℝ
  r : Fin nv → ℝ
  p_u : Fin nv → ℝ
  g : Fin nv → ℝ
  hr_nonneg : ∀ k, 0 ≤ r k
  hg_nonneg : ∀ k, 0 ≤ g k
  hcomp_contact : ∀ k, r k * g k = 0
  hp_bounds : ∀ k, 0 ≤ p_u k ∧ p_u k ≤ p_res
  hhydro_penetration : ∀ k, (p_res - p_u k) * g k = 0

/-- DAM-01: Complementarity activation and universal full-uplift overturning lower bound
for a pressurized heel-crack gravity dam. -/
theorem dam_hydrofracture_overturning_lower_bound
    {nv : ℕ} {p_res : ℝ} (hp : 0 < p_res)
    (x_vert : Fin nv → ℝ) (hx : ∀ k, 0 ≤ x_vert k)
    (W_dead H_base : ℝ) (hW : 0 < W_dead) (hH : 0 < H_base)
    (cs : HydroDamCollapseState nv p_res)
    (hmoment : cs.lam * H_base + ∑ k : Fin nv, cs.p_u k * x_vert k =
      W_dead + ∑ k : Fin nv, cs.r k * x_vert k) :
    (∀ k : Fin nv, 0 < cs.g k → cs.r k = 0 ∧ cs.p_u k = p_res) ∧
    (W_dead - p_res * (∑ k : Fin nv, x_vert k) ≤ cs.lam * H_base) := by
  sorry
```

---

## DAM-02: State-Dependent Crack-Front Uplift Safety-Factor Penalty

- **Difficulty:** `Open — Medium-Hard`
- **Track:** `structural_mechanics` (`OP-06`, ICOLD / USBR / Paper 11)
- **Engineering Meaning:** Quantifies the exact safety-factor reduction caused by full reservoir pressure penetrating an open heel-crack vertex set $S \subseteq \{0, \dots, n_v - 1\}$ compared to a drained linear uplift profile $p_{\mathrm{drain}} \le p_u$, proving $\lambda_{\mathrm{drain}} - \lambda_{\mathrm{hydro}} \ge \frac{1}{H_{\mathrm{base}}} \sum_{k \in S} (p_{\mathrm{res}} - p_{\mathrm{drain}}(k)) x_k$.

```lean
/-- State-dependent hydro-fracture contact and uplift state for a gravity dam base joint. -/
structure HydroDamCollapseState (nv : ℕ) (p_res : ℝ) where
  lam : ℝ
  r : Fin nv → ℝ
  p_u : Fin nv → ℝ
  g : Fin nv → ℝ
  hr_nonneg : ∀ k, 0 ≤ r k
  hg_nonneg : ∀ k, 0 ≤ g k
  hcomp_contact : ∀ k, r k * g k = 0
  hp_bounds : ∀ k, 0 ≤ p_u k ∧ p_u k ≤ p_res
  hhydro_penetration : ∀ k, (p_res - p_u k) * g k = 0

/-- DAM-02: Exact overturning safety-factor loss caused by pressurized reservoir uplift
penetrating an open heel-crack set `S` relative to a drained uplift profile `p_drain`. -/
theorem dam_hydrofracture_crack_front_uplift_monotonicity
    {nv : ℕ} {p_res : ℝ} (hp : 0 < p_res)
    (x_vert p_drain : Fin nv → ℝ) (hx : ∀ k, 0 ≤ x_vert k)
    (W_dead H_base lam_drain : ℝ) (hH : 0 < H_base)
    (cs : HydroDamCollapseState nv p_res)
    (S : Finset (Fin nv)) (hS : ∀ k ∈ S, 0 < cs.g k)
    (hdrain_le : ∀ k, p_drain k ≤ cs.p_u k)
    (hmoment_hydro : cs.lam * H_base + ∑ k : Fin nv, cs.p_u k * x_vert k =
      W_dead + ∑ k : Fin nv, cs.r k * x_vert k)
    (hmoment_drain : lam_drain * H_base + ∑ k : Fin nv, p_drain k * x_vert k =
      W_dead + ∑ k : Fin nv, cs.r k * x_vert k) :
    (∑ k ∈ S, (p_res - p_drain k) * x_vert k) / H_base ≤ lam_drain - cs.lam := by
  sorry
```

---

## Track C: Unclosed & Parametric Building-Code Audits (`CodeContradictions/`)

## CODE-01: ACI 318-19 & CIRSOC 201-2025 Universal Shear Cliff at $f'_{c,\mathrm{crit}}$

- **Difficulty:** `Open — Medium-Hard`
- **Track:** `building_codes` (`lean/CodeContradictions/Auto/Aci31819Shear.lean`, unclosed continuity check)
- **Engineering Meaning:** Closes and universally generalizes the unproved `22.5.5.1/fc-Vn-318-19/continuity@fc,crit` contradiction: for **every** deep concrete beam ($d > 250\text{ mm}$, arbitrary $A_v, b_w, f_{yt}, s, \rho_w^{1/3} > 0$), calculated nominal shear strength $V_n = V_c + V_s$ drops strictly across $f'_{c,\mathrm{crit}} = (A_v f_{yt} / (0.062 b_w s))^2$, and at $d = 1500\text{ mm}$, $r = 0.14$ loses more than $51.9\%$ of its calculated capacity.

```lean
/-- CODE-01: Universal ACI 318M-19 / CIRSOC 201-2025 Table 22.5.5.1 shear capacity
discontinuity at `fc_crit` where `Av = Av,min`, plus the >51.9% deep-beam cliff. -/
theorem aci318_19_universal_shear_cliff_at_fc_crit
    {Av bw d fyt s r : ℝ}
    (hAv : 0 < Av) (hbw : 0 < bw) (hd : 250 < d)
    (hfyt : 0 < fyt) (hs : 0 < s) (hr : 0 < r) :
    let fc_crit := (Av * fyt / ((0.062 : ℝ) * bw * s)) ^ 2
    let lam_s := Real.sqrt (2 / (1 + (0.004 : ℝ) * d))
    let Vs := Av * fyt * d / s
    let Vn_ab := max (0.17 : ℝ) ((0.66 : ℝ) * r) * Real.sqrt fc_crit * bw * d + Vs
    let Vn_c19 := (0.66 : ℝ) * lam_s * r * Real.sqrt fc_crit * bw * d + Vs
    Vn_c19 < Vn_ab ∧
    (d = 1500 → r = 0.14 → Vn_c19 < (0.481 : ℝ) * Vn_ab) := by
  sorry
```

---

## CODE-02: ACI 318M-25 §22.5.5.1.1 Exact $3/8$ ($37.5\%$) Residual Shear Cliff

- **Difficulty:** `Open — Medium-Hard`
- **Track:** `building_codes` (`lean/CodeContradictions/Auto/Aci31819Shear.lean`, unclosed 318-25 continuity check)
- **Engineering Meaning:** Closes and universally generalizes the unproved `22.5.5.1.1/fc-Vn-318-25/continuity@fc,crit` contradiction: even with ACI 318M-25's new $0.083\lambda\sqrt{f'_c}b_w d$ minimum floor, calculated $V_n$ still drops strictly for every beam with $d > 250\text{ mm}$, and for every $d = 1500\text{ mm}$ beam with $\rho_w^{1/3} \le 0.14$, $V_n$ drops by **exactly $3/8 = 37.5\%$** ($V_{n,\mathrm{below}} = \frac{5}{8} V_{n,\mathrm{above}}$) independent of $A_v, b_w, f_{yt}, s$.

```lean
/-- CODE-02: Universal ACI 318M-25 §22.5.5.1.1 residual shear cliff at `fc_crit`,
proving the exact `3/8` (37.5%) capacity drop at `d = 1500 mm, r ≤ 0.14`. -/
theorem aci318_25_exact_three_eighths_residual_shear_cliff
    {Av bw d fyt s r : ℝ}
    (hAv : 0 < Av) (hbw : 0 < bw) (hd : 250 < d)
    (hfyt : 0 < fyt) (hs : 0 < s) (hr : 0 < r) :
    let fc_crit := (Av * fyt / ((0.062 : ℝ) * bw * s)) ^ 2
    let lam_s := Real.sqrt (2 / (1 + (0.004 : ℝ) * d))
    let Vs := Av * fyt * d / s
    let Vn_ab := max (0.17 : ℝ) ((0.66 : ℝ) * r) * Real.sqrt fc_crit * bw * d + Vs
    let Vn_c25 := max (0.083 : ℝ) ((0.66 : ℝ) * lam_s * r) * Real.sqrt fc_crit * bw * d + Vs
    Vn_c25 < Vn_ab ∧
    (d = 1500 → r ≤ 0.14 → Vn_c25 = (5 / 8 : ℝ) * Vn_ab) := by
  sorry
```

---

## CODE-03: AISC 360-22 §E3 / CIRSOC 301 §E.3 `Real.rpow` Flexural Buckling Transition Gap

- **Difficulty:** `Open — Medium-Hard`
- **Track:** `building_codes` (`research/papers/codecheck/specs/cirsoc301.py`, `E.3` unproved `rpow`)
- **Engineering Meaning:** Proves the exact real-power (`Real.rpow`) discontinuity at the column slenderness boundary $\lambda_c = 1.5$ ($F_y / F_e = 9/4 = 2.25$) in AISC 360-22 §E3 and CIRSOC 301 §E.3, which `codecheck/lean.py`'s automated interval generator cannot prove because of `Real.rpow`.

```lean
/-- CODE-03: Exact `Real.rpow` discontinuity between the elastic (`0.877 / λc²`)
and inelastic (`0.658^(λc²)`) column flexural buckling formulas of AISC 360-22 §E3
and CIRSOC 301 §E.3 at the transition boundary `λc = 1.5` (`Fy / Fe = 9 / 4`). -/
theorem aisc360_cirsoc301_e3_rpow_transition_gap
    {Fy : ℝ} (hFy : 0 < Fy) :
    (0.877 : ℝ) / (9 / 4 : ℝ) * Fy < (0.658 : ℝ) ^ (9 / 4 : ℝ) * Fy := by
  sorry
```

---

## CODE-04: AISC 360-22 §E3 / CIRSOC 301 §E.3 $4.71\sqrt{E/F_y}$ vs $1.5\pi\sqrt{E/F_y}$ Band Discrepancy

- **Difficulty:** `Open — Hard`
- **Track:** `building_codes` (`research/papers/codecheck/specs/cirsoc301.py`, `E.3/two-forms`)
- **Engineering Meaning:** Proves universally for *all* $E > 0, F_y > 0$ that the two purportedly equivalent forms of AISC 360-22 §E3 / CIRSOC 301 §E.3 disagree strictly across the entire slenderness gap $kL/r \in (4.71\sqrt{E/F_y},\; 1.5\pi\sqrt{E/F_y})$, where the $kL/r$ form selects the lower elastic stress $0.877 F_e$ while the $\lambda_c$ form selects the higher inelastic stress $0.658^{F_y/F_e} F_y$.

```lean
/-- CODE-04: Universal proof across all `E > 0, Fy > 0` that the AISC 360-22 §E3 /
CIRSOC 301 §E.3 `kL/r = 4.71 √(E/Fy)` and `λc = 1.5` (`1.5 π √(E/Fy)`) forms strictly
disagree throughout the open slenderness band between them. -/
theorem aisc360_e3_471_vs_15pi_slenderness_gap
    {E Fy slr : ℝ} (hE : 0 < E) (hFy : 0 < Fy)
    (hlo : (4.71 : ℝ) * Real.sqrt (E / Fy) < slr)
    (hhi : slr < (3 / 2 : ℝ) * Real.pi * Real.sqrt (E / Fy)) :
    let Fe := Real.pi ^ 2 * E / slr ^ 2
    ((4.71 : ℝ) * Real.sqrt (E / Fy) < (3 / 2 : ℝ) * Real.pi * Real.sqrt (E / Fy)) ∧
    ((0.877 : ℝ) * Fe < (0.658 : ℝ) ^ (Fy / Fe) * Fy) := by
  sorry
```
