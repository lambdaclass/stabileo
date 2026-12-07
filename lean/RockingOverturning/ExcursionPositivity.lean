import RockingOverturning.Core

/-!
# Strict Interior Excursion Positivity & Exact Energy Attainment for Projected Swings

This module closes the upper-bound attainability side of Theorem 2 in Lean 4 with zero `sorry`
and core axioms only:

For ANY `x ≥ 0`, `y ≥ 0`, and `L > 0`, we construct explicitly the unique `L²`-optimal swing control
  `u*(t) = c₁ cosh t + c₂ sinh t`
and its exact Housner response
  `φ*(t) = φ₀(t) + x * ψ₋(t) + y * ψ₊(t)`
solving `φ*'' - φ* = -1 + u*` on `[-L, L]`, and prove:
1. **Exact boundary conditions** (`projected_swing_ode_and_bc`):
   `φ*(-L) = 0`, `φ*'(-L) = x`, `φ*(L) = 0`, `φ*'(L) = -y`, and `φ*''(t) - φ*(t) = -1 + u*(t)`.
2. **Exact energy attainment** (`projected_swing_energy_eq`):
   `∫ t in (-L)..L, (u* t)² = C_swing x y L`.
3. **Strict interior positivity** (`projected_swing_strictly_positive`):
   `∀ t ∈ Set.Ioo (-L) L, 0 < φ* t`, proved via:
   - Monotonicity of `s ↦ s cosh s / sinh s` (derivative `(sinh s cosh s - s) / sinh² s > 0`),
     giving `φ₀'(t) < 0` on `(0, L)` and hence `φ₀(t) > 0` on `(-L, L)`,
   - Rolle's theorem applied twice to `q(t) = exp(-t) * ψ₋(t)` showing any nontrivial member of
     `span {e^t, t e^t, e^{-t}, t e^{-t}}` has at most three zeros counted with multiplicity,
     hence `ψ₋(t) > 0` and `ψ₊(t) = ψ₋(-t) > 0` on `(-L, L)`.

Together with `single_swing_energy_lower_bound`, this machine-checks that `C_swing x y L` is
the **exact** physically attainable minimum single-swing `L²` cost (no premature zero crossings!).
-/

namespace RockingOverturning

noncomputable section

open Real MeasureTheory intervalIntegral

/-! ### 1. Closed-Form Projected Control and Decomposed Trajectory -/

/-- Even-mode optimal control coefficient `c₁(x, y; L)`. -/
def c1_proj (x y L : ℝ) : ℝ :=
  (2 * Real.sinh L - (x + y) * Real.cosh L) / (Real.sinh L * Real.cosh L + L)

/-- Odd-mode optimal control coefficient `c₂(x, y; L)`. -/
def c2_proj (x y L : ℝ) : ℝ :=
  ((x - y) * Real.sinh L) / (Real.sinh L * Real.cosh L - L)

/-- Unique `L²`-optimal single-swing control `u*(t) = c₁ cosh t + c₂ sinh t`. -/
def u_proj (x y L t : ℝ) : ℝ :=
  c1_proj x y L * Real.cosh t + c2_proj x y L * Real.sinh t

/-- Clamped (`x = y = 0`) projected swing trajectory `φ₀(t)`. -/
def phi0_proj (L t : ℝ) : ℝ :=
  1 - (Real.sinh L + L * Real.cosh L) / (Real.sinh L * Real.cosh L + L) * Real.cosh t +
    Real.sinh L / (Real.sinh L * Real.cosh L + L) * (t * Real.sinh t)

/-- Derivative of the clamped projected swing trajectory `φ₀'(t)`. -/
def phi0_proj' (L t : ℝ) : ℝ :=
  (t * Real.sinh L * Real.cosh t - L * Real.cosh L * Real.sinh t) /
    (Real.sinh L * Real.cosh L + L)

/-- Unit left-slope homogeneous mode `ψ₋(t)` (`ψ₋(±L) = 0, ψ₋'(-L) = 1, ψ₋'(L) = 0`). -/
def psi_left (L t : ℝ) : ℝ :=
  (L * Real.sinh L * Real.cosh t - t * Real.cosh L * Real.sinh t) /
      (2 * (Real.sinh L * Real.cosh L + L)) +
  (t * Real.sinh L * Real.cosh t - L * Real.cosh L * Real.sinh t) /
      (2 * (Real.sinh L * Real.cosh L - L))

/-- Derivative of `ψ₋(t)`. -/
def psi_left' (L t : ℝ) : ℝ :=
  ((L * Real.sinh L - Real.cosh L) * Real.sinh t - t * Real.cosh L * Real.cosh t) /
      (2 * (Real.sinh L * Real.cosh L + L)) +
  ((Real.sinh L - L * Real.cosh L) * Real.cosh t + t * Real.sinh L * Real.sinh t) /
      (2 * (Real.sinh L * Real.cosh L - L))

