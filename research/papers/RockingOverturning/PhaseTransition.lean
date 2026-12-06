import RockingOverturning.Core
import Mathlib.Analysis.Complex.ExponentialBounds

/-!
# Theorem 3: Exact Global Restitution Phase Transition at `r_c = 1/2`

This module proves the exact global phase transition of the minimum Arias-intensity overturning
problem for Housner's slender rigid rocking block:

- **Below and at criticality (`0 < r ≤ 1/2`):** Every finite-impact overturning chain starting
  from rest requires dimensionless energy at least `2` (`phase_transition_below_half`), matching
  the exact 0-impact exponential pulse floor `F(0) = 2`. Multi-impact rocking yields **zero**
  energy savings anywhere in `(0, 1/2]`.
- **Above criticality (`1/2 < r < 1`):** Multi-impact rocking **strictly** beats the 0-impact
  floor (`phase_transition_above_half_strict`): the explicit 1-impact competitor from rest with
  `y = L = (2r - 1) / 7` satisfies `chainEnergy r 0 [step] < 2`.

The proof of the lower bound at `r = 1/2` combines:
1. The exact completed-square identity in `x` with `T = 2L`, `d(T) = 1 - (1 - e^{-T}) / T`,
   `n(T) = (2T² - 2T + 1 - e^{-2T}) / (4T²)`,
2. Exact 2×2 discriminant positivity `4T²(2d - d²/2 - 3n) = 2T - 5 + (4T + 4)e^{-T} + e^{-2T} > 0`
   via `deriv = 4 e^{-T} (sinh T - T) > 0`,
3. A 2-line supercritical bound for `y ≥ 2` using `B_coeff L ≥ 1`.
-/

namespace RockingOverturning

noncomputable section

open Real

/-! ### 1. Auxiliary Functions `d_aux(T)` and `n_aux(T)` and Elementary Positivity -/

/-- Auxiliary displacement ratio `d(T) = 1 - (1 - e^{-T}) / T` for `T = 2L > 0`. -/
def d_aux (T : ℝ) : ℝ := 1 - (1 - Real.exp (-T)) / T

/-- Auxiliary denominator `n(T) = (2T² - 2T + 1 - e^{-2T}) / (4T²)` for `T = 2L > 0`. -/
def n_aux (T : ℝ) : ℝ := (2 * T ^ 2 - 2 * T + 1 - Real.exp (-2 * T)) / (4 * T ^ 2)

lemma two_T_sub_one_add_exp_pos {T : ℝ} (hT : 0 < T) :
    0 < 2 * T - 1 + Real.exp (-2 * T) := by
  have h := Real.add_one_lt_exp (show (-2 * T : ℝ) ≠ 0 by linarith)
  linarith

