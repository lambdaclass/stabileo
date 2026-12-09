/-
Certified P-Delta (second-order) displacements and stability margin
(`engine/src/certify/pdelta.rs`, `testing/docs/CERTIFY.md`).

Core mathematical soundness theorems proved autonomously by `Goedel-Prover-V3-FP8`
and machine-checked against Lean's standard axioms only:
* `pdelta_amplification_coercivity_bound` (`CERT-01`): AISC/Eurocode second-order
  stiffness retention `(1 - λ/λ_cr) xᵀ K x ≤ xᵀ (K - λ N) x`;
* `pdelta_coercive_jacobian_norm_bound` (`CERT-02`): coercivity `xᵀ J x ≥ μ ‖x‖₂²`
  (no symmetry required) gives `‖J x‖₂ ≥ μ ‖x‖₂` and the a posteriori Newton-step
  bound `‖x‖₂ ≤ ‖d‖₂ + ‖r - J d‖₂ / μ`;
* `pdelta_newton_kantorovich_quadratic_contraction` (`CERT-03`): when `4 γ η < 1`,
  `r = 2 η / (1 + √(1 - 4 γ η))` satisfies `0 < r < 1/(2γ)`, `η + γ r² = r`,
  strict contraction `2 γ r < 1`, and uniqueness on `[0, 1/(2γ))`;
* `pdelta_exact_solution_stability_margin` (`CERT-04`): `μ_A - β r > 0` certifies
  strict positive-definiteness of the exact second-order stiffness `K + K_G(u*)`;
* `pdelta_gram_certificate_sound`: bridges `Certify.coercive_of_gram` directly
  to the Newton-Kantorovich radius and second-order stability margin used in
  `engine/src/certify/pdelta.rs`.
-/
import Certify.Gram

open Matrix Finset

namespace Certify

open Certify.Interval

variable {n : ℕ}

private lemma pdelta_dotProduct_self_nonneg (x : Fin n → ℝ) :
    0 ≤ x ⬝ᵥ x := by
  simp only [dotProduct]
  exact Finset.sum_nonneg (fun i _ => mul_self_nonneg (x i))

private lemma pdelta_dotProduct_cauchy (x y : Fin n → ℝ) :
    (x ⬝ᵥ y) ^ 2 ≤ (x ⬝ᵥ x) * (y ⬝ᵥ y) := by
  simpa [dotProduct, pow_two] using
    Finset.sum_mul_sq_le_sq_mul_sq (Finset.univ : Finset (Fin n)) x y

private lemma pdelta_sqrt_dotProduct_add_le (d y : Fin n → ℝ) :
    Real.sqrt ((d + y) ⬝ᵥ (d + y)) ≤
      Real.sqrt (d ⬝ᵥ d) + Real.sqrt (y ⬝ᵥ y) := by
  have hA : 0 ≤ d ⬝ᵥ d := pdelta_dotProduct_self_nonneg d
  have hC : 0 ≤ y ⬝ᵥ y := pdelta_dotProduct_self_nonneg y
  have hcs : (d ⬝ᵥ y) ^ 2 ≤ (d ⬝ᵥ d) * (y ⬝ᵥ y) := pdelta_dotProduct_cauchy d y
  have hB_sq : (d ⬝ᵥ y) ^ 2 ≤
      (Real.sqrt (d ⬝ᵥ d) * Real.sqrt (y ⬝ᵥ y)) ^ 2 := by
    rw [mul_pow, Real.sq_sqrt hA, Real.sq_sqrt hC]
    exact hcs
  have hB_le : d ⬝ᵥ y ≤ Real.sqrt (d ⬝ᵥ d) * Real.sqrt (y ⬝ᵥ y) := by
    have hR : 0 ≤ Real.sqrt (d ⬝ᵥ d) * Real.sqrt (y ⬝ᵥ y) :=
      mul_nonneg (Real.sqrt_nonneg _) (Real.sqrt_nonneg _)
    have habs : |d ⬝ᵥ y| ≤ Real.sqrt (d ⬝ᵥ d) * Real.sqrt (y ⬝ᵥ y) := by
      simpa [abs_of_nonneg hR] using (sq_le_sq.mp hB_sq)
    exact le_trans (le_abs_self _) habs
  have hexpand : (d + y) ⬝ᵥ (d + y) = d ⬝ᵥ d + 2 * (d ⬝ᵥ y) + y ⬝ᵥ y := by
    rw [add_dotProduct, dotProduct_add, dotProduct_add, dotProduct_comm y d]
    ring
  have hsq : (d + y) ⬝ᵥ (d + y) ≤
      (Real.sqrt (d ⬝ᵥ d) + Real.sqrt (y ⬝ᵥ y)) ^ 2 := by
    rw [hexpand]
    nlinarith [hB_le, Real.sq_sqrt hA, Real.sq_sqrt hC]
  calc
    Real.sqrt ((d + y) ⬝ᵥ (d + y)) ≤
        Real.sqrt ((Real.sqrt (d ⬝ᵥ d) + Real.sqrt (y ⬝ᵥ y)) ^ 2) :=
      Real.sqrt_le_sqrt hsq
    _ = Real.sqrt (d ⬝ᵥ d) + Real.sqrt (y ⬝ᵥ y) :=
      Real.sqrt_sq (add_nonneg (Real.sqrt_nonneg _) (Real.sqrt_nonneg _))

