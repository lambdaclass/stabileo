import Mathlib

/-!
# OP-08: Finite-Duration Housner Rocking Multi-Impact Optimality

Formalizes and proves a finite-duration rocking optimality threshold toward `OP-08` from
`lean/structlean/OPEN_PROBLEMS.md`, extending Paper 6 (`RockingOverturning`) from infinite
horizon to finite duration `T < ∞`:
(1) exposes the explicit strictly shifted restitution lower threshold
    `op08Threshold T = 1/2 + exp(-2T) / (16(1 + T)) ∈ (1/2, 1)` directly in the theorem
    statement: for every `r ∈ (0, op08Threshold T]`, zero-impact overturning
    `2 / (1 - exp(-2T))` is globally optimal across ALL finite-duration `K`-impact chains
    with `2 ∑ L_j < T` and `v 0 = 0` (proved via a finite-horizon dual Cauchy–Schwarz
    Bellman step and backward induction on `K`, without restricting the sign of `v`);
(2) proves that for every `r ∈ (1/2, 1)` and sufficiently large `T' ≥ T₀`, an explicit
    1-impact chain strictly beats the finite-duration 0-impact floor `2 / (1 - exp(-2T'))`
    (so any maximal finite-duration threshold must fall below `r` for large `T'`); and
(3) proves explicit convergence `op08Threshold T' → (1/2)⁺` as `T' → ∞`.

Verified in Lean 4.34.1 + Mathlib against strictly standard axioms
`{propext, Classical.choice, Quot.sound}`.
-/

namespace RockingOverturning

/-- Explicit strictly shifted finite-duration restitution threshold `r_c(T) ∈ (1/2, 1)`. -/
noncomputable def op08Threshold (T : ℝ) : ℝ :=
  1 / 2 + Real.exp (-2 * T) / (16 * (1 + T))

/-- Exact single-swing minimum L² energy kernel on `[-L, L]` (Paper 6, `RockingOverturning.C_swing`). -/
noncomputable def op08SwingEnergy (x y L : ℝ) : ℝ :=
  (2 * Real.sinh L - (x + y) * Real.cosh L) ^ 2 / (Real.sinh L * Real.cosh L + L) +
  (x - y) ^ 2 * Real.sinh L ^ 2 / (Real.sinh L * Real.cosh L - L)

