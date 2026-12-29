# Stabileo Decomposed Target Pack v2 (`PACK_V2_DECOMPOSED.md`)

**Purpose:** Architect-decomposed, Goedel-shaped Lean 4.34.1 + Mathlib target theorems completing:
1. **Stabileo Production Solver Certificates (`verify/Certify/`):**
   - `Dynamics.lean` (`DYN-01`..`DYN-03`, `HHT-01`..`HHT-02` — completing `engine/src/certify/dynamics.rs`)
   - `Harmonic.lean` (`HARM-01`..`HARM-04` — complete soundness of `engine/src/certify/harmonic.rs`)
   - `Spectral.lean` (`SPEC-01`..`SPEC-04` — complete soundness of `engine/src/certify/spectral.rs`)
2. **Decomposed Mechanics Sub-Lemmas (`StructLean`):**
   - `BLAST-05`..`BLAST-08` (unlocking Biggs 1964 `OP-04` completely)
   - `HSR-03`..`HSR-04` (unlocking Frýba odd-harmonic cancellation `HSR-01` & `OP-07` completely)
3. **Decomposed Building-Code Sub-Lemmas (`CodeContradictions`):**
   - `CODE-05`..`CODE-07` (unlocking ACI 318-19 51.9% cliff `CODE-01` & AISC 360 §E3 $4.71$ vs $1.5\pi$ band `CODE-04` completely)

---

## DYN-01: Symmetric Quadratic-Form Difference Identity

- **Difficulty:** `Open — Medium`
- **Track:** `solver_certificates` (`verify/Certify/Dynamics.lean`, unlocks `CERT-05` & `CERT-07`)

```lean
/-- DYN-01: For any real symmetric matrix `M` (`M.transpose = M`), the bilinear form
is symmetric and satisfies the exact difference-of-squares identity
`v1ᵀ M v1 - v0ᵀ M v0 = (v1 - v0)ᵀ M (v1 + v0)`. -/
theorem symm_quad_form_diff
    {n : ℕ} (M : Matrix (Fin n) (Fin n) ℝ) (hM : M.transpose = M) :
    (∀ x y : Fin n → ℝ, x ⬝ᵥ Matrix.mulVec M y = y ⬝ᵥ Matrix.mulVec M x) ∧
    (∀ v0 v1 : Fin n → ℝ,
      v1 ⬝ᵥ Matrix.mulVec M v1 - v0 ⬝ᵥ Matrix.mulVec M v0 =
        (v1 - v0) ⬝ᵥ Matrix.mulVec M (v1 + v0)) := by
  sorry
```

---

## DYN-02: Average-Acceleration Newmark MDOF Energy Identity (from Symmetric Difference)

- **Difficulty:** `Open — Medium`
- **Track:** `solver_certificates` (`engine/src/certify/dynamics.rs`, `EnergyReport`)