/-- Second-order P-Delta stiffness retention and strict positive-definiteness
for any load factor `lam ∈ [0, lam_cr)` below a certified critical load factor `lam_cr`. -/
theorem pdelta_amplification_coercivity_bound
    (K N : Matrix (Fin n) (Fin n) ℝ) {lam lam_cr : ℝ}
    (hcr : 0 < lam_cr) (hlam0 : 0 ≤ lam) (hlam : lam < lam_cr)
    (hK : ∀ x : Fin n → ℝ, x ≠ 0 → 0 < x ⬝ᵥ Matrix.mulVec K x)
    (hN : ∀ x : Fin n → ℝ, 0 ≤ x ⬝ᵥ Matrix.mulVec N x)
    (hcrit : ∀ x : Fin n → ℝ, 0 ≤ x ⬝ᵥ Matrix.mulVec (K - lam_cr • N) x) :
    ∀ x : Fin n → ℝ, x ≠ 0 →
      (1 - lam / lam_cr) * (x ⬝ᵥ Matrix.mulVec K x) ≤ x ⬝ᵥ Matrix.mulVec (K - lam • N) x ∧
      0 < x ⬝ᵥ Matrix.mulVec (K - lam • N) x := by
  intro x hx
  let a : ℝ := x ⬝ᵥ Matrix.mulVec K x
  let b : ℝ := x ⬝ᵥ Matrix.mulVec N x
  have ha : 0 < a := by simpa [a] using hK x hx
  have hb : 0 ≤ b := by simpa [b] using hN x
  have hsub : ∀ c : ℝ, x ⬝ᵥ Matrix.mulVec (K - c • N) x = a - c * b := by
    intro c
    simp [a, b, Matrix.sub_mulVec, Matrix.smul_mulVec,
      dotProduct_sub, dotProduct_smul, smul_eq_mul]
  have hc0 : 0 ≤ x ⬝ᵥ Matrix.mulVec (K - lam_cr • N) x := hcrit x
  have hc : 0 ≤ a - lam_cr * b := by simpa [hsub lam_cr] using hc0
  have hle : lam_cr * b ≤ a := by linarith
  constructor
  · rw [hsub lam]
    have hle_div : b ≤ a / lam_cr := by
      rw [le_div_iff₀ hcr]
      simpa [mul_comm] using hle
    have hmul : lam * b ≤ (lam / lam_cr) * a := by
      calc
        lam * b ≤ lam * (a / lam_cr) := mul_le_mul_of_nonneg_left hle_div hlam0
        _ = (lam / lam_cr) * a := by ring
    nlinarith [hmul]
  · rw [hsub lam]
    have hlt : lam * b < a := by
      by_cases hb0 : b = 0
      · simp [hb0]
        exact ha
      · have hbpos : 0 < b := lt_of_le_of_ne hb (Ne.symm hb0)
        have h1 : lam * b < lam_cr * b := mul_lt_mul_of_pos_right hlam hbpos
        linarith
    linarith

