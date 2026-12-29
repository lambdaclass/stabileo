/-
Certified harmonic (steady-state) response (`engine/src/certify/harmonic.rs`,
`testing/docs/CERTIFY.md`).

Core mathematical soundness theorems (with `HARM-01`, `HARM-02`, and `HARM-04`
proved autonomously by `Goedel-Prover-V3-FP8`) and end-to-end Gram/Gershgorin
bridge:
* `harmonic_shifted_coercivity_identity`: real-coordinate identity
  `Re((1 - i s) xᴴ (Kd + i ω C) x) = xrᵀ B(s) xr + xiᵀ B(s) xi`;
* `harmonic_rayleigh_shifted_matrix_formula`: exact Rayleigh-damped shifted
  matrix `B(s) = (1 + s ω a1) K - (ω² - s ω a0) M` and symmetry preservation;
* `harmonic_shifted_coercivity_lower_bound`: rotated coercivity lower bound
  `(μ / √(1 + s²))² ‖x‖₂² ≤ ‖(Kd + i ω C) x‖₂²` from `λ_min(B(s)) ≥ μ > 0`;
* `harmonic_aposteriori_error_and_amplitude_bound`: global complex 2-norm error
  bound `‖u* - ũ‖₂ ≤ ‖res‖₂ / μ_eff` and target-DOF amplitude enclosure;
* `harmonic_gram_certificate_sound`: end-to-end Gram + Gershgorin bridge
  justifying `harmonic.rs`'s real n×n shifted-matrix certificate.
-/
import Mathlib
import Certify.Gram

open Matrix Finset

namespace Certify

open Certify.Interval

variable {n : ℕ}

private lemma harmonic_dot_self_nonneg (v : Fin n → ℝ) : 0 ≤ v ⬝ᵥ v :=
  Finset.sum_nonneg fun i _ => mul_self_nonneg (v i)

/-- Real-coordinate identity for `Re((1 - i s) xᴴ (Kd + i ω C) x)` with
symmetric real matrices `Kd, C`, justifying `harmonic.rs`'s real n×n shifted
matrix `B(s) = Kd + s ω C`. -/
theorem harmonic_shifted_coercivity_identity
    (Kd C : Matrix (Fin n) (Fin n) ℝ)
    (hKd : Kd.transpose = Kd) (hC : C.transpose = C)
    (ω s : ℝ) (xr xi : Fin n → ℝ) :
    let yr := Matrix.mulVec Kd xr - ω • Matrix.mulVec C xi
    let yi := ω • Matrix.mulVec C xr + Matrix.mulVec Kd xi
    (xr ⬝ᵥ yr + xi ⬝ᵥ yi) + s * (xr ⬝ᵥ yi - xi ⬝ᵥ yr) =
      xr ⬝ᵥ Matrix.mulVec (Kd + (s * ω) • C) xr +
      xi ⬝ᵥ Matrix.mulVec (Kd + (s * ω) • C) xi := by
  have hdot_add : ∀ (x y z : Fin n → ℝ), x ⬝ᵥ (y + z) = x ⬝ᵥ y + x ⬝ᵥ z := by
    intro x y z
    simp only [dotProduct, Pi.add_apply, Finset.sum_add_distrib, mul_add]
  have hdot_sub : ∀ (x y z : Fin n → ℝ), x ⬝ᵥ (y - z) = x ⬝ᵥ y - x ⬝ᵥ z := by
    intro x y z
    simp only [dotProduct, Pi.sub_apply, Finset.sum_sub_distrib, mul_sub]
  have hdot_smul : ∀ (a : ℝ) (x y : Fin n → ℝ), x ⬝ᵥ (a • y) = a * (x ⬝ᵥ y) := by
    intro a x y
    simp only [dotProduct, Pi.smul_apply, Finset.mul_sum]
    apply Finset.sum_congr rfl
    intro i _
    ring
  have hKsym : xr ⬝ᵥ Matrix.mulVec Kd xi = xi ⬝ᵥ Matrix.mulVec Kd xr := by
    simp only [dotProduct, Matrix.mulVec]
    simp_rw [Finset.mul_sum]
    conv_lhs => rw [Finset.sum_comm]
    apply Finset.sum_congr rfl
    intro i _
    apply Finset.sum_congr rfl
    intro j _
    have hKij : Kd j i = Kd i j := by
      simpa [Matrix.transpose_apply] using congrFun (congrFun hKd i) j
    rw [hKij]
    ring
  have hCsym : xr ⬝ᵥ Matrix.mulVec C xi = xi ⬝ᵥ Matrix.mulVec C xr := by
    simp only [dotProduct, Matrix.mulVec]
    simp_rw [Finset.mul_sum]
    conv_lhs => rw [Finset.sum_comm]
    apply Finset.sum_congr rfl
    intro i _
    apply Finset.sum_congr rfl
    intro j _
    have hCij : C j i = C i j := by
      simpa [Matrix.transpose_apply] using congrFun (congrFun hC i) j
    rw [hCij]
    ring
  dsimp only
  simp only [Matrix.add_mulVec, Matrix.smul_mulVec, hdot_add, hdot_sub, hdot_smul]
  rw [hKsym, hCsym]
  ring

