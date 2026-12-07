import RockingOverturning.Core
import RockingOverturning.Certificates
import RockingOverturning.WeakLossLimit

/-!
# End-to-End Lean 4 Proof of Theorem 5: `lim_{r ↑ 1} E*(r) / (1 - r) = C_lim`

This module closes the complete ε-δ proof of Theorem 5 directly inside Lean 4 with zero `sorry`
and core axioms only:
1. Defines `infChainEnergy r := sInf {E | ∃ steps : List SwingStep, E = chainEnergy r 0 steps}`.
2. Proves `A_coeff L ≥ 1/2`, strict monotonicity `B_coeff` decreasing and `f_star_L` decreasing
   (via `three_sinh_lt_u_cosh_add_two` from `Certificates.lean`!).
3. Proves exact substitution `∫ x in tanh L₁..tanh L₂, f_star x = ∫ L in L₁..L₂, weakLossIntegrand L`.
4. **Non-asymptotic upper bound (`weak_loss_nonasymptotic_upper`):**
   Using the exact vanishing-`A` geometric chain from `x₀ = δ²` and decreasing monotonicity of
   `f_star` (`z = (2-r)x < x/r`), proves for EVERY `r ∈ (1/2, 1)`:
   `infChainEnergy r / (1 - r) ≤ C_lim / r + 16 * (1 - r) / r`.
5. **General-chain telescoping lower bound (`weak_loss_lower_eps`):**
   Handles ALL finite-impact chains (including arbitrary backtracking!) via the clamped antiderivative
   `G(t) = ∫ s in a..clamp(t), f_star (s + 5√δ)` and `weak_loss_step_lower`.
6. **Main Limit Theorem (`weak_loss_tendsto_C_lim`):**
   `Filter.Tendsto (fun r => infChainEnergy r / (1 - r)) (nhdsWithin 1 (Set.Iio 1)) (nhds C_lim)`.
-/

namespace RockingOverturning

noncomputable section

open Real MeasureTheory Filter Topology intervalIntegral

/-! ### 1. Exact Infimum Energy `infChainEnergy` and Monotonicity of `A, B, f_star` -/

/-- Exact infimum dimensionless `L²` overturning energy from rest over all finite-impact chains. -/
def infChainEnergy (r : ℝ) : ℝ :=
  sInf {E : ℝ | ∃ steps : List SwingStep, E = chainEnergy r 0 steps}

lemma infChainEnergy_le {r : ℝ} (steps : List SwingStep) :
    infChainEnergy r ≤ chainEnergy r 0 steps := by
  apply csInf_le
  · refine ⟨0, ?_⟩
    rintro E ⟨s, rfl⟩
    exact chainEnergy_nonneg 0 s
  · exact ⟨steps, rfl⟩

lemma le_infChainEnergy {r B : ℝ} (h : ∀ steps : List SwingStep, B ≤ chainEnergy r 0 steps) :
    B ≤ infChainEnergy r := by
  apply le_csInf
  · exact ⟨F 0, [], rfl⟩
  · rintro E ⟨s, rfl⟩
    exact h s

/-- Uniform positive lower bound `1 / 2 ≤ A_coeff L` for ALL `L > 0`. -/
lemma A_coeff_ge_half {L : ℝ} (hL : 0 < L) : 1 / 2 ≤ A_coeff L := by
  unfold A_coeff
  rw [div_le_div_iff₀ (by norm_num : (0 : ℝ) < 2) (sc_add_L_pos hL)]
  have hs_lt_c : Real.sinh L < Real.cosh L := by
    rw [Real.sinh_eq, Real.cosh_eq]; linarith [Real.exp_pos (-L)]
  have hc_pos : 0 < Real.cosh L := Real.cosh_pos L
  have h1 : Real.sinh L * Real.cosh L < Real.cosh L ^ 2 := by nlinarith
  have hcs : Real.cosh L ^ 2 = 1 + Real.sinh L ^ 2 := by linarith [Real.cosh_sq_sub_sinh_sq L]
  have h2 : L ≤ Real.cosh L ^ 2 := by
    rcases le_or_gt L 1 with hL1 | hL1
    · nlinarith [sq_nonneg (Real.sinh L)]
    · have hs := sinh_gt_self hL
      nlinarith
  linarith

/-- Explicit inverse hyperbolic tangent `artanh x = log ((1 + x) / (1 - x)) / 2`. -/
def artanh (x : ℝ) : ℝ := Real.log ((1 + x) / (1 - x)) / 2

lemma artanh_pos {x : ℝ} (hx0 : 0 < x) (hx1 : x < 1) : 0 < artanh x :=
  (tanh_half_log hx0 hx1).1

lemma tanh_artanh {x : ℝ} (hx0 : 0 < x) (hx1 : x < 1) : Real.tanh (artanh x) = x :=
  (tanh_half_log hx0 hx1).2

lemma tanh_strictMono : StrictMono Real.tanh := by
  intro a b hab
  have hcont : ContinuousOn Real.tanh (Set.Icc a b) := by
    rw [show Real.tanh = fun s => Real.sinh s / Real.cosh s by ext s; exact Real.tanh_eq_sinh_div_cosh s]
    exact (Real.continuous_sinh.div Real.continuous_cosh (fun x => ne_of_gt (Real.cosh_pos x))).continuousOn
  have hdiff : ∀ t ∈ Set.Ioo a b, HasDerivAt Real.tanh (1 / Real.cosh t ^ 2) t := by
    intro t _
    rw [show Real.tanh = fun s => Real.sinh s / Real.cosh s by ext s; exact Real.tanh_eq_sinh_div_cosh s]
    have hdiv := (Real.hasDerivAt_sinh t).div (Real.hasDerivAt_cosh t) (ne_of_gt (Real.cosh_pos t))
    convert hdiv using 1
    field_simp [ne_of_gt (Real.cosh_pos t)]
    nlinarith [Real.cosh_sq_sub_sinh_sq t]
  obtain ⟨c, _, hmv⟩ := exists_hasDerivAt_eq_slope Real.tanh (fun s => 1 / Real.cosh s ^ 2) hab hcont hdiff
  have hpos : 0 < 1 / Real.cosh c ^ 2 := by positivity
  rw [eq_div_iff (by linarith)] at hmv
  nlinarith

lemma artanh_tanh {L : ℝ} (hL : 0 < L) : artanh (Real.tanh L) = L := by
  have ht0 : 0 < Real.tanh L := tanh_pos_of_pos hL
  have ht1 : Real.tanh L < 1 := tanh_lt_one L
  exact tanh_strictMono.injective (tanh_artanh ht0 ht1)

lemma artanh_strictMono {x y : ℝ} (hx0 : 0 < x) (hy1 : y < 1) (hxy : x < y) :
    artanh x < artanh y := by
  by_contra hle
  push Not at hle
  have h1 := tanh_strictMono.monotone hle
  rw [tanh_artanh hx0 (lt_trans hxy hy1), tanh_artanh (lt_trans hx0 hxy) hy1] at h1
  linarith