/-- Algebraic core of the finite-horizon Bellman step (dual certificate + Cauchy–Schwarz). -/
private lemma op08_alg {e L p r x y Cv : ℝ} (he0 : 0 < e) (he1 : e < 1) (hp0 : 0 < p)
    (hp1 : p < 1) (hr0 : 0 ≤ r) (hr1 : r < 1)
    (hdet : 0 < (1 - e ^ 2) ^ 2 - (4 * L * e) ^ 2)
    (hC : Cv * ((1 - e ^ 2) ^ 2 - (4 * L * e) ^ 2) =
      2 * ((1 - e ^ 2) * (1 - x - (1 + y) * e) ^ 2 -
        2 * (4 * L * e) * (1 - x - (1 + y) * e) * ((1 - y) - e * (1 + x)) +
        (1 - e ^ 2) * ((1 - y) - e * (1 + x)) ^ 2))
    (hW : 0 ≤ 2 * ((4 * L - (1 - e) * (3 - e)) + r * (4 * L * (2 * e - 1) + (1 - e) * (1 - 3 * e))) +
      p * (1 - e) ^ 3 * (3 + e - r * (1 - e))) :
    2 * (1 - x) ^ 2 / (1 - p * e ^ 2) ≤ Cv + 2 * (1 - r * y) ^ 2 / (1 - p) := by
  set a := 1 - e ^ 2 with ha_def
  set b := 4 * L * e with hb_def
  set M1 := 1 - x - (1 + y) * e with hM1
  set M2 := (1 - y) - e * (1 + x) with hM2
  set W := 2 * ((4 * L - (1 - e) * (3 - e)) + r * (4 * L * (2 * e - 1) + (1 - e) * (1 - 3 * e))) +
      p * (1 - e) ^ 3 * (3 + e - r * (1 - e)) with hW_def
  have ha : 0 < a := by rw [ha_def]; nlinarith
  set l := 1 - r + 2 * e * r with hl
  set w := -(e * (1 + r)) with hw
  set θ := 2 * e * (1 - e) with hθ
  set N := (1 - e) * (1 + e - r * (1 - e)) with hN
  set P1 := l * M1 + w * M2 with hP1
  set P2 := θ * (1 - r * y) with hP2
  have hP : P1 + P2 = N * (1 - x) := by
    simp only [hP1, hP2, hl, hw, hθ, hN, hM1, hM2]; ring
  set h1 := a * l ^ 2 + 2 * b * l * w + a * w ^ 2 with hh1
  set h2 := θ ^ 2 * (1 - p) with hh2
  clear_value h1 h2 P1 P2 N θ w l W M1 M2 a b
  have hwne : w ≠ 0 := by
    rw [hw]; have : 0 < e * (1 + r) := by positivity
    linarith
  have hw2 : 0 < w ^ 2 := by positivity
  have hah1 : a * h1 = (a * l + b * w) ^ 2 + (a ^ 2 - b ^ 2) * w ^ 2 := by
    simp only [hh1]; ring
  have hh1pos : 0 < h1 := by
    have : 0 < a * h1 := by
      rw [hah1]; have := mul_pos hdet hw2; nlinarith [sq_nonneg (a * l + b * w)]
    exact pos_of_mul_pos_right this ha.le
  have hθpos : 0 < θ := by
    rw [hθ]; have : 0 < 1 - e := by linarith
    positivity
  have hh2pos : 0 < h2 := by
    rw [hh2]; have : 0 < 1 - p := by linarith
    positivity
  -- Cauchy–Schwarz
  have hkey : (Cv * h1 - 2 * P1 ^ 2) * (a ^ 2 - b ^ 2) =
      2 * (b * (M1 * l - M2 * w) + a * (M1 * w - M2 * l)) ^ 2 := by
    rw [hP1, hh1]
    linear_combination (a * l ^ 2 + 2 * b * l * w + a * w ^ 2) * hC
  have hCS : 2 * P1 ^ 2 ≤ Cv * h1 := by
    by_contra hc
    push Not at hc
    have h' : (Cv * h1 - 2 * P1 ^ 2) * (a ^ 2 - b ^ 2) < 0 :=
      mul_neg_of_neg_of_pos (by linarith) hdet
    rw [hkey] at h'
    linarith [sq_nonneg (b * (M1 * l - M2 * w) + a * (M1 * w - M2 * l))]
  -- time budget
  have hNpos : 0 < N := by
    rw [hN]
    have h1e : 0 < 1 - e := by linarith
    have h2e : r * (1 - e) < 1 * (1 - e) := mul_lt_mul_of_pos_right hr1 h1e
    have : 0 < 1 + e - r * (1 - e) := by linarith
    positivity
  have hsumid : N ^ 2 * (1 - p * e ^ 2) - h1 - h2 = e ^ 2 * (1 + r) * W := by
    simp only [hN, hh1, hh2, hl, hw, hθ, hW_def, ha_def, hb_def]; ring
  have hsum : h1 + h2 ≤ N ^ 2 * (1 - p * e ^ 2) := by
    have : 0 ≤ e ^ 2 * (1 + r) * W := by positivity
    linarith
  have hpe : 0 < 1 - p * e ^ 2 := by
    have he2 : e ^ 2 < 1 := pow_lt_one₀ he0.le he1 (by norm_num)
    have : p * e ^ 2 < 1 * 1 := mul_lt_mul'' hp1 he2 hp0.le (sq_nonneg e)
    linarith
  -- chain of inequalities
  have hstep1 : 2 * (1 - x) ^ 2 / (1 - p * e ^ 2) ≤ 2 * (P1 + P2) ^ 2 / (h1 + h2) := by
    rw [hP]
    have hrw : 2 * (1 - x) ^ 2 / (1 - p * e ^ 2) =
        2 * (N * (1 - x)) ^ 2 / (N ^ 2 * (1 - p * e ^ 2)) := by
      field_simp
    rw [hrw]
    exact div_le_div_of_nonneg_left (by positivity) (by positivity) hsum
  have hstep2 : 2 * (P1 + P2) ^ 2 / (h1 + h2) ≤ 2 * P1 ^ 2 / h1 + 2 * P2 ^ 2 / h2 := by
    rw [div_add_div _ _ hh1pos.ne' hh2pos.ne', div_le_div_iff₀ (by positivity) (by positivity)]
    have hid : (2 * P1 ^ 2 * h2 + h1 * (2 * P2 ^ 2)) * (h1 + h2) -
        2 * (P1 + P2) ^ 2 * (h1 * h2) = 2 * (P1 * h2 - P2 * h1) ^ 2 := by ring
    linarith [sq_nonneg (P1 * h2 - P2 * h1)]
  have hstep3 : 2 * P1 ^ 2 / h1 ≤ Cv := by
    rw [div_le_iff₀ hh1pos]; linarith
  have hstep4 : 2 * P2 ^ 2 / h2 = 2 * (1 - r * y) ^ 2 / (1 - p) := by
    have : (1 - p) ≠ 0 := by linarith
    rw [hP2, hh2]; field_simp
  calc 2 * (1 - x) ^ 2 / (1 - p * e ^ 2) ≤ 2 * (P1 + P2) ^ 2 / (h1 + h2) := hstep1
    _ ≤ 2 * P1 ^ 2 / h1 + 2 * P2 ^ 2 / h2 := hstep2
    _ ≤ Cv + 2 * (1 - r * y) ^ 2 / (1 - p) := by rw [hstep4]; exact add_le_add_left hstep3 _


