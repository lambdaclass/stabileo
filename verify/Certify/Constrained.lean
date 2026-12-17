/-
Certified multi-point constraint reduction (`engine/src/certify/constrained.rs`,
`testing/docs/CERTIFY.md`, "Constraints (multi-point constraints)").

Formalizes all four mathematical soundness results (`CONSTR-01`..`CONSTR-04`):
* `constrained_reduced_to_free_error_bound`: maps a reduced-system coercivity and
  residual bound `‖r‖₂ / μ` through the constraint map `u* = C q* + u_p` to the
  free-DOF error bound `‖u* - u_hat‖₂ ≤ Lc · (‖r‖₂ / μ) + ‖C q_hat + u_p - u_hat‖₂`;
* `matrix_two_norm_le_one_inf_bound`: Schur / Hölder bound `‖C x‖₂² ≤ c₁ c_∞ ‖x‖₂²`;
* `matrix_two_norm_le_gram_gershgorin`: Gram-Gershgorin bound `‖C x‖₂² ≤ g ‖x‖₂²`
  when every row 1-norm of `Cᵀ C` is at most `g`;
* `reduced_system_sympart_and_quad_identity`: exact symmetric-part congruence
  `½ (A + Aᵀ) = Cᵀ S C` and quadratic-form identity `xᵀ A x = (Cx)ᵀ K (Cx)`.
-/
import Mathlib

namespace Certify

private lemma constr_cs_aux {k : ℕ} (a b : Fin k → ℝ) :
    a ⬝ᵥ b ≤ Real.sqrt (a ⬝ᵥ a) * Real.sqrt (b ⬝ᵥ b) := by
  rw [← Real.sqrt_mul (by simpa [dotProduct, sq] using Finset.sum_nonneg (fun i _ => sq_nonneg (a i)))]
  apply Real.le_sqrt_of_sq_le
  have := Finset.sum_mul_sq_le_sq_mul_sq Finset.univ a b
  simpa [dotProduct, sq] using this

private lemma constr_tri_aux {k : ℕ} (a b : Fin k → ℝ) :
    Real.sqrt ((a + b) ⬝ᵥ (a + b)) ≤
      Real.sqrt (a ⬝ᵥ a) + Real.sqrt (b ⬝ᵥ b) := by
  have ha : 0 ≤ a ⬝ᵥ a := by simpa [dotProduct, sq] using Finset.sum_nonneg (fun i _ => sq_nonneg (a i))
  have hb : 0 ≤ b ⬝ᵥ b := by simpa [dotProduct, sq] using Finset.sum_nonneg (fun i _ => sq_nonneg (b i))
  apply Real.sqrt_le_iff.mpr
  refine ⟨by positivity, ?_⟩
  have h1 := constr_cs_aux a b
  have h2 := Real.sq_sqrt ha
  have h3 := Real.sq_sqrt hb
  have : (a + b) ⬝ᵥ (a + b) = a ⬝ᵥ a + 2 * (a ⬝ᵥ b) + b ⬝ᵥ b := by
    simp [add_dotProduct, dotProduct_add, dotProduct_comm a b]; ring
  rw [this]; nlinarith

private lemma constr_row_cs_aux {m : ℕ} (a x : Fin m → ℝ) :
    (∑ j, a j * x j) ^ 2 ≤ (∑ j, |a j|) * ∑ j, |a j| * x j ^ 2 := by
  have h1 : (∑ j, a j * x j) ^ 2 ≤ (∑ j, Real.sqrt |a j| * (Real.sqrt |a j| * |x j|)) ^ 2 := by
    rw [← sq_abs (∑ j, a j * x j)]
    apply pow_le_pow_left₀ (abs_nonneg _)
    refine (Finset.abs_sum_le_sum_abs _ _).trans (le_of_eq ?_)
    refine Finset.sum_congr rfl fun j _ => ?_
    rw [← mul_assoc, Real.mul_self_sqrt (abs_nonneg _), abs_mul]
  refine h1.trans ?_
  refine (Finset.sum_mul_sq_le_sq_mul_sq Finset.univ _ _).trans (le_of_eq ?_)
  congr 1
  · refine Finset.sum_congr rfl fun j _ => ?_
    rw [Real.sq_sqrt (abs_nonneg _)]
  · refine Finset.sum_congr rfl fun j _ => ?_
    rw [mul_pow, Real.sq_sqrt (abs_nonneg _), sq_abs]