/-- `B_coeff` is strictly decreasing on `(0, ∞)` (derivative `-2 sinh L (L cosh L - sinh L) / (sc - L)² < 0`). -/
lemma B_coeff_antitone {L₁ L₂ : ℝ} (h1 : 0 < L₁) (h12 : L₁ ≤ L₂) :
    B_coeff L₂ ≤ B_coeff L₁ := by
  rcases eq_or_lt_of_le h12 with rfl | hlt
  · exact le_refl _
  have hcont : ContinuousOn B_coeff (Set.Icc L₁ L₂) := by
    unfold B_coeff
    refine ContinuousOn.div (Real.continuous_sinh.pow 2).continuousOn
      ((Real.continuous_sinh.mul Real.continuous_cosh).sub continuous_id).continuousOn ?_
    intro s hs; exact ne_of_gt (sc_sub_L_pos (lt_of_lt_of_le h1 hs.1))
  have hdiff : ∀ s ∈ Set.Ioo L₁ L₂,
      HasDerivAt B_coeff (-2 * Real.sinh s * (s * Real.cosh s - Real.sinh s) /
        (Real.sinh s * Real.cosh s - s) ^ 2) s := by
    intro s hs
    have hs0 : 0 < s := lt_trans h1 hs.1
    have hden : Real.sinh s * Real.cosh s - s ≠ 0 := ne_of_gt (sc_sub_L_pos hs0)
    unfold B_coeff
    have hnum := (Real.hasDerivAt_sinh s).pow 2
    have hden_d : HasDerivAt (fun x => Real.sinh x * Real.cosh x - x)
        (Real.cosh s * Real.cosh s + Real.sinh s * Real.sinh s - 1) s := by
      have := ((Real.hasDerivAt_sinh s).mul (Real.hasDerivAt_cosh s)).sub (hasDerivAt_id' s)
      convert this using 1
    have hq := hnum.div hden_d hden
    convert hq using 1
    simp only [Pi.pow_apply, Nat.cast_ofNat, show (2 : Nat) - 1 = 1 from rfl, pow_one]
    have hcs : Real.cosh s ^ 2 - Real.sinh s ^ 2 = 1 := Real.cosh_sq_sub_sinh_sq s
    field_simp [hden]
    have hpol :
        2 * Real.cosh s * (Real.sinh s * Real.cosh s - s) -
          Real.sinh s * (Real.cosh s ^ 2 + Real.sinh s ^ 2 - 1) -
        (-(2 * (s * Real.cosh s - Real.sinh s))) =
        Real.sinh s * (Real.cosh s ^ 2 - Real.sinh s ^ 2 - 1) := by ring
    rw [hcs] at hpol
    linarith [hpol]
  obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope B_coeff
    (fun s => -2 * Real.sinh s * (s * Real.cosh s - Real.sinh s) / (Real.sinh s * Real.cosh s - s) ^ 2)
    hlt hcont hdiff
  have hc0 : 0 < c := lt_trans h1 hc.1
  have hneg : -2 * Real.sinh c * (c * Real.cosh c - Real.sinh c) /
      (Real.sinh c * Real.cosh c - c) ^ 2 < 0 := by
    have hs := sinh_pos_of_pos hc0
    have hu := u_cosh_gt_sinh hc0
    have hd : 0 < (Real.sinh c * Real.cosh c - c) ^ 2 := sq_pos_of_pos (sc_sub_L_pos hc0)
    exact div_neg_of_neg_of_pos (by nlinarith) hd
  rw [eq_div_iff (by linarith)] at hmv
  nlinarith

/-- Weak-loss speed kernel `f_*(x) = 4 x B(artanh x)` on `(0, 1)`. -/
def f_star (x : ℝ) : ℝ := 4 * x * B_coeff (artanh x)

/-- Exact monotonicity of `L ↦ 4 tanh L * B(L)` on `(0, ∞)` using `three_sinh_lt_u_cosh_add_two`! -/
lemma four_tanh_B_antitone {L₁ L₂ : ℝ} (h1 : 0 < L₁) (h12 : L₁ ≤ L₂) :
    4 * Real.tanh L₂ * B_coeff L₂ ≤ 4 * Real.tanh L₁ * B_coeff L₁ := by
  rcases eq_or_lt_of_le h12 with rfl | hlt
  · exact le_refl _
  let g : ℝ → ℝ := fun s => Real.sinh s ^ 3 / (Real.cosh s * (Real.sinh s * Real.cosh s - s))
  have hg_eq : ∀ s, 0 < s → 4 * Real.tanh s * B_coeff s = 4 * g s := by
    intro s hs
    dsimp only [g]; unfold B_coeff; rw [Real.tanh_eq_sinh_div_cosh]
    field_simp [ne_of_gt (Real.cosh_pos s), ne_of_gt (sc_sub_L_pos hs)]
  rw [hg_eq L₁ h1, hg_eq L₂ (lt_trans h1 hlt)]
  suffices h : g L₂ ≤ g L₁ by linarith
  have hcont : ContinuousOn g (Set.Icc L₁ L₂) := by
    dsimp only [g]
    refine ContinuousOn.div (Real.continuous_sinh.pow 3).continuousOn
      (Real.continuous_cosh.mul ((Real.continuous_sinh.mul Real.continuous_cosh).sub continuous_id)).continuousOn ?_
    intro s hs
    exact ne_of_gt (mul_pos (Real.cosh_pos s) (sc_sub_L_pos (lt_of_lt_of_le h1 hs.1)))
  let g' : ℝ → ℝ := fun s =>
    Real.sinh s ^ 2 * (3 * Real.sinh (2 * s) - 2 * s * (Real.cosh (2 * s) + 2)) /
      (2 * (Real.cosh s * (Real.sinh s * Real.cosh s - s)) ^ 2)
  have hdiff : ∀ s ∈ Set.Ioo L₁ L₂, HasDerivAt g (g' s) s := by
    intro s hs
    have hs0 : 0 < s := lt_trans h1 hs.1
    have hden_pos : 0 < Real.cosh s * (Real.sinh s * Real.cosh s - s) :=
      mul_pos (Real.cosh_pos s) (sc_sub_L_pos hs0)
    have hden : Real.cosh s * (Real.sinh s * Real.cosh s - s) ≠ 0 := ne_of_gt hden_pos
    dsimp only [g, g']
    have hnum := (Real.hasDerivAt_sinh s).pow 3
    have hsc_d : HasDerivAt (fun x => Real.sinh x * Real.cosh x - x)
        (Real.cosh s * Real.cosh s + Real.sinh s * Real.sinh s - 1) s := by
      have := ((Real.hasDerivAt_sinh s).mul (Real.hasDerivAt_cosh s)).sub (hasDerivAt_id' s)
      convert this using 1
    have hden_d := (Real.hasDerivAt_cosh s).mul hsc_d
    have hq := hnum.div hden_d hden
    convert hq using 1
    dsimp only [Pi.mul_apply, Pi.sub_apply, Pi.pow_apply]
    simp only [Nat.cast_ofNat, show (3 : Nat) - 1 = 2 from rfl]
    have h1' : Real.sinh (2 * s) = 2 * Real.sinh s * Real.cosh s := Real.sinh_two_mul s
    have hcs : Real.cosh s ^ 2 - Real.sinh s ^ 2 = 1 := Real.cosh_sq_sub_sinh_sq s
    have h2' : Real.cosh (2 * s) = Real.cosh s ^ 2 + Real.sinh s ^ 2 := by
      have := Real.cosh_two_mul s; linarith [hcs]
    rw [h1', h2']
    have hch : Real.cosh s ≠ 0 := ne_of_gt (Real.cosh_pos s)
    have hsc : Real.sinh s * Real.cosh s - s ≠ 0 := ne_of_gt (sc_sub_L_pos hs0)
    field_simp [hch, hsc]
    have hpol :
        (3 * Real.cosh s ^ 2 * (Real.sinh s * Real.cosh s - s) -
          Real.sinh s * (Real.sinh s * (Real.sinh s * Real.cosh s - s) +
            Real.cosh s * (Real.cosh s ^ 2 + Real.sinh s ^ 2 - 1))) -
        (Real.sinh s * 3 * Real.cosh s - s * (Real.cosh s ^ 2 + Real.sinh s ^ 2 + 2)) =
        (Real.cosh s ^ 2 - Real.sinh s ^ 2 - 1) * (2 * Real.sinh s * Real.cosh s - 2 * s) := by ring
    rw [hcs] at hpol
    linarith [hpol]
  obtain ⟨c, hc, hmv⟩ := exists_hasDerivAt_eq_slope g g' hlt hcont hdiff
  have hc0 : 0 < c := lt_trans h1 hc.1
  have hneg : g' c < 0 := by
    dsimp only [g']
    have hs2 : 0 < Real.sinh c ^ 2 := sq_pos_of_pos (sinh_pos_of_pos hc0)
    have h3s := three_sinh_lt_u_cosh_add_two (show 0 < 2 * c by linarith)
    have hden : 0 < 2 * (Real.cosh c * (Real.sinh c * Real.cosh c - c)) ^ 2 :=
      mul_pos (by norm_num) (sq_pos_of_pos (mul_pos (Real.cosh_pos c) (sc_sub_L_pos hc0)))
    exact div_neg_of_neg_of_pos (by nlinarith) hden
  rw [eq_div_iff (by linarith)] at hmv
  nlinarith

lemma f_star_antitone {x y : ℝ} (hx0 : 0 < x) (hy1 : y < 1) (hxy : x ≤ y) :
    f_star y ≤ f_star x := by
  rcases eq_or_lt_of_le hxy with rfl | hlt
  · exact le_refl _
  have hLx : 0 < artanh x := artanh_pos hx0 (lt_trans hlt hy1)
  have hLxy : artanh x ≤ artanh y := le_of_lt (artanh_strictMono hx0 hy1 hlt)
  have h := four_tanh_B_antitone hLx hLxy
  rw [tanh_artanh hx0 (lt_trans hlt hy1), tanh_artanh (lt_trans hx0 hlt) hy1] at h
  exact h

lemma f_star_pos {x : ℝ} (hx0 : 0 < x) (hx1 : x < 1) : 0 < f_star x := by
  unfold f_star
  exact mul_pos (by linarith) (B_coeff_pos (artanh_pos hx0 hx1))

lemma f_star_continuousOn {a b : ℝ} (ha : 0 < a) (hb : b < 1) :
    ContinuousOn f_star (Set.Icc a b) := by
  unfold f_star B_coeff artanh
  have hlog : ContinuousOn (fun x => Real.log ((1 + x) / (1 - x)) / 2) (Set.Icc a b) := by
    refine ContinuousOn.div_const ?_ 2
    refine ContinuousOn.log ?_ ?_
    · refine ContinuousOn.div (continuous_const.add continuous_id).continuousOn
        (continuous_const.sub continuous_id).continuousOn ?_
      intro x hx; linarith [hx.2]
    · intro x hx
      have h1 : 0 < 1 + x := by linarith [hx.1]
      have h2 : 0 < 1 - x := by linarith [hx.2]
      exact ne_of_gt (div_pos h1 h2)
  refine (continuous_const.mul continuous_id).continuousOn.mul ?_
  refine ContinuousOn.div ?_ ?_ ?_
  · exact (Real.continuous_sinh.pow 2).comp_continuousOn hlog
  · exact ((Real.continuous_sinh.mul Real.continuous_cosh).sub continuous_id).comp_continuousOn hlog
  · intro x hx
    exact ne_of_gt (sc_sub_L_pos (artanh_pos (lt_of_lt_of_le ha hx.1) (lt_of_le_of_lt hx.2 hb)))

/-- Exact change of variables `x = tanh L`:
`∫ x in tanh L₁..tanh L₂, f_star x = ∫ L in L₁..L₂, weakLossIntegrand L` for `0 < L₁ ≤ L₂`. -/
lemma integral_f_star_eq_weakLoss {L₁ L₂ : ℝ} (h1 : 0 < L₁) (h12 : L₁ ≤ L₂) :
    ∫ x in (Real.tanh L₁)..(Real.tanh L₂), f_star x =
      ∫ L in L₁..L₂, weakLossIntegrand L := by
  have hderiv : ∀ L ∈ Set.uIcc L₁ L₂, HasDerivAt Real.tanh (1 / Real.cosh L ^ 2) L := by
    intro L _
    rw [show Real.tanh = fun s => Real.sinh s / Real.cosh s by ext s; exact Real.tanh_eq_sinh_div_cosh s]
    have hdiv := (Real.hasDerivAt_sinh L).div (Real.hasDerivAt_cosh L) (ne_of_gt (Real.cosh_pos L))
    convert hdiv using 1
    field_simp [ne_of_gt (Real.cosh_pos L)]
    nlinarith [Real.cosh_sq_sub_sinh_sq L]
  have hcont_d : ContinuousOn (fun L => 1 / Real.cosh L ^ 2) (Set.uIcc L₁ L₂) :=
    (continuous_const.div (Real.continuous_cosh.pow 2)
      (fun x => ne_of_gt (sq_pos_of_pos (Real.cosh_pos x)))).continuousOn
  have hcont_f : ContinuousOn f_star (Real.tanh '' Set.uIcc L₁ L₂) := by
    refine (f_star_continuousOn (tanh_pos_of_pos h1) (tanh_lt_one L₂)).mono ?_
    rintro x ⟨L, hL, rfl⟩
    rw [Set.uIcc_of_le h12] at hL
    exact ⟨tanh_strictMono.monotone hL.1, tanh_strictMono.monotone hL.2⟩
  have hsub := intervalIntegral.integral_comp_mul_deriv' hderiv hcont_d hcont_f
  rw [← hsub]
  apply intervalIntegral.integral_congr
  intro L hL
  rw [Set.uIcc_of_le h12] at hL
  have hLpos : 0 < L := lt_of_lt_of_le h1 hL.1
  dsimp only [Function.comp_def, f_star]
  rw [artanh_tanh hLpos]
  have heq := weak_loss_integrand_eq hLpos
  linarith

lemma intervalIntegral_weakLoss_le_C_lim {L₁ L₂ : ℝ} (h1 : 0 < L₁) (h12 : L₁ ≤ L₂) :
    ∫ L in L₁..L₂, weakLossIntegrand L ≤ C_lim := by
  rw [intervalIntegral.integral_of_le h12]
  unfold C_lim
  apply setIntegral_mono_set C_lim_integrable
  · filter_upwards [ae_restrict_mem measurableSet_Ioi] with x hx
    exact le_of_lt (weakLossIntegrand_pos hx)
  · exact Eventually.of_forall (fun x hx => lt_trans h1 hx.1)

/-! ### 2. Non-Asymptotic Upper Bound via Exact Vanishing-`A` Geometric Chain -/

/-- Recursive builder for the exact vanishing-`A` geometric chain of `n` steps from `x`:
`x_k = (2 - r)^k * x`, `y_k = x_{k+1} / r`, `L_k = artanh(x_k / r)`. -/
def geomChain (r : ℝ) (hr0 : 0 < r) (hr1 : r < 1) :
    ∀ (n : Nat) (x : ℝ), 0 < x → (2 - r) ^ n * x ≤ r → List SwingStep
  | 0, _, _, _ => []
  | n + 1, x, hx0, hbound =>
    have h2mr : 1 < 2 - r := by linarith
    have hpow_ge : 1 ≤ (2 - r) ^ n := one_le_pow₀ (le_of_lt h2mr)
    have hxr : x < r := by
      have h1 : (2 - r) * x ≤ (2 - r) ^ (n + 1) * x := by
        rw [pow_succ']
        have hm := mul_le_mul_of_nonneg_right hpow_ge (le_of_lt (mul_pos (by linarith : 0 < 2 - r) hx0))
        linarith [show (2 - r) * ((2 - r) ^ n * x) = (2 - r) ^ n * ((2 - r) * x) by ring,
                  show (2 - r) * (2 - r) ^ n * x = (2 - r) * ((2 - r) ^ n * x) by ring]
      nlinarith
    let z := (2 - r) * x
    let y := z / r
    let L := artanh (x / r)
    have hy0 : 0 ≤ y := by dsimp only [y, z]; positivity
    have hL0 : 0 < L := artanh_pos (div_pos hx0 hr0) ((div_lt_one hr0).mpr hxr)
    have hz0 : 0 < z := by dsimp only [z]; positivity
    have hbound' : (2 - r) ^ n * z ≤ r := by
      dsimp only [z]
      have : (2 - r) ^ n * ((2 - r) * x) = (2 - r) ^ (n + 1) * x := by rw [pow_succ]; ring
      linarith
    ⟨y, L, hy0, hL0⟩ :: geomChain r hr0 hr1 n z hz0 hbound'

/-- Exact integral upper bound on the `n`-step geometric vanishing-`A` chain! -/
lemma geomChain_energy_le {r : ℝ} (hr0 : 0 < r) (hr1 : r < 1) :
    ∀ (n : Nat) (x : ℝ) (hx0 : 0 < x) (hbound : (2 - r) ^ n * x ≤ r),
      chainEnergy r x (geomChain r hr0 hr1 n x hx0 hbound) ≤
        ((1 - r) / r) * (∫ s in x..((2 - r) ^ n * x), f_star s) + F ((2 - r) ^ n * x) := by
  intro n
  induction n with
  | zero =>
    intro x _ _
    simp [geomChain, chainEnergy]
  | succ n ih =>
    intro x hx0 hbound
    have h2mr : 1 < 2 - r := by linarith
    have hpow_ge : 1 ≤ (2 - r) ^ n := one_le_pow₀ (le_of_lt h2mr)
    have hxr : x < r := by
      have h1 : (2 - r) * x ≤ (2 - r) ^ (n + 1) * x := by
        rw [pow_succ']
        have hm := mul_le_mul_of_nonneg_right hpow_ge (le_of_lt (mul_pos (by linarith : 0 < 2 - r) hx0))
        linarith [show (2 - r) * ((2 - r) ^ n * x) = (2 - r) ^ n * ((2 - r) * x) by ring,
                  show (2 - r) * (2 - r) ^ n * x = (2 - r) * ((2 - r) ^ n * x) by ring]
      nlinarith
    set z := (2 - r) * x
    have hz0 : 0 < z := by dsimp only [z]; positivity
    have hxz : x < z := by dsimp only [z]; nlinarith
    have hbound' : (2 - r) ^ n * z ≤ r := by
      dsimp only [z]; rw [show (2 - r) ^ n * ((2 - r) * x) = (2 - r) ^ (n + 1) * x by rw [pow_succ]; ring]
      exact hbound
    simp only [geomChain, chainEnergy]
    have hrz : r * (z / r) = z := mul_div_cancel₀ z (ne_of_gt hr0)
    rw [hrz]
    have hstep_eq := (weak_loss_step_upper hr0 hr1 hx0 hxr).2.2.2
    have hL_eq : artanh (x / r) = Real.log ((1 + x / r) / (1 - x / r)) / 2 := rfl
    rw [hL_eq, hstep_eq]
    have htanh_xr : Real.tanh (Real.log ((1 + x / r) / (1 - x / r)) / 2) = x / r :=
      (tanh_half_log (div_pos hx0 hr0) ((div_lt_one hr0).mpr hxr)).2
    have hstep_f :
        (1 - r) / r * (4 * Real.tanh (Real.log ((1 + x / r) / (1 - x / r)) / 2) *
          B_coeff (Real.log ((1 + x / r) / (1 - x / r)) / 2)) * (z - x) =
        ((1 - r) / r) * (f_star (x / r) * (z - x)) := by
      rw [htanh_xr]; unfold f_star artanh; ring
    rw [hstep_f]
    -- Key inequality: `z = (2 - r) x < x / r < 1` and `f_star` is decreasing, so
    -- `f_star (x / r) * (z - x) ≤ ∫ s in x..z, f_star s`!
    have hzx_r : z < x / r := by
      dsimp only [z]; rw [lt_div_iff₀ hr0]; nlinarith [sq_pos_of_pos (show 0 < 1 - r by linarith)]
    have hxr1 : x / r < 1 := (div_lt_one hr0).mpr hxr
    have hstep_int : f_star (x / r) * (z - x) ≤ ∫ s in x..z, f_star s := by
      have hconst : f_star (x / r) * (z - x) = ∫ _s in x..z, f_star (x / r) := by
        rw [intervalIntegral.integral_const, smul_eq_mul]; ring
      rw [hconst]
      apply intervalIntegral.integral_mono_on (le_of_lt hxz) intervalIntegrable_const
        ((f_star_continuousOn hx0 (lt_trans hzx_r hxr1)).intervalIntegrable_of_Icc (le_of_lt hxz))
      intro s hs
      exact f_star_antitone (lt_of_lt_of_le hx0 hs.1) hxr1 (le_of_lt (lt_of_le_of_lt hs.2 hzx_r))
    have hrest := ih z hz0 hbound'
    have hpow_eq : (2 - r) ^ n * z = (2 - r) ^ (n + 1) * x := by
      dsimp only [z]; rw [pow_succ]; ring
    rw [hpow_eq] at hrest
    have hadd_int : (∫ s in x..z, f_star s) + (∫ s in z..((2 - r) ^ (n + 1) * x), f_star s) =
        ∫ s in x..((2 - r) ^ (n + 1) * x), f_star s := by
      apply intervalIntegral.integral_add_adjacent_intervals
      · exact (f_star_continuousOn hx0 (lt_trans hzx_r hxr1)).intervalIntegrable_of_Icc (le_of_lt hxz)
      · exact (f_star_continuousOn hz0 (lt_of_le_of_lt hbound hr1)).intervalIntegrable_of_Icc
          (by rw [← hpow_eq]; exact le_mul_of_one_le_left (le_of_lt hz0) hpow_ge)
    have hcoeff_nn : 0 ≤ (1 - r) / r := div_nonneg (by linarith) (le_of_lt hr0)
    have hmul := mul_le_mul_of_nonneg_left hstep_int hcoeff_nn
    rw [← hadd_int, mul_add]
    linarith

/-- **Theorem 5-Upper (Exact Non-Asymptotic Upper Bound for EVERY `r ∈ (1/2, 1)`):**
`infChainEnergy r / (1 - r) ≤ C_lim / r + 16 * (1 - r) / r`. -/
theorem weak_loss_nonasymptotic_upper {r : ℝ} (hr1 : 1 / 2 < r) (hr2 : r < 1) :
    infChainEnergy r / (1 - r) ≤ C_lim / r + 16 * (1 - r) / r := by
  set δ := 1 - r
  have hδ0 : 0 < δ := by dsimp only [δ]; linarith
  have hr0 : 0 < r := by linarith
  set x0 := δ ^ 2
  have hx0_pos : 0 < x0 := sq_pos_of_pos hδ0
  have hx0_lt_r : x0 < r := by dsimp only [x0, δ]; nlinarith
  -- Find `n : Nat` such that `(2 - r)^n * x0 ≤ r < (2 - r)^(n + 1) * x0`
  have hex_n : ∃ n : Nat, (2 - r) ^ n * x0 ≤ r ∧ r < (2 - r) ^ (n + 1) * x0 := by
    have hgt1 : 1 < 2 - r := by linarith
    obtain ⟨M, hM⟩ := ((tendsto_pow_atTop_atTop_of_one_lt hgt1).eventually (eventually_gt_atTop (r / x0))).exists
    have hM' : r < (2 - r) ^ M * x0 := by rwa [div_lt_iff₀ hx0_pos] at hM
    classical
    let m := Nat.find (⟨M, hM'⟩ : ∃ k : Nat, r < (2 - r) ^ k * x0)
    have hm_gt : r < (2 - r) ^ m * x0 := Nat.find_spec (⟨M, hM'⟩ : ∃ k : Nat, r < (2 - r) ^ k * x0)
    have hm_ne : m ≠ 0 := by
      intro h0; rw [h0, pow_zero, one_mul] at hm_gt; linarith
    have hm_pos : 0 < m := Nat.pos_of_ne_zero hm_ne
    refine ⟨m - 1, ?_, ?_⟩
    · have hlt_m : m - 1 < m := Nat.sub_lt hm_pos Nat.one_pos
      have hle : ¬ (r < (2 - r) ^ (m - 1) * x0) := Nat.find_min (⟨M, hM'⟩ : ∃ k : Nat, r < (2 - r) ^ k * x0) hlt_m
      linarith
    · rwa [Nat.sub_add_cancel hm_pos]
  obtain ⟨n, hle_r, hgt_r⟩ := hex_n
  -- Prepend seed step `0 → x0` (`y = x0 / r, L = x0 / r`)
  set ε := x0 / r
  have hε0 : 0 < ε := div_pos hx0_pos hr0
  have hε1 : ε ≤ 1 := by dsimp only [ε]; rw [div_le_one hr0]; exact le_of_lt hx0_lt_r
  let seedStep : SwingStep := ⟨ε, ε, le_of_lt hε0, hε0⟩
  let fullChain : List SwingStep := seedStep :: geomChain r hr0 hr2 n x0 hx0_pos hle_r
  have hinf := infChainEnergy_le (r := r) fullChain
  -- Bound seed cost `C_swing 0 ε ε < 7 * ε`:
  have hseed : C_swing 0 ε ε < 7 * ε := by
    unfold C_swing
    have hterm1 : (2 * Real.sinh ε - (0 + ε) * Real.cosh ε) ^ 2 / (Real.sinh ε * Real.cosh ε + ε) ≤ ε / 2 := by
      have hden := sc_add_L_pos hε0
      rw [div_le_iff₀ hden]
      have hub : 2 * Real.sinh ε - ε * Real.cosh ε ≤ ε := by linarith [two_sinh_le_eps_cosh_add_one hε0]
      have hlb : -ε ≤ 2 * Real.sinh ε - ε * Real.cosh ε := by
        have he1 : Real.exp 1 < 3 := lt_trans Real.exp_one_lt_d9 (by norm_num)
        have hcosh_lt : Real.cosh ε < 2 := by
          rw [Real.cosh_eq]
          have h1 : Real.exp ε ≤ Real.exp 1 := Real.exp_le_exp.mpr hε1
          have h2 : Real.exp (-ε) < 1 := Real.exp_lt_one_iff.mpr (by linarith)
          linarith
        nlinarith [sinh_gt_self hε0]
      have hsq : (2 * Real.sinh ε - (0 + ε) * Real.cosh ε) ^ 2 ≤ ε ^ 2 := by nlinarith
      have hsc_gt : ε < Real.sinh ε * Real.cosh ε := by nlinarith [sinh_gt_self hε0, cosh_gt_one hε0]
      nlinarith
    have hterm2 : (0 - ε) ^ 2 * Real.sinh ε ^ 2 / (Real.sinh ε * Real.cosh ε - ε) < 3 / 2 * ε + 9 / 2 * ε ^ 2 := by
      have hden := sc_sub_L_pos hε0
      rw [div_lt_iff₀ hden]
      have hsc_cubic : 2 / 3 * ε ^ 3 < Real.sinh ε * Real.cosh ε - ε := by
        rw [sinh_mul_cosh_eq]; linarith [sinh_gt_cubic (show 0 < 2 * ε by linarith)]
      have hsinh_ub := sinh_le_add_sq hε0 hε1
      have hsinh_pos := sinh_pos_of_pos hε0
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
      have hfac : (3 / 2 * ε + 9 / 2 * ε ^ 2) * (2 / 3 * ε ^ 3) = ε ^ 4 * (1 + 3 * ε) := by ring
      have hpos : 0 < 3 / 2 * ε + 9 / 2 * ε ^ 2 := by positivity
      nlinarith
    nlinarith
  -- Bound geometric tail integral by `C_lim` and terminal `F(x_N) ≤ 8 * δ²`:
  have hgeom := geomChain_energy_le hr0 hr2 n x0 hx0_pos hle_r
  have hxn_lt1 : (2 - r) ^ n * x0 < 1 := lt_of_le_of_lt hle_r hr2
  have hx0_le_xn : x0 ≤ (2 - r) ^ n * x0 := by
    have hpow : 1 ≤ (2 - r) ^ n := one_le_pow₀ (by linarith)
    exact le_mul_of_one_le_left (le_of_lt hx0_pos) hpow
  have hint_le : ∫ s in x0..((2 - r) ^ n * x0), f_star s ≤ C_lim := by
    have hL1 := artanh_pos hx0_pos (lt_trans hx0_lt_r hr2)
    have hL12 : artanh x0 ≤ artanh ((2 - r) ^ n * x0) := by
      rcases eq_or_lt_of_le hx0_le_xn with heq | hlt
      · rw [← heq]
      · exact le_of_lt (artanh_strictMono hx0_pos hxn_lt1 hlt)
    have hrew := integral_f_star_eq_weakLoss hL1 hL12
    rw [tanh_artanh hx0_pos (lt_trans hx0_lt_r hr2),
        tanh_artanh (lt_of_lt_of_le hx0_pos hx0_le_xn) hxn_lt1] at hrew
    rw [hrew]
    exact intervalIntegral_weakLoss_le_C_lim hL1 hL12
  have hF_le : F ((2 - r) ^ n * x0) ≤ 8 * δ ^ 2 := by
    rw [F_of_le_one (le_of_lt hxn_lt1)]
    have hxn_gt : 1 - 2 * δ < (2 - r) ^ n * x0 := by
      have hmul : r < (2 - r) * ((2 - r) ^ n * x0) := by
        rw [show (2 - r) * ((2 - r) ^ n * x0) = (2 - r) ^ (n + 1) * x0 by rw [pow_succ]; ring]
        exact hgt_r
      dsimp only [δ]
      nlinarith
    have h1m : 0 < 1 - (2 - r) ^ n * x0 := by linarith
    nlinarith
  have hfull : chainEnergy r 0 fullChain =
      C_swing 0 ε ε + chainEnergy r x0 (geomChain r hr0 hr2 n x0 hx0_pos hle_r) := by
    dsimp only [fullChain, seedStep]; simp only [chainEnergy]
    have : r * ε = x0 := mul_div_cancel₀ x0 (ne_of_gt hr0)
    rw [this]
  have h8r : 8 * δ ^ 2 ≤ 8 * δ ^ 2 / r := by
    rw [le_div_iff₀ hr0]; nlinarith [sq_nonneg δ]
  have htot : infChainEnergy r ≤ (δ / r) * C_lim + 16 * δ ^ 2 / r := by
    have h1 : (δ / r) * (∫ s in x0..((2 - r) ^ n * x0), f_star s) ≤ (δ / r) * C_lim :=
      mul_le_mul_of_nonneg_left hint_le (div_nonneg (le_of_lt hδ0) (le_of_lt hr0))
    have h7 : 7 * ε = 7 * δ ^ 2 / r := by dsimp only [ε, x0]; ring
    have hδ_eq : (1 - r) / r = δ / r := rfl
    rw [hδ_eq] at hgeom
    have h15 : 7 * δ ^ 2 / r + 8 * δ ^ 2 / r ≤ 16 * δ ^ 2 / r := by
      rw [← add_div]
      exact div_le_div_of_nonneg_right (by nlinarith [sq_nonneg δ]) (le_of_lt hr0)
    linarith [hinf, hfull, hseed, hgeom, h1, hF_le, h8r, h7, h15]
  rw [div_le_iff₀ hδ0]
  have hrhs : (C_lim / r + 16 * (1 - r) / r) * (1 - r) = (δ / r) * C_lim + 16 * δ ^ 2 / r := by
    dsimp only [δ]; ring
  linarith [htot, hrhs]

/-! ### 3. General-Chain Lower Bound via Clamped-Antiderivative Telescoping & Full Limit Theorem -/

/-- Upper bound `C_lim ≤ 12` (so any chain with energy `≥ 12 δ` automatically exceeds `C_lim * δ`). -/
lemma C_lim_le_twelve : C_lim ≤ 12 := by
  unfold C_lim
  have hsplit : Set.Ioi (0 : ℝ) = Set.Ioc (0 : ℝ) 1 ∪ Set.Ioi (1 : ℝ) := by
    ext x; simp only [Set.mem_Ioi, Set.mem_union, Set.mem_Ioc]
    constructor
    · intro hx; rcases le_or_gt x 1 with h | h; exact Or.inl ⟨hx, h⟩; exact Or.inr h
    · rintro (⟨hx, _⟩ | hx); exact hx; linarith
  have hdisj : Disjoint (Set.Ioc (0 : ℝ) 1) (Set.Ioi (1 : ℝ)) :=
    Set.disjoint_left.mpr (fun _ hx1 hx2 => not_lt_of_ge hx1.2 hx2)
  have hint1 : IntegrableOn weakLossIntegrand (Set.Ioc (0 : ℝ) 1) volume :=
    C_lim_integrable.mono_set (fun _ hx => hx.1)
  have hint2 : IntegrableOn weakLossIntegrand (Set.Ioi (1 : ℝ)) volume :=
    C_lim_integrable.mono_set (fun _ hx => lt_trans (by norm_num : (0 : ℝ) < 1) hx)
  rw [hsplit, setIntegral_union hdisj measurableSet_Ioi hint1 hint2]
  have hb1 : ∫ L in Set.Ioc (0 : ℝ) 1, weakLossIntegrand L ≤ 6 := by
    have hle : ∫ L in Set.Ioc (0 : ℝ) 1, weakLossIntegrand L ≤ ∫ _L in Set.Ioc (0 : ℝ) 1, (6 : ℝ) := by
      apply setIntegral_mono_on hint1 (integrableOn_const (by simp)) measurableSet_Ioc
      intro x hx; exact le_of_lt (weakLossIntegrand_lt_six hx.1)
    have heq : ∫ _L in Set.Ioc (0 : ℝ) 1, (6 : ℝ) = 6 := by simp
    linarith
  have hb2 : ∫ L in Set.Ioi (1 : ℝ), weakLossIntegrand L ≤ 6 := by
    have hexp_int : IntegrableOn (fun L : ℝ => Real.exp (-(2 : ℝ) * L)) (Set.Ioi (1 : ℝ)) volume :=
      integrableOn_exp_mul_Ioi (by norm_num : -(2 : ℝ) < 0) 1
    have hdom : IntegrableOn (fun L : ℝ => 64 * Real.exp (-2 * L)) (Set.Ioi (1 : ℝ)) volume :=
      hexp_int.const_mul (64 : ℝ)
    have hle : ∫ L in Set.Ioi (1 : ℝ), weakLossIntegrand L ≤
        ∫ L in Set.Ioi (1 : ℝ), (64 * Real.exp (-2 * L)) := by
      apply setIntegral_mono_on hint2 hdom measurableSet_Ioi
      intro x hx; exact weakLossIntegrand_exp_tail (le_of_lt hx)
    have heval : ∫ L in Set.Ioi (1 : ℝ), (64 * Real.exp (-2 * L)) = 32 * Real.exp (-2) := by
      rw [MeasureTheory.integral_const_mul]
      have hderiv : ∀ x ∈ Set.Ici (1 : ℝ),
          HasDerivAt (fun s => -(Real.exp (-2 * s)) / 2) (Real.exp (-2 * x)) x := by
        intro x _
        have harg : HasDerivAt (fun s => -2 * s) (-2) x := by
          simpa using (hasDerivAt_id' x).const_mul (-2 : ℝ)
        convert (harg.exp.neg).div_const 2 using 1; ring
      have hlim : Tendsto (fun s => -(Real.exp (-2 * s)) / 2) atTop (nhds 0) := by
        have hlin : Tendsto (fun s : ℝ => -2 * s) atTop atBot :=
          Tendsto.const_mul_atTop_of_neg (by norm_num : (-2 : ℝ) < 0) tendsto_id
        have he : Tendsto (fun s : ℝ => Real.exp (-2 * s)) atTop (nhds 0) :=
          Real.tendsto_exp_atBot.comp hlin
        simpa using (he.neg).div_const 2
      have hI := integral_Ioi_of_hasDerivAt_of_tendsto' hderiv hexp_int hlim
      rw [hI, mul_one]; ring
    have he2 : (7 : ℝ) < Real.exp 2 := by
      have he1 : (27 / 10 : ℝ) < Real.exp 1 := lt_trans (by norm_num) Real.exp_one_gt_d9
      have hsq : Real.exp 2 = Real.exp 1 * Real.exp 1 := by rw [← Real.exp_add]; norm_num
      rw [hsq]; nlinarith
    have hem2 : Real.exp (-2) < 1 / 7 := by
      rw [Real.exp_neg, inv_lt_comm₀ (Real.exp_pos 2) (by norm_num : (0 : ℝ) < 1 / 7)]
      norm_num; linarith
    linarith
  linarith

/-- Pure real-number pointwise comparison for a single low-energy swing (`C_swing < 12 δ`),
isolated from `intervalIntegral` context to keep elaboration fast. -/
private lemma weak_loss_step_pt {a r δ sδ x y L u : ℝ}
    (hδ_pos : 0 < δ) (hsδ_pos : 0 < sδ) (hsδ_sq : sδ ^ 2 = δ)
    (hr0 : 1 / 2 < r) (hr1 : r < 1)
    (h6a : 6 * sδ < a) (hu_a : a ≤ u) (hu_lt1 : u + 6 * sδ < 1)
    (hx0 : 0 ≤ x) (hy0 : 0 ≤ y) (hL : 0 < L)
    (hxu : x ≤ u) (hu_ry : u ≤ r * y)
    (hC_lt : C_swing x y L < 12 * δ) :
    (δ / r ^ 2) * ((a - 4 * sδ) / (a + 6 * sδ)) * f_star (u + 6 * sδ) ≤
      (4 * δ / r ^ 2) * x * B_coeff L := by
  obtain ⟨hloc1, hloc2⟩ := weak_loss_step_localization hL (le_of_lt hC_lt)
  have hyx_abs : |y - x| < 4 * sδ := by
    have hsq : (y - x) ^ 2 < (4 * sδ) ^ 2 := by nlinarith [hsδ_sq]
    rw [← sq_abs] at hsq
    nlinarith [abs_nonneg (y - x)]
  have hA_half := A_coeff_ge_half hL
  have hsum_sq : (x + y - 2 * Real.tanh L) ^ 2 ≤ 24 * δ := by
    nlinarith [sq_nonneg (x + y - 2 * Real.tanh L)]
  have hsum_abs : |x + y - 2 * Real.tanh L| < 5 * sδ := by
    have hsq : (x + y - 2 * Real.tanh L) ^ 2 < (5 * sδ) ^ 2 := by nlinarith [hsδ_sq]
    rw [← sq_abs] at hsq
    nlinarith [abs_nonneg (x + y - 2 * Real.tanh L)]
  have htanh_ub : Real.tanh L < x + 6 * sδ := by
    have h1 := (abs_lt.mp hyx_abs).2
    have h2 := (abs_lt.mp hsum_abs).1
    linarith
  have hu_pos : 0 < u + 6 * sδ := by linarith
  have hL_le : L ≤ artanh (u + 6 * sδ) := by
    have htx_le : Real.tanh L < Real.tanh (artanh (u + 6 * sδ)) := by
      rw [tanh_artanh hu_pos hu_lt1]
      linarith
    by_contra hgt; push Not at hgt
    linarith [tanh_strictMono hgt]
  have hB_le : B_coeff (artanh (u + 6 * sδ)) ≤ B_coeff L := B_coeff_antitone hL hL_le
  have hx_u : ((a - 4 * sδ) / (a + 6 * sδ)) * (u + 6 * sδ) ≤ x := by
    have h1 : u - 4 * sδ ≤ x := by
      have hzy : r * y ≤ y := by nlinarith
      have hyx := (abs_lt.mp hyx_abs).2
      linarith
    have hratio : (a - 4 * sδ) * (u + 6 * sδ) ≤ (u - 4 * sδ) * (a + 6 * sδ) := by nlinarith
    have hden : 0 < a + 6 * sδ := by linarith
    have hdiv : ((a - 4 * sδ) / (a + 6 * sδ)) * (u + 6 * sδ) ≤ u - 4 * sδ := by
      rw [div_mul_eq_mul_div, div_le_iff₀ hden]; exact hratio
    linarith
  unfold f_star
  have hBpos : 0 < B_coeff (artanh (u + 6 * sδ)) := B_coeff_pos (artanh_pos hu_pos hu_lt1)
  have hmul1 : ((a - 4 * sδ) / (a + 6 * sδ)) * (4 * (u + 6 * sδ) * B_coeff (artanh (u + 6 * sδ))) ≤
      4 * x * B_coeff L := by
    have h1 : ((a - 4 * sδ) / (a + 6 * sδ)) * (u + 6 * sδ) * B_coeff (artanh (u + 6 * sδ)) ≤
        x * B_coeff (artanh (u + 6 * sδ)) :=
      mul_le_mul_of_nonneg_right hx_u (le_of_lt hBpos)
    have h2 : x * B_coeff (artanh (u + 6 * sδ)) ≤ x * B_coeff L :=
      mul_le_mul_of_nonneg_left hB_le hx0
    linarith
  have hdr2 : 0 < δ / r ^ 2 := div_pos hδ_pos (by positivity)
  have hlhs_rew : δ / r ^ 2 * ((a - 4 * sδ) / (a + 6 * sδ)) * (4 * (u + 6 * sδ) * B_coeff (artanh (u + 6 * sδ))) =
      (δ / r ^ 2) * (((a - 4 * sδ) / (a + 6 * sδ)) * (4 * (u + 6 * sδ) * B_coeff (artanh (u + 6 * sδ)))) := by ring
  have hrhs_rew : 4 * δ / r ^ 2 * x * B_coeff L = (δ / r ^ 2) * (4 * x * B_coeff L) := by ring
  rw [hlhs_rew, hrhs_rew]
  exact mul_le_mul_of_nonneg_left hmul1 (le_of_lt hdr2)

/-- Clamped-antiderivative telescoping lower bound on ANY compact `[a, b] ⊂ (0, 1)` for EVERY
finite-impact chain (including arbitrary backtracking!). -/
lemma weak_loss_compact_lower {a b r : ℝ} (ha : 0 < a) (hab : a < b) (hb : b < 1)
    (hr0 : 1 / 2 < r) (hr1 : r < 1)
    (hsmall : 6 * Real.sqrt (1 - r) < min a (1 - b))
    (steps : List SwingStep) :
    min 12 ((1 / r ^ 2) * ((a - 4 * Real.sqrt (1 - r)) / (a + 6 * Real.sqrt (1 - r))) *
      (∫ u in (a + 6 * Real.sqrt (1 - r))..(b + 6 * Real.sqrt (1 - r)), f_star u)) ≤
      chainEnergy r 0 steps / (1 - r) := by
  set δ := 1 - r
  set sδ := Real.sqrt δ
  have hδ0 : 0 < δ := by dsimp only [δ]; linarith
  have hsδ0 : 0 < sδ := Real.sqrt_pos.mpr hδ0
  have hsδ_sq : sδ ^ 2 = δ := Real.sq_sqrt (le_of_lt hδ0)
  have h6a : 6 * sδ < a := lt_of_lt_of_le hsmall (min_le_left _ _)
  have h6b : 6 * sδ < 1 - b := lt_of_lt_of_le hsmall (min_le_right _ _)
  by_cases hbig : 12 * δ ≤ chainEnergy r 0 steps
  · refine le_trans (min_le_left _ _) ?_
    rwa [le_div_iff₀ hδ0]
  push Not at hbig
  refine le_trans (min_le_right _ _) ?_
  rw [le_div_iff₀ hδ0]
  let clamp : ℝ → ℝ := fun t => max a (min t b)
  let G : ℝ → ℝ := fun t => ∫ s in a..(clamp t), f_star (s + 6 * sδ)
  have hf_shift_cont : ContinuousOn (fun s => f_star (s + 6 * sδ)) (Set.Icc a b) := by
    have hcont := f_star_continuousOn (show 0 < a + 6 * sδ by linarith only [ha, hsδ0])
      (show b + 6 * sδ < 1 by linarith only [h6b])
    refine hcont.comp (continuous_id.add continuous_const).continuousOn ?_
    intro s hs; exact ⟨by linarith only [hs.1], by linarith only [hs.2]⟩
  have hclamp_mem : ∀ t, a ≤ clamp t ∧ clamp t ≤ b := by
    intro t; dsimp only [clamp]
    exact ⟨le_max_left _ _, max_le (le_of_lt hab) (min_le_right _ _)⟩
  have hG_sub : ∀ x₁ x₂, clamp x₁ ≤ clamp x₂ →
      G x₂ - G x₁ = ∫ s in (clamp x₁)..(clamp x₂), f_star (s + 6 * sδ) := by
    intro x₁ x₂ hle
    dsimp only [G]
    have h1 := hclamp_mem x₁
    have h2 := hclamp_mem x₂
    have hi1 : IntervalIntegrable (fun s => f_star (s + 6 * sδ)) volume a (clamp x₁) :=
      (hf_shift_cont.mono (Set.Icc_subset_Icc (le_refl a) h1.2)).intervalIntegrable_of_Icc h1.1
    have hi2 : IntervalIntegrable (fun s => f_star (s + 6 * sδ)) volume (clamp x₁) (clamp x₂) :=
      (hf_shift_cont.mono (Set.Icc_subset_Icc h1.1 h2.2)).intervalIntegrable_of_Icc hle
    have hadd := intervalIntegral.integral_add_adjacent_intervals hi1 hi2
    linarith only [hadd]
  let c_fac := (δ / r ^ 2) * ((a - 4 * sδ) / (a + 6 * sδ))
  have hc_pos : 0 < c_fac := by
    dsimp only [c_fac]
    exact mul_pos (div_pos hδ0 (sq_pos_of_pos (by linarith only [hr0])))
      (div_pos (by linarith only [h6a, hsδ0]) (by linarith only [ha, hsδ0]))
  have hind : ∀ (st : List SwingStep) (x : ℝ), 0 ≤ x → chainEnergy r x st < 12 * δ →
      c_fac * ((∫ s in a..b, f_star (s + 6 * sδ)) - G x) ≤ chainEnergy r x st := by
    intro st
    induction st with
    | nil =>
      intro x _ hlt
      unfold chainEnergy at hlt ⊢
      have hbx : b ≤ x := by
        by_contra hxb; push Not at hxb
        have hx1 : x ≤ 1 := le_of_lt (lt_trans hxb hb)
        rw [F_of_le_one hx1] at hlt
        have h1mx : 6 * sδ < 1 - x := by linarith only [h6b, hxb]
        have hsq : 36 * δ < (1 - x) ^ 2 := by nlinarith only [h1mx, hsδ0, hsδ_sq]
        linarith only [hlt, hsq, hδ0]
      have hcl : clamp x = b := by dsimp only [clamp]; rw [min_eq_right hbx, max_eq_right (le_of_lt hab)]
      have hGx : G x = ∫ s in a..b, f_star (s + 6 * sδ) := by dsimp only [G]; rw [hcl]
      rw [hGx, sub_self, mul_zero]
      exact F_nonneg x
    | cons s rest ih =>
      intro x hx0 hlt
      unfold chainEnergy at hlt ⊢
      have hC_nn := C_swing_nonneg (x := x) (y := s.y) s.hL
      have hR_nn := chainEnergy_nonneg (r := r) (r * s.y) rest
      have hC_lt : C_swing x s.y s.L < 12 * δ := by linarith only [hlt, hR_nn]
      have hR_lt : chainEnergy r (r * s.y) rest < 12 * δ := by linarith only [hlt, hC_nn]
      have hnext := ih (r * s.y) (mul_nonneg (by linarith only [hr0]) s.hy) hR_lt
      have hstep_G : c_fac * (G (r * s.y) - G x) ≤ C_swing x s.y s.L := by
        by_cases hinc : clamp x < clamp (r * s.y)
        · rw [hG_sub x (r * s.y) (le_of_lt hinc)]
          have hx_le_cl : x ≤ clamp x := by
            by_contra hgt; push Not at hgt
            have hbx : b < x := by
              dsimp only [clamp] at hgt
              rcases le_or_gt x b with hxb | hbx
              · rw [min_eq_left hxb] at hgt; linarith only [hgt, le_max_right a x]
              · exact hbx
            have hcl_eq : clamp x = b := by dsimp only [clamp]; rw [min_eq_right (le_of_lt hbx), max_eq_right (le_of_lt hab)]
            linarith only [hcl_eq, hinc, (hclamp_mem (r * s.y)).2]
          have hcl_le_z : clamp (r * s.y) ≤ r * s.y := by
            by_contra hgt; push Not at hgt
            have hza : r * s.y < a := by
              dsimp only [clamp] at hgt
              rcases le_or_gt a (r * s.y) with haz | hza
              · linarith only [hgt, max_le haz (min_le_left (r * s.y) b)]
              · exact hza
            have hcl_eq : clamp (r * s.y) = a := by
              dsimp only [clamp]; rw [min_eq_left (le_of_lt (lt_trans hza hab)), max_eq_left (le_of_lt hza)]
            linarith only [hcl_eq, hinc, (hclamp_mem x).1]
          have hpt : ∀ u ∈ Set.Icc (clamp x) (clamp (r * s.y)),
              c_fac * f_star (u + 6 * sδ) ≤ (4 * δ / r ^ 2) * x * B_coeff s.L := by
            intro u hu
            have hu_a : a ≤ u := le_trans (hclamp_mem x).1 hu.1
            have hu_b : u ≤ b := le_trans hu.2 (hclamp_mem (r * s.y)).2
            exact weak_loss_step_pt hδ0 hsδ0 hsδ_sq hr0 hr1 h6a hu_a (by linarith only [hu_b, h6b])
              hx0 s.hy s.hL (le_trans hx_le_cl hu.1) (le_trans hu.2 hcl_le_z) hC_lt
          have hint_bound : c_fac * (∫ u in (clamp x)..(clamp (r * s.y)), f_star (u + 6 * sδ)) ≤
              (4 * δ / r ^ 2) * x * B_coeff s.L * (clamp (r * s.y) - clamp x) := by
            rw [← intervalIntegral.integral_const_mul]
            have hconst : (4 * δ / r ^ 2) * x * B_coeff s.L * (clamp (r * s.y) - clamp x) =
                ∫ _u in (clamp x)..(clamp (r * s.y)), ((4 * δ / r ^ 2) * x * B_coeff s.L) := by
              rw [intervalIntegral.integral_const, smul_eq_mul]; ring
            rw [hconst]
            have hi : IntervalIntegrable (fun u => f_star (u + 6 * sδ)) volume (clamp x) (clamp (r * s.y)) :=
              (hf_shift_cont.mono (Set.Icc_subset_Icc (hclamp_mem x).1 (hclamp_mem (r * s.y)).2)).intervalIntegrable_of_Icc
                (le_of_lt hinc)
            exact intervalIntegral.integral_mono_on (le_of_lt hinc) (hi.const_mul c_fac) intervalIntegrable_const hpt
          have hlen_le : clamp (r * s.y) - clamp x ≤ r * s.y - x := sub_le_sub hcl_le_z hx_le_cl
          have hwk : (4 * δ / r ^ 2) * x * (r * s.y - x) * B_coeff s.L ≤ C_swing x s.y s.L :=
            weak_loss_step_lower (r := r) (x := x) (y := s.y) (L := s.L) (by linarith only [hr0]) s.hL
          have hcoeff_nn : 0 ≤ (4 * δ / r ^ 2) * x * B_coeff s.L :=
            mul_nonneg (mul_nonneg (div_nonneg (mul_nonneg (by norm_num) (le_of_lt hδ0)) (sq_nonneg r)) hx0)
              (le_of_lt (B_coeff_pos s.hL))
          have hstep_le : (4 * δ / r ^ 2) * x * B_coeff s.L * (clamp (r * s.y) - clamp x) ≤
              (4 * δ / r ^ 2) * x * (r * s.y - x) * B_coeff s.L := by
            have h1 := mul_le_mul_of_nonneg_left hlen_le hcoeff_nn
            have h2 : (4 * δ / r ^ 2) * x * B_coeff s.L * (r * s.y - x) =
                (4 * δ / r ^ 2) * x * (r * s.y - x) * B_coeff s.L := by ring
            exact h2 ▸ h1
          exact le_trans (le_trans hint_bound hstep_le) hwk
        · push Not at hinc
          have hneg : G (r * s.y) - G x ≤ 0 := by
            have hsub := hG_sub (r * s.y) x hinc
            have hi : 0 ≤ ∫ s in (clamp (r * s.y))..(clamp x), f_star (s + 6 * sδ) := by
              apply intervalIntegral.integral_nonneg hinc
              intro u hu
              have hu_a : a ≤ u := le_trans (hclamp_mem (r * s.y)).1 hu.1
              have hu_b : u ≤ b := le_trans hu.2 (hclamp_mem x).2
              exact le_of_lt (f_star_pos (by linarith only [ha, hu_a, hsδ0]) (by linarith only [hu_b, h6b]))
            linarith only [hsub, hi]
          have hmul_np : c_fac * (G (r * s.y) - G x) ≤ 0 := mul_nonpos_of_nonneg_of_nonpos (le_of_lt hc_pos) hneg
          linarith only [hmul_np, hC_nn]
      linarith only [hstep_G, hnext]
  have h0 := hind steps 0 (le_refl 0) hbig
  have hcl0 : clamp 0 = a := by
    dsimp only [clamp]; rw [min_eq_left (by linarith only [ha, hab]), max_eq_left (le_of_lt ha)]
  have hG0 : G 0 = 0 := by dsimp only [G]; rw [hcl0, intervalIntegral.integral_same]
  rw [hG0, sub_zero] at h0
  have hshift : ∫ s in a..b, f_star (s + 6 * sδ) =
      ∫ u in (a + 6 * sδ)..(b + 6 * sδ), f_star u :=
    intervalIntegral.integral_comp_add_right f_star (6 * sδ)
  rw [hshift] at h0
  dsimp only [c_fac] at h0
  have heq : 1 / r ^ 2 * ((a - 4 * sδ) / (a + 6 * sδ)) *
      (∫ u in (a + 6 * sδ)..(b + 6 * sδ), f_star u) * δ =
      δ / r ^ 2 * ((a - 4 * sδ) / (a + 6 * sδ)) *
      (∫ u in (a + 6 * sδ)..(b + 6 * sδ), f_star u) := by ring
  linarith

/-- **Theorem 5 (Complete End-to-End Lean 4 Weak-Loss Limit):**
`lim_{r ↑ 1} infChainEnergy(r) / (1 - r) = C_lim`. -/
theorem weak_loss_tendsto_C_lim :
    Tendsto (fun r => infChainEnergy r / (1 - r)) (nhdsWithin 1 (Set.Iio 1)) (nhds C_lim) := by
  rw [Metric.tendsto_nhdsWithin_nhds]
  intro ε hε
  -- Step 1: Pick `0 < L₁ < L₂` so `∫ L in L₁..L₂, weakLossIntegrand L > C_lim - ε / 3`!
  -- Use `intervalIntegral_tendsto_integral_Ioi` on `[L₁, L₂]`:
  have hex_L : ∃ L₁ L₂ : ℝ, 0 < L₁ ∧ L₁ < L₂ ∧ C_lim - ε / 3 < ∫ L in L₁..L₂, weakLossIntegrand L := by
    -- As `L₁ → 0⁺`, `∫ L in Set.Ioi L₁, weakLossIntegrand L → C_lim` (difference is `∫_(0, L₁] ≤ 6 L₁`!)
    set L₁ := min (1 / 2 : ℝ) (ε / 36)
    have hL1_pos : 0 < L₁ := lt_min (by norm_num) (by linarith)
    have hL1_le : L₁ ≤ 1 := le_trans (min_le_left _ _) (by norm_num)
    have htail0 : ∫ L in Set.Ioc (0 : ℝ) L₁, weakLossIntegrand L ≤ 6 * L₁ := by
      have hi : IntegrableOn weakLossIntegrand (Set.Ioc (0 : ℝ) L₁) volume :=
        C_lim_integrable.mono_set (fun _ hx => hx.1)
      have hle : ∫ L in Set.Ioc (0 : ℝ) L₁, weakLossIntegrand L ≤ ∫ _L in Set.Ioc (0 : ℝ) L₁, (6 : ℝ) :=
        setIntegral_mono_on hi (integrableOn_const (by simp)) measurableSet_Ioc
          (fun x hx => le_of_lt (weakLossIntegrand_lt_six hx.1))
      have heq : ∫ _L in Set.Ioc (0 : ℝ) L₁, (6 : ℝ) = 6 * L₁ := by
        simp [max_eq_left (le_of_lt hL1_pos)]; ring
      linarith
    -- As `L₂ → ∞`, `∫ L in L₁..L₂, weakLossIntegrand L → ∫ L in Set.Ioi L₁, weakLossIntegrand L`!
    have htend_top := intervalIntegral_tendsto_integral_Ioi L₁
      (C_lim_integrable.mono_set (fun _ hx => lt_trans hL1_pos hx)) tendsto_id
    have hsplit : Set.Ioi (0 : ℝ) = Set.Ioc (0 : ℝ) L₁ ∪ Set.Ioi L₁ := by
      ext x; simp only [Set.mem_Ioi, Set.mem_union, Set.mem_Ioc]
      constructor
      · intro hx; rcases le_or_gt x L₁ with h | h; exact Or.inl ⟨hx, h⟩; exact Or.inr h
      · rintro (⟨hx, _⟩ | hx); exact hx; exact lt_trans hL1_pos hx
    have hdisj : Disjoint (Set.Ioc (0 : ℝ) L₁) (Set.Ioi L₁) :=
      Set.disjoint_left.mpr (fun _ h1 h2 => not_lt_of_ge h1.2 h2)
    have hsum_I : C_lim = (∫ L in Set.Ioc (0 : ℝ) L₁, weakLossIntegrand L) +
        (∫ L in Set.Ioi L₁, weakLossIntegrand L) := by
      unfold C_lim
      rw [hsplit, setIntegral_union hdisj measurableSet_Ioi
        (C_lim_integrable.mono_set (fun _ hx => hx.1))
        (C_lim_integrable.mono_set (fun _ hx => lt_trans hL1_pos hx))]
    have hIoi_gt : C_lim - ε / 6 ≤ ∫ L in Set.Ioi L₁, weakLossIntegrand L := by
      have : 6 * L₁ ≤ ε / 6 := by
        have := min_le_right (1 / 2 : ℝ) (ε / 36); linarith
      linarith
    have hev : ∀ᶠ L₂ in atTop, C_lim - ε / 3 < ∫ L in L₁..L₂, weakLossIntegrand L :=
      htend_top.eventually (Ioi_mem_nhds (by linarith))
    have hev_gt : ∀ᶠ L₂ in atTop, L₁ < L₂ := eventually_gt_atTop L₁
    obtain ⟨L₂, hL2_int, hL2_gt⟩ := (hev.and hev_gt).exists
    exact ⟨L₁, L₂, hL1_pos, hL2_gt, hL2_int⟩
  obtain ⟨L₁, L₂, hL1, hL12, hI_gt⟩ := hex_L
  set a := Real.tanh L₁
  set b := Real.tanh L₂
  have ha : 0 < a := tanh_pos_of_pos hL1
  have hab : a < b := tanh_strictMono hL12
  have hb : b < 1 := tanh_lt_one L₂
  have hI_ab : ∫ u in a..b, f_star u = ∫ L in L₁..L₂, weakLossIntegrand L :=
    integral_f_star_eq_weakLoss hL1 (le_of_lt hL12)
  -- Step 2: Elementary 5-line lower bound on shifted integral:
  -- `∫_a^b f_star - 6 sδ f_star a ≤ ∫_{a + 6 sδ}^{b + 6 sδ} f_star` whenever `6 sδ < min (b - a) (1 - b)`!
  have hshift_lb : ∀ r : ℝ, 1 / 2 < r → r < 1 →
      6 * Real.sqrt (1 - r) < min (b - a) (1 - b) →
      (∫ u in a..b, f_star u) - 6 * Real.sqrt (1 - r) * f_star a ≤
        ∫ u in (a + 6 * Real.sqrt (1 - r))..(b + 6 * Real.sqrt (1 - r)), f_star u := by
    intro r _ hr1 hsm
    set s := 6 * Real.sqrt (1 - r)
    have hs0 : 0 < s := mul_pos (by norm_num) (Real.sqrt_pos.mpr (by linarith))
    have hs_ba : s < b - a := lt_of_lt_of_le hsm (min_le_left _ _)
    have hs_1b : s < 1 - b := lt_of_lt_of_le hsm (min_le_right _ _)
    have hcont := f_star_continuousOn ha (show b + s < 1 by linarith)
    have hi_ab : IntervalIntegrable f_star volume a b :=
      (hcont.mono (Set.Icc_subset_Icc (le_refl a) (by linarith))).intervalIntegrable_of_Icc (le_of_lt hab)
    have hi_bb : IntervalIntegrable f_star volume b (b + s) :=
      (hcont.mono (Set.Icc_subset_Icc (le_of_lt hab) (le_refl _))).intervalIntegrable_of_Icc (by linarith)
    have hi_aa : IntervalIntegrable f_star volume a (a + s) :=
      (hcont.mono (Set.Icc_subset_Icc (le_refl a) (by linarith))).intervalIntegrable_of_Icc (by linarith)
    have hi_mid : IntervalIntegrable f_star volume (a + s) (b + s) :=
      (hcont.mono (Set.Icc_subset_Icc (by linarith) (le_refl _))).intervalIntegrable_of_Icc (by linarith)
    have hadd1 := intervalIntegral.integral_add_adjacent_intervals hi_ab hi_bb
    have hadd2 := intervalIntegral.integral_add_adjacent_intervals hi_aa hi_mid
    have hhead : ∫ u in a..(a + s), f_star u ≤ s * f_star a := by
      have hconst : s * f_star a = ∫ _u in a..(a + s), f_star a := by
        rw [intervalIntegral.integral_const, smul_eq_mul]; ring
      rw [hconst]
      apply intervalIntegral.integral_mono_on (by linarith) hi_aa intervalIntegrable_const
      intro u hu
      exact f_star_antitone ha (by linarith [hu.2]) hu.1
    have htail : 0 ≤ ∫ u in b..(b + s), f_star u := by
      apply intervalIntegral.integral_nonneg (by linarith)
      intro u hu
      exact le_of_lt (f_star_pos (by linarith [hu.1]) (by linarith [hu.2]))
    linarith
  -- Step 3: Tendsto of our explicit upper and lower functions as `r → 1⁻`!
  have hup_tend : Tendsto (fun r : ℝ => C_lim / r + 16 * (1 - r) / r)
      (nhdsWithin 1 (Set.Iio 1)) (nhds C_lim) := by
    have hid : Tendsto (fun r : ℝ => r) (nhdsWithin 1 (Set.Iio 1)) (nhds 1) :=
      tendsto_nhdsWithin_of_tendsto_nhds tendsto_id
    have h1 : Tendsto (fun r : ℝ => C_lim / r) (nhdsWithin 1 (Set.Iio 1)) (nhds (C_lim / 1)) :=
      tendsto_const_nhds.div hid (by norm_num)
    have h2 : Tendsto (fun r : ℝ => 16 * (1 - r) / r) (nhdsWithin 1 (Set.Iio 1)) (nhds (16 * (1 - 1) / 1)) :=
      ((tendsto_const_nhds.sub hid).const_mul 16).div hid (by norm_num)
    simpa using h1.add h2
  have hsqrt_tend : Tendsto (fun r : ℝ => Real.sqrt (1 - r)) (nhdsWithin 1 (Set.Iio 1)) (nhds 0) := by
    have hid : Tendsto (fun r : ℝ => r) (nhdsWithin 1 (Set.Iio 1)) (nhds 1) :=
      tendsto_nhdsWithin_of_tendsto_nhds tendsto_id
    have h1 : Tendsto (fun r : ℝ => 1 - r) (nhdsWithin 1 (Set.Iio 1)) (nhds 0) := by
      simpa using (tendsto_const_nhds (x := (1 : ℝ))).sub hid
    have h2 := (Real.continuous_sqrt.tendsto 0).comp h1
    simpa only [Function.comp_def, Real.sqrt_zero] using h2
  let loFn : ℝ → ℝ := fun r =>
    (1 / r ^ 2) * ((a - 4 * Real.sqrt (1 - r)) / (a + 6 * Real.sqrt (1 - r))) *
      ((∫ u in a..b, f_star u) - 6 * Real.sqrt (1 - r) * f_star a)
  have hlo_tend : Tendsto loFn (nhdsWithin 1 (Set.Iio 1)) (nhds (∫ u in a..b, f_star u)) := by
    dsimp only [loFn]
    have hid : Tendsto (fun r : ℝ => r) (nhdsWithin 1 (Set.Iio 1)) (nhds 1) :=
      tendsto_nhdsWithin_of_tendsto_nhds tendsto_id
    have h1 : Tendsto (fun r : ℝ => 1 / r ^ 2) (nhdsWithin 1 (Set.Iio 1)) (nhds (1 / 1 ^ 2)) :=
      tendsto_const_nhds.div (hid.pow 2) (by norm_num)
    have h2 : Tendsto (fun r : ℝ => (a - 4 * Real.sqrt (1 - r)) / (a + 6 * Real.sqrt (1 - r)))
        (nhdsWithin 1 (Set.Iio 1)) (nhds ((a - 4 * 0) / (a + 6 * 0))) :=
      (tendsto_const_nhds.sub (hsqrt_tend.const_mul 4)).div
        (tendsto_const_nhds.add (hsqrt_tend.const_mul 6)) (by linarith)
    have h3 : Tendsto (fun r : ℝ => (∫ u in a..b, f_star u) - 6 * Real.sqrt (1 - r) * f_star a)
        (nhdsWithin 1 (Set.Iio 1)) (nhds ((∫ u in a..b, f_star u) - 6 * 0 * f_star a)) :=
      tendsto_const_nhds.sub ((hsqrt_tend.const_mul 6).mul tendsto_const_nhds)
    have hprod := (h1.mul h2).mul h3
    have hlim_eq : 1 / (1 : ℝ) ^ 2 * ((a - 4 * 0) / (a + 6 * 0)) *
        ((∫ u in a..b, f_star u) - 6 * 0 * f_star a) = ∫ u in a..b, f_star u := by
      field_simp [ne_of_gt ha]; ring
    rwa [hlim_eq] at hprod
  -- Combine all eventual conditions in `nhdsWithin 1 (Set.Iio 1)` to extract a concrete `δ_rad > 0`!
  have hev_up : ∀ᶠ r in nhdsWithin 1 (Set.Iio 1), C_lim / r + 16 * (1 - r) / r < C_lim + ε :=
    hup_tend.eventually (Iio_mem_nhds (by linarith))
  have hev_lo : ∀ᶠ r in nhdsWithin 1 (Set.Iio 1), C_lim - ε < loFn r :=
    hlo_tend.eventually (Ioi_mem_nhds (by linarith))
  have hev_r : ∀ᶠ r in nhdsWithin 1 (Set.Iio 1), (1 / 2 : ℝ) < r :=
    eventually_nhdsWithin_of_eventually_nhds (Ioi_mem_nhds (by norm_num))
  have hev_sm1 : ∀ᶠ r in nhdsWithin 1 (Set.Iio 1), 6 * Real.sqrt (1 - r) < min a (1 - b) :=
    (hsqrt_tend.const_mul 6).eventually (Iio_mem_nhds (lt_min (by linarith) (by linarith)))
  have hev_sm2 : ∀ᶠ r in nhdsWithin 1 (Set.Iio 1), 6 * Real.sqrt (1 - r) < min (b - a) (1 - b) :=
    (hsqrt_tend.const_mul 6).eventually (Iio_mem_nhds (lt_min (by linarith) (by linarith)))
  have hev_all := hev_up.and (hev_lo.and (hev_r.and (hev_sm1.and hev_sm2)))
  rw [eventually_nhdsWithin_iff, Metric.eventually_nhds_iff] at hev_all
  obtain ⟨δ_rad, hδ_rad, hprop⟩ := hev_all
  refine ⟨δ_rad, hδ_rad, ?_⟩
  intro r hr_lt1 hdist
  obtain ⟨hup, hlo, hr_half, hsm1, hsm2⟩ := hprop hdist hr_lt1
  have hr1 : r < 1 := hr_lt1
  have hδ_pos : 0 < 1 - r := by linarith
  -- Upper inequality
  have hU : infChainEnergy r / (1 - r) < C_lim + ε :=
    lt_of_le_of_lt (weak_loss_nonasymptotic_upper hr_half hr1) hup
  -- Lower inequality via `le_infChainEnergy` + `weak_loss_compact_lower`
  have hL : C_lim - ε < infChainEnergy r / (1 - r) := by
    have hle_steps : ∀ steps : List SwingStep,
        (min 12 (loFn r)) * (1 - r) ≤ chainEnergy r 0 steps := by
      intro steps
      have hc := weak_loss_compact_lower ha hab hb hr_half hr1 hsm1 steps
      have hs := hshift_lb r hr_half hr1 hsm2
      have hfac_nn : 0 ≤ (1 / r ^ 2) * ((a - 4 * Real.sqrt (1 - r)) / (a + 6 * Real.sqrt (1 - r))) := by
        have h6a : 6 * Real.sqrt (1 - r) < a := lt_of_lt_of_le hsm1 (min_le_left _ _)
        have hs0 : 0 ≤ Real.sqrt (1 - r) := Real.sqrt_nonneg _
        exact mul_nonneg (by positivity) (div_nonneg (by linarith) (by linarith))
      have hlo_le : loFn r ≤ (1 / r ^ 2) * ((a - 4 * Real.sqrt (1 - r)) / (a + 6 * Real.sqrt (1 - r))) *
          (∫ u in (a + 6 * Real.sqrt (1 - r))..(b + 6 * Real.sqrt (1 - r)), f_star u) :=
        mul_le_mul_of_nonneg_left hs hfac_nn
      have hmin_le : min 12 (loFn r) ≤ chainEnergy r 0 steps / (1 - r) :=
        le_trans (min_le_min_left 12 hlo_le) hc
      rwa [le_div_iff₀ hδ_pos] at hmin_le
    have hinf_ge : min 12 (loFn r) ≤ infChainEnergy r / (1 - r) := by
      rw [le_div_iff₀ hδ_pos]
      exact le_infChainEnergy hle_steps
    have h12 : C_lim - ε < 12 := by linarith [C_lim_le_twelve]
    exact lt_of_lt_of_le (lt_min h12 hlo) hinf_ge
  rw [Real.dist_eq, abs_lt]
  exact ⟨by linarith, by linarith⟩

end
end RockingOverturning
