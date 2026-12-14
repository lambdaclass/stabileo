# Stabileo Useful Target Pack v3 (`PACK_V3_USEFUL.md`)

**Purpose:** High-yield, Goedel-calibrated Lean 4.34.1 + Mathlib target theorems closing the remaining unformalized sections of `testing/docs/CERTIFY.md` and upgrading 10 headline building-code contradictions across 5 international standards from single numerical witnesses to universal parametric theorems:
1. **Stabileo Production Solver Certificates (`verify/Certify/` — 12 targets):**
   - **Multi-point constraints** (`CONSTR-01`..`CONSTR-04` — closing `testing/docs/CERTIFY.md` "Constraints" / `engine/src/certify/constrained.rs`)
   - **Inclined supports** (`INCL-01`..`INCL-02` — closing `testing/docs/CERTIFY.md` "Inclined supports" / `engine/src/certify/linear.rs`)
   - **Modal generalized-pencil change of variables** (`MODAL-01`..`MODAL-02` — closing the `K^{±1/2}` & Kahan transfer gap in `testing/docs/CERTIFY.md` "Modal enclosures" / `engine/src/certify/modal.rs`)
   - **Beam diagrams, deflections & reactions** (`DIAG-01`..`DIAG-02` — closing `testing/docs/CERTIFY.md` "Diagrams, extremes, deflections and reactions")
   - **Certified design checks & MDOF Newmark energy** (`DESIGN-01`, `DYN-04` — closing `engine/src/certify/design.rs` & `dynamics.rs` average-acceleration energy balance)
2. **Universal Parametric Building-Code Contradiction Proofs (`lean/CodeContradictions/ParametricAudits.lean` — 10 targets):**
   - **AISC 360-22:** `CODE-08` (§E7.2 round HSS `Ae/Ag > 1`), `CODE-09` (§G2.1(b)(2) `kv` `-3.88%` step)
   - **Eurocode 8 (EN 1998-1:2004):** `CODE-10` (§4.3.3.2.2 `+17.65%` `λ` base-shear cliff), `CODE-11` (§4.4.2.2 `+11.1%` P-Delta multiplier cliff)
   - **CIRSOC 103-I:** `CODE-12` (§7.3.4 double-`R` underestimation), `CODE-13` (§8.4.4 empty P-Delta band `CEMAX < 0.10`)
   - **Eurocode 3 (EN 1993-1-1:2005 vs 2022):** `CODE-14` (Table 5.2 `42ε` `-5.0%` plate cliff vs `38ε` fix), `CODE-15` (Annex B Table B.2 `kzy` non-monotonicity)
   - **CIRSOC 301:** `CODE-16` (§F.7.16 printed denominator inversion & negative `Mn`)
   - **ACI 318-19 / CIRSOC 201-2025:** `CODE-17` (Table 22.5.5.1 universal `Av,min` shear cliff without floor)

---

## CONSTR-01: Constrained System Reduced-to-Free Error Bound

- **Difficulty:** `Open — Medium`
- **Track:** `solver_certificates` (`verify/Certify/Constrained.lean`, `engine/src/certify/constrained.rs`)

```lean
/-- CONSTR-01: If the reduced system `A = Cᵀ K C` is `μ`-coercive (`μ > 0`),
`‖C z‖₂ ≤ Lc ‖z‖₂`, and `q*` solves `Cᵀ (f_eff - K (C q* + u_p)) = 0`, then for any
candidate `q_hat` and free displacement `u_hat`, the exact free displacement
`u* = C q* + u_p` satisfies
`‖u* - u_hat‖₂ ≤ Lc * (‖r‖₂ / μ) + ‖C q_hat + u_p - u_hat‖₂`. -/
theorem constrained_reduced_to_free_error_bound
    {n m : ℕ} (K : Matrix (Fin n) (Fin n) ℝ) (C : Matrix (Fin n) (Fin m) ℝ)
    (q_star q_hat : Fin m → ℝ) (u_p u_hat f_eff : Fin n → ℝ)
    {μ Lc : ℝ} (hμ : 0 < μ) (hLc : 0 ≤ Lc)
    (hcoerc : ∀ z : Fin m → ℝ,
      μ * (z ⬝ᵥ z) ≤ z ⬝ᵥ Matrix.mulVec (C.transpose * K * C) z)
    (hCnorm : ∀ z : Fin m → ℝ,
      (Matrix.mulVec C z) ⬝ᵥ (Matrix.mulVec C z) ≤ Lc ^ 2 * (z ⬝ᵥ z))
    (heq : Matrix.mulVec (C.transpose * K * C) q_star =
      Matrix.mulVec C.transpose (f_eff - Matrix.mulVec K u_p)) :
    let u_star : Fin n → ℝ := Matrix.mulVec C q_star + u_p
    let r : Fin m → ℝ :=
      Matrix.mulVec C.transpose (f_eff - Matrix.mulVec K (Matrix.mulVec C q_hat + u_p))
    Real.sqrt ((u_star - u_hat) ⬝ᵥ (u_star - u_hat)) ≤
      Lc * (Real.sqrt (r ⬝ᵥ r) / μ) +
      Real.sqrt ((Matrix.mulVec C q_hat + u_p - u_hat) ⬝ᵥ
        (Matrix.mulVec C q_hat + u_p - u_hat)) := by
  sorry
```