/-- **CONSTR-01:** If the reduced system `A = Cᵀ K C` is `μ`-coercive (`μ > 0`),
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
  intro u_star r
  have hA : r = Matrix.mulVec (C.transpose * K * C) (q_star - q_hat) := by
    rw [Matrix.mulVec_sub, heq]
    simp only [r, Matrix.mulVec_sub, Matrix.mulVec_add, ← Matrix.mulVec_mulVec]
    abel
  set e : Fin m → ℝ := q_star - q_hat with he
  have hee : 0 ≤ e ⬝ᵥ e := by simpa [dotProduct, sq] using Finset.sum_nonneg (fun i _ => sq_nonneg (e i))
  have h1 : μ * (e ⬝ᵥ e) ≤ Real.sqrt (e ⬝ᵥ e) * Real.sqrt (r ⬝ᵥ r) := by
    have := hcoerc e
    rw [← hA] at this
    exact this.trans (constr_cs_aux e r)
  have hne := Real.sq_sqrt hee
  have h2 : μ * Real.sqrt (e ⬝ᵥ e) ≤ Real.sqrt (r ⬝ᵥ r) := by
    rcases (Real.sqrt_nonneg (e ⬝ᵥ e)).eq_or_lt with h | h
    · rw [← h]; simp
    · have h1' : μ * (Real.sqrt (e ⬝ᵥ e) * Real.sqrt (e ⬝ᵥ e)) ≤
          Real.sqrt (e ⬝ᵥ e) * Real.sqrt (r ⬝ᵥ r) := by
        rw [Real.mul_self_sqrt hee]; exact h1
      have : Real.sqrt (e ⬝ᵥ e) * (μ * Real.sqrt (e ⬝ᵥ e)) ≤
          Real.sqrt (e ⬝ᵥ e) * Real.sqrt (r ⬝ᵥ r) := by linarith
      exact le_of_mul_le_mul_left this h
  have h3 : Real.sqrt (e ⬝ᵥ e) ≤ Real.sqrt (r ⬝ᵥ r) / μ := by
    rw [le_div_iff₀ hμ]; linarith
  have h4 : Real.sqrt ((Matrix.mulVec C e) ⬝ᵥ (Matrix.mulVec C e)) ≤ Lc * Real.sqrt (e ⬝ᵥ e) := by
    apply Real.sqrt_le_iff.mpr
    refine ⟨by positivity, ?_⟩
    calc _ ≤ Lc ^ 2 * (e ⬝ᵥ e) := hCnorm e
      _ = _ := by rw [mul_pow, hne]
  have h5 : u_star - u_hat = Matrix.mulVec C e + (Matrix.mulVec C q_hat + u_p - u_hat) := by
    simp only [u_star, he, Matrix.mulVec_sub]; abel
  rw [h5]
  refine (constr_tri_aux _ _).trans ?_
  gcongr
  exact h4.trans (mul_le_mul_of_nonneg_left h3 hLc)