```lean
/-- DYN-02: Exact n-DOF one-step discrete energy identity for average-acceleration
Newmark (β = 1/4, γ = 1/2), given the symmetric quadratic-form difference identities
for `M` and `K`. Composes with `DYN-01` to close `CERT-05`. -/
theorem newmark_avg_accel_energy_from_symm_diff
    {n : ℕ} (M C K : Matrix (Fin n) (Fin n) ℝ)
    (hM_diff : ∀ v0 v1 : Fin n → ℝ,
      v1 ⬝ᵥ Matrix.mulVec M v1 - v0 ⬝ᵥ Matrix.mulVec M v0 =
        (v1 - v0) ⬝ᵥ Matrix.mulVec M (v1 + v0))
    (hK_diff : ∀ u0 u1 : Fin n → ℝ,
      u1 ⬝ᵥ Matrix.mulVec K u1 - u0 ⬝ᵥ Matrix.mulVec K u0 =
        (u1 - u0) ⬝ᵥ Matrix.mulVec K (u1 + u0))
    {dt : ℝ} (hdt : 0 < dt)
    (u0 v0 a0 f0 u1 v1 a1 f1 : Fin n → ℝ)
    (heq0 : Matrix.mulVec M a0 + Matrix.mulVec C v0 + Matrix.mulVec K u0 = f0)
    (heq1 : Matrix.mulVec M a1 + Matrix.mulVec C v1 + Matrix.mulVec K u1 = f1)
    (hu : u1 = u0 + dt • v0 + (dt ^ 2 / 4) • (a0 + a1))
    (hv : v1 = v0 + (dt / 2) • (a0 + a1)) :
    let vbar : Fin n → ℝ := (1 / 2 : ℝ) • (v0 + v1)
    (u1 - u0 = dt • vbar) ∧
    (((1 / 2 : ℝ) * (v1 ⬝ᵥ Matrix.mulVec M v1) + (1 / 2 : ℝ) * (u1 ⬝ᵥ Matrix.mulVec K u1)) -
     ((1 / 2 : ℝ) * (v0 ⬝ᵥ Matrix.mulVec M v0) + (1 / 2 : ℝ) * (u0 ⬝ᵥ Matrix.mulVec K u0)) +
     dt * (vbar ⬝ᵥ Matrix.mulVec C vbar) =
       (1 / 2 : ℝ) * ((f0 + f1) ⬝ᵥ (u1 - u0))) := by
  sorry
```

---

## DYN-03: Rayleigh Damping Positive-Semidefiniteness & Free-Vibration Decay

- **Difficulty:** `Open — Medium`
- **Track:** `solver_certificates` (`engine/src/certify/dynamics.rs`, closes `CERT-07`)

```lean
/-- DYN-03: Nonnegative Rayleigh damping `C = a0 M + a1 K` preserves positive
semidefiniteness and guarantees mechanical energy decay from the one-step energy
identity under zero external force. -/
theorem rayleigh_damping_psd_and_decay
    {n : ℕ} (M K : Matrix (Fin n) (Fin n) ℝ)
    (hM_psd : ∀ x : Fin n → ℝ, 0 ≤ x ⬝ᵥ Matrix.mulVec M x)
    (hK_psd : ∀ x : Fin n → ℝ, 0 ≤ x ⬝ᵥ Matrix.mulVec K x)
    {a0_ray a1_ray dt E0 E1 : ℝ}
    (ha0 : 0 ≤ a0_ray) (ha1 : 0 ≤ a1_ray) (hdt : 0 < dt)
    (vbar : Fin n → ℝ)
    (hbal : E1 - E0 + dt * (vbar ⬝ᵥ Matrix.mulVec (a0_ray • M + a1_ray • K) vbar) = 0) :
    (0 ≤ vbar ⬝ᵥ Matrix.mulVec (a0_ray • M + a1_ray • K) vbar) ∧
    (E1 ≤ E0) := by
  sorry
```

---

## HHT-01: Chung–Hulbert HHT-$\alpha$ Routh–Hurwitz Inequalities (Closed-Form Core)

- **Difficulty:** `Open — Medium`
- **Track:** `solver_certificates` (`engine/src/certify/dynamics.rs::hht_stability`, part 1 of `CERT-08`)

```lean
/-- HHT-01: Under Chung & Hulbert (1993) conditions `-1/2 ≤ α ≤ 0` and
`β ≥ 1/4 - α/2`, all five Routh-Hurwitz inequalities of the bilinear-transformed
HHT-α cubic hold for every `O2 = (ω Δt)² ≥ 0`. -/
theorem hht_alpha_routh_hurwitz_inequalities
    {α β O2 : ℝ} (hα_lo : -(1 / 2 : ℝ) ≤ α) (hα_hi : α ≤ 0)
    (hβ : 1 / 4 - α / 2 ≤ β) (hO2 : 0 ≤ O2) :
    let D := 1 + (1 + α) * β * O2
    let b_ex := β - (1 / 4 - α / 2)
    let B0 := O2
    let B1 := O2
    let B2 := 4 + (4 * b_ex - 2 * α * (1 + 2 * α)) * O2
    let B3 := 4 + 4 * (1 + 2 * α) * b_ex * O2
    0 < D ∧ 0 ≤ B0 ∧ 0 ≤ B1 ∧ 0 < B2 ∧ 0 < B3 ∧ 0 ≤ B1 * B2 - B0 * B3 := by
  sorry
```