/-- Exact Rayleigh-damped shifted matrix identity
`B(s) = (K - ω² M) + s ω (a0 M + a1 K) = (1 + s ω a1) K - (ω² - s ω a0) M`
and symmetry preservation for `harmonic.rs`. -/
theorem harmonic_rayleigh_shifted_matrix_formula
    (K M : Matrix (Fin n) (Fin n) ℝ)
    (hK : K.transpose = K) (hM : M.transpose = M)
    (ω s a0 a1 : ℝ) :
    let Kd := K - (ω ^ 2) • M
    let C := a0 • M + a1 • K
    let Bs := Kd + (s * ω) • C
    (Bs = (1 + s * ω * a1) • K - (ω ^ 2 - s * ω * a0) • M) ∧
    (Bs.transpose = Bs) := by
  dsimp only
  have hEq :
      K - (ω ^ 2) • M + (s * ω) • (a0 • M + a1 • K)
        = (1 + s * ω * a1) • K - (ω ^ 2 - s * ω * a0) • M := by
    ext i j
    simp only [Matrix.add_apply, Matrix.sub_apply, Matrix.smul_apply, smul_eq_mul]
    ring
  constructor
  · exact hEq
  · calc
      (K - (ω ^ 2) • M + (s * ω) • (a0 • M + a1 • K)).transpose
          = ((1 + s * ω * a1) • K - (ω ^ 2 - s * ω * a0) • M).transpose := by
              rw [hEq]
      _ = (1 + s * ω * a1) • K - (ω ^ 2 - s * ω * a0) • M := by
              simp [hK, hM]
      _ = K - (ω ^ 2) • M + (s * ω) • (a0 • M + a1 • K) := hEq.symm