lemma n_aux_num_pos {T : ℝ} (hT : 0 < T) :
    0 < 2 * T ^ 2 - 2 * T + 1 - Real.exp (-2 * T) := by
  have hcont : ContinuousOn (fun s => 2 * s ^ 2 - 2 * s + 1 - Real.exp (-2 * s)) (Set.Icc 0 T) := by
    have h1 : Continuous (fun s : ℝ => 2 * s ^ 2 - 2 * s + 1) :=
      ((continuous_const.mul (continuous_id.pow 2)).sub (continuous_const.mul continuous_id)).add continuous_const
    have h2 : Continuous (fun s : ℝ => Real.exp (-2 * s)) :=
      Real.continuous_exp.comp (continuous_const.mul continuous_id)
    exact (h1.sub h2).continuousOn
  have hdiff : ∀ t ∈ Set.Ioo (0 : ℝ) T,
      HasDerivAt (fun s => 2 * s ^ 2 - 2 * s + 1 - Real.exp (-2 * s))
        (2 * (2 * t - 1 + Real.exp (-2 * t))) t := by
    intro t _
    have ha : HasDerivAt (fun s : ℝ => 2 * s ^ 2) (4 * t) t := by
      have := ((hasDerivAt_id' t).pow 2).const_mul (2 : ℝ)
      convert this using 1; ring
    have hb : HasDerivAt (fun s : ℝ => 2 * s) 2 t := by
      simpa using (hasDerivAt_id' t).const_mul (2 : ℝ)
    have hc : HasDerivAt (fun s : ℝ => Real.exp (-2 * s)) (-2 * Real.exp (-2 * t)) t := by
      have harg : HasDerivAt (fun s : ℝ => -2 * s) (-2) t := by
        simpa using (hasDerivAt_id' t).const_mul (-2 : ℝ)
      have := harg.exp
      convert this using 1; ring
    have hd := ((ha.sub hb).add (hasDerivAt_const t (1 : ℝ))).sub hc
    convert hd using 1; ring
  obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope
    (fun s => 2 * s ^ 2 - 2 * s + 1 - Real.exp (-2 * s))
    (fun s => 2 * (2 * s - 1 + Real.exp (-2 * s))) hT hcont hdiff
  have h0 : 2 * (0 : ℝ) ^ 2 - 2 * 0 + 1 - Real.exp (-2 * 0) = 0 := by simp
  have hcp : 0 < 2 * (2 * c - 1 + Real.exp (-2 * c)) := by
    linarith [two_T_sub_one_add_exp_pos hc.1]
  rw [h0, sub_zero, sub_zero, eq_div_iff (ne_of_gt hT)] at hmv
  nlinarith

lemma n_aux_pos {T : ℝ} (hT : 0 < T) : 0 < n_aux T := by
  unfold n_aux
  exact div_pos (n_aux_num_pos hT) (by positivity)

lemma n_aux_lt_half {T : ℝ} (hT : 0 < T) : n_aux T < 1 / 2 := by
  unfold n_aux
  rw [div_lt_iff₀ (by positivity)]
  have h := two_T_sub_one_add_exp_pos hT
  linarith

/-- Key discriminant positivity at `r = 1/2`:
`2T - 5 + (4T + 4) e^{-T} + e^{-2T} > 0` for all `T > 0`, proved via MVT since its
derivative is `4 e^{-T} (sinh T - T) > 0`! -/
lemma H_half_num_pos {T : ℝ} (hT : 0 < T) :
    0 < 2 * T - 5 + (4 * T + 4) * Real.exp (-T) + Real.exp (-2 * T) := by
  let g : ℝ → ℝ := fun s => 2 * s - 5 + (4 * s + 4) * Real.exp (-s) + Real.exp (-2 * s)
  let g' : ℝ → ℝ := fun s => 4 * Real.exp (-s) * (Real.sinh s - s)
  have hcont : ContinuousOn g (Set.Icc 0 T) := by
    have h1 : Continuous (fun s : ℝ => 2 * s - 5) :=
      (continuous_const.mul continuous_id).sub continuous_const
    have h2 : Continuous (fun s : ℝ => (4 * s + 4) * Real.exp (-s)) :=
      ((continuous_const.mul continuous_id).add continuous_const).mul
        (Real.continuous_exp.comp continuous_neg)
    have h3 : Continuous (fun s : ℝ => Real.exp (-2 * s)) :=
      Real.continuous_exp.comp (continuous_const.mul continuous_id)
    exact ((h1.add h2).add h3).continuousOn
  have hdiff : ∀ t ∈ Set.Ioo (0 : ℝ) T, HasDerivAt g (g' t) t := by
    intro t _
    have h1 : HasDerivAt (fun s : ℝ => 2 * s - 5) 2 t := by
      have := ((hasDerivAt_id' t).const_mul (2 : ℝ)).sub (hasDerivAt_const t (5 : ℝ))
      convert this using 1; ring
    have h2a : HasDerivAt (fun s : ℝ => 4 * s + 4) 4 t := by
      have := ((hasDerivAt_id' t).const_mul (4 : ℝ)).add (hasDerivAt_const t (4 : ℝ))
      convert this using 1; ring
    have h2b : HasDerivAt (fun s : ℝ => Real.exp (-s)) (-Real.exp (-t)) t := by
      have := (hasDerivAt_neg t).exp; convert this using 1; ring
    have h2 := h2a.mul h2b
    have h3 : HasDerivAt (fun s : ℝ => Real.exp (-2 * s)) (-2 * Real.exp (-2 * t)) t := by
      have harg : HasDerivAt (fun s : ℝ => -2 * s) (-2) t := by
        simpa using (hasDerivAt_id' t).const_mul (-2 : ℝ)
      have := harg.exp; convert this using 1; ring
    have htot := (h1.add h2).add h3
    convert htot using 1
    dsimp only [g']
    rw [Real.sinh_eq]
    have hmul : Real.exp (-t) * Real.exp t = 1 := by rw [← Real.exp_add]; simp
    have hsq : Real.exp (-t) * Real.exp (-t) = Real.exp (-2 * t) := by
      rw [← Real.exp_add]; congr 1; ring
    nlinarith [hmul, hsq]
  obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope g g' hT hcont hdiff
  have h0 : g 0 = 0 := by dsimp only [g]; simp; ring
  have hcp : 0 < g' c := by
    dsimp only [g']
    have he := Real.exp_pos (-c)
    have hs := sinh_gt_self hc.1
    nlinarith
  rw [h0, sub_zero, sub_zero, eq_div_iff (ne_of_gt hT)] at hmv
  nlinarith

lemma H_half_pos {T : ℝ} (hT : 0 < T) :
    0 < 2 * d_aux T - d_aux T ^ 2 / 2 - 3 * n_aux T := by
  have hnum := H_half_num_pos hT
  have hTne : T ≠ 0 := ne_of_gt hT
  have hid : 4 * T ^ 2 * (2 * d_aux T - d_aux T ^ 2 / 2 - 3 * n_aux T) =
      2 * T - 5 + (4 * T + 4) * Real.exp (-T) + Real.exp (-2 * T) := by
    unfold d_aux n_aux
    have hsq : Real.exp (-2 * T) = Real.exp (-T) ^ 2 := by
      rw [sq, ← Real.exp_add]; congr 1; ring
    rw [hsq]
    field_simp [hTne]
    ring
  have h4T2 : 0 < 4 * T ^ 2 := by positivity
  nlinarith

/-! ### 2. Exact Completed-Square Identities Relating `A, B` to `d_aux, n_aux` -/

/-- Exact identity: `(sc + L)(sc - L)(A + B - 2) = (2L)² n_aux(2L) > 0`. -/
lemma AB_sub_two_identity {L : ℝ} (hL : 0 < L) :
    (Real.sinh L * Real.cosh L + L) * (Real.sinh L * Real.cosh L - L) *
      (A_coeff L + B_coeff L - 2) =
    (2 * L) ^ 2 * n_aux (2 * L) := by
  unfold A_coeff B_coeff n_aux
  have hA : Real.sinh L * Real.cosh L + L ≠ 0 := ne_of_gt (sc_add_L_pos hL)
  have hB : Real.sinh L * Real.cosh L - L ≠ 0 := ne_of_gt (sc_sub_L_pos hL)
  have h2L : (2 * L : ℝ) ≠ 0 := by linarith
  have hcs : Real.cosh L ^ 2 - Real.sinh L ^ 2 = 1 := Real.cosh_sq_sub_sinh_sq L
  have hdiff : Real.cosh L - Real.sinh L = Real.exp (-L) := by
    rw [Real.cosh_eq, Real.sinh_eq]; ring
  have hsum : Real.cosh L + Real.sinh L = Real.exp L := by
    rw [Real.cosh_eq, Real.sinh_eq]; ring
  have hsc_e : 4 * (Real.sinh L * Real.cosh L) * (Real.cosh L - Real.sinh L) ^ 2 =
      1 - Real.exp (-2 * (2 * L)) := by
    rw [hdiff]
    have h4sc : 4 * (Real.sinh L * Real.cosh L) = Real.exp (2 * L) - Real.exp (-2 * L) := by
      rw [Real.sinh_eq, Real.cosh_eq]
      have h1 : Real.exp L * Real.exp L = Real.exp (2 * L) := by rw [← Real.exp_add]; congr 1; ring
      have h2 : Real.exp (-L) * Real.exp (-L) = Real.exp (-2 * L) := by rw [← Real.exp_add]; congr 1; ring
      nlinarith [h1, h2]
    rw [h4sc]
    have hsq : Real.exp (-L) ^ 2 = Real.exp (-2 * L) := by rw [sq, ← Real.exp_add]; congr 1; ring
    have hprod1 : Real.exp (2 * L) * Real.exp (-2 * L) = 1 := by rw [← Real.exp_add]; simp
    have hprod2 : Real.exp (-2 * L) * Real.exp (-2 * L) = Real.exp (-2 * (2 * L)) := by
      rw [← Real.exp_add]; congr 1; ring
    rw [hsq]; nlinarith [hprod1, hprod2]
  have hsc_e' : 1 - Real.exp (-2 * (2 * L)) =
      4 * (Real.sinh L * Real.cosh L) * (Real.cosh L - Real.sinh L) ^ 2 := hsc_e.symm
  rw [show 2 * (2 * L) ^ 2 - 2 * (2 * L) + 1 - Real.exp (-2 * (2 * L)) =
        2 * (2 * L) ^ 2 - 2 * (2 * L) + (1 - Real.exp (-2 * (2 * L))) by ring, hsc_e']
  field_simp [hA, hB, h2L]
  have hpol :
      4 * (Real.cosh L ^ 2 * (Real.sinh L * Real.cosh L - L) +
        Real.sinh L ^ 2 * (Real.sinh L * Real.cosh L + L) -
        2 * (Real.sinh L * Real.cosh L + L) * (Real.sinh L * Real.cosh L - L)) -
      (2 * (2 * L) ^ 2 - 2 * (2 * L) + 4 * (Real.sinh L * Real.cosh L) * (Real.cosh L - Real.sinh L) ^ 2) =
      -4 * L * (Real.cosh L ^ 2 - Real.sinh L ^ 2 - 1) := by ring
  rw [hcs] at hpol
  linarith [hpol]

lemma AB_sub_two_pos {L : ℝ} (hL : 0 < L) : 0 < A_coeff L + B_coeff L - 2 := by
  have h1 := AB_sub_two_identity hL
  have h2 : 0 < (2 * L) ^ 2 * n_aux (2 * L) := mul_pos (by positivity) (n_aux_pos (by linarith))
  have h3 : 0 < (Real.sinh L * Real.cosh L + L) * (Real.sinh L * Real.cosh L - L) :=
    mul_pos (sc_add_L_pos hL) (sc_sub_L_pos hL)
  nlinarith

/-- **Exact Completed-Square Swing Identity:**
For all `x, y ∈ ℝ` and `L > 0`:
`C_swing x y L + 2(1 + y)² - 2(1 - x)² ≥ (y + d(2L))² / n(2L)`. -/
theorem completed_square_swing_lower {x y L : ℝ} (hL : 0 < L) :
    (y + d_aux (2 * L)) ^ 2 / n_aux (2 * L) ≤
      C_swing x y L + 2 * (1 + y) ^ 2 - 2 * (1 - x) ^ 2 := by
  set A := A_coeff L
  set B := B_coeff L
  set m := Real.tanh L
  set T := 2 * L
  set d := d_aux T
  set n := n_aux T
  have hT : 0 < T := by positivity
  have hApos := sc_add_L_pos hL
  have hBpos := sc_sub_L_pos hL
  have hAB2 : 0 < A + B - 2 := AB_sub_two_pos hL
  have hn : 0 < n := n_aux_pos hT
  have hABid : (Real.sinh L * Real.cosh L + L) * (Real.sinh L * Real.cosh L - L) * (A + B - 2) =
      T ^ 2 * n := AB_sub_two_identity hL
  -- Key elementary hyperbolic identities for the three y-coefficients:
  have hAB_1 : (Real.sinh L * Real.cosh L + L) * (Real.sinh L * Real.cosh L - L) * (A * B - 1) = L ^ 2 := by
    dsimp only [A, B]; unfold A_coeff B_coeff
    field_simp [ne_of_gt hApos, ne_of_gt hBpos]; ring
  have hc_sub_s : Real.cosh L - Real.sinh L = Real.exp (-L) := by
    rw [Real.cosh_eq, Real.sinh_eq]; ring
  have h2se : 2 * Real.sinh L * Real.exp (-L) = 1 - Real.exp (-T) := by
    rw [Real.sinh_eq]
    have h1 : Real.exp L * Real.exp (-L) = 1 := by rw [← Real.exp_add]; simp
    have h2 : Real.exp (-L) * Real.exp (-L) = Real.exp (-T) := by
      dsimp only [T]; rw [← Real.exp_add]; congr 1; ring
    nlinarith [h1, h2]
  have hL_se : 2 * (L - Real.sinh L * (Real.cosh L - Real.sinh L)) = T * d := by
    dsimp only [d, T]; unfold d_aux
    rw [hc_sub_s]
    have hTne : (2 * L : ℝ) ≠ 0 := by linarith
    field_simp [hTne]
    linarith [h2se]
  have hB_sub_1 : (Real.sinh L * Real.cosh L - L) * (B - 1) = T * d / 2 := by
    dsimp only [B]; unfold B_coeff
    field_simp [ne_of_gt hBpos]
    have hrew : Real.sinh L ^ 2 - (Real.sinh L * Real.cosh L - L) =
        L - Real.sinh L * (Real.cosh L - Real.sinh L) := by ring
    linarith [hrew, hL_se]
  have h1_sub_Am : (Real.sinh L * Real.cosh L + L) * (1 - A * m) = L := by
    dsimp only [A, m]; unfold A_coeff
    rw [Real.tanh_eq_sinh_div_cosh]
    field_simp [ne_of_gt hApos, ne_of_gt (Real.cosh_pos L)]; ring
  -- Now prove the three coefficient identities divided by `(A + B - 2)`:
  have hc2 : 4 * (A * B - 1) = (A + B - 2) / n := by
    have hprod_ne : (Real.sinh L * Real.cosh L + L) * (Real.sinh L * Real.cosh L - L) ≠ 0 :=
      ne_of_gt (mul_pos hApos hBpos)
    have hT2 : 4 * L ^ 2 = T ^ 2 := by dsimp only [T]; ring
    rw [eq_div_iff (ne_of_gt hn)]
    apply mul_left_cancel₀ hprod_ne
    calc
      (Real.sinh L * Real.cosh L + L) * (Real.sinh L * Real.cosh L - L) * (4 * (A * B - 1) * n)
          = 4 * ((Real.sinh L * Real.cosh L + L) * (Real.sinh L * Real.cosh L - L) * (A * B - 1)) * n := by ring
      _ = 4 * L ^ 2 * n := by rw [hAB_1]
      _ = T ^ 2 * n := by rw [hT2]
      _ = (Real.sinh L * Real.cosh L + L) * (Real.sinh L * Real.cosh L - L) * (A + B - 2) := hABid.symm
  have hc1 : 8 * (B - 1) * (1 - A * m) = 2 * d * (A + B - 2) / n := by
    have hprod_ne : (Real.sinh L * Real.cosh L + L) * (Real.sinh L * Real.cosh L - L) ≠ 0 :=
      ne_of_gt (mul_pos hApos hBpos)
    rw [eq_div_iff (ne_of_gt hn)]
    apply mul_left_cancel₀ hprod_ne
    calc
      (Real.sinh L * Real.cosh L + L) * (Real.sinh L * Real.cosh L - L) * (8 * (B - 1) * (1 - A * m) * n)
          = 8 * ((Real.sinh L * Real.cosh L - L) * (B - 1)) * ((Real.sinh L * Real.cosh L + L) * (1 - A * m)) * n := by ring
      _ = 8 * (T * d / 2) * L * n := by rw [hB_sub_1, h1_sub_Am]
      _ = 2 * d * (T ^ 2 * n) := by dsimp only [T]; ring
      _ = 2 * d * ((Real.sinh L * Real.cosh L + L) * (Real.sinh L * Real.cosh L - L) * (A + B - 2)) := by rw [← hABid]
      _ = (Real.sinh L * Real.cosh L + L) * (Real.sinh L * Real.cosh L - L) * (2 * d * (A + B - 2)) := by ring
  have hc0 : 4 * (A * B * m ^ 2 - 2 * A * m ^ 2 + 2 * A * m - 1) = d ^ 2 * (A + B - 2) / n := by
    have hprod_ne : (Real.sinh L * Real.cosh L + L) * (Real.sinh L * Real.cosh L - L) ≠ 0 :=
      ne_of_gt (mul_pos hApos hBpos)
    have h0num : (Real.sinh L * Real.cosh L + L) * (Real.sinh L * Real.cosh L - L) *
        (4 * (A * B * m ^ 2 - 2 * A * m ^ 2 + 2 * A * m - 1)) = (T * d) ^ 2 := by
      have hclear : (Real.sinh L * Real.cosh L + L) * (Real.sinh L * Real.cosh L - L) *
          (4 * (A * B * m ^ 2 - 2 * A * m ^ 2 + 2 * A * m - 1)) =
          (2 * (L - Real.sinh L * (Real.cosh L - Real.sinh L))) ^ 2 := by
        dsimp only [A, B, m]; unfold A_coeff B_coeff
        rw [Real.tanh_eq_sinh_div_cosh]
        field_simp [ne_of_gt hApos, ne_of_gt hBpos, ne_of_gt (Real.cosh_pos L)]
        ring
      rw [hclear, hL_se]
    rw [eq_div_iff (ne_of_gt hn)]
    apply mul_left_cancel₀ hprod_ne
    calc
      (Real.sinh L * Real.cosh L + L) * (Real.sinh L * Real.cosh L - L) *
          (4 * (A * B * m ^ 2 - 2 * A * m ^ 2 + 2 * A * m - 1) * n)
          = ((Real.sinh L * Real.cosh L + L) * (Real.sinh L * Real.cosh L - L) *
              (4 * (A * B * m ^ 2 - 2 * A * m ^ 2 + 2 * A * m - 1))) * n := by ring
      _ = (T * d) ^ 2 * n := by rw [h0num]
      _ = d ^ 2 * (T ^ 2 * n) := by ring
      _ = d ^ 2 * ((Real.sinh L * Real.cosh L + L) * (Real.sinh L * Real.cosh L - L) * (A + B - 2)) := by rw [← hABid]
      _ = (Real.sinh L * Real.cosh L + L) * (Real.sinh L * Real.cosh L - L) * (d ^ 2 * (A + B - 2)) := by ring
  -- Combine into the completed-square identity in `x`:
  rw [C_swing_eq_AB hL]
  have hcsq :
      (A + B - 2) * (A * (x + y - 2 * m) ^ 2 + B * (x - y) ^ 2 + 2 * (1 + y) ^ 2 - 2 * (1 - x) ^ 2) =
      ((A + B - 2) * x - ((B - A) * y + 2 * A * m - 2)) ^ 2 +
        (4 * (A * B - 1) * y ^ 2 + 8 * (B - 1) * (1 - A * m) * y +
          4 * (A * B * m ^ 2 - 2 * A * m ^ 2 + 2 * A * m - 1)) := by ring
  rw [hc2, hc1, hc0] at hcsq
  have hsq_nn : 0 ≤ ((A + B - 2) * x - ((B - A) * y + 2 * A * m - 2)) ^ 2 := sq_nonneg _
  have hrhs_eq :
      (A + B - 2) / n * y ^ 2 + 2 * d * (A + B - 2) / n * y + d ^ 2 * (A + B - 2) / n =
      (A + B - 2) * ((y + d) ^ 2 / n) := by ring
  nlinarith [hcsq, hsq_nn, hrhs_eq]

/-! ### 3. Main Lower Bound at `r = 1/2` and Global Phase Transition `0 < r ≤ 1/2` -/

/-- **Quadratic Form Positivity at `r = 1/2`:**
For ALL `x, y ∈ ℝ` and `L > 0`:
`C_swing x y L + 2 (1 - y/2)² - 2 (1 - x)² ≥ 0`. -/
theorem Q_half_nonneg {x y L : ℝ} (hL : 0 < L) :
    0 ≤ C_swing x y L + 2 * (1 - y / 2) ^ 2 - 2 * (1 - x) ^ 2 := by
  have hcs := completed_square_swing_lower (x := x) (y := y) hL
  set T := 2 * L
  set d := d_aux T
  set n := n_aux T
  have hT : 0 < T := by positivity
  have hn : 0 < n := n_aux_pos hT
  have hn_lt : n < 1 / 2 := n_aux_lt_half hT
  have hH : 0 < 2 * d - d ^ 2 / 2 - 3 * n := H_half_pos hT
  have hlead : 0 < 2 - 3 * n := by linarith
  -- Show `(y + d)² / n + 2(1 - y/2)² - 2(1 + y)² ≥ 0` by multiplying by `2n(2 - 3n) > 0`:
  have hquad : 0 ≤ (y + d) ^ 2 / n + 2 * (1 - y / 2) ^ 2 - 2 * (1 + y) ^ 2 := by
    have hmul : 2 * n * (2 - 3 * n) * ((y + d) ^ 2 / n + 2 * (1 - y / 2) ^ 2 - 2 * (1 + y) ^ 2) =
        ((2 - 3 * n) * y + 2 * (d - 3 * n)) ^ 2 + 12 * n * (2 * d - d ^ 2 / 2 - 3 * n) := by
      field_simp [ne_of_gt hn]; ring
    have hpos : 0 < 2 * n * (2 - 3 * n) := by positivity
    have hrhs : 0 ≤ ((2 - 3 * n) * y + 2 * (d - 3 * n)) ^ 2 + 12 * n * (2 * d - d ^ 2 / 2 - 3 * n) := by
      nlinarith [sq_nonneg ((2 - 3 * n) * y + 2 * (d - 3 * n))]
    nlinarith
  linarith

/-- **One-Step Bellman Contraction for all `0 < r ≤ 1/2`:**
For every `0 < r ≤ 1/2`, `0 ≤ x ≤ 1`, `y ≥ 0`, `L > 0`:
`F(x) ≤ C_swing x y L + F(r * y)`.
- Subcritical (`y ≤ 2`): follows immediately from `Q_half_nonneg` and `r * y ≤ y / 2`.
- Supercritical (`y ≥ 2`): 2-line proof via `B_coeff L ≥ 1` (`C ≥ (2 - x)² > 2(1 - x)²`). -/
theorem bellman_step_below_half {r x y L : ℝ} (hr0 : 0 < r) (hr : r ≤ 1 / 2)
    (hx0 : 0 ≤ x) (hx1 : x ≤ 1) (hy : 0 ≤ y) (hL : 0 < L) :
    F x ≤ C_swing x y L + F (r * y) := by
  rw [F_of_le_one hx1]
  by_cases hy2 : y ≤ 2
  · have hry : r * y ≤ 1 := by nlinarith
    have hle : r * y ≤ y / 2 := by nlinarith
    rw [F_of_le_one hry]
    have hQ := Q_half_nonneg (x := x) (y := y) hL
    have hmono : 2 * (1 - y / 2) ^ 2 ≤ 2 * (1 - r * y) ^ 2 := by nlinarith
    linarith
  · push Not at hy2
    -- 2-line supercritical proof using `B_coeff L ≥ 1`:
    have hB : 1 ≤ B_coeff L := B_coeff_ge_one hL
    have hA : 0 ≤ A_coeff L := le_of_lt (A_coeff_pos hL)
    have hCge : (y - x) ^ 2 ≤ C_swing x y L := by
      rw [C_swing_eq_AB hL]
      have h1 : 0 ≤ A_coeff L * (x + y - 2 * Real.tanh L) ^ 2 := by positivity
      have h2 : (x - y) ^ 2 ≤ B_coeff L * (x - y) ^ 2 := by nlinarith [sq_nonneg (x - y)]
      have h3 : (y - x) ^ 2 = (x - y) ^ 2 := by ring
      linarith
    have hFnn : 0 ≤ F (r * y) := F_nonneg (r * y)
    -- `(y - x)² > (2 - x)² = 2(1 - x)² + (2 - x²) > 2(1 - x)²` since `x ≤ 1 < 2 < y`!
    nlinarith

/-- **Theorem 3a (Global Exactness of the 0-Impact Floor for `0 < r ≤ 1/2`):**
For every restitution `0 < r ≤ 1/2` and EVERY finite-impact chain starting at speed `x ∈ [0, 1]`,
`chainEnergy r x steps ≥ F(x)`. In particular, starting from rest (`x = 0`), every finite-impact
overturning chain requires dimensionless Arias energy at least `2`! -/
theorem phase_transition_below_half_general {r : ℝ} (hr0 : 0 < r) (hr : r ≤ 1 / 2) :
    ∀ (steps : List SwingStep) (x : ℝ), 0 ≤ x → x ≤ 1 →
      F x ≤ chainEnergy r x steps := by
  intro steps
  induction steps with
  | nil =>
    intro x _ _
    unfold chainEnergy
    exact le_refl _
  | cons s rest ih =>
    intro x hx0 hx1
    unfold chainEnergy
    have hstep := bellman_step_below_half hr0 hr hx0 hx1 s.hy s.hL
    by_cases hry : r * s.y ≤ 1
    · have hnext := ih (r * s.y) (mul_nonneg (le_of_lt hr0) s.hy) hry
      linarith
    · push Not at hry
      have hF0 : F (r * s.y) = 0 := F_of_ge_one (le_of_lt hry)
      have hnn := chainEnergy_nonneg (r := r) (r * s.y) rest
      linarith

/-- **Theorem 3a (Rest Corollary):** For all `0 < r ≤ 1/2` and all finite-impact chains from rest,
`2 ≤ chainEnergy r 0 steps`. -/
theorem phase_transition_below_half {r : ℝ} (hr0 : 0 < r) (hr : r ≤ 1 / 2)
    (steps : List SwingStep) :
    2 ≤ chainEnergy r 0 steps := by
  have h := phase_transition_below_half_general hr0 hr steps 0 (le_refl 0) (by norm_num)
  rwa [F_zero] at h

/-! ### 4. Strict Converse for All `1/2 < r < 1`: Explicit 1-Impact Competitor Beating `2` -/

/-- Elementary lower bound `u + u³ / 6 < sinh u` for all `u > 0`, proved via two MVT steps. -/
lemma sinh_gt_cubic {u : ℝ} (hu : 0 < u) : u + u ^ 3 / 6 < Real.sinh u := by
  -- Step 1: `cosh t > 1 + t² / 2` for `t > 0`
  have hcosh : ∀ t : ℝ, 0 < t → 1 + t ^ 2 / 2 < Real.cosh t := by
    intro t ht
    have hcont : ContinuousOn (fun s => Real.cosh s - (1 + s ^ 2 / 2)) (Set.Icc 0 t) :=
      (Real.continuous_cosh.sub (continuous_const.add ((continuous_id.pow 2).div_const 2))).continuousOn
    have hdiff : ∀ s ∈ Set.Ioo (0 : ℝ) t,
        HasDerivAt (fun x => Real.cosh x - (1 + x ^ 2 / 2)) (Real.sinh s - s) s := by
      intro s _
      have h1 : HasDerivAt (fun x : ℝ => 1 + x ^ 2 / 2) s s := by
        have := (hasDerivAt_const s (1 : ℝ)).add (((hasDerivAt_id' s).pow 2).div_const 2)
        convert this using 1; ring
      exact (Real.hasDerivAt_cosh s).sub h1
    obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope
      (fun x => Real.cosh x - (1 + x ^ 2 / 2)) (fun x => Real.sinh x - x) ht hcont hdiff
    have h0 : Real.cosh 0 - (1 + (0 : ℝ) ^ 2 / 2) = 0 := by simp
    have hcp : 0 < Real.sinh c - c := by linarith [sinh_gt_self hc.1]
    rw [h0, sub_zero, sub_zero, eq_div_iff (ne_of_gt ht)] at hmv
    nlinarith
  -- Step 2: `sinh u > u + u³ / 6`
  have hcont : ContinuousOn (fun s => Real.sinh s - (s + s ^ 3 / 6)) (Set.Icc 0 u) :=
    (Real.continuous_sinh.sub (continuous_id.add ((continuous_id.pow 3).div_const 6))).continuousOn
  have hdiff : ∀ s ∈ Set.Ioo (0 : ℝ) u,
      HasDerivAt (fun x => Real.sinh x - (x + x ^ 3 / 6)) (Real.cosh s - (1 + s ^ 2 / 2)) s := by
    intro s _
    have h1 : HasDerivAt (fun x : ℝ => x + x ^ 3 / 6) (1 + s ^ 2 / 2) s := by
      have := (hasDerivAt_id' s).add (((hasDerivAt_id' s).pow 3).div_const 6)
      convert this using 1; ring
    exact (Real.hasDerivAt_sinh s).sub h1
  obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope
    (fun x => Real.sinh x - (x + x ^ 3 / 6)) (fun x => Real.cosh x - (1 + x ^ 2 / 2)) hu hcont hdiff
  have h0 : Real.sinh 0 - (0 + (0 : ℝ) ^ 3 / 6) = 0 := by simp
  have hcp : 0 < Real.cosh c - (1 + c ^ 2 / 2) := by linarith [hcosh c hc.1]
  rw [h0, sub_zero, sub_zero, eq_div_iff (ne_of_gt hu)] at hmv
  nlinarith

/-- Elementary upper bound `sinh ε ≤ ε + ε²` for `0 < ε ≤ 1`. -/
lemma sinh_le_add_sq {ε : ℝ} (h0 : 0 < ε) (h1 : ε ≤ 1) : Real.sinh ε ≤ ε + ε ^ 2 := by
  have he1 : Real.exp 1 < 3 := lt_trans Real.exp_one_lt_d9 (by norm_num)
  have hsinh_lt_two : ∀ t : ℝ, 0 < t → t ≤ 1 → Real.sinh t < 2 := by
    intro t ht0 ht1
    rw [Real.sinh_eq]
    have hle : Real.exp t ≤ Real.exp 1 := Real.exp_le_exp.mpr ht1
    have hneg : 0 < Real.exp (-t) := Real.exp_pos (-t)
    linarith
  have hcosh_le : ∀ t : ℝ, 0 < t → t ≤ 1 → Real.cosh t ≤ 1 + 2 * t := by
    intro t ht0 ht1
    have hcont : ContinuousOn (fun s => 1 + 2 * s - Real.cosh s) (Set.Icc 0 t) :=
      ((continuous_const.add (continuous_const.mul continuous_id)).sub Real.continuous_cosh).continuousOn
    have hdiff : ∀ s ∈ Set.Ioo (0 : ℝ) t,
        HasDerivAt (fun x => 1 + 2 * x - Real.cosh x) (2 - Real.sinh s) s := by
      intro s _
      have ha : HasDerivAt (fun x : ℝ => 1 + 2 * x) 2 s := by
        have := (hasDerivAt_const s (1 : ℝ)).add ((hasDerivAt_id' s).const_mul (2 : ℝ))
        convert this using 1; ring
      exact ha.sub (Real.hasDerivAt_cosh s)
    obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope
      (fun x => 1 + 2 * x - Real.cosh x) (fun x => 2 - Real.sinh x) ht0 hcont hdiff
    have h0' : 1 + 2 * (0 : ℝ) - Real.cosh 0 = 0 := by simp
    have hcp : 0 < 2 - Real.sinh c := by linarith [hsinh_lt_two c hc.1 (le_trans (le_of_lt hc.2) ht1)]
    rw [h0', sub_zero, sub_zero, eq_div_iff (ne_of_gt ht0)] at hmv
    nlinarith
  have hcont : ContinuousOn (fun s => s + s ^ 2 - Real.sinh s) (Set.Icc 0 ε) :=
    ((continuous_id.add (continuous_id.pow 2)).sub Real.continuous_sinh).continuousOn
  have hdiff : ∀ s ∈ Set.Ioo (0 : ℝ) ε,
      HasDerivAt (fun x => x + x ^ 2 - Real.sinh x) (1 + 2 * s - Real.cosh s) s := by
    intro s _
    have ha : HasDerivAt (fun x : ℝ => x + x ^ 2) (1 + 2 * s) s := by
      have := (hasDerivAt_id' s).add ((hasDerivAt_id' s).pow 2)
      convert this using 1; ring
    exact ha.sub (Real.hasDerivAt_sinh s)
  obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope
    (fun x => x + x ^ 2 - Real.sinh x) (fun x => 1 + 2 * x - Real.cosh x) h0 hcont hdiff
  have h0' : (0 : ℝ) + 0 ^ 2 - Real.sinh 0 = 0 := by simp
  have hcp : 0 ≤ 1 + 2 * c - Real.cosh c := by
    linarith [hcosh_le c hc.1 (le_trans (le_of_lt hc.2) h1)]
  rw [h0', sub_zero, sub_zero, eq_div_iff (ne_of_gt h0)] at hmv
  nlinarith

/-- Elementary inequality `2 sinh ε ≤ ε (cosh ε + 1)` for all `ε > 0`. -/
lemma two_sinh_le_eps_cosh_add_one {ε : ℝ} (h0 : 0 < ε) :
    2 * Real.sinh ε ≤ ε * (Real.cosh ε + 1) := by
  have hinner : ∀ t : ℝ, 0 < t → Real.cosh t - 1 ≤ t * Real.sinh t := by
    intro t ht
    have hcont : ContinuousOn (fun s => s * Real.sinh s - Real.cosh s + 1) (Set.Icc 0 t) :=
      (((continuous_id.mul Real.continuous_sinh).sub Real.continuous_cosh).add continuous_const).continuousOn
    have hdiff : ∀ s ∈ Set.Ioo (0 : ℝ) t,
        HasDerivAt (fun x => x * Real.sinh x - Real.cosh x + 1) (s * Real.cosh s) s := by
      intro s _
      have ha := ((hasDerivAt_id' s).mul (Real.hasDerivAt_sinh s)).sub (Real.hasDerivAt_cosh s)
      have hb := ha.add (hasDerivAt_const s (1 : ℝ))
      convert hb using 1; ring
    obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope
      (fun x => x * Real.sinh x - Real.cosh x + 1) (fun x => x * Real.cosh x) ht hcont hdiff
    have h0' : (0 : ℝ) * Real.sinh 0 - Real.cosh 0 + 1 = 0 := by simp
    have hcp : 0 < c * Real.cosh c := mul_pos hc.1 (Real.cosh_pos c)
    rw [h0', sub_zero, sub_zero, eq_div_iff (ne_of_gt ht)] at hmv
    nlinarith
  have hcont : ContinuousOn (fun s => s * (Real.cosh s + 1) - 2 * Real.sinh s) (Set.Icc 0 ε) :=
    ((continuous_id.mul (Real.continuous_cosh.add continuous_const)).sub
      (continuous_const.mul Real.continuous_sinh)).continuousOn
  have hdiff : ∀ s ∈ Set.Ioo (0 : ℝ) ε,
      HasDerivAt (fun x => x * (Real.cosh x + 1) - 2 * Real.sinh x)
        (s * Real.sinh s - (Real.cosh s - 1)) s := by
    intro s _
    have ha := (hasDerivAt_id' s).mul ((Real.hasDerivAt_cosh s).add (hasDerivAt_const s (1 : ℝ)))
    have hb := (Real.hasDerivAt_sinh s).const_mul (2 : ℝ)
    convert ha.sub hb using 1; dsimp only [Pi.add_apply]; ring
  obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope
    (fun x => x * (Real.cosh x + 1) - 2 * Real.sinh x)
    (fun x => x * Real.sinh x - (Real.cosh x - 1)) h0 hcont hdiff
  have h0' : (0 : ℝ) * (Real.cosh 0 + 1) - 2 * Real.sinh 0 = 0 := by simp
  have hcp : 0 ≤ c * Real.sinh c - (Real.cosh c - 1) := by linarith [hinner c hc.1]
  rw [h0', sub_zero, sub_zero, eq_div_iff (ne_of_gt h0)] at hmv
  nlinarith

/-- **Theorem 3b (Strict Converse Above `r_c = 1/2`):**
For EVERY restitution `1/2 < r < 1`, there exists a 1-impact rocking chain starting from rest
(`y = L = (2r - 1) / 7`) whose total dimensionless Arias energy is **strictly less than `2`**. -/
theorem phase_transition_above_half_strict {r : ℝ} (hr1 : 1 / 2 < r) (hr2 : r < 1) :
    ∃ step : SwingStep, chainEnergy r 0 [step] < 2 := by
  set ε := (2 * r - 1) / 7
  have hε0 : 0 < ε := by dsimp only [ε]; linarith
  have hε1 : ε ≤ 1 := by dsimp only [ε]; linarith
  refine ⟨⟨ε, ε, le_of_lt hε0, hε0⟩, ?_⟩
  simp only [chainEnergy, C_swing]
  have hrε : r * ε ≤ 1 := by nlinarith
  rw [F_of_le_one hrε]
  -- Bound Term 1: `(2 sinh ε - ε cosh ε)² / (sinh ε cosh ε + ε) ≤ ε / 2`
  have hterm1 : (2 * Real.sinh ε - (0 + ε) * Real.cosh ε) ^ 2 /
      (Real.sinh ε * Real.cosh ε + ε) ≤ ε / 2 := by
    have hden : 0 < Real.sinh ε * Real.cosh ε + ε := sc_add_L_pos hε0
    rw [div_le_iff₀ hden]
    -- Show `|2 sinh ε - ε cosh ε| ≤ ε`:
    have hub : 2 * Real.sinh ε - ε * Real.cosh ε ≤ ε := by
      linarith [two_sinh_le_eps_cosh_add_one hε0]
    have hlb : -ε ≤ 2 * Real.sinh ε - ε * Real.cosh ε := by
      -- Since `cosh ε ≤ 1 + 2 ε` (actually `sinh ε > ε` and `cosh ε ≤ 1 + 2 ε` gives `2 sinh ε - ε cosh ε > 2ε - ε(1+2ε) = ε - 2ε² ≥ -ε`!)
      have he1 : Real.exp 1 < 3 := lt_trans Real.exp_one_lt_d9 (by norm_num)
      have hcosh_lt : Real.cosh ε < 2 := by
        rw [Real.cosh_eq]
        have h1 : Real.exp ε ≤ Real.exp 1 := Real.exp_le_exp.mpr hε1
        have h2 : Real.exp (-ε) < 1 := Real.exp_lt_one_iff.mpr (by linarith)
        linarith
      have hsinh_gt : ε < Real.sinh ε := sinh_gt_self hε0
      nlinarith
    have hsq : (2 * Real.sinh ε - (0 + ε) * Real.cosh ε) ^ 2 ≤ ε ^ 2 := by nlinarith
    have hsc_gt : ε < Real.sinh ε * Real.cosh ε := by
      have h1 := sinh_gt_self hε0
      have h2 := cosh_gt_one hε0
      nlinarith
    nlinarith
  -- Bound Term 2: `(0 - ε)² sinh² ε / (sinh ε cosh ε - ε) < (3/2) ε + (9/2) ε²`
  have hterm2 : (0 - ε) ^ 2 * Real.sinh ε ^ 2 / (Real.sinh ε * Real.cosh ε - ε) <
      3 / 2 * ε + 9 / 2 * ε ^ 2 := by
    have hden : 0 < Real.sinh ε * Real.cosh ε - ε := sc_sub_L_pos hε0
    rw [div_lt_iff₀ hden]
    have hsc_cubic : 2 / 3 * ε ^ 3 < Real.sinh ε * Real.cosh ε - ε := by
      rw [sinh_mul_cosh_eq]
      have hc := sinh_gt_cubic (show 0 < 2 * ε by linarith)
      linarith
    have hsinh_ub : Real.sinh ε ≤ ε + ε ^ 2 := sinh_le_add_sq hε0 hε1
    have hsinh_pos : 0 < Real.sinh ε := sinh_pos_of_pos hε0
    have hsq_ub : Real.sinh ε ^ 2 ≤ ε ^ 2 * (1 + 3 * ε) := by
      have h1 : Real.sinh ε ^ 2 ≤ (ε + ε ^ 2) ^ 2 := by nlinarith
      have h2 : (ε + ε ^ 2) ^ 2 - ε ^ 2 * (1 + 3 * ε) = ε ^ 3 * (ε - 1) := by ring
      have h3 : ε ^ 3 * (ε - 1) ≤ 0 := mul_nonpos_of_nonneg_of_nonpos (by positivity) (by linarith)
      linarith
    have hnum_ub : (0 - ε) ^ 2 * Real.sinh ε ^ 2 ≤ ε ^ 4 * (1 + 3 * ε) := by
      have h1 : ε ^ 2 * Real.sinh ε ^ 2 ≤ ε ^ 2 * (ε ^ 2 * (1 + 3 * ε)) :=
        mul_le_mul_of_nonneg_left hsq_ub (sq_nonneg ε)
      linarith [h1, show (0 - ε) ^ 2 * Real.sinh ε ^ 2 = ε ^ 2 * Real.sinh ε ^ 2 by ring,
                show ε ^ 2 * (ε ^ 2 * (1 + 3 * ε)) = ε ^ 4 * (1 + 3 * ε) by ring]
    have hrhs_lb : ε ^ 4 * (1 + 3 * ε) < (3 / 2 * ε + 9 / 2 * ε ^ 2) * (Real.sinh ε * Real.cosh ε - ε) := by
      have hfac : (3 / 2 * ε + 9 / 2 * ε ^ 2) * (2 / 3 * ε ^ 3) = ε ^ 4 * (1 + 3 * ε) := by ring
      have hpos : 0 < 3 / 2 * ε + 9 / 2 * ε ^ 2 := by positivity
      nlinarith
    linarith
  -- Combine: `term1 + term2 + 2(1 - rε)² < 2 - (4r - 2)ε + (13/2)ε² < 2`!
  have hfinal : ε / 2 + (3 / 2 * ε + 9 / 2 * ε ^ 2) + 2 * (1 - r * ε) ^ 2 < 2 := by
    have hr2_le : r ^ 2 < 1 := by nlinarith
    have hdiff : ε / 2 + (3 / 2 * ε + 9 / 2 * ε ^ 2) + 2 * (1 - r * ε) ^ 2 - 2 =
        -(2 * (2 * r - 1)) * ε + (9 / 2 + 2 * r ^ 2) * ε ^ 2 := by ring
    have hcoeff : 9 / 2 + 2 * r ^ 2 < 13 / 2 := by linarith
    have hε_eq : 2 * r - 1 = 7 * ε := by dsimp only [ε]; ring
    nlinarith [sq_pos_of_pos hε0]
  linarith

end
end RockingOverturning