---

## HHT-02: 3×3 HHT-$\alpha$ Bilinear Characteristic-Cubic Closed-Form Reduction

- **Difficulty:** `Open — Medium-Hard`
- **Track:** `solver_certificates` (`engine/src/certify/dynamics.rs::hht_stability`, part 2 of `CERT-08`)

```lean
/-- HHT-02: Exact algebraic reduction of the bilinear-transformed characteristic
polynomial coefficients `B0, B1, B2, B3` of the 3x3 HHT-α amplification matrix
when `γ = 1/2 - α` and `D = 1 + (1 + α) * β * O2 ≠ 0`. Composes with `HHT-01`
to close `CERT-08`. -/
theorem hht_alpha_charpoly_bilinear_reduction
    {α β γ O2 : ℝ} (hγ : γ = 1 / 2 - α)
    (hD : 1 + (1 + α) * β * O2 ≠ 0) :
    let D := 1 + (1 + α) * β * O2
    let b_ex := β - (1 / 4 - α / 2)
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
    (D * (1 + c2 + c1 + c0) = O2) ∧
    (D * (3 + c2 - c1 - 3 * c0) = O2) ∧
    (D * (3 - c2 - c1 + 3 * c0) = 4 + (4 * b_ex - 2 * α * (1 + 2 * α)) * O2) ∧
    (D * (1 - c2 + c1 - c0) = 4 + 4 * (1 + 2 * α) * b_ex * O2) := by
  sorry
```

---

## HARM-01: Shifted Harmonic Coercivity Real-Coordinate Identity

- **Difficulty:** `Open — Medium`
- **Track:** `solver_certificates` (`engine/src/certify/harmonic.rs`, line 9)

```lean
/-- HARM-01: Real-coordinate identity for `Re((1 - i s) xᴴ (Kd + i ω C) x)`
with symmetric real matrices `Kd, C`, justifying `harmonic.rs`'s real n×n shifted
matrix `B(s) = Kd + s ω C`. -/
theorem harmonic_shifted_coercivity_identity
    {n : ℕ} (Kd C : Matrix (Fin n) (Fin n) ℝ)
    (hKd : Kd.transpose = Kd) (hC : C.transpose = C)
    (ω s : ℝ) (xr xi : Fin n → ℝ) :
    let yr := Matrix.mulVec Kd xr - ω • Matrix.mulVec C xi
    let yi := ω • Matrix.mulVec C xr + Matrix.mulVec Kd xi
    (xr ⬝ᵥ yr + xi ⬝ᵥ yi) + s * (xr ⬝ᵥ yi - xi ⬝ᵥ yr) =
      xr ⬝ᵥ Matrix.mulVec (Kd + (s * ω) • C) xr +
      xi ⬝ᵥ Matrix.mulVec (Kd + (s * ω) • C) xi := by
  sorry
```

---

## HARM-02: Rayleigh-Damped Shifted Harmonic Matrix Formula

- **Difficulty:** `Open — Medium`
- **Track:** `solver_certificates` (`engine/src/certify/harmonic.rs`, line 9)

