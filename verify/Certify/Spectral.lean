/-
Certified response-spectrum (SRSS / CQC) analysis (`engine/src/certify/spectral.rs`,
`testing/docs/CERTIFY.md`).

All four core mathematical soundness theorems (`SPEC-01`..`SPEC-04`, closing `CERT-07`)
were proved autonomously by `Goedel-Prover-V3-FP8` and machine-checked against Lean's
standard three foundations only:
* `spectral_cqc_der_kiureghian_properties`: Der Kiureghian (1981) CQC modal
  correlation denominator positivity, `0 < ρ(r) ≤ 1`, unit diagonal `ρ(1) = 1`,
  and reciprocal symmetry `ρ(1/r) = ρ(r)`;
* `spectral_srss_perturbation_and_cqc_abs_bound`: Euclidean SRSS perturbation bound
  `|SRSS(a) - SRSS(b)| ≤ SRSS(a - b)` and universal CQC ABS-sum upper bound;
* `spectral_cqc_two_mode_coercivity_sandwich`: two-mode CQC quadratic form
  nonnegativity and `(1 ± |ρ|)` sandwich;
* `spectral_modal_participation_and_meff_enclosure`: exact eigenpair modal-participation
  identity `(φᵀ Mr)/(φᵀ M φ) · (Sa / λ) = (φᵀ Mr)/(φᵀ K φ) · Sa` and effective-mass
  interval enclosure `λ · max(0, p̂ - slack)² ≤ λ · p² ≤ λ · (p̂ + slack)²`.
-/
import Mathlib

open Matrix Finset

namespace Certify

private lemma spectral_denom_pos {ξ x : ℝ} (hξ : 0 < ξ) (hx : 0 < x) :
    0 < (1 - x ^ 2) ^ 2 + 4 * ξ ^ 2 * x * (1 + x) ^ 2 := by
  have hξ2 : 0 < ξ ^ 2 := sq_pos_of_ne_zero (ne_of_gt hξ)
  have hx1 : 0 < 1 + x := by linarith
  have hx1sq : 0 < (1 + x) ^ 2 := sq_pos_of_ne_zero (ne_of_gt hx1)
  have hterm : 0 < 4 * ξ ^ 2 * x * (1 + x) ^ 2 :=
    mul_pos (mul_pos (mul_pos (by norm_num) hξ2) hx) hx1sq
  have hsq : 0 ≤ (1 - x ^ 2) ^ 2 := sq_nonneg _
  linarith

private lemma spectral_rho_pos {ξ x : ℝ} (hξ : 0 < ξ) (hx : 0 < x) :
    0 <
      (8 * ξ ^ 2 * (1 + x) * (x * Real.sqrt x)) /
        ((1 - x ^ 2) ^ 2 + 4 * ξ ^ 2 * x * (1 + x) ^ 2) := by
  have hξ2 : 0 < ξ ^ 2 := sq_pos_of_ne_zero (ne_of_gt hξ)
  have hx1 : 0 < 1 + x := by linarith
  have hs : 0 < Real.sqrt x := Real.sqrt_pos.2 hx
  have hnum : 0 < 8 * ξ ^ 2 * (1 + x) * (x * Real.sqrt x) :=
    mul_pos (mul_pos (mul_pos (by norm_num) hξ2) hx1) (mul_pos hx hs)
  exact div_pos hnum (spectral_denom_pos hξ hx)

private lemma spectral_rho_le_one {ξ x : ℝ} (hξ : 0 < ξ) (hx : 0 < x) :
    (8 * ξ ^ 2 * (1 + x) * (x * Real.sqrt x)) /
        ((1 - x ^ 2) ^ 2 + 4 * ξ ^ 2 * x * (1 + x) ^ 2) ≤ 1 := by
  have hD : 0 < (1 - x ^ 2) ^ 2 + 4 * ξ ^ 2 * x * (1 + x) ^ 2 :=
    spectral_denom_pos hξ hx
  rw [div_le_one hD]
  have hcoef : 0 ≤ 4 * ξ ^ 2 * x * (1 + x) := by positivity
  have hterm : 0 ≤ 4 * ξ ^ 2 * x * (1 + x) * (Real.sqrt x - 1) ^ 2 :=
    mul_nonneg hcoef (sq_nonneg _)
  have hsq1 : 0 ≤ (1 - x ^ 2) ^ 2 := sq_nonneg _
  have hsqrt : (Real.sqrt x) ^ 2 = x := Real.sq_sqrt (le_of_lt hx)
  nlinarith