private lemma op08_mvt {f f' : ℝ → ℝ} {x : ℝ} (hx : 0 < x) (hf0 : f 0 = 0)
    (hd : ∀ s, HasDerivAt f (f' s) s) (hpos : ∀ s, 0 < s → 0 ≤ f' s) : 0 ≤ f x := by
  obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope f f' hx
    (fun s _ => (hd s).continuousAt.continuousWithinAt) (fun s _ => hd s)
  rw [hf0, sub_zero, sub_zero, eq_div_iff hx.ne'] at hmv
  have := hpos c hc.1
  nlinarith

private lemma op08_hasDerivAt_e (s : ℝ) :
    HasDerivAt (fun L : ℝ => Real.exp (-2 * L)) (-2 * Real.exp (-2 * s)) s := by
  have h := ((hasDerivAt_id' s).const_mul (-2 : ℝ)).exp
  convert h using 1
  ring

private lemma op08_e_lt_one {L : ℝ} (hL : 0 < L) : Real.exp (-2 * L) < 1 := by
  rw [← Real.exp_zero]; exact Real.exp_lt_exp.2 (by linarith)

private lemma op08_A {L : ℝ} (hL : 0 < L) :
    0 < 1 - Real.exp (-2 * L) ^ 2 - 4 * L * Real.exp (-2 * L) := by
  have hs := (Real.self_lt_sinh_iff (x := 2 * L)).2 (by linarith)
  rw [Real.sinh_eq] at hs
  have h1 : Real.exp (2 * L) * Real.exp (-2 * L) = 1 := by
    rw [← Real.exp_add, show 2 * L + -2 * L = 0 by ring, Real.exp_zero]
  have h2 : Real.exp (-(2 * L)) = Real.exp (-2 * L) := by ring_nf
  rw [h2] at hs
  have he := Real.exp_pos (-2 * L)
  have : 0 < Real.exp (-2 * L) * (Real.exp (2 * L) - Real.exp (-2 * L) - 4 * L) :=
    mul_pos he (by linarith)
  nlinarith

private lemma op08_B {L : ℝ} (hL : 0 < L) :
    0 ≤ 4 * L - 3 + 4 * Real.exp (-2 * L) - Real.exp (-2 * L) ^ 2 := by
  refine op08_mvt (f := fun L => 4 * L - 3 + 4 * Real.exp (-2 * L) - Real.exp (-2 * L) ^ 2)
    (f' := fun s => 4 * (1 - Real.exp (-2 * s)) ^ 2) hL (by norm_num) ?_ (fun s _ => by positivity)
  intro s
  have he := op08_hasDerivAt_e s
  have h := ((((hasDerivAt_id' s).const_mul (4 : ℝ)).sub_const 3).add (he.const_mul 4)).sub (he.pow 2)
  convert h using 1
  push_cast
  ring

private lemma op08_C {L : ℝ} (hL : 0 < L) :
    0 ≤ 4 * L * (1 + 2 * Real.exp (-2 * L)) - 5 + 4 * Real.exp (-2 * L) + Real.exp (-2 * L) ^ 2 := by
  refine op08_mvt
    (f := fun L => 4 * L * (1 + 2 * Real.exp (-2 * L)) - 5 + 4 * Real.exp (-2 * L) +
      Real.exp (-2 * L) ^ 2)
    (f' := fun s => 4 * (1 - Real.exp (-2 * s) ^ 2 - 4 * s * Real.exp (-2 * s))) hL (by norm_num) ?_
    (fun s hs => by have := op08_A hs; positivity)
  intro s
  have he := op08_hasDerivAt_e s
  have h := (((((hasDerivAt_id' s).const_mul (4 : ℝ)).mul ((he.const_mul 2).const_add 1)).sub_const 5).add
    (he.const_mul 4)).add (he.pow 2)
  convert h using 1
  push_cast
  ring

private lemma op08_D {L : ℝ} (hL : 0 < L) :
    0 < Real.sinh L * Real.cosh L + L ∧ 0 < Real.sinh L * Real.cosh L - L := by
  have hsc : Real.sinh L * Real.cosh L = Real.sinh (2 * L) / 2 := by
    rw [Real.sinh_two_mul]; ring
  have := (Real.self_lt_sinh_iff (x := 2 * L)).2 (by linarith)
  rw [hsc]; constructor <;> linarith

private lemma op08_hC (x y L : ℝ) (hL : 0 < L) :
    op08SwingEnergy x y L * ((1 - Real.exp (-2 * L) ^ 2) ^ 2 - (4 * L * Real.exp (-2 * L)) ^ 2) =
      2 * ((1 - Real.exp (-2 * L) ^ 2) * (1 - x - (1 + y) * Real.exp (-2 * L)) ^ 2 -
        2 * (4 * L * Real.exp (-2 * L)) * (1 - x - (1 + y) * Real.exp (-2 * L)) *
          ((1 - y) - Real.exp (-2 * L) * (1 + x)) +
        (1 - Real.exp (-2 * L) ^ 2) * ((1 - y) - Real.exp (-2 * L) * (1 + x)) ^ 2) := by
  have hQ := Real.exp_pos L
  have hq : Real.exp (-L) = (Real.exp L)⁻¹ := Real.exp_neg L
  have he : Real.exp (-2 * L) = ((Real.exp L)⁻¹) ^ 2 := by
    rw [← hq, ← Real.exp_nat_mul]; push_cast; ring_nf
  obtain ⟨hD1, hD2⟩ := op08_D hL
  have hab : (1 - Real.exp (-2 * L) ^ 2) ^ 2 - (4 * L * Real.exp (-2 * L)) ^ 2 =
      16 * Real.exp (-2 * L) ^ 2 * (Real.sinh L * Real.cosh L + L) *
        (Real.sinh L * Real.cosh L - L) := by
    rw [he, Real.sinh_eq, Real.cosh_eq, hq]; field_simp; ring
  rw [hab]
  unfold op08SwingEnergy
  rw [div_add_div _ _ hD1.ne' hD2.ne', div_mul_eq_mul_div, div_eq_iff (by positivity)]
  rw [he, Real.sinh_eq, Real.cosh_eq, hq]; field_simp; ring

private lemma op08_W {T L p r : ℝ} (hT : 0 < T) (hL : 0 < L) (hLT : 2 * L < T)
    (hp : Real.exp (-2 * T) ≤ p) (hp1 : p < 1) (hr0 : 0 ≤ r)
    (hr : r ≤ 1 / 2 + Real.exp (-2 * T) / (16 * (1 + T))) :
    0 ≤ 2 * ((4 * L - (1 - Real.exp (-2 * L)) * (3 - Real.exp (-2 * L))) +
        r * (4 * L * (2 * Real.exp (-2 * L) - 1) +
          (1 - Real.exp (-2 * L)) * (1 - 3 * Real.exp (-2 * L)))) +
      p * (1 - Real.exp (-2 * L)) ^ 3 * (3 + Real.exp (-2 * L) - r * (1 - Real.exp (-2 * L))) := by
  have hB := op08_B hL
  have hCc := op08_C hL
  have he1 := op08_e_lt_one hL
  have he0 := Real.exp_pos (-2 * L)
  have hP0 := Real.exp_pos (-2 * T)
  set e := Real.exp (-2 * L) with he
  set P0 := Real.exp (-2 * T) with hP0def
  set δ := P0 / (16 * (1 + T)) with hδdef
  have hδ : δ * (16 * (1 + T)) = P0 := by rw [hδdef]; field_simp
  have hδ0 : 0 < δ := by positivity
  have hp0 : 0 < p := by linarith
  have hu0 : 0 < 1 - e := by linarith
  obtain ⟨W0, hW0⟩ : ∃ w, w = 2 * (4 * L - (1 - e) * (3 - e)) + p * (1 - e) ^ 3 * (3 + e) :=
    ⟨_, rfl⟩
  obtain ⟨W1, hW1⟩ : ∃ w, w = 2 * (4 * L * (2 * e - 1) + (1 - e) * (1 - 3 * e)) - p * (1 - e) ^ 4 :=
    ⟨_, rfl⟩
  have hgoal : 2 * ((4 * L - (1 - e) * (3 - e)) +
        r * (4 * L * (2 * e - 1) + (1 - e) * (1 - 3 * e))) +
      p * (1 - e) ^ 3 * (3 + e - r * (1 - e)) = W0 + r * W1 := by
    rw [hW0, hW1]; ring
  rw [hgoal]
  have hW0nn : 0 ≤ W0 := by
    rw [hW0]
    have : 0 ≤ p * (1 - e) ^ 3 * (3 + e) := by positivity
    nlinarith
  have hu3 : 0 < (1 - e) ^ 3 := by positivity
  have hpu : p * (1 - e) ^ 4 ≤ (1 - e) ^ 3 := by
    have : (1 - e) ^ 4 ≤ (1 - e) ^ 3 := by
      rw [pow_succ]; nlinarith
    nlinarith [pow_pos hu0 4]
  have hW1lb : -W1 ≤ (32 * T + 16) * (1 - e) ^ 3 := by
    rw [hW1]
    rcases le_or_gt (1 / 2) e with h | h
    · have h1 : 4 * L * (1 - 2 * e) ≤ (1 - e) * (3 - e) * (1 - 2 * e) :=
        mul_le_mul_of_nonpos_right (by nlinarith) (by linarith)
      have h2 : 5 * (1 - e) ^ 3 ≤ (32 * T + 16) * (1 - e) ^ 3 := by nlinarith
      nlinarith
    · have h1 : 4 * L * (1 - 2 * e) ≤ 4 * L := by nlinarith
      have h2 : -((1 - e) * (1 - 3 * e)) ≤ 1 / 3 := by nlinarith [sq_nonneg (e - 2 / 3)]
      have h3 : 1 / 8 ≤ (1 - e) ^ 3 := by
        have : 1 / 2 ≤ 1 - e := by linarith
        calc (1 / 8 : ℝ) = (1 / 2) ^ 3 := by norm_num
          _ ≤ (1 - e) ^ 3 := pow_le_pow_left₀ (by norm_num) this 3
      have h4 : p * (1 - e) ^ 4 ≤ 1 := by
        have : (1 - e) ^ 4 ≤ 1 := pow_le_one₀ hu0.le (by linarith)
        nlinarith [pow_pos hu0 4]
      have h5 := mul_le_mul_of_nonneg_left h3 (show (0 : ℝ) ≤ 32 * T + 16 by linarith)
      linarith
  have hWrc : 0 ≤ W0 + (1 / 2 + δ) * W1 := by
    have hid : W0 + (1 / 2 + δ) * W1 =
        (4 * L * (1 + 2 * e) - 5 + 4 * e + e ^ 2) + p * (1 - e) ^ 3 * (5 / 2 + 3 / 2 * e) +
          δ * W1 := by
      rw [hW0, hW1]; ring
    rw [hid]
    have h1 : δ * (-W1) ≤ δ * ((32 * T + 16) * (1 - e) ^ 3) :=
      mul_le_mul_of_nonneg_left hW1lb hδ0.le
    have h2 : δ * (32 * T + 16) ≤ 2 * P0 := by linarith
    have h2' := mul_le_mul_of_nonneg_right h2 hu3.le
    have h3a := mul_le_mul_of_nonneg_right hp hu3.le
    have h3b : 0 ≤ p * (1 - e) ^ 3 * e := by positivity
    have h4 : 0 ≤ P0 * (1 - e) ^ 3 := by positivity
    linarith
  rcases le_or_gt 0 W1 with h | h
  · have := mul_nonneg hr0 h
    linarith
  · have := mul_le_mul_of_nonpos_right hr h.le
    linarith

private lemma op08_Cv_nonneg (x y : ℝ) {L : ℝ} (hL : 0 < L) : 0 ≤ op08SwingEnergy x y L := by
  obtain ⟨hD1, hD2⟩ := op08_D hL
  unfold op08SwingEnergy
  exact add_nonneg (div_nonneg (sq_nonneg _) hD1.le) (div_nonneg (by positivity) hD2.le)

private lemma op08_step {T r x y L τ : ℝ} (hT : 0 < T) (hr0 : 0 < r)
    (hr : r ≤ 1 / 2 + Real.exp (-2 * T) / (16 * (1 + T)))
    (hL : 0 < L) (hLτ : 2 * L < τ) (hτ : τ ≤ T) :
    2 * (max 0 (1 - x)) ^ 2 / (1 - Real.exp (-2 * τ)) ≤
      op08SwingEnergy x y L + 2 * (max 0 (1 - r * y)) ^ 2 / (1 - Real.exp (-2 * (τ - 2 * L))) := by
  have hP0 : 0 < Real.exp (-2 * T) := Real.exp_pos _
  have hP1 : Real.exp (-2 * T) < 1 := op08_e_lt_one hT
  have hδ : Real.exp (-2 * T) / (16 * (1 + T)) < 1 / 2 := by
    rw [div_lt_iff₀ (by positivity)]; nlinarith
  have hr1 : r < 1 := by linarith
  have he0 : 0 < Real.exp (-2 * L) := Real.exp_pos _
  have he1 : Real.exp (-2 * L) < 1 := op08_e_lt_one hL
  have hp0 : 0 < Real.exp (-2 * (τ - 2 * L)) := Real.exp_pos _
  have hp1 : Real.exp (-2 * (τ - 2 * L)) < 1 := op08_e_lt_one (by linarith)
  have hpT : Real.exp (-2 * T) ≤ Real.exp (-2 * (τ - 2 * L)) := Real.exp_le_exp.2 (by linarith)
  have hpe : Real.exp (-2 * (τ - 2 * L)) * Real.exp (-2 * L) ^ 2 = Real.exp (-2 * τ) := by
    rw [sq, ← Real.exp_add, ← Real.exp_add]; ring_nf
  have hτ0 : 0 < 1 - Real.exp (-2 * τ) := by
    have := op08_e_lt_one (show 0 < τ by linarith)
    linarith
  have hA := op08_A hL
  have hdet : 0 < (1 - Real.exp (-2 * L) ^ 2) ^ 2 - (4 * L * Real.exp (-2 * L)) ^ 2 := by
    have : 0 < 1 - Real.exp (-2 * L) ^ 2 + 4 * L * Real.exp (-2 * L) := by
      nlinarith [mul_pos hL he0]
    nlinarith [mul_pos hA this]
  have hC := op08_hC x y L hL
  have hCv := op08_Cv_nonneg x y hL
  have hden2 : 0 < 1 - Real.exp (-2 * (τ - 2 * L)) := by linarith
  rcases le_or_gt 1 x with hx | hx
  · rw [max_eq_left (by linarith : 1 - x ≤ 0)]
    have h0 : (2 : ℝ) * 0 ^ 2 / (1 - Real.exp (-2 * τ)) = 0 := by norm_num
    rw [h0]
    have : 0 ≤ 2 * (max 0 (1 - r * y)) ^ 2 / (1 - Real.exp (-2 * (τ - 2 * L))) := by positivity
    linarith
  rw [max_eq_right (by linarith : 0 ≤ 1 - x)]
  have halg : ∀ r' : ℝ, 0 ≤ r' → r' ≤ r →
      2 * (1 - x) ^ 2 / (1 - Real.exp (-2 * τ)) ≤
        op08SwingEnergy x y L + 2 * (1 - r' * y) ^ 2 / (1 - Real.exp (-2 * (τ - 2 * L))) := by
    intro r' hr0' hr'
    have h := op08_alg (x := x) (y := y) he0 he1 hp0 hp1 hr0' (by linarith) hdet hC
      (op08_W hT hL (by linarith) hpT hp1 hr0' (by linarith))
    rwa [hpe] at h
  rcases le_or_gt (r * y) 1 with hy | hy
  · rw [max_eq_right (by linarith : 0 ≤ 1 - r * y)]
    exact halg r hr0.le le_rfl
  · rw [max_eq_left (by linarith : 1 - r * y ≤ 0)]
    have hy0 : 0 < y := by
      by_contra h
      have h' : y ≤ 0 := not_lt.mp h
      nlinarith
    have h := halg (1 / y) (by positivity) (by rw [div_le_iff₀ hy0]; linarith)
    have h1 : (1 : ℝ) / y * y = 1 := by field_simp
    rw [h1] at h
    norm_num at h ⊢
    exact h

private lemma op08_chain {T r : ℝ}
    (hstep : ∀ x y L τ : ℝ, 0 < L → 2 * L < τ → τ ≤ T →
      2 * (max 0 (1 - x)) ^ 2 / (1 - Real.exp (-2 * τ)) ≤
        op08SwingEnergy x y L + 2 * (max 0 (1 - r * y)) ^ 2 / (1 - Real.exp (-2 * (τ - 2 * L)))) :
    ∀ (K : ℕ) (L : Fin K → ℝ) (v : Fin (K + 1) → ℝ) (τ : ℝ), (∀ j, 0 < L j) →
      2 * (∑ j : Fin K, L j) < τ → τ ≤ T →
      2 * (max 0 (1 - r * v 0)) ^ 2 / (1 - Real.exp (-2 * τ)) ≤
        (∑ j : Fin K, op08SwingEnergy (r * v j.castSucc) (v j.succ) (L j)) +
        2 * (max 0 (1 - r * v ⟨K, Nat.lt_succ_self K⟩)) ^ 2 /
          (1 - Real.exp (-2 * (τ - 2 * ∑ j : Fin K, L j))) := by
  intro K
  induction K with
  | zero =>
    intro L v τ _ _ _
    simp
  | succ K ih =>
    intro L v τ hL hsum hτ
    rw [Fin.sum_univ_succ] at hsum
    have hS : 0 ≤ ∑ j : Fin K, L j.succ := Finset.sum_nonneg (fun j _ => (hL _).le)
    have h1 := hstep (r * v 0) (v (Fin.succ 0)) (L 0) τ (hL 0) (by linarith) hτ
    have h2 : 2 * (max 0 (1 - r * v (Fin.succ 0))) ^ 2 / (1 - Real.exp (-2 * (τ - 2 * L 0))) ≤
        (∑ j : Fin K, op08SwingEnergy (r * v j.succ.castSucc) (v j.succ.succ) (L j.succ)) +
        2 * (max 0 (1 - r * v ⟨K + 1, by omega⟩)) ^ 2 /
          (1 - Real.exp (-2 * (τ - 2 * L 0 - 2 * ∑ j : Fin K, L j.succ))) :=
      ih (fun j => L j.succ) (fun i => v i.succ) (τ - 2 * L 0) (fun j => hL _) (by linarith)
        (by linarith [hL 0])
    rw [Fin.sum_univ_succ, Fin.sum_univ_succ, Fin.castSucc_zero,
      show τ - 2 * (L 0 + ∑ j : Fin K, L j.succ) = τ - 2 * L 0 - 2 * ∑ j : Fin K, L j.succ by ring]
    linarith

private lemma op08_sinh_gt_cubic {u : ℝ} (hu : 0 < u) : u + u ^ 3 / 6 < Real.sinh u := by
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
    have hcp : 0 < Real.sinh c - c := by linarith [(Real.self_lt_sinh_iff (x := c)).2 hc.1]
    rw [h0, sub_zero, sub_zero, eq_div_iff (ne_of_gt ht)] at hmv
    nlinarith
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

private lemma op08_sinh_le_add_sq {ε : ℝ} (h0 : 0 < ε) (h1 : ε ≤ 1) :
    Real.sinh ε ≤ ε + ε ^ 2 := by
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
      ((continuous_const.add (continuous_const.mul continuous_id)).sub
        Real.continuous_cosh).continuousOn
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
    have hcp : 0 < 2 - Real.sinh c := by
      linarith [hsinh_lt_two c hc.1 (le_trans (le_of_lt hc.2) ht1)]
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

private lemma op08_two_sinh_le {ε : ℝ} (h0 : 0 < ε) :
    2 * Real.sinh ε ≤ ε * (Real.cosh ε + 1) := by
  have hinner : ∀ t : ℝ, 0 < t → Real.cosh t - 1 ≤ t * Real.sinh t := by
    intro t ht
    have hcont : ContinuousOn (fun s => s * Real.sinh s - Real.cosh s + 1) (Set.Icc 0 t) :=
      (((continuous_id.mul Real.continuous_sinh).sub Real.continuous_cosh).add
        continuous_const).continuousOn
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

/-- Infinite-horizon 1-impact competitor (`L = v₁ = (2r - 1)/7`) strictly beating `2`. -/
private lemma op08_one_swing {r : ℝ} (hr1 : 1 / 2 < r) (hr2 : r < 1) :
    op08SwingEnergy 0 ((2 * r - 1) / 7) ((2 * r - 1) / 7) +
      2 * (1 - r * ((2 * r - 1) / 7)) ^ 2 < 2 := by
  set ε := (2 * r - 1) / 7 with hεdef
  have hε0 : 0 < ε := by rw [hεdef]; linarith
  have hε1 : ε ≤ 1 := by rw [hεdef]; linarith
  obtain ⟨hD1, hD2⟩ := op08_D hε0
  have hsinh_gt : ε < Real.sinh ε := (Real.self_lt_sinh_iff (x := ε)).2 hε0
  have hcosh_gt : 1 < Real.cosh ε := Real.one_lt_cosh.2 hε0.ne'
  unfold op08SwingEnergy
  have hterm1 : (2 * Real.sinh ε - (0 + ε) * Real.cosh ε) ^ 2 /
      (Real.sinh ε * Real.cosh ε + ε) ≤ ε / 2 := by
    rw [div_le_iff₀ hD1]
    have hub : 2 * Real.sinh ε - ε * Real.cosh ε ≤ ε := by
      linarith [op08_two_sinh_le hε0]
    have hlb : -ε ≤ 2 * Real.sinh ε - ε * Real.cosh ε := by
      have he1 : Real.exp 1 < 3 := lt_trans Real.exp_one_lt_d9 (by norm_num)
      have hcosh_lt : Real.cosh ε < 2 := by
        rw [Real.cosh_eq]
        have h1 : Real.exp ε ≤ Real.exp 1 := Real.exp_le_exp.mpr hε1
        have h2 : Real.exp (-ε) < 1 := by
          rw [← Real.exp_zero]; exact Real.exp_lt_exp.2 (by linarith)
        linarith
      nlinarith
    have hsq : (2 * Real.sinh ε - (0 + ε) * Real.cosh ε) ^ 2 ≤ ε ^ 2 := by nlinarith
    have hsc_gt : ε < Real.sinh ε * Real.cosh ε := by nlinarith
    nlinarith
  have hterm2 : (0 - ε) ^ 2 * Real.sinh ε ^ 2 / (Real.sinh ε * Real.cosh ε - ε) <
      3 / 2 * ε + 9 / 2 * ε ^ 2 := by
    rw [div_lt_iff₀ hD2]
    have hsc_cubic : 2 / 3 * ε ^ 3 < Real.sinh ε * Real.cosh ε - ε := by
      have hsc : Real.sinh ε * Real.cosh ε = Real.sinh (2 * ε) / 2 := by
        rw [Real.sinh_two_mul]; ring
      rw [hsc]
      have hc := op08_sinh_gt_cubic (show 0 < 2 * ε by linarith)
      linarith
    have hsinh_ub : Real.sinh ε ≤ ε + ε ^ 2 := op08_sinh_le_add_sq hε0 hε1
    have hsinh_pos : 0 < Real.sinh ε := Real.sinh_pos_iff.2 hε0
    have hsq_ub : Real.sinh ε ^ 2 ≤ ε ^ 2 * (1 + 3 * ε) := by
      have h1 : Real.sinh ε ^ 2 ≤ (ε + ε ^ 2) ^ 2 := by nlinarith
      have h2 : (ε + ε ^ 2) ^ 2 - ε ^ 2 * (1 + 3 * ε) = ε ^ 3 * (ε - 1) := by ring
      have h3 : ε ^ 3 * (ε - 1) ≤ 0 :=
        mul_nonpos_of_nonneg_of_nonpos (by positivity) (by linarith)
      linarith
    have hnum_ub : (0 - ε) ^ 2 * Real.sinh ε ^ 2 ≤ ε ^ 4 * (1 + 3 * ε) := by
      have h1 : ε ^ 2 * Real.sinh ε ^ 2 ≤ ε ^ 2 * (ε ^ 2 * (1 + 3 * ε)) :=
        mul_le_mul_of_nonneg_left hsq_ub (sq_nonneg ε)
      linarith [h1, show (0 - ε) ^ 2 * Real.sinh ε ^ 2 = ε ^ 2 * Real.sinh ε ^ 2 by ring,
                show ε ^ 2 * (ε ^ 2 * (1 + 3 * ε)) = ε ^ 4 * (1 + 3 * ε) by ring]
    have hrhs_lb : ε ^ 4 * (1 + 3 * ε) <
        (3 / 2 * ε + 9 / 2 * ε ^ 2) * (Real.sinh ε * Real.cosh ε - ε) := by
      have hfac : (3 / 2 * ε + 9 / 2 * ε ^ 2) * (2 / 3 * ε ^ 3) = ε ^ 4 * (1 + 3 * ε) := by ring
      have hpos : 0 < 3 / 2 * ε + 9 / 2 * ε ^ 2 := by positivity
      nlinarith
    linarith
  have hfinal : ε / 2 + (3 / 2 * ε + 9 / 2 * ε ^ 2) + 2 * (1 - r * ε) ^ 2 < 2 := by
    have hdiff : ε / 2 + (3 / 2 * ε + 9 / 2 * ε ^ 2) + 2 * (1 - r * ε) ^ 2 - 2 =
        -(2 * (2 * r - 1)) * ε + (9 / 2 + 2 * r ^ 2) * ε ^ 2 := by ring
    have hcoeff : 9 / 2 + 2 * r ^ 2 < 13 / 2 := by nlinarith
    have hε_eq : 2 * r - 1 = 7 * ε := by rw [hεdef]; ring
    nlinarith [sq_pos_of_pos hε0]
  linarith
/-- OP-08: Finite-duration rocking overturning threshold `op08Threshold T ∈ (1/2, 1)` and
asymptotic convergence to Paper 6's infinite-horizon threshold `r_c = 1/2` as `T → ∞`. -/
theorem op08_finite_duration_rocking_optimality
    {T : ℝ} (hT : 0 < T) :
    -- (1) Explicit strictly shifted restitution threshold op08Threshold T ∈ (1/2, 1) below
    -- which zero-impact overturning is optimal among all finite-duration K-impact chains
    -- fitting strictly inside [0, T] (with v 0 = 0, no sign restriction on v)
    (1 / 2 < op08Threshold T ∧ op08Threshold T < 1 ∧
      ∀ (r : ℝ), 0 < r → r ≤ op08Threshold T →
        ∀ (K : ℕ) (L : Fin K → ℝ) (v : Fin (K + 1) → ℝ),
          (∀ j, 0 < L j) →
          2 * (∑ j : Fin K, L j) < T →
          v 0 = 0 →
          2 / (1 - Real.exp (-2 * T)) ≤
            (∑ j : Fin K, op08SwingEnergy (r * v j.castSucc) (v j.succ) (L j)) +
            2 * (max 0 (1 - r * v ⟨K, Nat.lt_succ_self K⟩)) ^ 2 /
              (1 - Real.exp (-2 * (T - 2 * ∑ j : Fin K, L j)))) ∧
    -- (2) Any maximal finite-duration threshold falls below every r ∈ (1/2, 1) for large T':
    -- sufficiently long durations T' admit a 1-impact chain strictly beating 2 / (1 - e^{-2T'}).
    (∀ r : ℝ, 1 / 2 < r → r < 1 →
      ∃ T0 : ℝ, 0 < T0 ∧ ∀ T' : ℝ, T0 ≤ T' →
        ∃ (L v1 : ℝ), 0 < L ∧ 2 * L < T' ∧ 0 < v1 ∧
          op08SwingEnergy 0 v1 L +
            2 * (max 0 (1 - r * v1)) ^ 2 / (1 - Real.exp (-2 * (T' - 2 * L))) <
          2 / (1 - Real.exp (-2 * T'))) ∧
    -- (3) The explicit lower threshold op08Threshold T' itself converges to (1/2)⁺ as T' → ∞.
    (∀ ε : ℝ, 0 < ε →
      ∃ T0 : ℝ, 0 < T0 ∧ ∀ T' : ℝ, T0 ≤ T' → op08Threshold T' < 1 / 2 + ε) := by
  have hP0 : 0 < Real.exp (-2 * T) := Real.exp_pos _
  have hP1 : Real.exp (-2 * T) < 1 := op08_e_lt_one hT
  refine ⟨⟨?_, ?_, ?_⟩, ?_, ?_⟩
  · dsimp only [op08Threshold]
    have : 0 < Real.exp (-2 * T) / (16 * (1 + T)) := by positivity
    linarith
  · dsimp only [op08Threshold]
    have : Real.exp (-2 * T) / (16 * (1 + T)) < 1 / 2 := by
      rw [div_lt_iff₀ (by positivity)]; nlinarith
    linarith
  · intro r hr0 hr K L v hL hsum hv0
    have hr' : r ≤ 1 / 2 + Real.exp (-2 * T) / (16 * (1 + T)) := hr
    have h := op08_chain (T := T) (r := r)
      (fun x y L τ hL hLτ hτ => op08_step hT hr0 hr' hL hLτ hτ) K L v T hL hsum le_rfl
    rw [hv0, mul_zero, sub_zero, max_eq_right zero_le_one, one_pow, mul_one] at h
    exact h
  · intro r hr1 hr2
    have hone := op08_one_swing hr1 hr2
    set ε := (2 * r - 1) / 7 with hεdef
    have hε0 : 0 < ε := by rw [hεdef]; linarith
    have hrε0 : 0 ≤ r * ε := by positivity
    have hrε : r * ε ≤ 1 := by rw [hεdef]; nlinarith
    set g := 2 - (op08SwingEnergy 0 ε ε + 2 * (1 - r * ε) ^ 2) with hgdef
    have hg : 0 < g := by rw [hgdef]; linarith
    have hg4 : 0 < 4 / g := by positivity
    refine ⟨2 * ε + 1 + 4 / g, by positivity, ?_⟩
    intro T' hT'
    refine ⟨ε, ε, hε0, by linarith, hε0, ?_⟩
    rw [max_eq_right (by linarith : 0 ≤ 1 - r * ε)]
    have hgg : g * (4 / g) = 4 := by field_simp
    set s := T' - 2 * ε with hsdef
    have hs : 1 + 4 / g ≤ s := by rw [hsdef]; linarith
    have hgs : g + 4 ≤ g * s := by nlinarith
    have hs0 : 0 < s := by linarith
    have hp0 : 0 < Real.exp (-2 * s) := Real.exp_pos _
    have hpE : Real.exp (-2 * s) * Real.exp (2 * s) = 1 := by
      rw [← Real.exp_add, show -2 * s + 2 * s = 0 by ring, Real.exp_zero]
    have hE : 2 * s + 1 ≤ Real.exp (2 * s) := Real.add_one_le_exp _
    have hp1 : Real.exp (-2 * s) * (2 * s + 1) ≤ 1 := by
      have := mul_le_mul_of_nonneg_left hE hp0.le
      linarith
    have hpl : Real.exp (-2 * s) < 1 := op08_e_lt_one hs0
    have hA0 : 0 ≤ 2 * (1 - r * ε) ^ 2 := by positivity
    have hA2 : 2 * (1 - r * ε) ^ 2 ≤ 2 := by nlinarith
    have hkey : (2 + g) * Real.exp (-2 * s) < g := by
      have h1 : (2 + g) * (Real.exp (-2 * s) * (2 * s + 1)) ≤ 2 + g :=
        by nlinarith
      have h2 : 2 + g < g * (2 * s + 1) := by nlinarith
      have h3 : 0 < 2 * s + 1 := by linarith
      by_contra hc
      have hc' : g ≤ (2 + g) * Real.exp (-2 * s) := not_lt.mp hc
      have := mul_le_mul_of_nonneg_right hc' h3.le
      nlinarith
    have hfrac : 2 * (1 - r * ε) ^ 2 / (1 - Real.exp (-2 * s)) < 2 * (1 - r * ε) ^ 2 + g := by
      rw [div_lt_iff₀ (by linarith)]
      have := mul_le_mul_of_nonneg_right hA2 hp0.le
      nlinarith
    have hTq : 2 ≤ 2 / (1 - Real.exp (-2 * T')) := by
      have h0 : 0 < Real.exp (-2 * T') := Real.exp_pos _
      have h1 : Real.exp (-2 * T') < 1 := op08_e_lt_one (by linarith)
      rw [le_div_iff₀ (by linarith)]
      nlinarith
    linarith
  · intro ε hε
    refine ⟨1 / (16 * ε) + 1, by positivity, ?_⟩
    intro T' hT'
    dsimp only [op08Threshold]
    have hT'pos : 0 < T' := by linarith [show (0 : ℝ) < 1 / (16 * ε) by positivity]
    have hexp : Real.exp (-2 * T') < 1 := op08_e_lt_one hT'pos
    have hden : 0 < 16 * (1 + T') := by linarith
    have hlt : Real.exp (-2 * T') / (16 * (1 + T')) < ε := by
      rw [div_lt_iff₀ hden]
      have h1 : 1 < 16 * ε * T' := by
        have hmul : (1 / (16 * ε) + 1) * (16 * ε) ≤ T' * (16 * ε) :=
          mul_le_mul_of_nonneg_right hT' (by positivity)
        have hsimp : (1 / (16 * ε) + 1) * (16 * ε) = 1 + 16 * ε := by field_simp
        linarith
      nlinarith
    linarith

end RockingOverturning