```lean
/-- HARM-02: Exact matrix identity `B(s) = (K - ω² M) + s ω (a0 M + a1 K) =
(1 + s ω a1) K - (ω² - s ω a0) M` and symmetry preservation for `harmonic.rs`. -/
theorem harmonic_rayleigh_shifted_matrix_formula
    {n : ℕ} (K M : Matrix (Fin n) (Fin n) ℝ)
    (hK : K.transpose = K) (hM : M.transpose = M)
    (ω s a0 a1 : ℝ) :
    let Kd := K - (ω ^ 2) • M
    let C := a0 • M + a1 • K
    let Bs := Kd + (s * ω) • C
    (Bs = (1 + s * ω * a1) • K - (ω ^ 2 - s * ω * a0) • M) ∧
    (Bs.transpose = Bs) := by
  sorry
```

---

## HARM-03: Complex Cauchy–Schwarz Coercivity-to-Norm Lower Bound

- **Difficulty:** `Open — Medium-Hard`
- **Track:** `solver_certificates` (`engine/src/certify/harmonic.rs`, lines 12–14)

```lean
/-- HARM-03: Shifted complex coercivity `Re((1 - i s) xᴴ y) ≥ μs ‖x‖₂²`
implies `‖y‖₂ ≥ (μs / √(1 + s²)) ‖x‖₂`, justifying `harmonic.rs`'s invertibility
and residual error bound without forming a 2n×2n system. -/
theorem harmonic_complex_cauchy_schwarz_norm_bound
    {n : ℕ} (xr xi yr yi : Fin n → ℝ) {s μs : ℝ} (hμs : 0 < μs)
    (hcoerc : μs * (xr ⬝ᵥ xr + xi ⬝ᵥ xi) ≤
      (xr ⬝ᵥ yr + xi ⬝ᵥ yi) + s * (xr ⬝ᵥ yi - xi ⬝ᵥ yr)) :
    μs ^ 2 * (xr ⬝ᵥ xr + xi ⬝ᵥ xi) ≤
      (1 + s ^ 2) * (yr ⬝ᵥ yr + yi ⬝ᵥ yi) := by
  sorry
```

---

## HARM-04: Harmonic A Posteriori Error & Target-DOF Amplitude Enclosure

- **Difficulty:** `Open — Medium`
- **Track:** `solver_certificates` (`engine/src/certify/harmonic.rs`, lines 14–22)

```lean
/-- HARM-04: Global complex 2-norm error bound `‖u* - ũ‖₂ ≤ ‖res‖₂ / μ` and
componentwise target-DOF amplitude enclosure `||u*_t| - |ũ_t|| ≤ ‖u* - ũ‖₂`
for `engine/src/certify/harmonic.rs`. -/
theorem harmonic_aposteriori_error_and_amplitude_bound
    {n : ℕ} (ur ui uhat_r uhat_i rr ri : Fin n → ℝ) {μ : ℝ} (hμ : 0 < μ)
    (hnorm : μ ^ 2 * ((ur - uhat_r) ⬝ᵥ (ur - uhat_r) + (ui - uhat_i) ⬝ᵥ (ui - uhat_i)) ≤
      rr ⬝ᵥ rr + ri ⬝ᵥ ri) :
    (Real.sqrt ((ur - uhat_r) ⬝ᵥ (ur - uhat_r) + (ui - uhat_i) ⬝ᵥ (ui - uhat_i)) ≤
      Real.sqrt (rr ⬝ᵥ rr + ri ⬝ᵥ ri) / μ) ∧
    (∀ t : Fin n,
      |Real.sqrt (ur t ^ 2 + ui t ^ 2) - Real.sqrt (uhat_r t ^ 2 + uhat_i t ^ 2)| ≤
        Real.sqrt ((ur - uhat_r) ⬝ᵥ (ur - uhat_r) + (ui - uhat_i) ⬝ᵥ (ui - uhat_i))) := by
  sorry
```

---

## SPEC-01: Der Kiureghian CQC Correlation Coefficient Properties

- **Difficulty:** `Open — Medium-Hard`
- **Track:** `solver_certificates` (`engine/src/certify/spectral.rs::cqc_matrix`, lines 551–575)