/-- **CONSTR-02:** Schur / Hölder operator 2-norm bound for `constrained.rs`:
for any real `n × m` matrix `C` with column 1-norms bounded by `c1 ≥ 0` and
row 1-norms bounded by `cinf ≥ 0`, `‖C x‖₂² ≤ c1 * cinf * ‖x‖₂²`. -/
theorem matrix_two_norm_le_one_inf_bound
    {n m : ℕ} (C : Matrix (Fin n) (Fin m) ℝ) {c1 cinf : ℝ}
    (hc1_nn : 0 ≤ c1) (hcinf_nn : 0 ≤ cinf)
    (hc1 : ∀ j : Fin m, ∑ i : Fin n, |C i j| ≤ c1)
    (hcinf : ∀ i : Fin n, ∑ j : Fin m, |C i j| ≤ cinf) :
    ∀ x : Fin m → ℝ,
      (Matrix.mulVec C x) ⬝ᵥ (Matrix.mulVec C x) ≤ c1 * cinf * (x ⬝ᵥ x) := by
  intro x
  have _ := hc1_nn
  have hrow : ∀ i : Fin n, (Matrix.mulVec C x i) ^ 2 ≤ cinf * ∑ j, |C i j| * x j ^ 2 := by
    intro i
    have := constr_row_cs_aux (fun j => C i j) x
    refine this.trans ?_
    refine mul_le_mul_of_nonneg_right (hcinf i) (Finset.sum_nonneg fun j _ => by positivity)
  calc (Matrix.mulVec C x) ⬝ᵥ (Matrix.mulVec C x)
      = ∑ i, (Matrix.mulVec C x i) ^ 2 := by
        simp [dotProduct, sq]
    _ ≤ ∑ i, cinf * ∑ j, |C i j| * x j ^ 2 := Finset.sum_le_sum fun i _ => hrow i
    _ = cinf * ∑ j, (∑ i, |C i j|) * x j ^ 2 := by
        rw [← Finset.mul_sum, Finset.sum_comm]
        congr 1
        refine Finset.sum_congr rfl fun j _ => ?_
        rw [Finset.sum_mul]
    _ ≤ cinf * ∑ j, c1 * x j ^ 2 :=
        mul_le_mul_of_nonneg_left (Finset.sum_le_sum fun j _ =>
          mul_le_mul_of_nonneg_right (hc1 j) (sq_nonneg _)) hcinf_nn
    _ = c1 * cinf * (x ⬝ᵥ x) := by
        simp only [dotProduct, ← Finset.mul_sum, sq]
        ring

/-- **CONSTR-03:** Gram-Gershgorin operator 2-norm bound for `constrained.rs`:
for any real `n × m` matrix `C`, if every row 1-norm of `Cᵀ C` is at most `g ≥ 0`,
then `‖C x‖₂² ≤ g * ‖x‖₂²` for every `x`. -/
theorem matrix_two_norm_le_gram_gershgorin
    {n m : ℕ} (C : Matrix (Fin n) (Fin m) ℝ) {g : ℝ}
    (hg_nn : 0 ≤ g)
    (hg : ∀ a : Fin m, ∑ b : Fin m, |(C.transpose * C) a b| ≤ g) :
    ∀ x : Fin m → ℝ,
      (Matrix.mulVec C x) ⬝ᵥ (Matrix.mulVec C x) ≤ g * (x ⬝ᵥ x) := by
  intro x
  have _h0 := hg_nn
  set G := C.transpose * C with hG
  have hsym : ∀ a b, G a b = G b a := by
    intro a b
    simp [hG, Matrix.mul_apply, mul_comm]
  have h1 : (Matrix.mulVec C x) ⬝ᵥ (Matrix.mulVec C x) = ∑ a, ∑ b, x a * G a b * x b := by
    have : (Matrix.mulVec C x) ⬝ᵥ (Matrix.mulVec C x) = x ⬝ᵥ (G.mulVec x) := by
      rw [hG, ← Matrix.mulVec_mulVec, Matrix.dotProduct_mulVec, dotProduct_comm, Matrix.mulVec_transpose]
    rw [this]
    simp only [dotProduct, Matrix.mulVec, Finset.mul_sum]
    refine Finset.sum_congr rfl fun a _ => Finset.sum_congr rfl fun b _ => ?_
    ring
  have h2 : ∀ a b, x a * G a b * x b ≤ |G a b| * ((x a ^ 2 + x b ^ 2) / 2) := by
    intro a b
    have h3 : x a * G a b * x b ≤ |G a b| * (|x a| * |x b|) := by
      calc x a * G a b * x b ≤ |x a * G a b * x b| := le_abs_self _
        _ = |G a b| * (|x a| * |x b|) := by rw [abs_mul, abs_mul]; ring
    have h4 : |x a| * |x b| ≤ (x a ^ 2 + x b ^ 2) / 2 := by
      nlinarith [sq_abs (x a), sq_abs (x b), sq_nonneg (|x a| - |x b|)]
    exact h3.trans (mul_le_mul_of_nonneg_left h4 (abs_nonneg _))
  have h5 : ∑ a, ∑ b, |G a b| * ((x a ^ 2 + x b ^ 2) / 2)
      = (∑ a, (∑ b, |G a b|) * x a ^ 2) / 2 + (∑ a, ∑ b, |G a b| * x b ^ 2) / 2 := by
    have key : ∀ a, ∑ b, |G a b| * ((x a ^ 2 + x b ^ 2) / 2)
        = ((∑ b, |G a b|) * x a ^ 2) / 2 + (∑ b, |G a b| * x b ^ 2) / 2 := by
      intro a
      rw [Finset.sum_mul, Finset.sum_div, Finset.sum_div, ← Finset.sum_add_distrib]
      refine Finset.sum_congr rfl fun b _ => ?_
      ring
    rw [Finset.sum_congr rfl (fun a _ => key a), Finset.sum_add_distrib, ← Finset.sum_div,
      ← Finset.sum_div]
  have h6 : ∑ a, ∑ b, |G a b| * x b ^ 2 = ∑ a, (∑ b, |G a b|) * x a ^ 2 := by
    rw [Finset.sum_comm]
    refine Finset.sum_congr rfl fun a _ => ?_
    rw [Finset.sum_mul]
    refine Finset.sum_congr rfl fun b _ => ?_
    rw [hsym]
  have h7 : ∑ a, (∑ b, |G a b|) * x a ^ 2 ≤ g * (x ⬝ᵥ x) := by
    rw [dotProduct, Finset.mul_sum]
    refine Finset.sum_le_sum fun a _ => ?_
    rw [pow_two, ← mul_assoc]
    nlinarith [hg a, mul_self_nonneg (x a)]
  calc _ = ∑ a, ∑ b, x a * G a b * x b := h1
    _ ≤ ∑ a, ∑ b, |G a b| * ((x a ^ 2 + x b ^ 2) / 2) :=
        Finset.sum_le_sum fun a _ => Finset.sum_le_sum fun b _ => h2 a b
    _ ≤ g * (x ⬝ᵥ x) := by rw [h5, h6]; linarith