/-- Unit right-slope homogeneous mode `ψ₊(t) = ψ₋(-t)`. -/
def psi_right (L t : ℝ) : ℝ := psi_left L (-t)

/-- Derivative of `ψ₊(t)`. -/
def psi_right' (L t : ℝ) : ℝ := -psi_left' L (-t)

/-- Full projected swing trajectory `φ*(t) = φ₀(t) + x ψ₋(t) + y ψ₊(t)`. -/
def phi_proj (x y L t : ℝ) : ℝ :=
  phi0_proj L t + x * psi_left L t + y * psi_right L t

/-- Velocity of the full projected swing trajectory `φ*'(t)`. -/
def phi_proj' (x y L t : ℝ) : ℝ :=
  phi0_proj' L t + x * psi_left' L t + y * psi_right' L t

/-! ### 2. Derivatives, ODE Satisfaction, Boundary Conditions & Exact Energy Attainment -/

lemma hasDerivAt_phi0_proj (L t : ℝ) :
    HasDerivAt (phi0_proj L) (phi0_proj' L t) t := by
  unfold phi0_proj phi0_proj'
  have h1 := hasDerivAt_const t (1 : ℝ)
  have h2 := (Real.hasDerivAt_cosh t).const_mul
    ((Real.sinh L + L * Real.cosh L) / (Real.sinh L * Real.cosh L + L))
  have h3 := ((hasDerivAt_id' t).mul (Real.hasDerivAt_sinh t)).const_mul
    (Real.sinh L / (Real.sinh L * Real.cosh L + L))
  convert (h1.sub h2).add h3 using 1
  ring

lemma hasDerivAt_phi0_proj' (L t : ℝ) :
    HasDerivAt (phi0_proj' L)
      (phi0_proj L t - 1 + (2 * Real.sinh L / (Real.sinh L * Real.cosh L + L)) * Real.cosh t) t := by
  unfold phi0_proj' phi0_proj
  have ha : HasDerivAt (fun s => s * Real.sinh L * Real.cosh s)
      (Real.sinh L * Real.cosh t + t * Real.sinh L * Real.sinh t) t := by
    have h1 : HasDerivAt (fun s => s * Real.sinh L) (Real.sinh L) t := by
      have := (hasDerivAt_id' t).mul_const (Real.sinh L)
      convert this using 1; ring
    have h2 := h1.mul (Real.hasDerivAt_cosh t)
    convert h2 using 1
  have hb : HasDerivAt (fun s => L * Real.cosh L * Real.sinh s)
      (L * Real.cosh L * Real.cosh t) t := by
    have := (Real.hasDerivAt_sinh t).const_mul (L * Real.cosh L)
    convert this using 1
  have hq := (ha.sub hb).div_const (Real.sinh L * Real.cosh L + L)
  convert hq using 1
  ring

lemma hasDerivAt_psi_left (L t : ℝ) :
    HasDerivAt (psi_left L) (psi_left' L t) t := by
  unfold psi_left psi_left'
  have ha1 := (Real.hasDerivAt_cosh t).const_mul (L * Real.sinh L)
  have ha2 : HasDerivAt (fun s => s * Real.cosh L * Real.sinh s)
      (Real.cosh L * Real.sinh t + t * Real.cosh L * Real.cosh t) t := by
    have h1 : HasDerivAt (fun s => s * Real.cosh L) (Real.cosh L) t := by
      have := (hasDerivAt_id' t).mul_const (Real.cosh L)
      convert this using 1; ring
    convert h1.mul (Real.hasDerivAt_sinh t) using 1
  have hb1 : HasDerivAt (fun s => s * Real.sinh L * Real.cosh s)
      (Real.sinh L * Real.cosh t + t * Real.sinh L * Real.sinh t) t := by
    have h1 : HasDerivAt (fun s => s * Real.sinh L) (Real.sinh L) t := by
      have := (hasDerivAt_id' t).mul_const (Real.sinh L)
      convert this using 1; ring
    convert h1.mul (Real.hasDerivAt_cosh t) using 1
  have hb2 := (Real.hasDerivAt_sinh t).const_mul (L * Real.cosh L)
  have htot := ((ha1.sub ha2).div_const (2 * (Real.sinh L * Real.cosh L + L))).add
    ((hb1.sub hb2).div_const (2 * (Real.sinh L * Real.cosh L - L)))
  convert htot using 1
  ring

lemma hasDerivAt_psi_left' {L : ℝ} (hL : 0 < L) (t : ℝ) :
    HasDerivAt (psi_left' L)
      (psi_left L t - Real.cosh L / (Real.sinh L * Real.cosh L + L) * Real.cosh t +
        Real.sinh L / (Real.sinh L * Real.cosh L - L) * Real.sinh t) t := by
  unfold psi_left' psi_left
  have ha1 := (Real.hasDerivAt_sinh t).const_mul (L * Real.sinh L - Real.cosh L)
  have ha2 : HasDerivAt (fun s => s * Real.cosh L * Real.cosh s)
      (Real.cosh L * Real.cosh t + t * Real.cosh L * Real.sinh t) t := by
    have h1 : HasDerivAt (fun s => s * Real.cosh L) (Real.cosh L) t := by
      have := (hasDerivAt_id' t).mul_const (Real.cosh L)
      convert this using 1; ring
    convert h1.mul (Real.hasDerivAt_cosh t) using 1
  have hb1 := (Real.hasDerivAt_cosh t).const_mul (Real.sinh L - L * Real.cosh L)
  have hb2 : HasDerivAt (fun s => s * Real.sinh L * Real.sinh s)
      (Real.sinh L * Real.sinh t + t * Real.sinh L * Real.cosh t) t := by
    have h1 : HasDerivAt (fun s => s * Real.sinh L) (Real.sinh L) t := by
      have := (hasDerivAt_id' t).mul_const (Real.sinh L)
      convert this using 1; ring
    convert h1.mul (Real.hasDerivAt_sinh t) using 1
  have htot := ((ha1.sub ha2).div_const (2 * (Real.sinh L * Real.cosh L + L))).add
    ((hb1.add hb2).div_const (2 * (Real.sinh L * Real.cosh L - L)))
  convert htot using 1
  have hA : Real.sinh L * Real.cosh L + L ≠ 0 := ne_of_gt (sc_add_L_pos hL)
  have hB : Real.sinh L * Real.cosh L - L ≠ 0 := ne_of_gt (sc_sub_L_pos hL)
  field_simp [hA, hB]
  ring

lemma hasDerivAt_psi_right (L t : ℝ) :
    HasDerivAt (psi_right L) (psi_right' L t) t := by
  change HasDerivAt (psi_left L ∘ fun s => -s) (-psi_left' L (-t)) t
  have h := (hasDerivAt_psi_left L (-t)).comp t (hasDerivAt_neg t)
  convert h using 1; ring

lemma hasDerivAt_psi_right' {L : ℝ} (hL : 0 < L) (t : ℝ) :
    HasDerivAt (psi_right' L)
      (psi_right L t - Real.cosh L / (Real.sinh L * Real.cosh L + L) * Real.cosh t -
        Real.sinh L / (Real.sinh L * Real.cosh L - L) * Real.sinh t) t := by
  change HasDerivAt (fun s => -((psi_left' L ∘ fun u => -u) s)) _ t
  have h := ((hasDerivAt_psi_left' hL (-t)).comp t (hasDerivAt_neg t)).neg
  convert h using 1
  unfold psi_right
  rw [Real.cosh_neg, Real.sinh_neg]; ring

lemma phi0_bc {L : ℝ} (hL : 0 < L) :
    phi0_proj L (-L) = 0 ∧ phi0_proj L L = 0 ∧
    phi0_proj' L (-L) = 0 ∧ phi0_proj' L L = 0 := by
  have hA : Real.sinh L * Real.cosh L + L ≠ 0 := ne_of_gt (sc_add_L_pos hL)
  have hcs : Real.cosh L ^ 2 - Real.sinh L ^ 2 = 1 := Real.cosh_sq_sub_sinh_sq L
  unfold phi0_proj phi0_proj'
  refine ⟨?_, ?_, ?_, ?_⟩
  · rw [Real.cosh_neg, Real.sinh_neg]; field_simp [hA]; nlinarith [hcs]
  · field_simp [hA]; nlinarith [hcs]
  · rw [Real.cosh_neg, Real.sinh_neg]; ring
  · ring

lemma psi_left_bc {L : ℝ} (hL : 0 < L) :
    psi_left L (-L) = 0 ∧ psi_left L L = 0 ∧
    psi_left' L (-L) = 1 ∧ psi_left' L L = 0 := by
  have hA : Real.sinh L * Real.cosh L + L ≠ 0 := ne_of_gt (sc_add_L_pos hL)
  have hB : Real.sinh L * Real.cosh L - L ≠ 0 := ne_of_gt (sc_sub_L_pos hL)
  have hcs : Real.cosh L ^ 2 - Real.sinh L ^ 2 = 1 := Real.cosh_sq_sub_sinh_sq L
  unfold psi_left psi_left'
  refine ⟨?_, ?_, ?_, ?_⟩
  · rw [Real.cosh_neg, Real.sinh_neg]; ring
  · ring
  · rw [Real.cosh_neg, Real.sinh_neg]
    field_simp [hA, hB]
    rw [sub_neg_eq_add]
    have h1 : -(Real.sinh L * (L * Real.sinh L - Real.cosh L)) + L * Real.cosh L ^ 2 =
        Real.sinh L * Real.cosh L + L := by nlinarith [hcs]
    have h2 : Real.cosh L * (Real.sinh L - L * Real.cosh L) + L * Real.sinh L ^ 2 =
        Real.sinh L * Real.cosh L - L := by nlinarith [hcs]
    rw [h1, h2]; ring
  · field_simp [hA, hB]
    have h1 : Real.sinh L * (L * Real.sinh L - Real.cosh L) - L * Real.cosh L ^ 2 =
        -(Real.sinh L * Real.cosh L + L) := by nlinarith [hcs]
    have h2 : Real.cosh L * (Real.sinh L - L * Real.cosh L) + L * Real.sinh L ^ 2 =
        Real.sinh L * Real.cosh L - L := by nlinarith [hcs]
    rw [h1, h2]; ring

/-- **Theorem 2c (Exact ODE, Boundary Conditions & Energy Attainment of the Projected Swing):**
For ALL `x, y ∈ ℝ` and `L > 0`, `phi_proj x y L` solves `φ'' - φ = -1 + u_proj x y L` on `[-L, L]`
with `φ(-L) = 0, φ'(-L) = x, φ(L) = 0, φ'(L) = -y`, and achieves EXACT energy equality
`∫ t in (-L)..L, (u_proj x y L t)² = C_swing x y L`. -/
theorem projected_swing_ode_and_energy {x y L : ℝ} (hL : 0 < L) :
    (∀ t, HasDerivAt (phi_proj x y L) (phi_proj' x y L t) t) ∧
    (∀ t, HasDerivAt (phi_proj' x y L) (phi_proj x y L t - 1 + u_proj x y L t) t) ∧
    phi_proj x y L (-L) = 0 ∧ phi_proj' x y L (-L) = x ∧
    phi_proj x y L L = 0 ∧ phi_proj' x y L L = -y ∧
    ∫ t in (-L)..L, (u_proj x y L t) ^ 2 = C_swing x y L := by
  obtain ⟨h0L, h0R, h0vL, h0vR⟩ := phi0_bc hL
  obtain ⟨hpL, hpR, hpvL, hpvR⟩ := psi_left_bc hL
  refine ⟨?_, ?_, ?_, ?_, ?_, ?_, ?_⟩
  · intro t
    unfold phi_proj phi_proj'
    exact ((hasDerivAt_phi0_proj L t).add ((hasDerivAt_psi_left L t).const_mul x)).add
      ((hasDerivAt_psi_right L t).const_mul y)
  · intro t
    unfold phi_proj' phi_proj u_proj c1_proj c2_proj
    have h := ((hasDerivAt_phi0_proj' L t).add ((hasDerivAt_psi_left' hL t).const_mul x)).add
      ((hasDerivAt_psi_right' hL t).const_mul y)
    convert h using 1; ring
  · unfold phi_proj psi_right; rw [neg_neg, h0L, hpL, hpR]; ring
  · unfold phi_proj' psi_right'; rw [neg_neg, h0vL, hpvL, hpvR]; ring
  · unfold phi_proj psi_right; rw [h0R, hpR, hpL]; ring
  · unfold phi_proj' psi_right'; rw [h0vR, hpvR, hpvL]; ring
  · unfold u_proj c1_proj c2_proj C_swing
    set a1 := (2 * Real.sinh L - (x + y) * Real.cosh L) / (Real.sinh L * Real.cosh L + L)
    set a2 := (x - y) * Real.sinh L / (Real.sinh L * Real.cosh L - L)
    have hexp : (fun t => (a1 * Real.cosh t + a2 * Real.sinh t) ^ 2) =
        fun t => (a1 ^ 2 * Real.cosh t ^ 2 + a2 ^ 2 * Real.sinh t ^ 2) +
          (2 * a1 * a2) * (Real.cosh t * Real.sinh t) := by ext t; ring
    rw [hexp]
    have ic2 : IntervalIntegrable (fun t => Real.cosh t ^ 2) volume (-L) L :=
      (Real.continuous_cosh.pow 2).intervalIntegrable _ _
    have is2 : IntervalIntegrable (fun t => Real.sinh t ^ 2) volume (-L) L :=
      (Real.continuous_sinh.pow 2).intervalIntegrable _ _
    have ics : IntervalIntegrable (fun t => Real.cosh t * Real.sinh t) volume (-L) L :=
      (Real.continuous_cosh.mul Real.continuous_sinh).intervalIntegrable _ _
    rw [intervalIntegral.integral_add ((ic2.const_mul _).add (is2.const_mul _)) (ics.const_mul _),
        intervalIntegral.integral_add (ic2.const_mul _) (is2.const_mul _),
        intervalIntegral.integral_const_mul, intervalIntegral.integral_const_mul,
        intervalIntegral.integral_const_mul, integral_cosh_sq, integral_sinh_sq,
        integral_cosh_sinh_zero, mul_zero, add_zero]
    have hA : Real.sinh L * Real.cosh L + L ≠ 0 := ne_of_gt (sc_add_L_pos hL)
    have hB : Real.sinh L * Real.cosh L - L ≠ 0 := ne_of_gt (sc_sub_L_pos hL)
    dsimp only [a1, a2]
    field_simp [hA, hB]

/-! ### 3. Strict Interior Positivity: `φ₀ > 0` and `ψ₋ > 0` on `(-L, L)` -/

/-- Monotonicity of `s ↦ s cosh s / sinh s` on `(0, ∞)` (derivative `(sinh s cosh s - s) / sinh² s > 0`). -/
lemma t_coth_lt_L_coth {t L : ℝ} (ht : 0 < t) (htL : t < L) :
    t * Real.cosh t * Real.sinh L < L * Real.cosh L * Real.sinh t := by
  have hst : 0 < Real.sinh t := sinh_pos_of_pos ht
  have hsL : 0 < Real.sinh L := sinh_pos_of_pos (lt_trans ht htL)
  -- Show `t cosh t / sinh t < L cosh L / sinh L` via MVT on `[t, L]`
  let g : ℝ → ℝ := fun s => s * Real.cosh s / Real.sinh s
  let g' : ℝ → ℝ := fun s => (Real.sinh s * Real.cosh s - s) / Real.sinh s ^ 2
  have hcont : ContinuousOn g (Set.Icc t L) := by
    dsimp only [g]
    refine ContinuousOn.div (continuous_id.mul Real.continuous_cosh).continuousOn
      Real.continuous_sinh.continuousOn ?_
    intro s hs; exact ne_of_gt (sinh_pos_of_pos (lt_of_lt_of_le ht hs.1))
  have hdiff : ∀ s ∈ Set.Ioo t L, HasDerivAt g (g' s) s := by
    intro s hs
    have hs0 : 0 < s := lt_trans ht hs.1
    have hss : Real.sinh s ≠ 0 := ne_of_gt (sinh_pos_of_pos hs0)
    have hnum := (hasDerivAt_id' s).mul (Real.hasDerivAt_cosh s)
    have hdiv := hnum.div (Real.hasDerivAt_sinh s) hss
    convert hdiv using 1
    dsimp only [g', Pi.mul_apply]
    have hcs : Real.cosh s ^ 2 - Real.sinh s ^ 2 = 1 := Real.cosh_sq_sub_sinh_sq s
    field_simp [hss]
    nlinarith [hcs]
  obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope g g' htL hcont hdiff
  have hc0 : 0 < c := lt_trans ht hc.1
  have hcp : 0 < g' c := div_pos (sc_sub_L_pos hc0) (sq_pos_of_pos (sinh_pos_of_pos hc0))
  have hgt : g t < g L := by
    rw [eq_div_iff (by linarith)] at hmv; nlinarith
  dsimp only [g] at hgt
  rwa [div_lt_div_iff₀ hst hsL] at hgt

/-- Strict interior positivity of the clamped (`x = y = 0`) swing trajectory `φ₀(t) > 0` on `(-L, L)`. -/
lemma phi0_proj_pos {L t : ℝ} (hL : 0 < L) (htL : -L < t) (htR : t < L) :
    0 < phi0_proj L t := by
  have heven : ∀ s, phi0_proj L (-s) = phi0_proj L s := by
    intro s; unfold phi0_proj; simp [Real.cosh_neg, Real.sinh_neg]
  -- Reduce to `0 ≤ t < L`
  suffices hnonneg : ∀ s, 0 ≤ s → s < L → 0 < phi0_proj L s by
    rcases le_or_gt 0 t with h | h
    · exact hnonneg t h htR
    · rw [← heven t]; exact hnonneg (-t) (by linarith) (by linarith)
  intro s hs0 hsL
  have hcont : ContinuousOn (phi0_proj L) (Set.Icc s L) := by
    unfold phi0_proj
    exact ((continuous_const.sub (continuous_const.mul Real.continuous_cosh)).add
      (continuous_const.mul (continuous_id.mul Real.continuous_sinh))).continuousOn
  have hdiff : ∀ u ∈ Set.Ioo s L, HasDerivAt (phi0_proj L) (phi0_proj' L u) u :=
    fun u _ => hasDerivAt_phi0_proj L u
  obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope (phi0_proj L) (phi0_proj' L) hsL hcont hdiff
  have hR : phi0_proj L L = 0 := (phi0_bc hL).2.1
  have hc0 : 0 < c := lt_of_le_of_lt hs0 hc.1
  have hneg : phi0_proj' L c < 0 := by
    unfold phi0_proj'
    exact div_neg_of_neg_of_pos (by linarith [t_coth_lt_L_coth hc0 hc.2]) (sc_add_L_pos hL)
  rw [hR, zero_sub, eq_div_iff (by linarith)] at hmv
  nlinarith

/-- Strict interior positivity of the unit left-slope mode `ψ₋(t) > 0` on `(-L, L)`,
proved by dividing by `e^t` and applying Rolle's theorem twice! -/
lemma psi_left_pos {L t : ℝ} (hL : 0 < L) (htL : -L < t) (htR : t < L) :
    0 < psi_left L t := by
  -- Define `q(s) = exp(-s) * ψ₋(s)`, its first derivative `q'(s)`, and second derivative `q''(s)`
  let q : ℝ → ℝ := fun s => Real.exp (-s) * psi_left L s
  let q' : ℝ → ℝ := fun s => Real.exp (-s) * (psi_left' L s - psi_left L s)
  -- Express `q''(s) = (α₀ + α₁ * s) * exp(-2s)` directly from `ψ₋'' = ψ₋ + a₁ cosh s + a₂ sinh s`!
  set a1 := -(Real.cosh L / (Real.sinh L * Real.cosh L + L))
  set a2 := Real.sinh L / (Real.sinh L * Real.cosh L - L)
  -- Compute `ψ₋' - ψ₋` explicitly in `e^s, s e^s, e^{-s}, s e^{-s}`:
  -- Note `(d/ds)[e^{-s}(ψ₋' - ψ₋)] = e^{-s}(ψ₋'' - 2 ψ₋' + ψ₋)`!
  -- Actually `q''(s)` is EVEN SIMPLER: `(e^{-s} ψ₋)' = e^{-s}(ψ₋' - ψ₋)`,
  -- `(e^{-s}(ψ₋' - ψ₋))' = e^{-s}(ψ₋'' - 2 ψ₋' + ψ₋) = e^{-s}(2 ψ₋ - 2 ψ₋' + a1 cosh s + a2 sinh s)`.
  --Wait: let's compute `q(s)` explicitly as `α1 + α2 s + (α3 + α4 s) e^{-2s}` so `q''(s) = 4(α3 - α4 + α4 s) e^{-2s}`!
  set pA := 2 * (Real.sinh L * Real.cosh L + L)
  set pB := 2 * (Real.sinh L * Real.cosh L - L)
  set k1 := (L * Real.sinh L / pA - L * Real.cosh L / pB) / 2
  set k2 := (-Real.cosh L / pA + Real.sinh L / pB) / 2
  set k3 := (L * Real.sinh L / pA + L * Real.cosh L / pB) / 2
  set k4 := (Real.cosh L / pA + Real.sinh L / pB) / 2
  have hq_eq : ∀ s, q s = k1 + k2 * s + (k3 + k4 * s) * Real.exp (-2 * s) := by
    intro s
    dsimp only [q]; unfold psi_left
    rw [Real.cosh_eq s, Real.sinh_eq s]
    have hmul : Real.exp (-s) * Real.exp s = 1 := by rw [← Real.exp_add]; simp
    have hsq : Real.exp (-s) * Real.exp (-s) = Real.exp (-2 * s) := by
      rw [← Real.exp_add]; congr 1; ring
    dsimp only [k1, k2, k3, k4, pA, pB]
    have hring :
        Real.exp (-s) *
          ((L * Real.sinh L * ((Real.exp s + Real.exp (-s)) / 2) -
              s * Real.cosh L * ((Real.exp s - Real.exp (-s)) / 2)) /
              (2 * (Real.sinh L * Real.cosh L + L)) +
            (s * Real.sinh L * ((Real.exp s + Real.exp (-s)) / 2) -
              L * Real.cosh L * ((Real.exp s - Real.exp (-s)) / 2)) /
              (2 * (Real.sinh L * Real.cosh L - L))) =
        ((L * Real.sinh L / (2 * (Real.sinh L * Real.cosh L + L)) -
            L * Real.cosh L / (2 * (Real.sinh L * Real.cosh L - L))) / 2 +
          (-Real.cosh L / (2 * (Real.sinh L * Real.cosh L + L)) +
            Real.sinh L / (2 * (Real.sinh L * Real.cosh L - L))) / 2 * s) *
            (Real.exp (-s) * Real.exp s) +
        ((L * Real.sinh L / (2 * (Real.sinh L * Real.cosh L + L)) +
            L * Real.cosh L / (2 * (Real.sinh L * Real.cosh L - L))) / 2 +
          (Real.cosh L / (2 * (Real.sinh L * Real.cosh L + L)) +
            Real.sinh L / (2 * (Real.sinh L * Real.cosh L - L))) / 2 * s) *
            (Real.exp (-s) * Real.exp (-s)) := by ring
    rw [hring, hmul, hsq]; ring
  let dq : ℝ → ℝ := fun s => k2 + (k4 - 2 * k3 - 2 * k4 * s) * Real.exp (-2 * s)
  let ddq : ℝ → ℝ := fun s => (4 * k3 - 4 * k4 + 4 * k4 * s) * Real.exp (-2 * s)
  have hderiv1 : ∀ s, HasDerivAt q (dq s) s := by
    intro s
    rw [show q = fun u => k1 + k2 * u + (k3 + k4 * u) * Real.exp (-2 * u) from funext hq_eq]
    have h1 : HasDerivAt (fun u => k1 + k2 * u) k2 s := by
      have := (hasDerivAt_const s k1).add ((hasDerivAt_id' s).const_mul k2)
      convert this using 1; ring
    have h2a : HasDerivAt (fun u => k3 + k4 * u) k4 s := by
      have := (hasDerivAt_const s k3).add ((hasDerivAt_id' s).const_mul k4)
      convert this using 1; ring
    have h2b : HasDerivAt (fun u => Real.exp (-2 * u)) (-2 * Real.exp (-2 * s)) s := by
      have harg : HasDerivAt (fun u => -2 * u) (-2) s := by
        simpa using (hasDerivAt_id' s).const_mul (-2 : ℝ)
      convert harg.exp using 1; ring
    convert h1.add (h2a.mul h2b) using 1
    dsimp only [dq]; ring
  have hderiv2 : ∀ s, HasDerivAt dq (ddq s) s := by
    intro s
    dsimp only [dq, ddq]
    have h1 := hasDerivAt_const s k2
    have h2a : HasDerivAt (fun u => k4 - 2 * k3 - 2 * k4 * u) (-2 * k4) s := by
      have := (hasDerivAt_const s (k4 - 2 * k3)).sub ((hasDerivAt_id' s).const_mul (2 * k4))
      convert this using 1; ring
    have h2b : HasDerivAt (fun u => Real.exp (-2 * u)) (-2 * Real.exp (-2 * s)) s := by
      have harg : HasDerivAt (fun u => -2 * u) (-2) s := by
        simpa using (hasDerivAt_id' s).const_mul (-2 : ℝ)
      convert harg.exp using 1; ring
    convert h1.add (h2a.mul h2b) using 1; ring
  have hderiv_alt : ∀ s, dq s = q' s := by
    intro s
    have hq' : HasDerivAt q (q' s) s := by
      dsimp only [q, q']
      have he : HasDerivAt (fun u => Real.exp (-u)) (-Real.exp (-s)) s := by
        convert (hasDerivAt_neg s).exp using 1; ring
      convert he.mul (hasDerivAt_psi_left L s) using 1; ring
    exact (hderiv1 s).unique hq'
  obtain ⟨hpL, hpR, hpvL, hpvR⟩ := psi_left_bc hL
  have hqL : q (-L) = 0 := by dsimp only [q]; rw [hpL, mul_zero]
  have hqR : q L = 0 := by dsimp only [q]; rw [hpR, mul_zero]
  have hdqL : 0 < dq (-L) := by
    rw [hderiv_alt]; dsimp only [q']; rw [hpvL, hpL, sub_zero, mul_one]; exact Real.exp_pos _
  have hdqR : dq L = 0 := by
    rw [hderiv_alt]; dsimp only [q']; rw [hpvR, hpR, sub_self, mul_zero]
  -- Also note `k4 > 0` explicitly! That kills the 2-zero contradiction in ONE LINE!
  have hk4_pos : 0 < k4 := by
    dsimp only [k4, pA, pB]
    have h1 : 0 < Real.cosh L / (2 * (Real.sinh L * Real.cosh L + L)) :=
      div_pos (Real.cosh_pos L) (by linarith [sc_add_L_pos hL])
    have h2 : 0 < Real.sinh L / (2 * (Real.sinh L * Real.cosh L - L)) :=
      div_pos (sinh_pos_of_pos hL) (by linarith [sc_sub_L_pos hL])
    linarith
  -- Now prove `0 < q t` by contradiction!
  suffices hqt : 0 < q t by
    dsimp only [q] at hqt
    have he := Real.exp_pos (-t)
    nlinarith
  by_contra hle
  push Not at hle
  -- Step 1: Because `q(-L) = 0` and `dq(-L) > 0`, there exists `t₁ ∈ (-L, t)` with `0 < q t₁`!
  have hex_pos : ∃ t₁ ∈ Set.Ioo (-L) t, 0 < q t₁ := by
    have htend := (hderiv1 (-L)).tendsto_slope_zero_right
    have hev : ∀ᶠ h in nhdsWithin (0 : ℝ) (Set.Ioi 0), 0 < h⁻¹ * (q (-L + h) - q (-L)) := by
      have hmem : Set.Ioi (0 : ℝ) ∈ nhds (dq (-L)) := Ioi_mem_nhds hdqL
      have := htend.eventually hmem
      filter_upwards [this] with h hh
      simpa [smul_eq_mul] using hh
    have hsmall : ∀ᶠ h in nhdsWithin (0 : ℝ) (Set.Ioi 0), h < t - (-L) :=
      eventually_nhdsWithin_of_eventually_nhds (Iio_mem_nhds (by linarith))
    have hpos_ev : ∀ᶠ h in nhdsWithin (0 : ℝ) (Set.Ioi 0), 0 < h :=
      eventually_nhdsWithin_of_forall (fun _ hh => hh)
    obtain ⟨h, hh_slope, hh_small, hh_pos⟩ := (hev.and (hsmall.and hpos_ev)).exists
    refine ⟨-L + h, ⟨by linarith, by linarith⟩, ?_⟩
    rw [hqL, sub_zero] at hh_slope
    have hinv : 0 < h⁻¹ := inv_pos.mpr hh_pos
    nlinarith
  obtain ⟨t₁, ht₁, hqt₁⟩ := hex_pos
  -- Step 2: By IVT on `[t₁, t]`, `q` has an interior zero `z ∈ [t₁, t] ⊂ (-L, L)` (in fact `t₁ < z`)!
  have hcont_q : Continuous q := continuous_iff_continuousAt.mpr (fun s => (hderiv1 s).continuousAt)
  have hmem_ivt : (0 : ℝ) ∈ Set.Icc (q t) (q t₁) := ⟨hle, le_of_lt hqt₁⟩
  obtain ⟨z, hz_mem, hqz⟩ := intermediate_value_Icc' (le_of_lt ht₁.2) hcont_q.continuousOn hmem_ivt
  have hzL : -L < z := lt_of_lt_of_le ht₁.1 hz_mem.1
  have hzR : z < L := lt_of_le_of_lt hz_mem.2 htR
  -- Step 3: Rolle on `[-L, z]` and `[z, L]` gives `a ∈ (-L, z)` and `b ∈ (z, L)` with `dq a = dq b = 0`!
  obtain ⟨a, ha, hdqa⟩ := exists_hasDerivAt_eq_zero hzL hcont_q.continuousOn (by rw [hqL, hqz])
    (fun s _ => hderiv1 s)
  obtain ⟨b, hb, hdqb⟩ := exists_hasDerivAt_eq_zero hzR hcont_q.continuousOn (by rw [hqz, hqR])
    (fun s _ => hderiv1 s)
  -- Step 4: Rolle on `[a, b]` and `[b, L]` gives `c₁ ∈ (a, b)` and `c₂ ∈ (b, L)` with `ddq c₁ = ddq c₂ = 0`!
  have hcont_dq : Continuous dq := continuous_iff_continuousAt.mpr (fun s => (hderiv2 s).continuousAt)
  have hab : a < b := lt_trans ha.2 hb.1
  obtain ⟨c₁, hc₁, hdd1⟩ := exists_hasDerivAt_eq_zero hab hcont_dq.continuousOn (by rw [hdqa, hdqb])
    (fun s _ => hderiv2 s)
  obtain ⟨c₂, hc₂, hdd2⟩ := exists_hasDerivAt_eq_zero hb.2 hcont_dq.continuousOn (by rw [hdqb, hdqR])
    (fun s _ => hderiv2 s)
  -- Step 5: `ddq c₁ = ddq c₂ = 0` with `c₁ < c₂` forces `4 k4 (c₂ - c₁) = 0`, contradicting `k4 > 0`!
  dsimp only [ddq] at hdd1 hdd2
  have hlin1 : 4 * k3 - 4 * k4 + 4 * k4 * c₁ = 0 :=
    (mul_eq_zero.mp hdd1).resolve_right (ne_of_gt (Real.exp_pos _))
  have hlin2 : 4 * k3 - 4 * k4 + 4 * k4 * c₂ = 0 :=
    (mul_eq_zero.mp hdd2).resolve_right (ne_of_gt (Real.exp_pos _))
  have hc12 : c₁ < c₂ := lt_trans hc₁.2 hc₂.1
  nlinarith

/-- **Theorem 2d (Strict Interior Positivity of EVERY Projected Swing):**
For ALL `x ≥ 0`, `y ≥ 0`, `L > 0`, and ALL `t ∈ (-L, L)`, the uniquely `L²`-optimal single-swing
trajectory stays strictly positive (`0 < phi_proj x y L t`), proving physical attainability of
`C_swing x y L` without premature zero crossings! -/
theorem projected_swing_strictly_positive {x y L t : ℝ}
    (hx : 0 ≤ x) (hy : 0 ≤ y) (hL : 0 < L) (htL : -L < t) (htR : t < L) :
    0 < phi_proj x y L t := by
  unfold phi_proj psi_right
  have h0 : 0 < phi0_proj L t := phi0_proj_pos hL htL htR
  have hl : 0 < psi_left L t := psi_left_pos hL htL htR
  have hr : 0 < psi_left L (-t) := psi_left_pos hL (by linarith) (by linarith)
  nlinarith

end
end RockingOverturning