---

## CONSTR-02: Matrix 2-Norm Upper Bound via 1-Norm and Infinity-Norm

- **Difficulty:** `Open — Medium`
- **Track:** `solver_certificates` (`verify/Certify/Constrained.lean`, `‖C‖₂ ≤ √(‖C‖₁ ‖C‖_∞)`)

```lean
/-- CONSTR-02: Schur / Hölder operator 2-norm bound for `constrained.rs`:
for any real `n × m` matrix `C` with column 1-norms bounded by `c1 ≥ 0` and
row 1-norms bounded by `cinf ≥ 0`, `‖C x‖₂² ≤ c1 * cinf * ‖x‖₂²`. -/
theorem matrix_two_norm_le_one_inf_bound
    {n m : ℕ} (C : Matrix (Fin n) (Fin m) ℝ) {c1 cinf : ℝ}
    (hc1_nn : 0 ≤ c1) (hcinf_nn : 0 ≤ cinf)
    (hc1 : ∀ j : Fin m, ∑ i : Fin n, |C i j| ≤ c1)
    (hcinf : ∀ i : Fin n, ∑ j : Fin m, |C i j| ≤ cinf) :
    ∀ x : Fin m → ℝ,
      (Matrix.mulVec C x) ⬝ᵥ (Matrix.mulVec C x) ≤ c1 * cinf * (x ⬝ᵥ x) := by
  sorry
```

---

## CONSTR-03: Matrix 2-Norm Upper Bound via Gram Gershgorin Row Sum

- **Difficulty:** `Open — Medium`
- **Track:** `solver_certificates` (`verify/Certify/Constrained.lean`, `‖C‖₂² ≤ maxₐ ∑_b |(CᵀC)_ab|`)

```lean
/-- CONSTR-03: Gram-Gershgorin operator 2-norm bound for `constrained.rs`:
for any real `n × m` matrix `C`, if every row 1-norm of `Cᵀ C` is at most `g ≥ 0`,
then `‖C x‖₂² ≤ g * ‖x‖₂²` for every `x`. -/
theorem matrix_two_norm_le_gram_gershgorin
    {n m : ℕ} (C : Matrix (Fin n) (Fin m) ℝ) {g : ℝ}
    (hg_nn : 0 ≤ g)
    (hg : ∀ a : Fin m, ∑ b : Fin m, |(C.transpose * C) a b| ≤ g) :
    ∀ x : Fin m → ℝ,
      (Matrix.mulVec C x) ⬝ᵥ (Matrix.mulVec C x) ≤ g * (x ⬝ᵥ x) := by
  sorry
```

---

## CONSTR-04: Reduced-System Symmetric Part and Quadratic-Form Identity

- **Difficulty:** `Open — Easy`
- **Track:** `solver_certificates` (`verify/Certify/Constrained.lean`, `Cᵀ S C = symPart(Cᵀ K C)`)

```lean
/-- CONSTR-04: For any stiffness matrix `K` and constraint transform `C`,
the symmetric part of `A = Cᵀ K C` equals `Cᵀ symPart(K) C`, and
`xᵀ A x = (C x)ᵀ K (C x)` for every reduced vector `x`. -/
theorem reduced_system_sympart_and_quad_identity
    {n m : ℕ} (K : Matrix (Fin n) (Fin n) ℝ) (C : Matrix (Fin n) (Fin m) ℝ) :
    let S : Matrix (Fin n) (Fin n) ℝ := (1 / 2 : ℝ) • (K + K.transpose)
    let A : Matrix (Fin m) (Fin m) ℝ := C.transpose * K * C
    ((1 / 2 : ℝ) • (A + A.transpose) = C.transpose * S * C) ∧
    (∀ x : Fin m → ℝ,
      x ⬝ᵥ Matrix.mulVec A x = (Matrix.mulVec C x) ⬝ᵥ Matrix.mulVec K (Matrix.mulVec C x)) := by
  sorry
```

---

## INCL-01: Non-Orthogonal Rotation Operator 2-Norm Bound via Frobenius Defect

- **Difficulty:** `Open — Medium`
- **Track:** `solver_certificates` (`verify/Certify/Inclined.lean`, `‖R‖₂² ≤ 1 + ‖RᵀR - I‖_F`)

```lean
/-- INCL-01: For any real `n × n` matrix `R` (without assuming exact orthogonality),
`‖R x‖₂² ≤ (1 + ‖Rᵀ R - I‖_F) * ‖x‖₂²`, justifying the inclined-support rotation
norm bound in `testing/docs/CERTIFY.md`. -/
theorem inclined_rotation_frobenius_norm_bound
    {n : ℕ} (R : Matrix (Fin n) (Fin n) ℝ) :
    let E : Matrix (Fin n) (Fin n) ℝ := R.transpose * R - (1 : Matrix (Fin n) (Fin n) ℝ)
    let frobE : ℝ := Real.sqrt (∑ i : Fin n, ∑ j : Fin n, (E i j) ^ 2)
    ∀ x : Fin n → ℝ,
      (Matrix.mulVec R x) ⬝ᵥ (Matrix.mulVec R x) ≤ (1 + frobE) * (x ⬝ᵥ x) := by
  sorry
```