/-- **CONSTR-04:** Congruence of the symmetric part and quadratic form under the
constraint reduction `A = Cᵀ K C`: `½ (A + Aᵀ) = Cᵀ S C` and
`xᵀ A x = (C x)ᵀ K (C x)` for every `x`. -/
theorem reduced_system_sympart_and_quad_identity
    {n m : ℕ} (K : Matrix (Fin n) (Fin n) ℝ) (C : Matrix (Fin n) (Fin m) ℝ) :
    let S : Matrix (Fin n) (Fin n) ℝ := (1 / 2 : ℝ) • (K + K.transpose)
    let A : Matrix (Fin m) (Fin m) ℝ := C.transpose * K * C
    ((1 / 2 : ℝ) • (A + A.transpose) = C.transpose * S * C) ∧
    (∀ x : Fin m → ℝ,
      x ⬝ᵥ Matrix.mulVec A x = (Matrix.mulVec C x) ⬝ᵥ Matrix.mulVec K (Matrix.mulVec C x)) := by
  dsimp only
  constructor
  · have hAt : (C.transpose * K * C).transpose = C.transpose * K.transpose * C := by
      simp [Matrix.transpose_mul, Matrix.transpose_transpose, Matrix.mul_assoc]
    rw [hAt]
    simp [Matrix.mul_add, Matrix.add_mul, Matrix.mul_smul, Matrix.smul_mul,
      Matrix.mul_assoc]
  · intro x
    calc
      x ⬝ᵥ Matrix.mulVec (C.transpose * K * C) x
          = x ⬝ᵥ Matrix.mulVec C.transpose (Matrix.mulVec (K * C) x) := by
              rw [Matrix.mul_assoc, ← Matrix.mulVec_mulVec]
      _ = x ⬝ᵥ Matrix.mulVec C.transpose (Matrix.mulVec K (Matrix.mulVec C x)) := by
              rw [← Matrix.mulVec_mulVec]
      _ = (Matrix.mulVec C x) ⬝ᵥ Matrix.mulVec K (Matrix.mulVec C x) := by
              rw [Matrix.dotProduct_mulVec, Matrix.vecMul_transpose, Matrix.mulVec_mulVec]

end Certify