```lean
/-- SPEC-01: Fundamental mathematical properties of Der Kiureghian's CQC modal
correlation coefficient `ρ(ξ, r)` used in `engine/src/certify/spectral.rs`:
positive denominator, `0 < ρ ≤ 1`, unit diagonal `ρ(ξ, 1) = 1`, and reciprocal
symmetry `ρ(ξ, 1/r) = ρ(ξ, r)`. -/
theorem spectral_cqc_der_kiureghian_properties
    {ξ r : ℝ} (hξ : 0 < ξ) (hr : 0 < r) :
    let rho (x : ℝ) : ℝ :=
      (8 * ξ ^ 2 * (1 + x) * (x * Real.sqrt x)) /
      ((1 - x ^ 2) ^ 2 + 4 * ξ ^ 2 * x * (1 + x) ^ 2)
    (0 < (1 - r ^ 2) ^ 2 + 4 * ξ ^ 2 * r * (1 + r) ^ 2) ∧
    (0 < rho r ∧ rho r ≤ 1) ∧
    (rho 1 = 1) ∧
    (rho (1 / r) = rho r) := by
  sorry
```

---

## SPEC-02: SRSS Perturbation Bound & CQC ABS-Sum Ceiling

- **Difficulty:** `Open — Medium-Hard`
- **Track:** `solver_certificates` (`engine/src/certify/spectral.rs::combine`, lines 578–596)

```lean
/-- SPEC-02: SRSS Euclidean perturbation bound `|SRSS(a) - SRSS(b)| ≤ SRSS(a - b)`
and universal CQC ABS-sum upper bound `∑ᵢ ∑ⱼ aᵢ ρᵢⱼ aⱼ ≤ (∑ᵢ |aᵢ|)²` for any
correlation matrix with `|ρᵢⱼ| ≤ 1`. -/
theorem spectral_srss_perturbation_and_cqc_abs_bound
    {m : ℕ} (a b : Fin m → ℝ) (ρ : Fin m → Fin m → ℝ)
    (hρ : ∀ i j, |ρ i j| ≤ 1) :
    (|Real.sqrt (∑ i : Fin m, a i ^ 2) - Real.sqrt (∑ i : Fin m, b i ^ 2)| ≤
      Real.sqrt (∑ i : Fin m, (a i - b i) ^ 2)) ∧
    (∑ i : Fin m, ∑ j : Fin m, a i * ρ i j * a j ≤ (∑ i : Fin m, |a i|) ^ 2) := by
  sorry
```

---

## SPEC-03: Two-Mode CQC Quadratic-Form Coercivity Sandwich

- **Difficulty:** `Open — Medium`
- **Track:** `solver_certificates` (`engine/src/certify/spectral.rs::combine`, lines 578–596)

```lean
/-- SPEC-03: Exact 2-mode CQC quadratic-form sandwich around SRSS:
`(1 - |ρ|)(a₁² + a₂²) ≤ a₁² + 2 ρ a₁ a₂ + a₂² ≤ (1 + |ρ|)(a₁² + a₂²)`
and nonnegativity for every `|ρ| ≤ 1`. -/
theorem spectral_cqc_two_mode_coercivity_sandwich
    {a1 a2 ρ : ℝ} (hρ : |ρ| ≤ 1) :
    0 ≤ a1 ^ 2 + 2 * ρ * a1 * a2 + a2 ^ 2 ∧
    (1 - |ρ|) * (a1 ^ 2 + a2 ^ 2) ≤ a1 ^ 2 + 2 * ρ * a1 * a2 + a2 ^ 2 ∧
    a1 ^ 2 + 2 * ρ * a1 * a2 + a2 ^ 2 ≤ (1 + |ρ|) * (a1 ^ 2 + a2 ^ 2) := by
  sorry
```

---

## SPEC-04: Modal Participation Identity & Effective-Mass Interval Enclosure

- **Difficulty:** `Open — Medium`
- **Track:** `solver_certificates` (`engine/src/certify/spectral.rs`, lines 16–24 & 519–528)