/-- Rotated coercivity lower bound: if `B(s) = Kd + s ω C` satisfies
`vᵀ B(s) v ≥ μ_s (v ⬝ᵥ v)` with `μ_s > 0`, then for every complex vector
`x = xr + i xi` and `y = (Kd + i ω C) x = yr + i yi`,
`(μ_s / √(1 + s²))² · (‖xr‖² + ‖xi‖²) ≤ ‖yr‖² + ‖yi‖²`. -/
theorem harmonic_shifted_coercivity_lower_bound
    (Kd C : Matrix (Fin n) (Fin n) ℝ)
    (hKd : Kd.transpose = Kd) (hC : C.transpose = C)
    {ω s μ_s : ℝ} (hμ : 0 < μ_s)
    (hcoerc : ∀ v : Fin n → ℝ, μ_s * (v ⬝ᵥ v) ≤ v ⬝ᵥ Matrix.mulVec (Kd + (s * ω) • C) v)
    (xr xi : Fin n → ℝ) :
    let yr := Matrix.mulVec Kd xr - ω • Matrix.mulVec C xi
    let yi := ω • Matrix.mulVec C xr + Matrix.mulVec Kd xi
    (μ_s / Real.sqrt (1 + s ^ 2)) ^ 2 * (xr ⬝ᵥ xr + xi ⬝ᵥ xi) ≤
      yr ⬝ᵥ yr + yi ⬝ᵥ yi := by
  dsimp only
  set yr : Fin n → ℝ := Matrix.mulVec Kd xr - ω • Matrix.mulVec C xi
  set yi : Fin n → ℝ := ω • Matrix.mulVec C xr + Matrix.mulVec Kd xi
  set p : Fin n → ℝ := xr - s • xi
  set q : Fin n → ℝ := xi + s • xr
  have hX_nonneg : 0 ≤ xr ⬝ᵥ xr + xi ⬝ᵥ xi :=
    add_nonneg (harmonic_dot_self_nonneg xr) (harmonic_dot_self_nonneg xi)
  have hY_nonneg : 0 ≤ yr ⬝ᵥ yr + yi ⬝ᵥ yi :=
    add_nonneg (harmonic_dot_self_nonneg yr) (harmonic_dot_self_nonneg yi)
  have h1s_pos : 0 < 1 + s ^ 2 := by positivity
  have hid := harmonic_shifted_coercivity_identity Kd C hKd hC ω s xr xi
  dsimp only at hid
  have hB_ge : μ_s * (xr ⬝ᵥ xr + xi ⬝ᵥ xi) ≤
      (xr ⬝ᵥ yr + xi ⬝ᵥ yi) + s * (xr ⬝ᵥ yi - xi ⬝ᵥ yr) := by
    rw [hid]
    linarith [hcoerc xr, hcoerc xi]
  have hlhs_eq : (xr ⬝ᵥ yr + xi ⬝ᵥ yi) + s * (xr ⬝ᵥ yi - xi ⬝ᵥ yr) =
      p ⬝ᵥ yr + q ⬝ᵥ yi := by
    simp only [p, q, dotProduct, Pi.sub_apply, Pi.add_apply, Pi.smul_apply, smul_eq_mul,
      Finset.mul_sum, ← Finset.sum_add_distrib, ← Finset.sum_sub_distrib]
    refine Finset.sum_congr rfl fun i _ => by ring
  have hpq_norm : p ⬝ᵥ p + q ⬝ᵥ q = (1 + s ^ 2) * (xr ⬝ᵥ xr + xi ⬝ᵥ xi) := by
    simp only [p, q, dotProduct, Pi.sub_apply, Pi.add_apply, Pi.smul_apply, smul_eq_mul,
      Finset.mul_sum, ← Finset.sum_add_distrib]
    refine Finset.sum_congr rfl fun i _ => by ring
  have hcs_p : (p ⬝ᵥ yr) ^ 2 ≤ (p ⬝ᵥ p) * (yr ⬝ᵥ yr) := by
    simpa [dotProduct, pow_two] using Finset.sum_mul_sq_le_sq_mul_sq Finset.univ p yr
  have hcs_q : (q ⬝ᵥ yi) ^ 2 ≤ (q ⬝ᵥ q) * (yi ⬝ᵥ yi) := by
    simpa [dotProduct, pow_two] using Finset.sum_mul_sq_le_sq_mul_sq Finset.univ q yi
  have hp_nn : 0 ≤ p ⬝ᵥ p := harmonic_dot_self_nonneg p
  have hq_nn : 0 ≤ q ⬝ᵥ q := harmonic_dot_self_nonneg q
  have hyr_nn : 0 ≤ yr ⬝ᵥ yr := harmonic_dot_self_nonneg yr
  have hyi_nn : 0 ≤ yi ⬝ᵥ yi := harmonic_dot_self_nonneg yi
  have habs_p : |p ⬝ᵥ yr| ≤ Real.sqrt (p ⬝ᵥ p) * Real.sqrt (yr ⬝ᵥ yr) := by
    calc |p ⬝ᵥ yr| = Real.sqrt ((p ⬝ᵥ yr) ^ 2) := (Real.sqrt_sq_eq_abs _).symm
      _ ≤ Real.sqrt ((p ⬝ᵥ p) * (yr ⬝ᵥ yr)) := Real.sqrt_le_sqrt hcs_p
      _ = Real.sqrt (p ⬝ᵥ p) * Real.sqrt (yr ⬝ᵥ yr) := Real.sqrt_mul hp_nn _
  have habs_q : |q ⬝ᵥ yi| ≤ Real.sqrt (q ⬝ᵥ q) * Real.sqrt (yi ⬝ᵥ yi) := by
    calc |q ⬝ᵥ yi| = Real.sqrt ((q ⬝ᵥ yi) ^ 2) := (Real.sqrt_sq_eq_abs _).symm
      _ ≤ Real.sqrt ((q ⬝ᵥ q) * (yi ⬝ᵥ yi)) := Real.sqrt_le_sqrt hcs_q
      _ = Real.sqrt (q ⬝ᵥ q) * Real.sqrt (yi ⬝ᵥ yi) := Real.sqrt_mul hq_nn _
  have hsum_le : p ⬝ᵥ yr + q ⬝ᵥ yi ≤
      Real.sqrt (p ⬝ᵥ p) * Real.sqrt (yr ⬝ᵥ yr) +
      Real.sqrt (q ⬝ᵥ q) * Real.sqrt (yi ⬝ᵥ yi) :=
    add_le_add ((le_abs_self _).trans habs_p) ((le_abs_self _).trans habs_q)
  have hcs2 : (p ⬝ᵥ yr + q ⬝ᵥ yi) ^ 2 ≤ (p ⬝ᵥ p + q ⬝ᵥ q) * (yr ⬝ᵥ yr + yi ⬝ᵥ yi) := by
    have hnn_lhs : 0 ≤ p ⬝ᵥ yr + q ⬝ᵥ yi := by
      rw [← hlhs_eq]
      exact le_trans (mul_nonneg hμ.le hX_nonneg) hB_ge
    have hsq1 : (p ⬝ᵥ yr + q ⬝ᵥ yi) ^ 2 ≤
        (Real.sqrt (p ⬝ᵥ p) * Real.sqrt (yr ⬝ᵥ yr) +
         Real.sqrt (q ⬝ᵥ q) * Real.sqrt (yi ⬝ᵥ yi)) ^ 2 := by
      nlinarith [hsum_le, hnn_lhs]
    have hsq2 : (Real.sqrt (p ⬝ᵥ p) * Real.sqrt (yr ⬝ᵥ yr) +
         Real.sqrt (q ⬝ᵥ q) * Real.sqrt (yi ⬝ᵥ yi)) ^ 2 ≤
        (p ⬝ᵥ p + q ⬝ᵥ q) * (yr ⬝ᵥ yr + yi ⬝ᵥ yi) := by
      have h1 := Real.sq_sqrt hp_nn
      have h2 := Real.sq_sqrt hq_nn
      have h3 := Real.sq_sqrt hyr_nn
      have h4 := Real.sq_sqrt hyi_nn
      nlinarith [sq_nonneg (Real.sqrt (p ⬝ᵥ p) * Real.sqrt (yi ⬝ᵥ yi) -
        Real.sqrt (q ⬝ᵥ q) * Real.sqrt (yr ⬝ᵥ yr))]
    exact hsq1.trans hsq2
  have hmain : (μ_s * (xr ⬝ᵥ xr + xi ⬝ᵥ xi)) ^ 2 ≤
      (1 + s ^ 2) * (xr ⬝ᵥ xr + xi ⬝ᵥ xi) * (yr ⬝ᵥ yr + yi ⬝ᵥ yi) := by
    rw [← hpq_norm]
    have h1 : 0 ≤ μ_s * (xr ⬝ᵥ xr + xi ⬝ᵥ xi) := mul_nonneg hμ.le hX_nonneg
    have h2 : μ_s * (xr ⬝ᵥ xr + xi ⬝ᵥ xi) ≤ p ⬝ᵥ yr + q ⬝ᵥ yi := by rwa [← hlhs_eq]
    exact (by nlinarith [h1, h2] :
      (μ_s * (xr ⬝ᵥ xr + xi ⬝ᵥ xi)) ^ 2 ≤ (p ⬝ᵥ yr + q ⬝ᵥ yi) ^ 2).trans hcs2
  rw [div_pow, Real.sq_sqrt h1s_pos.le]
  rcases hX_nonneg.eq_or_lt with hX0 | hXpos
  · rw [← hX0, mul_zero]; exact hY_nonneg
  · rw [div_mul_eq_mul_div, div_le_iff₀ h1s_pos]
    nlinarith [hmain, hXpos]