---

## INCL-02: Inclined-Support Global Displacement Error Bound

- **Difficulty:** `Open — Easy`
- **Track:** `solver_certificates` (`verify/Certify/Inclined.lean`, `‖u*_glob - ũ_glob‖₂ ≤ ‖T‖₂ b + ‖Tᵀ ũ_rot - ũ_glob‖₂`)

```lean
/-- INCL-02: Mapping a certified rotated-axis bound `‖u*_rot - ũ_rot‖₂ ≤ b` back
to global axes `u*_glob = Tᵀ u*_rot` satisfies
`‖u*_glob - ũ_glob‖₂ ≤ Lt * b + ‖Tᵀ ũ_rot - ũ_glob‖₂` whenever `‖Tᵀ v‖₂ ≤ Lt ‖v‖₂`. -/
theorem inclined_global_error_bound
    {n : ℕ} (T : Matrix (Fin n) (Fin n) ℝ)
    (u_rot_star u_rot_hat u_glob_hat : Fin n → ℝ)
    {Lt b : ℝ} (hLt : 0 ≤ Lt) (hb : 0 ≤ b)
    (hTnorm : ∀ v : Fin n → ℝ,
      (Matrix.mulVec T.transpose v) ⬝ᵥ (Matrix.mulVec T.transpose v) ≤ Lt ^ 2 * (v ⬝ᵥ v))
    (hrot : Real.sqrt ((u_rot_star - u_rot_hat) ⬝ᵥ (u_rot_star - u_rot_hat)) ≤ b) :
    let u_glob_star : Fin n → ℝ := Matrix.mulVec T.transpose u_rot_star
    Real.sqrt ((u_glob_star - u_glob_hat) ⬝ᵥ (u_glob_star - u_glob_hat)) ≤
      Lt * b +
      Real.sqrt ((Matrix.mulVec T.transpose u_rot_hat - u_glob_hat) ⬝ᵥ
        (Matrix.mulVec T.transpose u_rot_hat - u_glob_hat)) := by
  sorry
```

---

## MODAL-01: Generalized Pencil Cholesky Change of Variables & Inverse-Root Norm Bound

- **Difficulty:** `Open — Medium`
- **Track:** `solver_certificates` (`verify/Certify/Modal.lean`, closes `CERTIFY.md` `K^{±1/2}` gap)

```lean
/-- MODAL-01: Given `K = L Lᵀ` with `L⁻¹ L = L L⁻¹ = I` and `σK ‖x‖² ≤ xᵀ K x` (`σK > 0`),
the transformed matrix `C = L⁻¹ M L⁻ᵀ` satisfies:
(1) `φᵀ K φ = ‖Lᵀ φ‖₂²`,
(2) `φᵀ M φ = (Lᵀ φ)ᵀ C (Lᵀ φ)`, and
(3) `‖L⁻¹ s‖₂² ≤ ‖s‖₂² / σK` for every `s`. -/
theorem modal_pencil_cholesky_change_of_variables
    {n : ℕ} (K M L Linv : Matrix (Fin n) (Fin n) ℝ)
    {σK : ℝ} (hσK : 0 < σK)
    (hK : K = L * L.transpose)
    (hLinvL : Linv * L = 1) (hLLinv : L * Linv = 1)
    (hcoerc : ∀ x : Fin n → ℝ, σK * (x ⬝ᵥ x) ≤ x ⬝ᵥ Matrix.mulVec K x) :
    let C : Matrix (Fin n) (Fin n) ℝ := Linv * M * Linv.transpose
    (∀ φ : Fin n → ℝ,
      φ ⬝ᵥ Matrix.mulVec K φ = (Matrix.mulVec L.transpose φ) ⬝ᵥ (Matrix.mulVec L.transpose φ)) ∧
    (∀ φ : Fin n → ℝ,
      φ ⬝ᵥ Matrix.mulVec M φ =
        (Matrix.mulVec L.transpose φ) ⬝ᵥ Matrix.mulVec C (Matrix.mulVec L.transpose φ)) ∧
    (∀ s : Fin n → ℝ,
      (Matrix.mulVec Linv s) ⬝ᵥ (Matrix.mulVec Linv s) ≤ (s ⬝ᵥ s) / σK) := by
  sorry
```

---

## MODAL-02: Generalized Eigenpair Residual Transfer & Kahan Subspace Bridge

- **Difficulty:** `Open — Medium`
- **Track:** `solver_certificates` (`verify/Certify/Kahan.lean`, closes `CERTIFY.md` pencil residual gap)