/-- Coercivity `xᵀ J x ≥ μ ‖x‖₂²` (with `μ > 0`, no symmetry required)
implies both `‖J x‖₂ ≥ μ ‖x‖₂` and the a posteriori Newton-step bound
`‖x‖₂ ≤ ‖d‖₂ + ‖r - J d‖₂ / μ` whenever `J x = r`. -/
theorem pdelta_coercive_jacobian_norm_bound
    (J : Matrix (Fin n) (Fin n) ℝ) {μ : ℝ} (hμ : 0 < μ)
    (hcoerc : ∀ x : Fin n → ℝ, μ * (x ⬝ᵥ x) ≤ x ⬝ᵥ Matrix.mulVec J x) :
    (∀ x : Fin n → ℝ, μ ^ 2 * (x ⬝ᵥ x) ≤ Matrix.mulVec J x ⬝ᵥ Matrix.mulVec J x) ∧
    (∀ x d r : Fin n → ℝ, Matrix.mulVec J x = r →
      Real.sqrt (x ⬝ᵥ x) ≤
        Real.sqrt (d ⬝ᵥ d) +
        Real.sqrt ((r - Matrix.mulVec J d) ⬝ᵥ (r - Matrix.mulVec J d)) / μ) := by
  have key : ∀ A B C : ℝ, 0 ≤ A → 0 ≤ C → 0 < μ →
      μ * A ≤ B → B ^ 2 ≤ A * C → μ ^ 2 * A ≤ C := by
    intro A B C hA hC hμ hB hcs
    have hBnonneg : 0 ≤ B := le_trans (mul_nonneg hμ.le hA) hB
    have hBsq : (μ * A) ^ 2 ≤ B ^ 2 := by
      rw [sq_le_sq]
      rw [abs_of_nonneg (mul_nonneg hμ.le hA), abs_of_nonneg hBnonneg]
      exact hB
    have hmul : μ ^ 2 * A ^ 2 ≤ A * C := by
      calc
        μ ^ 2 * A ^ 2 = (μ * A) ^ 2 := by ring
        _ ≤ B ^ 2 := hBsq
        _ ≤ A * C := hcs
    rcases eq_or_lt_of_le hA with hA0 | hApos
    · subst A
      simpa using hC
    · have hmul' : A * (μ ^ 2 * A) ≤ A * C := by nlinarith [hmul]
      exact le_of_mul_le_mul_left hmul' hApos
  have hfirst : ∀ y : Fin n → ℝ,
      μ ^ 2 * (y ⬝ᵥ y) ≤ Matrix.mulVec J y ⬝ᵥ Matrix.mulVec J y := by
    intro y
    exact key (y ⬝ᵥ y) (y ⬝ᵥ Matrix.mulVec J y)
      (Matrix.mulVec J y ⬝ᵥ Matrix.mulVec J y)
      (pdelta_dotProduct_self_nonneg y)
      (pdelta_dotProduct_self_nonneg (Matrix.mulVec J y))
      hμ (hcoerc y) (pdelta_dotProduct_cauchy y (Matrix.mulVec J y))
  constructor
  · exact hfirst
  · intro x d r hx
    have hnormJ : ∀ y : Fin n → ℝ,
        μ * Real.sqrt (y ⬝ᵥ y) ≤
          Real.sqrt (Matrix.mulVec J y ⬝ᵥ Matrix.mulVec J y) := by
      intro y
      calc
        μ * Real.sqrt (y ⬝ᵥ y) = Real.sqrt (μ ^ 2 * (y ⬝ᵥ y)) := by
          rw [Real.sqrt_mul (sq_nonneg μ), Real.sqrt_sq hμ.le]
        _ ≤ Real.sqrt (Matrix.mulVec J y ⬝ᵥ Matrix.mulVec J y) :=
          Real.sqrt_le_sqrt (hfirst y)
    let y : Fin n → ℝ := x - d
    have hJy : Matrix.mulVec J y = r - Matrix.mulVec J d := by
      dsimp [y]
      rw [Matrix.mulVec_sub, hx]
    have hybound : Real.sqrt (y ⬝ᵥ y) ≤
        Real.sqrt ((r - Matrix.mulVec J d) ⬝ᵥ (r - Matrix.mulVec J d)) / μ := by
      have h := hnormJ y
      rw [hJy] at h
      rw [le_div_iff₀ hμ]
      nlinarith [h]
    have htri : Real.sqrt (x ⬝ᵥ x) ≤
        Real.sqrt (d ⬝ᵥ d) + Real.sqrt (y ⬝ᵥ y) := by
      have hx_eq : x = d + y := by
        ext i
        simp [y]
      rw [hx_eq]
      exact pdelta_sqrt_dotProduct_add_le d y
    linarith [htri, hybound]