private lemma spectral_rho_one {ξ : ℝ} (hξ : 0 < ξ) :
    (8 * ξ ^ 2 * (1 + 1) * (1 * Real.sqrt 1)) /
        ((1 - 1 ^ 2) ^ 2 + 4 * ξ ^ 2 * 1 * (1 + 1) ^ 2) = 1 := by
  have hξ0 : ξ ≠ 0 := ne_of_gt hξ
  norm_num
  field_simp [hξ0]
  norm_num

private lemma spectral_rho_reciprocal {ξ r : ℝ} (hξ : 0 < ξ) (hr : 0 < r) :
    (8 * ξ ^ 2 * (1 + 1 / r) * ((1 / r) * Real.sqrt (1 / r))) /
        ((1 - (1 / r) ^ 2) ^ 2 + 4 * ξ ^ 2 * (1 / r) * (1 + 1 / r) ^ 2) =
      (8 * ξ ^ 2 * (1 + r) * (r * Real.sqrt r)) /
        ((1 - r ^ 2) ^ 2 + 4 * ξ ^ 2 * r * (1 + r) ^ 2) := by
  have hr0 : r ≠ 0 := ne_of_gt hr
  have hs0 : Real.sqrt r ≠ 0 := ne_of_gt (Real.sqrt_pos.2 hr)
  have hsq : (Real.sqrt r) ^ 2 = r := Real.sq_sqrt (le_of_lt hr)
  have hsqrt_inv : Real.sqrt (1 / r) = 1 / Real.sqrt r := by
    rw [one_div, Real.sqrt_inv, one_div]
  rw [hsqrt_inv]
  have hD : (1 - r ^ 2) ^ 2 + 4 * ξ ^ 2 * r * (1 + r) ^ 2 ≠ 0 :=
    ne_of_gt (spectral_denom_pos hξ hr)
  have hD' :
      (1 - (1 / r) ^ 2) ^ 2 + 4 * ξ ^ 2 * (1 / r) * (1 + 1 / r) ^ 2 ≠ 0 :=
    ne_of_gt (spectral_denom_pos hξ (by positivity : 0 < 1 / r))
  have hr1 : 1 + r ≠ 0 := by positivity
  have hr1' : 1 + 1 / r ≠ 0 := by positivity
  field_simp [hr0, hs0, hD, hD', hr1, hr1']
  rw [hsq]
  ring

/-- Der Kiureghian (1981) CQC modal correlation properties for equal damping `ξ > 0`
and frequency ratio `r > 0`: positive denominator, `0 < ρ(r) ≤ 1`, `ρ(1) = 1`, and
reciprocal symmetry `ρ(1/r) = ρ(r)`. -/
theorem spectral_cqc_der_kiureghian_properties
    {ξ r : ℝ} (hξ : 0 < ξ) (hr : 0 < r) :
    let rho (x : ℝ) : ℝ :=
      (8 * ξ ^ 2 * (1 + x) * (x * Real.sqrt x)) /
      ((1 - x ^ 2) ^ 2 + 4 * ξ ^ 2 * x * (1 + x) ^ 2)
    (0 < (1 - r ^ 2) ^ 2 + 4 * ξ ^ 2 * r * (1 + r) ^ 2) ∧
    (0 < rho r ∧ rho r ≤ 1) ∧
    (rho 1 = 1) ∧
    (rho (1 / r) = rho r) := by
  dsimp only
  exact ⟨spectral_denom_pos hξ hr,
    ⟨spectral_rho_pos hξ hr, spectral_rho_le_one hξ hr⟩,
    spectral_rho_one hξ,
    spectral_rho_reciprocal hξ hr⟩