```lean
/-- MODAL-02: Under `K = L Lᵀ`, `L⁻¹ L = L L⁻¹ = I`, `‖L⁻¹ s‖₂² ≤ ‖s‖₂² / σK` (`σK > 0`),
`C = L⁻¹ M L⁻ᵀ`, `y = Lᵀ φ`, and `Y = Lᵀ Φ`:
(1) single-mode residual transfers as `‖C y - ν y‖₂ / ‖y‖₂ ≤ ‖M φ - ν K φ‖₂ / (√σK · √(φᵀ K φ))`,
(2) subspace Gram matrix satisfies `Φᵀ K Φ = Yᵀ Y`, and
(3) Kahan Frobenius residual transfers as `∑ⱼ ‖C yⱼ - νⱼ yⱼ‖₂² ≤ (∑ⱼ ‖M φⱼ - νⱼ K φⱼ‖₂²) / σK`. -/
theorem modal_pencil_residual_and_kahan_transfer
    {n m : ℕ} (K M L Linv : Matrix (Fin n) (Fin n) ℝ)
    {σK : ℝ} (hσK : 0 < σK)
    (hK : K = L * L.transpose)
    (hLinvL : Linv * L = 1) (hLLinv : L * Linv = 1)
    (hLinv_norm : ∀ s : Fin n → ℝ,
      (Matrix.mulVec Linv s) ⬝ᵥ (Matrix.mulVec Linv s) ≤ (s ⬝ᵥ s) / σK)
    (φ : Fin n → ℝ) (ν : ℝ) (hφ : 0 < φ ⬝ᵥ Matrix.mulVec K φ)
    (Φ : Matrix (Fin n) (Fin m) ℝ) (νs : Fin m → ℝ) :
    let C : Matrix (Fin n) (Fin n) ℝ := Linv * M * Linv.transpose
    let y : Fin n → ℝ := Matrix.mulVec L.transpose φ
    let Y : Matrix (Fin n) (Fin m) ℝ := L.transpose * Φ
    (Real.sqrt ((Matrix.mulVec C y - ν • y) ⬝ᵥ (Matrix.mulVec C y - ν • y)) /
        Real.sqrt (y ⬝ᵥ y) ≤
      Real.sqrt ((Matrix.mulVec M φ - ν • Matrix.mulVec K φ) ⬝ᵥ
        (Matrix.mulVec M φ - ν • Matrix.mulVec K φ)) /
        (Real.sqrt σK * Real.sqrt (φ ⬝ᵥ Matrix.mulVec K φ))) ∧
    (Φ.transpose * K * Φ = Y.transpose * Y) ∧
    (∑ j : Fin m,
        (Matrix.mulVec C (fun i => Y i j) - νs j • (fun i => Y i j)) ⬝ᵥ
          (Matrix.mulVec C (fun i => Y i j) - νs j • (fun i => Y i j)) ≤
      (∑ j : Fin m,
        (Matrix.mulVec M (fun i => Φ i j) - νs j • Matrix.mulVec K (fun i => Φ i j)) ⬝ᵥ
          (Matrix.mulVec M (fun i => Φ i j) - νs j • Matrix.mulVec K (fun i => Φ i j))) / σK) := by
  sorry
```

---

## DIAG-01: Beam Hermite Shape-Function Partition & Parabolic Diagram Chord-Error Bound

- **Difficulty:** `Open — Easy`
- **Track:** `solver_certificates` (`verify/Certify/Diagrams.lean`, `engine/src/certify/stations.rs`, `deflection.rs`)

```lean
/-- DIAG-01: Exact Euler-Bernoulli Hermite translational basis identities
(`N1(t) = 1 - 3 t² + 2 t³`, `N3(t) = 3 t² - 2 t³` form a nonnegative partition of
unity on `[0, 1]`) and exact parabolic moment-diagram chord-error bound
`|q(t) - linear_interp(q, a, b)(t)| ≤ |c2| (b - a)² / 4` on `[a, b]`. -/
theorem beam_hermite_basis_and_quadratic_chord_bound :
    let N1 (t : ℝ) : ℝ := 1 - 3 * t ^ 2 + 2 * t ^ 3
    let N3 (t : ℝ) : ℝ := 3 * t ^ 2 - 2 * t ^ 3
    (N1 0 = 1 ∧ N1 1 = 0 ∧ N3 0 = 0 ∧ N3 1 = 1 ∧ (∀ t : ℝ, N1 t + N3 t = 1)) ∧
    (∀ t : ℝ, 0 ≤ t → t ≤ 1 → 0 ≤ N1 t ∧ N1 t ≤ 1 ∧ 0 ≤ N3 t ∧ N3 t ≤ 1) ∧
    (∀ c0 c1 c2 a b t : ℝ, a < b → a ≤ t → t ≤ b →
      let q (x : ℝ) : ℝ := c0 + c1 * x + c2 * x ^ 2
      |q t - (((b - t) / (b - a)) * q a + ((t - a) / (b - a)) * q b)| ≤
        |c2| * (b - a) ^ 2 / 4) := by
  sorry
```

---

## DIAG-02: Certified Support-Reaction & Station Linear-Functional Error Bound

- **Difficulty:** `Open — Easy`
- **Track:** `solver_certificates` (`verify/Certify/Diagrams.lean`, `engine/src/certify/reactions.rs`)

```lean
/-- DIAG-02: For any linear reaction/station functional `R(u) = row ⬝ᵥ u - f_d`
and reported value `R_rep`, if `‖u* - u_hat‖₂ ≤ err_u` then
`|R(u*) - R_rep| ≤ ‖row‖₂ * err_u + |R(u_hat) - R_rep|`. -/
theorem reaction_and_station_linear_bound
    {n : ℕ} (row u_star u_hat : Fin n → ℝ) (f_d R_rep : ℝ)
    {err_u : ℝ} (herr : Real.sqrt ((u_star - u_hat) ⬝ᵥ (u_star - u_hat)) ≤ err_u) :
    |(row ⬝ᵥ u_star - f_d) - R_rep| ≤
      Real.sqrt (row ⬝ᵥ row) * err_u + |(row ⬝ᵥ u_hat - f_d) - R_rep| := by
  sorry
```