/-- Quadratic Newton-Kantorovich scalar fixed-point, strict contraction,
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
  let γ : ℝ := β / μ
  let t : ℝ := Real.sqrt (1 - 4 * γ * η)
  let r : ℝ := 2 * η / (1 + t)
  change (0 < r ∧ r < 1 / (2 * γ)) ∧
    (η + γ * r ^ 2 = r) ∧
    (2 * γ * r < 1) ∧
    (∀ s : ℝ, 0 ≤ s → s < 1 / (2 * γ) → η + γ * s ^ 2 = s → s = r)
  have hγ : 0 < γ := by dsimp [γ]; positivity
  have hNK' : 4 * γ * η < 1 := by simpa [γ] using hNK
  have hdisc : 0 < 1 - 4 * γ * η := by linarith
  have ht_pos : 0 < t := by dsimp [t]; exact Real.sqrt_pos.2 hdisc
  have ht_sq : t ^ 2 = 1 - 4 * γ * η := by dsimp [t]; exact Real.sq_sqrt (le_of_lt hdisc)
  have hden : 0 < 1 + t := by linarith
  have h2γpos : 0 < 2 * γ := by positivity
  have hr_pos : 0 < r := by dsimp [r]; exact div_pos (by positivity) hden
  have hr_eq : r = (1 - t) / (2 * γ) := by
    dsimp [r]
    rw [div_eq_div_iff hden.ne' h2γpos.ne']
    nlinarith [ht_sq]
  have hr_lt : r < 1 / (2 * γ) := by
    rw [hr_eq]
    field_simp [h2γpos.ne']
    nlinarith [ht_pos]
  have hr_quad : η + γ * r ^ 2 = r := by
    rw [hr_eq]
    field_simp [hγ.ne', h2γpos.ne']
    nlinarith [ht_sq]
  have h2gr : 2 * γ * r < 1 := by
    rw [hr_eq]
    field_simp [hγ.ne']
    nlinarith [ht_pos]
  have huniq : ∀ s : ℝ, 0 ≤ s → s < 1 / (2 * γ) → η + γ * s ^ 2 = s → s = r := by
    intro s _hs0 hs_lt hs_eq
    have hfactor : (s - r) * (γ * (s + r) - 1) = 0 := by
      calc
        (s - r) * (γ * (s + r) - 1) = γ * s ^ 2 - s - (γ * r ^ 2 - r) := by ring
        _ = 0 := by linarith
    rcases mul_eq_zero.mp hfactor with hsr | hsum
    · linarith
    · have hs_mul : γ * s < 1 / 2 := by
        calc
          γ * s < γ * (1 / (2 * γ)) := mul_lt_mul_of_pos_left hs_lt hγ
          _ = 1 / 2 := by field_simp [hγ.ne']
      nlinarith
  exact ⟨⟨hr_pos, hr_lt⟩, hr_quad, h2gr, huniq⟩

/-- Stability-margin perturbation theorem for `engine/src/certify/pdelta.rs`:
`A₀` coercivity `μ_A` minus operator-norm perturbation bound `β r` certifies
strict positive-definiteness of the exact second-order state `A₀ + dA`. -/
theorem pdelta_exact_solution_stability_margin
    (A0 dA : Matrix (Fin n) (Fin n) ℝ) {μA β r : ℝ}
    (_hμA : 0 < μA) (hβ : 0 ≤ β) (hr : 0 ≤ r) (hmargin : 0 < μA - β * r)
    (hA0 : ∀ x : Fin n → ℝ, μA * (x ⬝ᵥ x) ≤ x ⬝ᵥ Matrix.mulVec A0 x)
    (hdA : ∀ x : Fin n → ℝ, Matrix.mulVec dA x ⬝ᵥ Matrix.mulVec dA x ≤ (β * r) ^ 2 * (x ⬝ᵥ x)) :
    (∀ x : Fin n → ℝ, (μA - β * r) * (x ⬝ᵥ x) ≤ x ⬝ᵥ Matrix.mulVec (A0 + dA) x) ∧
    (∀ x : Fin n → ℝ, x ≠ 0 → 0 < x ⬝ᵥ Matrix.mulVec (A0 + dA) x) := by
  have hβr : 0 ≤ β * r := mul_nonneg hβ hr
  have hdot_self_pos : ∀ x : Fin n → ℝ, x ≠ 0 → 0 < x ⬝ᵥ x := by
    intro x hx
    have hex : ∃ i : Fin n, x i ≠ 0 := by
      by_contra h
      simp only [not_exists, not_ne_iff] at h
      exact hx (funext h)
    rcases hex with ⟨i, hi⟩
    unfold dotProduct
    refine Finset.sum_pos' (fun j _ => mul_self_nonneg (x j)) ?_
    exact ⟨i, Finset.mem_univ i, by simpa [pow_two] using sq_pos_of_ne_zero hi⟩
  have hbound : ∀ x : Fin n → ℝ, -(β * r * (x ⬝ᵥ x)) ≤ x ⬝ᵥ Matrix.mulVec dA x := by
    intro x
    let s : ℝ := x ⬝ᵥ x
    let t : ℝ := x ⬝ᵥ Matrix.mulVec dA x
    have hs : 0 ≤ s := by simpa [s] using pdelta_dotProduct_self_nonneg x
    have hcs : t ^ 2 ≤ s * (Matrix.mulVec dA x ⬝ᵥ Matrix.mulVec dA x) := by
      simpa [s, t] using pdelta_dotProduct_cauchy x (Matrix.mulVec dA x)
    have hmul : s * (Matrix.mulVec dA x ⬝ᵥ Matrix.mulVec dA x) ≤ s * ((β * r) ^ 2 * s) :=
      mul_le_mul_of_nonneg_left (by simpa [s] using hdA x) hs
    have hsq : t ^ 2 ≤ (β * r * s) ^ 2 := by
      have hle := le_trans hcs hmul
      nlinarith
    have hβrs : 0 ≤ β * r * s := mul_nonneg hβr hs
    have habs : |t| ≤ β * r * s := by
      have h := sq_le_sq.mp hsq
      rwa [abs_of_nonneg hβrs] at h
    exact (abs_le.mp habs).1
  have hmain : ∀ x : Fin n → ℝ,
      (μA - β * r) * (x ⬝ᵥ x) ≤ x ⬝ᵥ Matrix.mulVec (A0 + dA) x := by
    intro x
    have hsum : x ⬝ᵥ Matrix.mulVec (A0 + dA) x =
        x ⬝ᵥ Matrix.mulVec A0 x + x ⬝ᵥ Matrix.mulVec dA x := by
      simp [Matrix.add_mulVec, dotProduct_add]
    rw [hsum]
    have h1 := hA0 x
    have h2 := hbound x
    nlinarith
  constructor
  · exact hmain
  · intro x hx
    have h1 := hmain x
    have hs := hdot_self_pos x hx
    have hprod : 0 < (μA - β * r) * (x ⬝ᵥ x) := mul_pos hmargin hs
    linarith

/-- End-to-end Gram/Gershgorin soundness bridge for `engine/src/certify/pdelta.rs`:
Gram certificates for the Jacobian `J` (`μ > 0`) and tangent stiffness `A₀` (`μ_A > 0`),
together with `4 (β/μ) η < 1` and `μ_A - β r > 0`, certify the Newton-step norm bound,
contraction & uniqueness radius `r`, and strict positive-definiteness of `A₀ + dA`. -/
theorem pdelta_gram_certificate_sound
    (J A0 dA : Matrix (Fin n) (Fin n) ℝ)
    -- Gram/Gershgorin certificate for Jacobian J
    (LJ : Matrix (Fin n) (Fin n) ℝ) (IRJ : Matrix (Fin n) (Fin n) Interval)
    (hRJ : ∀ i j, (symPart J - LJ * LJᵀ) i j ∈ᵢ IRJ i j)
    {μ : ℝ} (hμ0 : 0 < μ) (hμ : ∀ i, μ ≤ (IRJ i i).lo - ∑ j ∈ univ.erase i, mag (IRJ i j))
    -- Gram/Gershgorin certificate for tangent stiffness A0 = K + K_G(ũ)
    (LA : Matrix (Fin n) (Fin n) ℝ) (IRA : Matrix (Fin n) (Fin n) Interval)
    (hRA : ∀ i j, (symPart A0 - LA * LAᵀ) i j ∈ᵢ IRA i j)
    {μA : ℝ} (hμA0 : 0 < μA) (hμA : ∀ i, μA ≤ (IRA i i).lo - ∑ j ∈ univ.erase i, mag (IRA i j))
    -- Quadratic bound β and Newton-step bound η
    {β η : ℝ} (hβ : 0 < β) (hη : 0 < η) (hNK : 4 * (β / μ) * η < 1)
    (hmargin : 0 < μA - β * (2 * η / (1 + Real.sqrt (1 - 4 * (β / μ) * η))))
    (hdA : ∀ x : Fin n → ℝ,
      Matrix.mulVec dA x ⬝ᵥ Matrix.mulVec dA x ≤
        (β * (2 * η / (1 + Real.sqrt (1 - 4 * (β / μ) * η)))) ^ 2 * (x ⬝ᵥ x)) :
    let γ := β / μ
    let r := 2 * η / (1 + Real.sqrt (1 - 4 * γ * η))
    (∀ x d res : Fin n → ℝ, Matrix.mulVec J x = res →
      vnorm x ≤ vnorm d + vnorm (res - Matrix.mulVec J d) / μ) ∧
    (0 < r ∧ r < 1 / (2 * γ) ∧ η + γ * r ^ 2 = r ∧ 2 * γ * r < 1) ∧
    (∀ x : Fin n → ℝ, x ≠ 0 → 0 < x ⬝ᵥ Matrix.mulVec (A0 + dA) x) := by
  have hcoercJ : ∀ x : Fin n → ℝ, μ * (x ⬝ᵥ x) ≤ x ⬝ᵥ Matrix.mulVec J x := by
    intro x
    simpa [vnorm_sq_eq_dot] using coercive_of_gram J LJ IRJ hRJ hμ x
  have hcoercA : ∀ x : Fin n → ℝ, μA * (x ⬝ᵥ x) ≤ x ⬝ᵥ Matrix.mulVec A0 x := by
    intro x
    simpa [vnorm_sq_eq_dot] using coercive_of_gram A0 LA IRA hRA hμA x
  have hJ := (pdelta_coercive_jacobian_norm_bound J hμ0 hcoercJ).2
  have hK := pdelta_newton_kantorovich_quadratic_contraction hμ0 hβ hη hNK
  have hS := (pdelta_exact_solution_stability_margin A0 dA hμA0 hβ.le hK.1.1.le hmargin hcoercA hdA).2
  refine ⟨?_, ⟨hK.1.1, hK.1.2, hK.2.1, hK.2.2.1⟩, hS⟩
  intro x d res hJx
  have h := hJ x d res hJx
  simp only [vnorm, ← dotProduct_self_eq]
  exact h

end Certify