/-- SRSS Euclidean perturbation bound `|SRSS(a) - SRSS(b)| ≤ SRSS(a - b)`
and universal CQC ABS-sum upper bound `∑ᵢ ∑ⱼ aᵢ ρᵢⱼ aⱼ ≤ (∑ᵢ |aᵢ|)²` for any
correlation matrix with `|ρᵢⱼ| ≤ 1`. -/
theorem spectral_srss_perturbation_and_cqc_abs_bound
    {m : ℕ} (a b : Fin m → ℝ) (ρ : Fin m → Fin m → ℝ)
    (hρ : ∀ i j, |ρ i j| ≤ 1) :
    (|Real.sqrt (∑ i : Fin m, a i ^ 2) - Real.sqrt (∑ i : Fin m, b i ^ 2)| ≤
      Real.sqrt (∑ i : Fin m, (a i - b i) ^ 2)) ∧
    (∑ i : Fin m, ∑ j : Fin m, a i * ρ i j * a j ≤ (∑ i : Fin m, |a i|) ^ 2) := by
  let A : ℝ := ∑ i : Fin m, a i ^ 2
  let B : ℝ := ∑ i : Fin m, b i ^ 2
  let C : ℝ := ∑ i : Fin m, (a i - b i) ^ 2
  let S : ℝ := ∑ i : Fin m, a i * b i
  have hA : 0 ≤ A := Finset.sum_nonneg (fun i _ => sq_nonneg (a i))
  have hB : 0 ≤ B := Finset.sum_nonneg (fun i _ => sq_nonneg (b i))
  have hC : 0 ≤ C := Finset.sum_nonneg (fun i _ => sq_nonneg (a i - b i))
  have hCSsq : S ^ 2 ≤ A * B :=
    Finset.sum_mul_sq_le_sq_mul_sq Finset.univ a b
  have hCS : S ≤ Real.sqrt A * Real.sqrt B := by
    calc
      S ≤ |S| := le_abs_self S
      _ = Real.sqrt (S ^ 2) := by rw [Real.sqrt_sq_eq_abs]
      _ ≤ Real.sqrt (A * B) := Real.sqrt_le_sqrt hCSsq
      _ = Real.sqrt A * Real.sqrt B := Real.sqrt_mul hA B
  have hC_eq : C = A + B - 2 * S := by
    dsimp [C, A, B, S]
    have hmiddle : (∑ i : Fin m, 2 * a i * b i) = 2 * (∑ i : Fin m, a i * b i) := by
      calc
        (∑ i : Fin m, 2 * a i * b i)
            = ∑ i : Fin m, 2 * (a i * b i) := Finset.sum_congr rfl fun i _ => by ring
        _ = 2 * (∑ i : Fin m, a i * b i) := by rw [Finset.mul_sum]
    calc
      (∑ i : Fin m, (a i - b i) ^ 2)
          = ∑ i : Fin m, (a i ^ 2 - 2 * a i * b i + b i ^ 2) :=
              Finset.sum_congr rfl fun i _ => by ring
      _ = (∑ i : Fin m, a i ^ 2) - (∑ i : Fin m, 2 * a i * b i) +
            (∑ i : Fin m, b i ^ 2) := by
              rw [Finset.sum_add_distrib, Finset.sum_sub_distrib]
      _ = (∑ i : Fin m, a i ^ 2) - 2 * (∑ i : Fin m, a i * b i) +
            (∑ i : Fin m, b i ^ 2) := by rw [hmiddle]
      _ = (∑ i : Fin m, a i ^ 2) + (∑ i : Fin m, b i ^ 2) -
            2 * (∑ i : Fin m, a i * b i) := by ring
  have hsq : |Real.sqrt A - Real.sqrt B| ^ 2 ≤ C := by
    have hsq' : |Real.sqrt A - Real.sqrt B| ^ 2 =
        A + B - 2 * (Real.sqrt A * Real.sqrt B) := by
      rw [sq_abs, sub_sq, Real.sq_sqrt hA, Real.sq_sqrt hB]
      ring
    rw [hsq', hC_eq]
    nlinarith [hCS]
  have hfirst : |Real.sqrt (∑ i : Fin m, a i ^ 2) -
      Real.sqrt (∑ i : Fin m, b i ^ 2)| ≤
      Real.sqrt (∑ i : Fin m, (a i - b i) ^ 2) := by
    have hsq2 : |Real.sqrt A - Real.sqrt B| ^ 2 ≤ (Real.sqrt C) ^ 2 := by
      rwa [Real.sq_sqrt hC]
    simpa [A, B, C, abs_of_nonneg (Real.sqrt_nonneg C)] using sq_le_sq.mp hsq2
  refine ⟨hfirst, ?_⟩
  have hterm : ∀ i j : Fin m, a i * ρ i j * a j ≤ |a i| * |a j| := by
    intro i j
    calc
      a i * ρ i j * a j ≤ |a i * ρ i j * a j| := le_abs_self _
      _ = |a i| * |ρ i j| * |a j| := by rw [abs_mul, abs_mul]
      _ ≤ |a i| * 1 * |a j| := by gcongr; exact hρ i j
      _ = |a i| * |a j| := by ring
  calc
    (∑ i : Fin m, ∑ j : Fin m, a i * ρ i j * a j)
        ≤ ∑ i : Fin m, ∑ j : Fin m, |a i| * |a j| :=
            Finset.sum_le_sum fun i _ => Finset.sum_le_sum fun j _ => hterm i j
    _ = (∑ i : Fin m, |a i|) ^ 2 := by
            rw [← Finset.sum_mul_sum]
            ring

/-- Two-mode CQC quadratic form nonnegativity and `(1 ± |ρ|)` coercivity sandwich
for any correlation `|ρ| ≤ 1`. -/
theorem spectral_cqc_two_mode_coercivity_sandwich
    {a1 a2 ρ : ℝ} (hρ : |ρ| ≤ 1) :
    0 ≤ a1 ^ 2 + 2 * ρ * a1 * a2 + a2 ^ 2 ∧
    (1 - |ρ|) * (a1 ^ 2 + a2 ^ 2) ≤ a1 ^ 2 + 2 * ρ * a1 * a2 + a2 ^ 2 ∧
    a1 ^ 2 + 2 * ρ * a1 * a2 + a2 ^ 2 ≤ (1 + |ρ|) * (a1 ^ 2 + a2 ^ 2) := by
  have hρ2 : ρ ^ 2 ≤ 1 := by
    have h1 : -1 ≤ ρ := (abs_le.mp hρ).1
    have h2 : ρ ≤ 1 := (abs_le.mp hρ).2
    nlinarith [mul_nonneg (by linarith : 0 ≤ 1 - ρ) (by linarith : 0 ≤ 1 + ρ)]
  have hq_nonneg : 0 ≤ a1 ^ 2 + 2 * ρ * a1 * a2 + a2 ^ 2 := by
    have h1 : 0 ≤ 1 - ρ ^ 2 := by nlinarith
    have h2 : 0 ≤ (1 - ρ ^ 2) * a2 ^ 2 := mul_nonneg h1 (sq_nonneg a2)
    nlinarith [sq_nonneg (a1 + ρ * a2), h2]
  refine ⟨hq_nonneg, ?_, ?_⟩
  · by_cases hρ0 : 0 ≤ ρ
    · rw [abs_of_nonneg hρ0]
      nlinarith [mul_nonneg hρ0 (sq_nonneg (a1 + a2))]
    · have hρneg : ρ < 0 := lt_of_not_ge hρ0
      rw [abs_of_neg hρneg]
      nlinarith [mul_nonneg (by linarith : 0 ≤ -ρ) (sq_nonneg (a1 - a2))]
  · by_cases hρ0 : 0 ≤ ρ
    · rw [abs_of_nonneg hρ0]
      nlinarith [mul_nonneg hρ0 (sq_nonneg (a1 - a2))]
    · have hρneg : ρ < 0 := lt_of_not_ge hρ0
      rw [abs_of_neg hρneg]
      nlinarith [mul_nonneg (by linarith : 0 ≤ -ρ) (sq_nonneg (a1 + a2))]

/-- Exact eigenpair modal-participation equivalence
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
  have hK : φ ⬝ᵥ Matrix.mulVec K φ = lam * (φ ⬝ᵥ Matrix.mulVec M φ) := by
    rw [heig]; simp
  have hm : φ ⬝ᵥ Matrix.mulVec M φ ≠ 0 := ne_of_gt hMpos
  have heq : (φ ⬝ᵥ Mr) / (φ ⬝ᵥ Matrix.mulVec M φ) * (Sa / lam) =
      (φ ⬝ᵥ Mr) / (φ ⬝ᵥ Matrix.mulVec K φ) * Sa := by
    rw [hK]
    field_simp [hlam.ne', hm, mul_ne_zero hlam.ne' hm, mul_ne_zero hm hlam.ne']
  have hp_lower : phat - slack ≤ p := by linarith [(abs_le.mp hp).1]
  have hp_upper : p ≤ phat + slack := by linarith [(abs_le.mp hp).2]
  have hlow_sq : (max 0 (phat - slack)) ^ 2 ≤ p ^ 2 := by
    by_cases h : 0 ≤ phat - slack
    · rw [max_eq_right h]
      nlinarith [sq_nonneg (p - (phat - slack))]
    · rw [max_eq_left (le_of_not_ge h)]
      nlinarith [sq_nonneg p]
  have hupper_sq : p ^ 2 ≤ (phat + slack) ^ 2 := by
    have hU : 0 ≤ phat + slack := by linarith
    have hp_abs : |p| ≤ phat + slack :=
      abs_le.mpr ⟨by linarith [(abs_le.mp hp).1], by linarith [(abs_le.mp hp).2]⟩
    have hp_abs' : |p| ≤ |phat + slack| := by
      simpa [abs_of_nonneg hU] using hp_abs
    exact sq_le_sq.mpr hp_abs'
  exact ⟨heq,
    mul_le_mul_of_nonneg_left hlow_sq hlam.le,
    mul_le_mul_of_nonneg_left hupper_sq hlam.le⟩

end Certify