---

## DESIGN-01: Certified Design Utilization Enclosure & AISC H1-1a/H1-1b Boundary

- **Difficulty:** `Open — Easy`
- **Track:** `solver_certificates` (`verify/Certify/Design.lean`, `engine/src/certify/design.rs`)

```lean
/-- DESIGN-01: (1) Exact interval soundness of utilization ratio `d / c` for
`0 ≤ d_lo ≤ d ≤ d_hi` and `0 < c_lo ≤ c ≤ c_hi`;
(2) Monotonicity of AISC 360 H1-1a (`pr + 8/9 (mx + my)`) and H1-1b
(`pr/2 + (mx + my)`), exact continuity on the unity curve `mx + my = 9/10` at
`pr = 1/5`, and exact off-unity branch step `1/10 - (1/9)(mx + my)` at `pr = 1/5`. -/
theorem design_utilization_interval_and_aisc_h1_boundary :
    (∀ d_lo d d_hi c_lo c c_hi : ℝ,
      0 ≤ d_lo → d_lo ≤ d → d ≤ d_hi →
      0 < c_lo → c_lo ≤ c → c ≤ c_hi →
      d_lo / c_hi ≤ d / c ∧ d / c ≤ d_hi / c_lo) ∧
    (∀ pr1 pr2 mx1 mx2 my1 my2 : ℝ,
      pr1 ≤ pr2 → mx1 ≤ mx2 → my1 ≤ my2 →
      pr1 + (8 / 9 : ℝ) * (mx1 + my1) ≤ pr2 + (8 / 9 : ℝ) * (mx2 + my2) ∧
      pr1 / 2 + (mx1 + my1) ≤ pr2 / 2 + (mx2 + my2)) ∧
    (∀ mx my : ℝ,
      let H1a : ℝ := (1 / 5 : ℝ) + (8 / 9 : ℝ) * (mx + my)
      let H1b : ℝ := (1 / 5 : ℝ) / 2 + (mx + my)
      (H1a - H1b = (1 / 10 : ℝ) - (1 / 9 : ℝ) * (mx + my)) ∧
      (mx + my = 9 / 10 → H1a = 1 ∧ H1b = 1)) := by
  sorry
```

---

## DYN-04: Average-Acceleration Newmark Exact MDOF Discrete Energy Conservation

- **Difficulty:** `Open — Medium`
- **Track:** `solver_certificates` (`verify/Certify/Dynamics.lean`, `engine/src/certify/dynamics.rs`)

```lean
/-- DYN-04: Exact n-DOF one-step discrete energy balance for average-acceleration
Newmark (β = 1/4, γ = 1/2) with symmetric `M` and `K`:
`Δ(½ vᵀ M v + ½ uᵀ K u) = ½ (u₁ - u₀)ᵀ (f₀ + f₁) - (dt / 4) (v₀ + v₁)ᵀ C (v₀ + v₁)`. -/
theorem newmark_avg_accel_mdof_energy_conservation
    {n : ℕ} (M C K : Matrix (Fin n) (Fin n) ℝ)
    (hM : M.transpose = M) (hK : K.transpose = K)
    {dt : ℝ}
    (u0 v0 a0 f0 u1 v1 a1 f1 : Fin n → ℝ)
    (heq0 : Matrix.mulVec M a0 + Matrix.mulVec C v0 + Matrix.mulVec K u0 = f0)
    (heq1 : Matrix.mulVec M a1 + Matrix.mulVec C v1 + Matrix.mulVec K u1 = f1)
    (hu : u1 - u0 = (dt / 2 : ℝ) • (v0 + v1))
    (hv : v1 - v0 = (dt / 2 : ℝ) • (a0 + a1)) :
    (1 / 2 : ℝ) * (v1 ⬝ᵥ Matrix.mulVec M v1 + u1 ⬝ᵥ Matrix.mulVec K u1) -
      (1 / 2 : ℝ) * (v0 ⬝ᵥ Matrix.mulVec M v0 + u0 ⬝ᵥ Matrix.mulVec K u0) =
      (1 / 2 : ℝ) * ((u1 - u0) ⬝ᵥ (f0 + f1)) -
      (dt / 4 : ℝ) * ((v0 + v1) ⬝ᵥ Matrix.mulVec C (v0 + v1)) := by
  sorry
```

---

## CODE-08: AISC 360-22 §E7.2 Round HSS Effective Area Exceeds Gross Area (`Ae/Ag = 167/165 > 1`)

- **Difficulty:** `Open — Easy`
- **Track:** `building_codes` (`lean/CodeContradictions/ParametricAudits.lean`, AISC 360-22 §E7.2)