/-- Global complex 2-norm error bound `‖u* - ũ‖₂ ≤ ‖res‖₂ / μ` and
componentwise target-DOF amplitude enclosure `||u*_t| - |ũ_t|| ≤ ‖u* - ũ‖₂`
for `engine/src/certify/harmonic.rs`. -/
theorem harmonic_aposteriori_error_and_amplitude_bound
    (ur ui uhat_r uhat_i rr ri : Fin n → ℝ) {μ : ℝ} (hμ : 0 < μ)
    (hnorm : μ ^ 2 * ((ur - uhat_r) ⬝ᵥ (ur - uhat_r) + (ui - uhat_i) ⬝ᵥ (ui - uhat_i)) ≤
      rr ⬝ᵥ rr + ri ⬝ᵥ ri) :
    (Real.sqrt ((ur - uhat_r) ⬝ᵥ (ur - uhat_r) + (ui - uhat_i) ⬝ᵥ (ui - uhat_i)) ≤
      Real.sqrt (rr ⬝ᵥ rr + ri ⬝ᵥ ri) / μ) ∧
    (∀ t : Fin n,
      |Real.sqrt (ur t ^ 2 + ui t ^ 2) - Real.sqrt (uhat_r t ^ 2 + uhat_i t ^ 2)| ≤
        Real.sqrt ((ur - uhat_r) ⬝ᵥ (ur - uhat_r) + (ui - uhat_i) ⬝ᵥ (ui - uhat_i))) := by
  let E : ℝ := (ur - uhat_r) ⬝ᵥ (ur - uhat_r) + (ui - uhat_i) ⬝ᵥ (ui - uhat_i)
  let R : ℝ := rr ⬝ᵥ rr + ri ⬝ᵥ ri
  have hnorm' : μ ^ 2 * E ≤ R := hnorm
  have hE_nonneg : 0 ≤ E :=
    add_nonneg (harmonic_dot_self_nonneg _) (harmonic_dot_self_nonneg _)
  have hR_nonneg : 0 ≤ R :=
    add_nonneg (harmonic_dot_self_nonneg _) (harmonic_dot_self_nonneg _)
  have hμ2_pos : 0 < μ ^ 2 := by positivity
  have hER : E ≤ R / μ ^ 2 := by
    rw [le_div_iff₀ hμ2_pos]
    nlinarith [hnorm']
  have hsqrt_ER : Real.sqrt E ≤ Real.sqrt (R / μ ^ 2) := Real.sqrt_le_sqrt hER
  have hsqrt_div : Real.sqrt (R / μ ^ 2) = Real.sqrt R / μ := by
    rw [Real.sqrt_div hR_nonneg, Real.sqrt_sq hμ.le]
  constructor
  · calc
      Real.sqrt ((ur - uhat_r) ⬝ᵥ (ur - uhat_r) + (ui - uhat_i) ⬝ᵥ (ui - uhat_i))
          = Real.sqrt E := rfl
      _ ≤ Real.sqrt (R / μ ^ 2) := hsqrt_ER
      _ = Real.sqrt R / μ := hsqrt_div
      _ = Real.sqrt (rr ⬝ᵥ rr + ri ⬝ᵥ ri) / μ := rfl
  · intro t
    have hterm_r : (ur t - uhat_r t) ^ 2 ≤ (ur - uhat_r) ⬝ᵥ (ur - uhat_r) := by
      rw [dotProduct]
      have h := Finset.single_le_sum
        (s := Finset.univ)
        (f := fun i : Fin n => (ur i - uhat_r i) * (ur i - uhat_r i))
        (by intro i _; nlinarith [sq_nonneg (ur i - uhat_r i)])
        (Finset.mem_univ t)
      simpa [pow_two] using h
    have hterm_i : (ui t - uhat_i t) ^ 2 ≤ (ui - uhat_i) ⬝ᵥ (ui - uhat_i) := by
      rw [dotProduct]
      have h := Finset.single_le_sum
        (s := Finset.univ)
        (f := fun i : Fin n => (ui i - uhat_i i) * (ui i - uhat_i i))
        (by intro i _; nlinarith [sq_nonneg (ui i - uhat_i i)])
        (Finset.mem_univ t)
      simpa [pow_two] using h
    have hterm : (ur t - uhat_r t) ^ 2 + (ui t - uhat_i t) ^ 2 ≤ E := by
      dsimp [E]; linarith
    have hpair :
        |Real.sqrt (ur t ^ 2 + ui t ^ 2) - Real.sqrt (uhat_r t ^ 2 + uhat_i t ^ 2)| ≤
          Real.sqrt ((ur t - uhat_r t) ^ 2 + (ui t - uhat_i t) ^ 2) := by
      let a : ℝ := ur t
      let b : ℝ := ui t
      let c : ℝ := uhat_r t
      let d : ℝ := uhat_i t
      let x : ℝ := Real.sqrt (a ^ 2 + b ^ 2)
      let y : ℝ := Real.sqrt (c ^ 2 + d ^ 2)
      let z : ℝ := Real.sqrt ((a - c) ^ 2 + (b - d) ^ 2)
      have hx2 : x ^ 2 = a ^ 2 + b ^ 2 := Real.sq_sqrt (by positivity)
      have hy2 : y ^ 2 = c ^ 2 + d ^ 2 := Real.sq_sqrt (by positivity)
      have hz2 : z ^ 2 = (a - c) ^ 2 + (b - d) ^ 2 := Real.sq_sqrt (by positivity)
      have hxy_nonneg : 0 ≤ x * y := by dsimp [x, y]; positivity
      have hcauchy_sq : (a * c + b * d) ^ 2 ≤ (x * y) ^ 2 := by
        rw [mul_pow, hx2, hy2]
        nlinarith [sq_nonneg (a * d - b * c)]
      have hkey : a * c + b * d ≤ x * y := by
        have habs_cauchy := (sq_le_sq).mp hcauchy_sq
        rw [abs_of_nonneg hxy_nonneg] at habs_cauchy
        exact le_trans (le_abs_self _) habs_cauchy
      have hsq : (x - y) ^ 2 ≤ z ^ 2 := by nlinarith [hx2, hy2, hz2, hkey]
      have hz_nonneg : 0 ≤ z := by dsimp [z]; positivity
      have habs : |x - y| ≤ z := by
        simpa [abs_of_nonneg hz_nonneg] using (sq_le_sq).mp hsq
      simpa [a, b, c, d, x, y, z] using habs
    calc
      |Real.sqrt (ur t ^ 2 + ui t ^ 2) - Real.sqrt (uhat_r t ^ 2 + uhat_i t ^ 2)|
          ≤ Real.sqrt ((ur t - uhat_r t) ^ 2 + (ui t - uhat_i t) ^ 2) := hpair
      _ ≤ Real.sqrt E := Real.sqrt_le_sqrt hterm
      _ = Real.sqrt ((ur - uhat_r) ⬝ᵥ (ur - uhat_r) + (ui - uhat_i) ⬝ᵥ (ui - uhat_i)) := rfl

/-- End-to-end Gram/Gershgorin harmonic response certificate soundness:
for symmetric `K, M`, Rayleigh damping `C = a0 M + a1 K`, `Kd = K - ω² M`, and
any real factor `L` whose Gram residual `R = ((1 + s ω a1) K - (ω² - s ω a0) M) - L Lᵀ`
passes the interval Gershgorin test with margin `μ_s > 0`, any exact harmonic
solution `(ur, ui)` of `(Kd + i ω C)(ur + i ui) = fr + i fi` and any candidate
`(uhat_r, uhat_i)` with residual `(rr, ri) = (fr, fi) - (Kd + i ω C)(uhat_r, uhat_i)`
satisfy both the global complex 2-norm error bound and the componentwise
target-DOF amplitude enclosure with `μ_eff = μ_s / √(1 + s²)`. -/
theorem harmonic_gram_certificate_sound
    (K M L : Matrix (Fin n) (Fin n) ℝ)
    (hK : K.transpose = K) (hM : M.transpose = M)
    {ω s a0 a1 μ_s : ℝ} (hμ : 0 < μ_s)
    (IR : Matrix (Fin n) (Fin n) Interval)
    (hIR : ∀ i j,
      ((((1 + s * ω * a1) • K - (ω ^ 2 - s * ω * a0) • M) - L * Lᵀ) i j) ∈ᵢ IR i j)
    (hgersh : ∀ i : Fin n,
      μ_s ≤ (IR i i).lo - ∑ j ∈ Finset.univ.erase i, mag (IR i j))
    (ur ui uhat_r uhat_i fr fi : Fin n → ℝ)
    (hexact_r : Matrix.mulVec (K - (ω ^ 2) • M) ur - ω • Matrix.mulVec (a0 • M + a1 • K) ui = fr)
    (hexact_i : ω • Matrix.mulVec (a0 • M + a1 • K) ur + Matrix.mulVec (K - (ω ^ 2) • M) ui = fi) :
    let Kd := K - (ω ^ 2) • M
    let C := a0 • M + a1 • K
    let rr := fr - (Matrix.mulVec Kd uhat_r - ω • Matrix.mulVec C uhat_i)
    let ri := fi - (ω • Matrix.mulVec C uhat_r + Matrix.mulVec Kd uhat_i)
    let μ_eff := μ_s / Real.sqrt (1 + s ^ 2)
    (Real.sqrt ((ur - uhat_r) ⬝ᵥ (ur - uhat_r) + (ui - uhat_i) ⬝ᵥ (ui - uhat_i)) ≤
      Real.sqrt (rr ⬝ᵥ rr + ri ⬝ᵥ ri) / μ_eff) ∧
    (∀ t : Fin n,
      |Real.sqrt (ur t ^ 2 + ui t ^ 2) - Real.sqrt (uhat_r t ^ 2 + uhat_i t ^ 2)| ≤
        Real.sqrt (rr ⬝ᵥ rr + ri ⬝ᵥ ri) / μ_eff) := by
  dsimp only
  set Kd := K - (ω ^ 2) • M
  set C := a0 • M + a1 • K
  set Bs := Kd + (s * ω) • C
  have hform := harmonic_rayleigh_shifted_matrix_formula K M hK hM ω s a0 a1
  dsimp only at hform
  have hBs_eq : Bs = (1 + s * ω * a1) • K - (ω ^ 2 - s * ω * a0) • M := hform.1
  have hBs_sym : Bs.transpose = Bs := hform.2
  have hKd_sym : Kd.transpose = Kd := by simp [Kd, hK, hM]
  have hC_sym : C.transpose = C := by simp [C, hK, hM]
  have hsymPart : symPart Bs = Bs := by
    ext i j
    simp [symPart, hBs_sym]
    ring
  have hIR' : ∀ i j, (symPart Bs - L * Lᵀ) i j ∈ᵢ IR i j := by
    intro i j
    rw [hsymPart, hBs_eq]
    exact hIR i j
  have hcoerc_v : ∀ v : Fin n → ℝ, μ_s * (v ⬝ᵥ v) ≤ v ⬝ᵥ Matrix.mulVec Bs v := by
    intro v
    have hc := coercive_of_gram Bs L IR hIR' hgersh v
    have hv : vnorm v ^ 2 = v ⬝ᵥ v := by
      rw [vnorm_sq]
      simp [dotProduct, pow_two]
    rwa [hv] at hc
  have hlb := harmonic_shifted_coercivity_lower_bound Kd C hKd_sym hC_sym hμ hcoerc_v
    (ur - uhat_r) (ui - uhat_i)
  dsimp only at hlb
  have hrr : Matrix.mulVec Kd (ur - uhat_r) - ω • Matrix.mulVec C (ui - uhat_i) =
      fr - (Matrix.mulVec Kd uhat_r - ω • Matrix.mulVec C uhat_i) := by
    rw [← hexact_r, Matrix.mulVec_sub, Matrix.mulVec_sub, smul_sub]
    ext i; simp only [Pi.sub_apply, Pi.smul_apply, smul_eq_mul]; ring
  have hri : ω • Matrix.mulVec C (ur - uhat_r) + Matrix.mulVec Kd (ui - uhat_i) =
      fi - (ω • Matrix.mulVec C uhat_r + Matrix.mulVec Kd uhat_i) := by
    rw [← hexact_i, Matrix.mulVec_sub, Matrix.mulVec_sub, smul_sub]
    ext i; simp only [Pi.sub_apply, Pi.add_apply, Pi.smul_apply, smul_eq_mul]; ring
  rw [hrr, hri] at hlb
  have hμ_eff : 0 < μ_s / Real.sqrt (1 + s ^ 2) := div_pos hμ (Real.sqrt_pos.mpr (by positivity))
  have hap := harmonic_aposteriori_error_and_amplitude_bound
    ur ui uhat_r uhat_i
    (fr - (Matrix.mulVec Kd uhat_r - ω • Matrix.mulVec C uhat_i))
    (fi - (ω • Matrix.mulVec C uhat_r + Matrix.mulVec Kd uhat_i))
    hμ_eff hlb
  exact ⟨hap.1, fun t => (hap.2 t).trans hap.1⟩

end Certify