```lean
/-- SPEC-04: Exact eigenpair modal-participation equivalence
`(φᵀ Mr)/(φᵀ M φ) · (Sa / λ) = (φᵀ Mr)/(φᵀ K φ) · Sa` and effective-mass
enclosure `λ · max(0, p̂ - slack)² ≤ λ · p² ≤ λ · (p̂ + slack)²` from `spectral.rs`. -/
theorem spectral_modal_participation_and_meff_enclosure
    {n : ℕ} (K M : Matrix (Fin n) (Fin n) ℝ) (φ Mr : Fin n → ℝ)
    {lam Sa p phat slack : ℝ}
    (hlam : 0 < lam)
    (heig : Matrix.mulVec K φ = lam • Matrix.mulVec M φ)
    (hMpos : 0 < φ ⬝ᵥ Matrix.mulVec M φ)
    (hphat : 0 ≤ phat) (hslack : 0 ≤ slack) (hp : |p - phat| ≤ slack) :
    ((φ ⬝ᵥ Mr) / (φ ⬝ᵥ Matrix.mulVec M φ) * (Sa / lam) =
      (φ ⬝ᵥ Mr) / (φ ⬝ᵥ Matrix.mulVec K φ) * Sa) ∧
    (lam * (max 0 (phat - slack)) ^ 2 ≤ lam * p ^ 2 ∧
      lam * p ^ 2 ≤ lam * (phat + slack) ^ 2) := by
  sorry
```

---

## BLAST-05: Piecewise $C^1$ Derivative of Elastoplastic Potential Across the Yield Kink

- **Difficulty:** `Open — Medium-Hard`
- **Track:** `structural_mechanics` (`OP-04`, unlocks `BLAST-01` & `BLAST-02`)

```lean
/-- Elastoplastic potential energy `U_EPP(x)` with continuous derivative `min x 1`. -/
noncomputable def eppPotential (x : ℝ) : ℝ :=
  if x ≤ 1 then x ^ 2 / 2 else x - 1 / 2

/-- BLAST-05: Exact `C¹` derivative of `eppPotential` at every real `x` (including
the elastic-plastic yield kink `x = 1`). -/
theorem blast_epp_potential_has_deriv (x : ℝ) :
    HasDerivAt eppPotential (min x 1) x := by
  sorry
```

---

## BLAST-06: Exact Impulse-Squared FTC Identity

- **Difficulty:** `Open — Medium-Hard`
- **Track:** `structural_mechanics` (`OP-04`, unlocks `BLAST-02` & `BLAST-03`)

```lean
/-- BLAST-06: For any continuous pressure history `p` on `[0, T]`,
`∫₀ᵀ p(t) · (∫₀ᵗ p(s) ds) dt = (∫₀ᵀ p(t) dt)² / 2`. -/
theorem blast_impulse_squared_ftc
    {T : ℝ} (hT : 0 ≤ T) {p : ℝ → ℝ} (hp_cont : ContinuousOn p (Set.Icc 0 T)) :
    (∫ t in (0 : ℝ)..T, p t * (∫ s in (0 : ℝ)..t, p s)) =
      (∫ t in (0 : ℝ)..T, p t) ^ 2 / 2 := by
  sorry
```

---

## BLAST-07: Rigid-Plastic Velocity-Impulse Upper Bound

- **Difficulty:** `Open — Medium-Hard`
- **Track:** `structural_mechanics` (`OP-04`, unlocks `BLAST-03`)