```lean
/-- CODE-08: Universal parametric proof of AISC 360-22 §E7.2 Eq. (E7-7):
for every `E > 0` and `Fy > 0`, at the Table B4.1a Case 9 slenderness threshold
`Dt = 0.11 E / Fy`, the printed formula `Ae/Ag = 0.038 E / (Fy Dt) + 2/3` equals
`167 / 165 > 1` (`≈ 1.01212`), and strictly exceeds `1` throughout the entire
slenderness band `0.11 E / Fy ≤ Dt < 0.114 E / Fy`. -/
theorem aisc360_22_e7_round_hss_exceeds_gross_area
    {E Fy Dt : ℝ} (hE : 0 < E) (hFy : 0 < Fy) :
    let ae_ratio (x : ℝ) : ℝ := (38 / 1000 : ℝ) * E / (Fy * x) + 2 / 3
    (ae_ratio ((11 / 100 : ℝ) * E / Fy) = 167 / 165) ∧
    (1 < ae_ratio ((11 / 100 : ℝ) * E / Fy)) ∧
    ((11 / 100 : ℝ) * E / Fy ≤ Dt → Dt < (114 / 1000 : ℝ) * E / Fy → 1 < ae_ratio Dt) := by
  sorry
```

---

## CODE-09: AISC 360-22 §G2.1(b)(2) Shear Buckling Coefficient `kv` Exact `-3.88%` Step

- **Difficulty:** `Open — Easy`
- **Track:** `building_codes` (`lean/CodeContradictions/ParametricAudits.lean`, AISC 360-22 §G2.1)

```lean
/-- CODE-09: Universal parametric proof of AISC 360-22 §G2.1(b)(2) Eqs. (G2-5)/(G2-6):
at `a/h = 3`, `kv = 5 + 5/(a/h)² = 50/9` drops discontinuously to `5.34` by exact
step `97/450` (relative drop `-97/2500 = -3.88%`), and `5 + 5/(a/h)² > 5.34` holds
for every `0 < a/h ≤ 3`. -/
theorem aisc360_22_g2_kv_step_discontinuity
    {ah : ℝ} (hah_pos : 0 < ah) (hah_le : ah ≤ 3) :
    let kv_stiff (x : ℝ) : ℝ := 5 + 5 / x ^ 2
    let kv_unstiff : ℝ := 534 / 100
    (kv_stiff 3 = 50 / 9) ∧
    (kv_stiff 3 - kv_unstiff = 97 / 450) ∧
    ((kv_unstiff - kv_stiff 3) / kv_stiff 3 = -(97 / 2500 : ℝ)) ∧
    (kv_unstiff < kv_stiff ah) := by
  sorry
```

---

## CODE-10: EN 1998-1:2004 §4.3.3.2.2(1) Universal `+17.65%` Base-Shear Step at `T₁ = 2 T_C`

- **Difficulty:** `Open — Easy`
- **Track:** `building_codes` (`lean/CodeContradictions/ParametricAudits.lean`, Eurocode 8 §4.3.3.2.2)

```lean
/-- CODE-10: Universal parametric proof of EN 1998-1:2004 §4.3.3.2.2(1):
for every building mass `m > 0` and design spectrum ordinate `Sd > 0`, stepping `λ`
from `0.85` (`T₁ ≤ 2 T_C`) to `1.00` (`T₁ > 2 T_C`) increases base shear `Fb` by
exact factor `20/17` and relative jump `+3/17` (`≈ +17.65%`). -/
theorem eurocode8_4_3_3_lambda_base_shear_cliff
    {m Sd : ℝ} (hm : 0 < m) (hSd : 0 < Sd) :
    let Fb_low : ℝ := (85 / 100 : ℝ) * Sd * m
    let Fb_high : ℝ := Sd * m
    (Fb_low < Fb_high) ∧
    (Fb_high / Fb_low = 20 / 17) ∧
    ((Fb_high - Fb_low) / Fb_low = 3 / 17) := by
  sorry
```

---

## CODE-11: EN 1998-1:2004 §4.4.2.2(2) Universal `+11.1%` P-Delta Multiplier Step at `θ = 0.10`

- **Difficulty:** `Open — Easy`
- **Track:** `building_codes` (`lean/CodeContradictions/ParametricAudits.lean`, Eurocode 8 §4.4.2.2)

```lean
/-- CODE-11: Universal parametric proof of EN 1998-1:2004 §4.4.2.2(2):
for every first-order action effect `M1 > 0` and drift sensitivity `0.10 < θ ≤ 0.20`,
switching from `1.0` (`θ ≤ 0.10`) to `1/(1 - θ)` creates an exact right-limit step
of `+1/9` (`+11.11%`) and strictly satisfies `M1 / (1 - θ) > (10/9) * M1`. -/
theorem eurocode8_4_4_2_pdelta_theta_cliff
    {M1 θ : ℝ} (hM1 : 0 < M1) (hθ_lo : (1 / 10 : ℝ) < θ) (hθ_hi : θ ≤ 1 / 5) :
    ((1 : ℝ) / (1 - (1 / 10 : ℝ)) = 10 / 9) ∧
    ((1 : ℝ) / (1 - (1 / 10 : ℝ)) - 1 = 1 / 9) ∧
    ((10 / 9 : ℝ) * M1 < M1 * (1 / (1 - θ))) := by
  sorry
```