```lean
/-- BLAST-07: For a rigid-plastic panel `x'' + 1 = p(t)` with `x'(0) = 0` and
`0 ≤ p(t) ≤ Pmax` (`Pmax > 1`), the velocity at every `t ∈ [0, T]` obeys
`x'(t) ≤ (1 - 1 / Pmax) · ∫₀ᵗ p(s) ds`. -/
theorem blast_rigid_plastic_velocity_bound
    {Pmax T : ℝ} (hP : 1 < Pmax) (hT : 0 < T) {x' p : ℝ → ℝ}
    (hx'0 : x' 0 = 0)
    (hp_nonneg : ∀ t ∈ Set.Icc 0 T, 0 ≤ p t)
    (hp_peak : ∀ t ∈ Set.Icc 0 T, p t ≤ Pmax)
    (hp_cont : ContinuousOn p (Set.Icc 0 T))
    (hx' : ∀ t ∈ Set.Icc 0 T, HasDerivAt x' (p t - 1) t) :
    ∀ t ∈ Set.Icc 0 T,
      x' t ≤ (1 - 1 / Pmax) * (∫ s in (0 : ℝ)..t, p s) := by
  sorry
```

---

## BLAST-08: Exact Algebraic Attainment & Nonnegativity of the Rectangular Blast Pulse

- **Difficulty:** `Open — Medium`
- **Track:** `structural_mechanics` (`OP-04`, algebraic core of `BLAST-04`)

```lean
/-- BLAST-08: Exact boundary conditions, velocity nonnegativity, and exact peak
displacement `(I² / 2) * (1 - 1 / Pmax)` for the rectangular bang-bang pulse. -/
theorem blast_rectangular_pulse_exact_values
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
    x I = (I ^ 2 / 2) * (1 - 1 / Pmax) := by
  sorry
```

---

## HSR-03: Integer-Period Harmonic Sine & Cosine Integrals Vanish

- **Difficulty:** `Open — Medium`
- **Track:** `structural_mechanics` (`OP-07`, part 1 of `HSR-01`)

```lean
/-- HSR-03: For every positive integer `m ≥ 1` and period `T > 0`, both
`∫₀ᵀ sin(2 m π s / T) ds = 0` and `∫₀ᵀ cos(2 m π s / T) ds = 0`. -/
theorem hsr_integer_period_trig_integrals_zero
    {T : ℝ} (hT : 0 < T) (m : ℕ) (hm : 1 ≤ m) :
    (∫ s in (0 : ℝ)..T, Real.sin (2 * (m : ℝ) * Real.pi * s / T)) = 0 ∧
    (∫ s in (0 : ℝ)..T, Real.cos (2 * (m : ℝ) * Real.pi * s / T)) = 0 := by
  sorry
```

---

## HSR-04: Odd-Harmonic Moving-Load Product-to-Sum Reduction

- **Difficulty:** `Open — Medium`
- **Track:** `structural_mechanics` (`OP-07`, part 2 of `HSR-01` — composes with `HSR-03` to close `HSR-01` & `OP-07`!)

```lean
/-- HSR-04: Pointwise product-to-sum identities reducing the odd-harmonic moving-load
Duhamel integrands (`ω = (2j + 1) π / T`) to integer-period harmonics `2j` and `2(j+1)`. -/
theorem hsr_odd_harmonic_product_to_sum
    {T s : ℝ} (hT : 0 < T) (j : ℕ) :
    let Ω := Real.pi / T
    let ω := (2 * (j : ℝ) + 1) * Ω
    (Real.sin (Ω * s) * Real.cos (ω * (T - s)) =
      (1 / 2 : ℝ) * (Real.sin (2 * (j : ℝ) * Real.pi * s / T) -
        Real.sin (2 * ((j + 1 : ℕ) : ℝ) * Real.pi * s / T))) ∧
    (Real.sin (Ω * s) * Real.sin (ω * (T - s)) =
      (1 / 2 : ℝ) * (Real.cos (2 * (j : ℝ) * Real.pi * s / T) -
        Real.cos (2 * ((j + 1 : ℕ) : ℝ) * Real.pi * s / T))) := by
  sorry
```

---

## CODE-05: ACI 318-19 Deep-Beam `√(2/7) < 0.535` & Universal Shear Cliff

- **Difficulty:** `Open — Medium`
- **Track:** `building_codes` (`Aci31819Shear.lean`, closes `CODE-01`)

```lean
/-- CODE-05: Proves `√(2/7) < 0.535` and closes the universal ACI 318M-19 /
CIRSOC 201-2025 Table 22.5.5.1 shear cliff (>51.9% drop at `d = 1500 mm, r = 0.14`). -/
theorem aci318_19_sqrt_bound_and_universal_cliff
    {Av bw d fyt s r : ℝ}
    (hAv : 0 < Av) (hbw : 0 < bw) (hd : 250 < d)
    (hfyt : 0 < fyt) (hs : 0 < s) (hr : 0 < r) :
    let fc_crit := (Av * fyt / ((0.062 : ℝ) * bw * s)) ^ 2
    let lam_s := Real.sqrt (2 / (1 + (0.004 : ℝ) * d))
    let Vs := Av * fyt * d / s
    let Vn_ab := max (0.17 : ℝ) ((0.66 : ℝ) * r) * Real.sqrt fc_crit * bw * d + Vs
    let Vn_c19 := (0.66 : ℝ) * lam_s * r * Real.sqrt fc_crit * bw * d + Vs
    (Real.sqrt ((2 : ℝ) / 7) < (0.535 : ℝ)) ∧
    (Vn_c19 < Vn_ab) ∧
    (d = 1500 → r = 0.14 → Vn_c19 < (0.481 : ℝ) * Vn_ab) := by
  sorry
```

---

## CODE-06: AISC 360-22 §E3 `Real.rpow` Band Core Inequality (`u ∈ (2.247, 9/4)`)

- **Difficulty:** `Open — Medium-Hard`
- **Track:** `building_codes` (`cirsoc301.py`, part 1 of `CODE-04`)

```lean
/-- CODE-06: Core `Real.rpow` inequality across the AISC 360-22 §E3 / CIRSOC 301 §E.3
slenderness band `u ∈ (2.247, 9/4)`, proved via `Real.add_one_le_exp` (`log 0.658 < -0.34`)
and `(0.38994)^4 < (0.658)^9`. -/
theorem aisc360_e3_rpow_band_core_inequality :
    (Real.log (0.658 : ℝ) < -(0.34 : ℝ)) ∧
    ((0.38994 : ℝ) < (0.658 : ℝ) ^ (9 / 4 : ℝ)) ∧
    (∀ u : ℝ, (2.247 : ℝ) < u → u < 9 / 4 →
      (0.877 : ℝ) < u * (0.658 : ℝ) ^ u) := by
  sorry
```

---

## CODE-07: AISC 360-22 §E3 $4.71\sqrt{E/F_y}$ vs $1.5\pi\sqrt{E/F_y}$ Slenderness Mapping

- **Difficulty:** `Open — Medium`
- **Track:** `building_codes` (`cirsoc301.py`, part 2 of `CODE-04` — composes with `CODE-06` to close `CODE-04`!)

```lean
/-- CODE-07: Maps the open AISC 360-22 §E3 slenderness gap
`4.71 √(E/Fy) < slr < (3/2) π √(E/Fy)` strictly into `2.247 < Fy / Fe < 9/4`
for all `E > 0, Fy > 0`. Composes with `CODE-06` to close `CODE-04`. -/
theorem aisc360_e3_471_pi_band_mapping
    {E Fy slr : ℝ} (hE : 0 < E) (hFy : 0 < Fy)
    (hlo : (4.71 : ℝ) * Real.sqrt (E / Fy) < slr)
    (hhi : slr < (3 / 2 : ℝ) * Real.pi * Real.sqrt (E / Fy)) :
    let Fe := Real.pi ^ 2 * E / slr ^ 2
    ((4.71 : ℝ) * Real.sqrt (E / Fy) < (3 / 2 : ℝ) * Real.pi * Real.sqrt (E / Fy)) ∧
    (0 < Fe) ∧
    ((2.247 : ℝ) < Fy / Fe ∧ Fy / Fe < 9 / 4) := by
  sorry
```