---

## CODE-12: CIRSOC 103-I §7.3.4 Universal Double-`R` Drift Underestimation

- **Difficulty:** `Open — Easy`
- **Track:** `building_codes` (`lean/CodeContradictions/ParametricAudits.lean`, CIRSOC 103-I §7.3.4)

```lean
/-- CODE-12: Universal parametric proof of CIRSOC 103-I §7.3.4 [7.7] vs §6.4 [6.17]:
for every reduction factor `R > 1`, amplification factor `Cd > 0`, and unreduced
elastic displacement `d_el > 0`, dividing an already-reduced displacement `de = d_el / R`
by `R` a second time underestimates ultimate displacement by exact factor `1/R`. -/
theorem cirsoc103_7_3_4_double_R_underestimation
    {R Cd d_el : ℝ} (hR : 1 < R) (hCd : 0 < Cd) (hd : 0 < d_el) :
    let de : ℝ := d_el / R
    let du_correct : ℝ := Cd * de
    let du_printed : ℝ := (Cd / R) * de
    (du_printed < du_correct) ∧
    (du_printed / du_correct = 1 / R) ∧
    (du_correct - du_printed = Cd * d_el * (R - 1) / R ^ 2) := by
  sorry
```

---

## CODE-13: CIRSOC 103-I §8.4.4 Exact Characterization of Empty P-Delta Interval (`CEMAX < 0.10`)

- **Difficulty:** `Open — Easy`
- **Track:** `building_codes` (`lean/CodeContradictions/ParametricAudits.lean`, CIRSOC 103-I §8.4.4)

```lean
/-- CODE-13: Universal parametric proof of CIRSOC 103-I §8.4.4.1 [8.5]-[8.6]:
for every `β > 0` and `Cd > 0`, the printed ceiling `CEMAX = min(0.5/(β·Cd), 0.25)`
drops strictly below the lower P-Delta trigger `0.10` if and only if `β · Cd > 5`,
rendering the amplification interval `(0.10, CEMAX]` empty. -/
theorem cirsoc103_8_4_4_pdelta_empty_interval
    {β Cd : ℝ} (hβ : 0 < β) (hCd : 0 < Cd) :
    let CE_max : ℝ := min ((1 / 2 : ℝ) / (β * Cd)) (1 / 4 : ℝ)
    (CE_max < 1 / 10 ↔ 5 < β * Cd) ∧
    ((1 : ℝ) / (1 - (1 / 10 : ℝ)) - 1 = 1 / 9) := by
  sorry
```

---

## CODE-14: EN 1993-1-1:2005 Table 5.2 (`42ε`) Plate Cliff vs EN 1993-1-1:2022 (`38ε`) Fix

- **Difficulty:** `Open — Easy`
- **Track:** `building_codes` (`lean/CodeContradictions/ParametricAudits.lean`, Eurocode 3 Table 5.2 & EN 1993-1-5 Eq. 4.2)

```lean
/-- CODE-14: Universal parametric proof for EVERY steel yield grade `fy > 0`:
at 1st-gen EN 1993-1-1:2005 Table 5.2 limit `c/t = 42 ε` (`ε = √(235/fy)`),
EN 1993-1-5 Eq. (4.2) gives `λp = 105/142` and `ρ = 261848/275625 < 1` (a grade-independent
`-5.0%` plate cliff); at the 2nd-gen EN 1993-1-1:2022 limit `c/t = 38 ε`,
`λp = 95/142` and `(λp - 0.22)/λp² = 226348/225625 > 1`, eliminating the cliff. -/
theorem eurocode3_table52_class3_4_plate_cliff
    {fy : ℝ} (hfy : 0 < fy) :
    let eps : ℝ := Real.sqrt (235 / fy)
    let lp_2005 : ℝ := (42 * eps) / ((568 / 10 : ℝ) * eps)
    let rho_2005 : ℝ := (lp_2005 - 22 / 100) / lp_2005 ^ 2
    let lp_2022 : ℝ := (38 * eps) / ((568 / 10 : ℝ) * eps)
    let rho_2022_raw : ℝ := (lp_2022 - 22 / 100) / lp_2022 ^ 2
    (lp_2005 = 105 / 142) ∧
    (rho_2005 = 261848 / 275625) ∧
    (rho_2005 < 1) ∧
    (lp_2022 = 95 / 142) ∧
    (rho_2022_raw = 226348 / 225625) ∧
    (1 < rho_2022_raw) := by
  sorry
```

---

## CODE-15: EN 1993-1-1:2005 Annex B Table B.2 Universal `kzy` Slenderness Non-Monotonicity

- **Difficulty:** `Open — Easy`
- **Track:** `building_codes` (`lean/CodeContradictions/ParametricAudits.lean`, Eurocode 3 Annex B Table B.2)

```lean
/-- CODE-15: Universal parametric proof of EN 1993-1-1:2005 Annex B Table B.2
(Class 1/2 open sections): for every `0.4 ≤ CmLT ≤ 1`, axial utilization `nz > 0`,
and any two minor-axis slendernesses `0.4 ≤ lz1 < lz2 ≤ 1`, increasing slenderness
strictly decreases the interaction factor `k_zy(lz2) < k_zy(lz1)`. -/
theorem eurocode3_annex_b2_kzy_decreases_with_slenderness
    {CmLT nz lz1 lz2 : ℝ}
    (hCm_lo : (2 / 5 : ℝ) ≤ CmLT) (hCm_hi : CmLT ≤ 1)
    (hnz : 0 < nz)
    (hlz1 : (2 / 5 : ℝ) ≤ lz1) (hlt : lz1 < lz2) (hlz2 : lz2 ≤ 1) :
    let kzy (lz : ℝ) : ℝ :=
      max (1 - (1 / 10 : ℝ) * lz * nz / (CmLT - 1 / 4))
          (1 - (1 / 10 : ℝ) * nz / (CmLT - 1 / 4))
    kzy lz2 < kzy lz1 := by
  sorry
```

---

## CODE-16: CIRSOC 301 §F.7.16 Printed Denominator Inversion & Universal Negative-`Mn` Regime

- **Difficulty:** `Open — Easy`
- **Track:** `building_codes` (`lean/CodeContradictions/ParametricAudits.lean`, CIRSOC 301 §F.7.16)

```lean
/-- CODE-16: Universal parametric proof of CIRSOC 301 §F.7.16 printed denominator
bug (`λrw - λw` instead of `λrw - λpw`): for every box section with `0 < Mr < Mp`
and non-compact web `0 < lpw < lamw < lrw`:
(1) `Mn_printed < Mn_fixed` strictly everywhere on `(lpw, lrw)`,
(2) `Mr < Mn_fixed < Mp`, and
(3) the threshold `lam_zero = (Mp lrw + (Mp - Mr) lpw) / (2 Mp - Mr)` lies strictly
inside `(lpw, lrw)` and every `lamw > lam_zero` yields a strictly negative `Mn_printed < 0`. -/
theorem cirsoc301_f7_16_printed_denominator_inversion
    {Mp Mr lpw lrw lamw : ℝ}
    (hMr : 0 < Mr) (hMp : Mr < Mp)
    (hlpw : 0 < lpw) (hlo : lpw < lamw) (hhi : lamw < lrw) :
    let Mn_printed : ℝ := Mp - (Mp - Mr) * ((lamw - lpw) / (lrw - lamw))
    let Mn_fixed : ℝ := Mp - (Mp - Mr) * ((lamw - lpw) / (lrw - lpw))
    let lam_zero : ℝ := (Mp * lrw + (Mp - Mr) * lpw) / (2 * Mp - Mr)
    (Mn_printed < Mn_fixed) ∧
    (Mr < Mn_fixed ∧ Mn_fixed < Mp) ∧
    (lpw < lam_zero ∧ lam_zero < lrw) ∧
    (lam_zero < lamw → Mn_printed < 0) := by
  sorry
```

---

## CODE-17: ACI 318-19 / CIRSOC 201-2025 Table 22.5.5.1 Universal `Av,min` Shear Cliff

- **Difficulty:** `Open — Easy`
- **Track:** `building_codes` (`lean/CodeContradictions/ParametricAudits.lean`, ACI 318-19 Table 22.5.5.1)

```lean
/-- CODE-17: Universal parametric proof of ACI 318-19 & CIRSOC 201-2025 Table 22.5.5.1:
for every positive section/material tuple `(s_fc, bw, d, lam, r)` (`s_fc = √f'c`,
`r = ρ_w^(1/3)`), size-effect factor `0 < lam_s ≤ 1`, and stirrup shear `Vs ≥ 0`:
(1) crossing from row (a)/(b) to row (c) strictly drops both `Vc` and `Vn = Vc + Vs`
whenever `lam_s < 1` or `0.66 r < 0.17`;
(2) when `0.66 r ≤ 0.17`, `Vc_c / Vc_ab ≤ lam_s`; and
(3) in the deep-beam regime `lam_s² ≤ 2/7` (`d ≥ 1500 mm`), `Vc_c / Vc_ab < 535/1000`
(> 46.5% concrete shear loss). -/
theorem aci318_19_universal_shear_cliff_no_floor
    {s_fc bw d lam r lam_s Vs : ℝ}
    (hsfc : 0 < s_fc) (hbw : 0 < bw) (hd : 0 < d) (hlam : 0 < lam)
    (hr : 0 < r) (hlams_pos : 0 < lam_s) (hlams_le : lam_s ≤ 1) (hVs : 0 ≤ Vs) :
    let Vc_ab : ℝ := max (17 / 100 : ℝ) ((66 / 100 : ℝ) * r) * lam * s_fc * bw * d
    let Vc_c : ℝ := (66 / 100 : ℝ) * lam_s * lam * r * s_fc * bw * d
    ((lam_s < 1 ∨ (66 / 100 : ℝ) * r < 17 / 100) →
      Vc_c < Vc_ab ∧ Vc_c + Vs < Vc_ab + Vs) ∧
    ((66 / 100 : ℝ) * r ≤ 17 / 100 → Vc_c / Vc_ab ≤ lam_s) ∧
    ((66 / 100 : ℝ) * r ≤ 17 / 100 → lam_s ^ 2 ≤ 2 / 7 →
      Vc_c / Vc_ab < 535 / 1000) := by
  sorry
```
