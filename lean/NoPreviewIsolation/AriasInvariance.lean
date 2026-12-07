import NoPreviewIsolation.Smootherstep
import Mathlib.MeasureTheory.Integral.IntervalIntegral.Basic
import Mathlib.MeasureTheory.Integral.IntervalIntegral.IntegrationByParts
import Mathlib.Tactic.FieldSimp

/-!
# Exact Rational Arias-Energy Invariance of the USR Pulse Continuum

Formalizes Lemma 2.1 (eqs. (3.2)–(3.3)) of
*The Price of Having No Preview in Stroke-Limited Seismic Isolation*:
- Full 6-segment piecewise definition of the C² uncertain-second-reversal (USR) pulse `f_usr`,
- Prefix identity `f_usr p tr t = f_usr p tr' t` for all `t ≤ tr ≤ tr'`,
- Exact Lebesgue/interval integral evaluation of the Arias energy `∫₀^T f_usr(t)² dt` proving
  strict independence from the reversal onset `tr ∈ [t₁, t₂]`,
- Exact rational values `879 / 440` (canonical pure-inertia parameters) and
  `395707 / 36960` (damped base-isolated oscillator parameters).
-/

namespace NoPreviewIsolation

noncomputable section

open Real MeasureTheory intervalIntegral

/-- Parameter bundle for the 6-segment C² uncertain-second-reversal (USR) pulse family (3.2). -/
structure USRParams where
  t₁ : ℝ
  t₂ : ℝ
  A₁ : ℝ
  A₂ : ℝ
  δ_r : ℝ
  δ_h_min : ℝ
  δ_e : ℝ
  T : ℝ
  ht₁_pos : 0 < t₁
  ht₁_lt_t₂ : t₁ < t₂
  hA₁_pos : 0 < A₁
  hA₂_pos : 0 < A₂
  hδ_r_pos : 0 < δ_r
  hδ_h_min_pos : 0 < δ_h_min
  hδ_e_pos : 0 < δ_e

namespace USRParams

/-- Plateau-compensated hold duration `δ_h(t_r) = δ_{h,min} + (A₁ / A₂)² (t₂ - t_r)`. -/
def δ_h (p : USRParams) (tr : ℝ) : ℝ :=
  p.δ_h_min + (p.A₁ / p.A₂) ^ 2 * (p.t₂ - tr)

/-- End of reversal ramp `b₃(t_r) = t_r + δ_r`. -/
def b₃ (p : USRParams) (tr : ℝ) : ℝ := tr + p.δ_r

/-- End of negative plateau `b₄(t_r) = b₃(t_r) + δ_h(t_r)`. -/
def b₄ (p : USRParams) (tr : ℝ) : ℝ := p.b₃ tr + p.δ_h tr

/-- End of exit ramp `b₅(t_r) = b₄(t_r) + δ_e`. -/
def b₅ (p : USRParams) (tr : ℝ) : ℝ := p.b₄ tr + p.δ_e

theorem δ_h_pos (p : USRParams) {tr : ℝ} (htr : tr ≤ p.t₂) : 0 < p.δ_h tr := by
  unfold δ_h
  have h1 : 0 ≤ (p.A₁ / p.A₂) ^ 2 * (p.t₂ - tr) :=
    mul_nonneg (sq_nonneg _) (sub_nonneg.mpr htr)
  linarith [p.hδ_h_min_pos]

/-- Closed-form `t_r`-independent Arias energy formula (eq. (3.3)). -/
def ariasEnergy (p : USRParams) : ℝ :=
  (181 / 462 : ℝ) * p.A₁ ^ 2 * p.t₁ +
  p.A₁ ^ 2 * (p.t₂ - p.t₁) +
  p.A₂ ^ 2 * p.δ_h_min +
  p.δ_r * ((181 / 462 : ℝ) * (p.A₁ ^ 2 + p.A₂ ^ 2) - (50 / 231 : ℝ) * p.A₁ * p.A₂) +
  (181 / 462 : ℝ) * p.A₂ ^ 2 * p.δ_e

end USRParams

/-- Piecewise C² uncertain-second-reversal pulse `f_{t_r}(t)` (eq. (3.2)). -/
def f_usr (p : USRParams) (tr t : ℝ) : ℝ :=
  if t ≤ p.t₁ then p.A₁ * S (t / p.t₁)
  else if t ≤ tr then p.A₁
  else if t ≤ p.b₃ tr then p.A₁ - (p.A₁ + p.A₂) * S ((t - tr) / p.δ_r)
  else if t ≤ p.b₄ tr then -p.A₂
  else if t ≤ p.b₅ tr then -p.A₂ * (1 - S ((t - p.b₄ tr) / p.δ_e))
  else 0

/-- Exact prefix identity (Lemma 2.1(2)): branches `t_r ≤ t_r'` agree identically on `[0, t_r]`. -/
theorem f_usr_prefix_eq (p : USRParams) {tr tr' t : ℝ} (htr : tr ≤ tr') (ht : t ≤ tr) :
    f_usr p tr t = f_usr p tr' t := by
  unfold f_usr
  by_cases h1 : t ≤ p.t₁
  · simp [h1]
  · have ht' : t ≤ tr' := le_trans ht htr
    simp [h1, ht, ht']

/-- Helper: affine change of variables on `[a, a + δ]` with `δ > 0`. -/
private lemma integral_affine_shift_scale {a δ : ℝ} (hδ : 0 < δ) {g : ℝ → ℝ} :
    ∫ t in a..(a + δ), g ((t - a) / δ) = δ * ∫ ξ in (0 : ℝ)..1, g ξ := by
  have hsub :
      ∫ t in a..(a + δ), g (δ⁻¹ * t + (-(a / δ))) =
        (δ⁻¹)⁻¹ * ∫ ξ in (δ⁻¹ * a + (-(a / δ)))..(δ⁻¹ * (a + δ) + (-(a / δ))), g ξ :=
    intervalIntegral.integral_comp_mul_add (f := g) (a := a) (b := a + δ) (c := δ⁻¹)
      (inv_ne_zero (ne_of_gt hδ)) (-(a / δ))
  have hfun : (fun t : ℝ => g ((t - a) / δ)) = fun t => g (δ⁻¹ * t + (-(a / δ))) := by
    ext t; congr 1; ring
  rw [hfun, hsub, inv_inv]
  have hlo : δ⁻¹ * a + -(a / δ) = 0 := by field_simp; ring
  have hhi : δ⁻¹ * (a + δ) + -(a / δ) = 1 := by field_simp; ring
  rw [hlo, hhi]

/-- Exact segment-wise integral helper: two functions agreeing on `Set.Ioo a b` have equal
interval integrals on `a..b` when `a ≤ b`. -/
private lemma integral_congr_Ioo {a b : ℝ} (hab : a ≤ b) {f g : ℝ → ℝ}
    (h : ∀ t ∈ Set.Ioo a b, f t = g t) :
    ∫ t in a..b, f t = ∫ t in a..b, g t := by
  refine intervalIntegral.integral_congr_ae ?_
  have hne : ∀ᵐ t ∂volume, t ≠ b := by
    rw [ae_iff]; simp
  filter_upwards [hne] with t hnb ht
  rw [Set.uIoc_of_le hab] at ht
  exact h t ⟨ht.1, lt_of_le_of_ne ht.2 hnb⟩

/-- Helper: `f_usr p tr` is `IntervalIntegrable` on any subinterval where it agrees on `Ioo` with a
continuous function. -/
private lemma intervalIntegrable_of_eq_on_Ioo {a b : ℝ} (hab : a ≤ b) {f g : ℝ → ℝ}
    (hg : Continuous g) (h : ∀ t ∈ Set.Ioo a b, f t = g t) :
    IntervalIntegrable f volume a b := by
  refine (hg.intervalIntegrable a b).congr_ae ?_
  change ∀ᵐ t ∂volume.restrict (Set.uIoc a b), g t = f t
  rw [MeasureTheory.ae_restrict_iff' measurableSet_uIoc]
  have hne : ∀ᵐ t ∂volume, t ≠ b := by
    rw [ae_iff]; simp
  filter_upwards [hne] with t hnb ht
  rw [Set.uIoc_of_le hab] at ht
  exact (h t ⟨ht.1, lt_of_le_of_ne ht.2 hnb⟩).symm

/-- **Lemma 2.1(3) (Exact Rational Arias-Energy Invariance, eq. (3.3)).**
For any valid USR parameter bundle and any reversal onset `tr ∈ [t₁, t₂]` with `b₅(tr) ≤ T`,
the total squared-acceleration integral `∫₀^T f_{t_r}(t)² dt` equals the `t_r`-independent
exact closed-form expression `p.ariasEnergy`. -/
theorem integral_f_usr_sq_eq (p : USRParams) {tr : ℝ}
    (htr₁ : p.t₁ ≤ tr) (htr₂ : tr ≤ p.t₂) (hb₅ : p.b₅ tr ≤ p.T) :
    ∫ t in (0 : ℝ)..p.T, (f_usr p tr t) ^ 2 = p.ariasEnergy := by
  have h0_t1 : (0 : ℝ) ≤ p.t₁ := le_of_lt p.ht₁_pos
  have hδh_pos : 0 < p.δ_h tr := p.δ_h_pos htr₂
  have htr_b3 : tr ≤ p.b₃ tr := by unfold USRParams.b₃; linarith [p.hδ_r_pos]
  have hb3_b4 : p.b₃ tr ≤ p.b₄ tr := by unfold USRParams.b₄; linarith [hδh_pos]
  have hb4_b5 : p.b₄ tr ≤ p.b₅ tr := by unfold USRParams.b₅; linarith [p.hδ_e_pos]

  -- Segment functions (continuous on ℝ)
  let g1 : ℝ → ℝ := fun t => (p.A₁ * S ((t - 0) / p.t₁)) ^ 2
  let g2 : ℝ → ℝ := fun _ => p.A₁ ^ 2
  let g3 : ℝ → ℝ := fun t => (p.A₁ - (p.A₁ + p.A₂) * S ((t - tr) / p.δ_r)) ^ 2
  let g4 : ℝ → ℝ := fun _ => (-p.A₂) ^ 2
  let g5 : ℝ → ℝ := fun t => (-p.A₂ * (1 - S ((t - p.b₄ tr) / p.δ_e))) ^ 2
  let g6 : ℝ → ℝ := fun _ => 0

  have hg1_cont : Continuous g1 :=
    (continuous_const.mul (S_continuous.comp ((continuous_id.sub continuous_const).div_const _))).pow 2
  have hg2_cont : Continuous g2 := continuous_const
  have hg3_cont : Continuous g3 :=
    (continuous_const.sub (continuous_const.mul
      (S_continuous.comp ((continuous_id.sub continuous_const).div_const _)))).pow 2
  have hg4_cont : Continuous g4 := continuous_const
  have hg5_cont : Continuous g5 :=
    (continuous_const.mul (continuous_const.sub
      (S_continuous.comp ((continuous_id.sub continuous_const).div_const _)))).pow 2
  have hg6_cont : Continuous g6 := continuous_const

  -- Segment-wise agreement on open intervals
  have hseg1 : ∀ t ∈ Set.Ioo (0 : ℝ) p.t₁, (f_usr p tr t) ^ 2 = g1 t := by
    intro t ht
    have hle : t ≤ p.t₁ := le_of_lt ht.2
    simp only [f_usr, hle, ↓reduceIte, g1, sub_zero]
  have hseg2 : ∀ t ∈ Set.Ioo p.t₁ tr, (f_usr p tr t) ^ 2 = g2 t := by
    intro t ht
    have h1 : ¬ t ≤ p.t₁ := not_le.mpr ht.1
    have h2 : t ≤ tr := le_of_lt ht.2
    simp only [f_usr, h1, h2, ↓reduceIte, g2]
  have hseg3 : ∀ t ∈ Set.Ioo tr (p.b₃ tr), (f_usr p tr t) ^ 2 = g3 t := by
    intro t ht
    have h1 : ¬ t ≤ p.t₁ := not_le.mpr (lt_of_le_of_lt htr₁ ht.1)
    have h2 : ¬ t ≤ tr := not_le.mpr ht.1
    have h3 : t ≤ p.b₃ tr := le_of_lt ht.2
    simp only [f_usr, h1, h2, h3, ↓reduceIte, g3]
  have hseg4 : ∀ t ∈ Set.Ioo (p.b₃ tr) (p.b₄ tr), (f_usr p tr t) ^ 2 = g4 t := by
    intro t ht
    have h1 : ¬ t ≤ p.t₁ := not_le.mpr (lt_of_le_of_lt (le_trans htr₁ htr_b3) ht.1)
    have h2 : ¬ t ≤ tr := not_le.mpr (lt_of_le_of_lt htr_b3 ht.1)
    have h3 : ¬ t ≤ p.b₃ tr := not_le.mpr ht.1
    have h4 : t ≤ p.b₄ tr := le_of_lt ht.2
    simp only [f_usr, h1, h2, h3, h4, ↓reduceIte, g4]
  have hseg5 : ∀ t ∈ Set.Ioo (p.b₄ tr) (p.b₅ tr), (f_usr p tr t) ^ 2 = g5 t := by
    intro t ht
    have h1 : ¬ t ≤ p.t₁ := not_le.mpr (lt_of_le_of_lt (le_trans htr₁ (le_trans htr_b3 hb3_b4)) ht.1)
    have h2 : ¬ t ≤ tr := not_le.mpr (lt_of_le_of_lt (le_trans htr_b3 hb3_b4) ht.1)
    have h3 : ¬ t ≤ p.b₃ tr := not_le.mpr (lt_of_le_of_lt hb3_b4 ht.1)
    have h4 : ¬ t ≤ p.b₄ tr := not_le.mpr ht.1
    have h5 : t ≤ p.b₅ tr := le_of_lt ht.2
    simp only [f_usr, h1, h2, h3, h4, h5, ↓reduceIte, g5]
  have hseg6 : ∀ t ∈ Set.Ioo (p.b₅ tr) p.T, (f_usr p tr t) ^ 2 = g6 t := by
    intro t ht
    have h1 : ¬ t ≤ p.t₁ := not_le.mpr
      (lt_of_le_of_lt (le_trans htr₁ (le_trans htr_b3 (le_trans hb3_b4 hb4_b5))) ht.1)
    have h2 : ¬ t ≤ tr := not_le.mpr
      (lt_of_le_of_lt (le_trans htr_b3 (le_trans hb3_b4 hb4_b5)) ht.1)
    have h3 : ¬ t ≤ p.b₃ tr := not_le.mpr (lt_of_le_of_lt (le_trans hb3_b4 hb4_b5) ht.1)
    have h4 : ¬ t ≤ p.b₄ tr := not_le.mpr (lt_of_le_of_lt hb4_b5 ht.1)
    have h5 : ¬ t ≤ p.b₅ tr := not_le.mpr ht.1
    simp only [f_usr, h1, h2, h3, h4, h5, ↓reduceIte, g6, ne_eq, OfNat.ofNat_ne_zero,
      not_false_eq_true, zero_pow]

  -- Interval integrability on each segment
  have hi1 : IntervalIntegrable (fun t => (f_usr p tr t) ^ 2) volume 0 p.t₁ :=
    intervalIntegrable_of_eq_on_Ioo h0_t1 hg1_cont hseg1
  have hi2 : IntervalIntegrable (fun t => (f_usr p tr t) ^ 2) volume p.t₁ tr :=
    intervalIntegrable_of_eq_on_Ioo htr₁ hg2_cont hseg2
  have hi3 : IntervalIntegrable (fun t => (f_usr p tr t) ^ 2) volume tr (p.b₃ tr) :=
    intervalIntegrable_of_eq_on_Ioo htr_b3 hg3_cont hseg3
  have hi4 : IntervalIntegrable (fun t => (f_usr p tr t) ^ 2) volume (p.b₃ tr) (p.b₄ tr) :=
    intervalIntegrable_of_eq_on_Ioo hb3_b4 hg4_cont hseg4
  have hi5 : IntervalIntegrable (fun t => (f_usr p tr t) ^ 2) volume (p.b₄ tr) (p.b₅ tr) :=
    intervalIntegrable_of_eq_on_Ioo hb4_b5 hg5_cont hseg5
  have hi6 : IntervalIntegrable (fun t => (f_usr p tr t) ^ 2) volume (p.b₅ tr) p.T :=
    intervalIntegrable_of_eq_on_Ioo hb₅ hg6_cont hseg6

  -- Split ∫₀^T into the 6 segment integrals
  have h12 : IntervalIntegrable (fun t => (f_usr p tr t) ^ 2) volume 0 tr := hi1.trans hi2
  have h13 : IntervalIntegrable (fun t => (f_usr p tr t) ^ 2) volume 0 (p.b₃ tr) := h12.trans hi3
  have h14 : IntervalIntegrable (fun t => (f_usr p tr t) ^ 2) volume 0 (p.b₄ tr) := h13.trans hi4
  have h15 : IntervalIntegrable (fun t => (f_usr p tr t) ^ 2) volume 0 (p.b₅ tr) := h14.trans hi5

  rw [← intervalIntegral.integral_add_adjacent_intervals h15 hi6,
    ← intervalIntegral.integral_add_adjacent_intervals h14 hi5,
    ← intervalIntegral.integral_add_adjacent_intervals h13 hi4,
    ← intervalIntegral.integral_add_adjacent_intervals h12 hi3,
    ← intervalIntegral.integral_add_adjacent_intervals hi1 hi2]

  -- Evaluate each of the 6 segment integrals
  have I1 : ∫ t in (0 : ℝ)..p.t₁, (f_usr p tr t) ^ 2 = (181 / 462 : ℝ) * p.A₁ ^ 2 * p.t₁ := by
    rw [integral_congr_Ioo h0_t1 hseg1]
    have h0add : p.t₁ = 0 + p.t₁ := by ring
    conv_lhs => rw [h0add]
    have hch := integral_affine_shift_scale (a := 0) (δ := p.t₁) p.ht₁_pos
      (g := fun ξ => (p.A₁ * S ξ) ^ 2)
    change ∫ t in (0 : ℝ)..(0 + p.t₁), (p.A₁ * S ((t - 0) / p.t₁)) ^ 2 = _
    rw [hch]
    have hpull : (fun ξ : ℝ => (p.A₁ * S ξ) ^ 2) = fun ξ => p.A₁ ^ 2 * S ξ ^ 2 := by ext ξ; ring
    rw [hpull, intervalIntegral.integral_const_mul, integral_S_sq_unit]
    ring

  have I2 : ∫ t in p.t₁..tr, (f_usr p tr t) ^ 2 = p.A₁ ^ 2 * (tr - p.t₁) := by
    rw [integral_congr_Ioo htr₁ hseg2]
    change ∫ _ in p.t₁..tr, p.A₁ ^ 2 = _
    rw [intervalIntegral.integral_const, smul_eq_mul]; ring

  have I3 : ∫ t in tr..(p.b₃ tr), (f_usr p tr t) ^ 2 =
      p.δ_r * ((181 / 462 : ℝ) * (p.A₁ ^ 2 + p.A₂ ^ 2) - (50 / 231 : ℝ) * p.A₁ * p.A₂) := by
    rw [integral_congr_Ioo htr_b3 hseg3]
    change ∫ t in tr..(tr + p.δ_r), (p.A₁ - (p.A₁ + p.A₂) * S ((t - tr) / p.δ_r)) ^ 2 = _
    rw [integral_affine_shift_scale (a := tr) (δ := p.δ_r) p.hδ_r_pos
      (g := fun ξ => (p.A₁ - (p.A₁ + p.A₂) * S ξ) ^ 2)]
    rw [integral_reversal_ramp_sq]

  have I4 : ∫ t in (p.b₃ tr)..(p.b₄ tr), (f_usr p tr t) ^ 2 = p.A₂ ^ 2 * p.δ_h tr := by
    rw [integral_congr_Ioo hb3_b4 hseg4]
    change ∫ _ in (p.b₃ tr)..(p.b₃ tr + p.δ_h tr), (-p.A₂) ^ 2 = _
    rw [intervalIntegral.integral_const, smul_eq_mul]; ring

  have I5 : ∫ t in (p.b₄ tr)..(p.b₅ tr), (f_usr p tr t) ^ 2 = (181 / 462 : ℝ) * p.A₂ ^ 2 * p.δ_e := by
    rw [integral_congr_Ioo hb4_b5 hseg5]
    change ∫ t in (p.b₄ tr)..(p.b₄ tr + p.δ_e), (-p.A₂ * (1 - S ((t - p.b₄ tr) / p.δ_e))) ^ 2 = _
    rw [integral_affine_shift_scale (a := p.b₄ tr) (δ := p.δ_e) p.hδ_e_pos
      (g := fun ξ => (-p.A₂ * (1 - S ξ)) ^ 2)]
    have hpull : (fun ξ : ℝ => (-p.A₂ * (1 - S ξ)) ^ 2) = fun ξ => p.A₂ ^ 2 * (1 - S ξ) ^ 2 := by
      ext ξ; ring
    rw [hpull, intervalIntegral.integral_const_mul, integral_one_sub_S_sq_unit]
    ring

  have I6 : ∫ t in (p.b₅ tr)..p.T, (f_usr p tr t) ^ 2 = 0 := by
    rw [integral_congr_Ioo hb₅ hseg6]
    change ∫ _ in (p.b₅ tr)..p.T, (0 : ℝ) = 0
    simp

  rw [I1, I2, I3, I4, I5, I6]
  -- Exact algebraic cancellation of `t_r` via plateau compensation `δ_h(t_r)`
  unfold USRParams.ariasEnergy USRParams.δ_h
  have hA₂_ne : p.A₂ ≠ 0 := ne_of_gt p.hA₂_pos
  field_simp [hA₂_ne]
  ring

/-- Direct invariance statement: the Arias energy is strictly independent of reversal onset
`tr₁, tr₂ ∈ [t₁, t₂]`. -/
theorem arias_energy_independent_of_reversal (p : USRParams) {tr₁ tr₂ : ℝ}
    (h1 : tr₁ ∈ Set.Icc p.t₁ p.t₂) (h2 : tr₂ ∈ Set.Icc p.t₁ p.t₂)
    (hb1 : p.b₅ tr₁ ≤ p.T) (hb2 : p.b₅ tr₂ ≤ p.T) :
    ∫ t in (0 : ℝ)..p.T, (f_usr p tr₁ t) ^ 2 = ∫ t in (0 : ℝ)..p.T, (f_usr p tr₂ t) ^ 2 := by
  rw [integral_f_usr_sq_eq p h1.1 h1.2 hb1, integral_f_usr_sq_eq p h2.1 h2.2 hb2]

/-! ### Exact Rational Evaluations for Canonical Pure-Inertia and Damped-Oscillator Parameters -/

/-- Canonical pure-inertia USR parameters `(0.4, 1.2, 1.0, 1.5, 0.2, 0.3, 0.2, 3.2)`. -/
def canonicalDIParams : USRParams where
  t₁ := 2 / 5
  t₂ := 6 / 5
  A₁ := 1
  A₂ := 3 / 2
  δ_r := 1 / 5
  δ_h_min := 3 / 10
  δ_e := 1 / 5
  T := 16 / 5
  ht₁_pos := by norm_num
  ht₁_lt_t₂ := by norm_num
  hA₁_pos := by norm_num
  hA₂_pos := by norm_num
  hδ_r_pos := by norm_num
  hδ_h_min_pos := by norm_num
  hδ_e_pos := by norm_num

/-- Damped-oscillator (Curve B / Theorem 2B) USR parameters `(0.50, 1.15, 2.5, 4.5, 0.15, 0.15, 0.15, 3.5)`. -/
def dampedOscParams : USRParams where
  t₁ := 1 / 2
  t₂ := 23 / 20
  A₁ := 5 / 2
  A₂ := 9 / 2
  δ_r := 3 / 20
  δ_h_min := 3 / 20
  δ_e := 3 / 20
  T := 7 / 2
  ht₁_pos := by norm_num
  ht₁_lt_t₂ := by norm_num
  hA₁_pos := by norm_num
  hA₂_pos := by norm_num
  hδ_r_pos := by norm_num
  hδ_h_min_pos := by norm_num
  hδ_e_pos := by norm_num

theorem canonicalDI_b5_le_T {tr : ℝ} (htr : tr ∈ Set.Icc canonicalDIParams.t₁ canonicalDIParams.t₂) :
    canonicalDIParams.b₅ tr ≤ canonicalDIParams.T := by
  unfold USRParams.b₅ USRParams.b₄ USRParams.b₃ USRParams.δ_h canonicalDIParams at *
  dsimp at htr ⊢
  linarith [htr.1, htr.2]

theorem dampedOsc_b5_le_T {tr : ℝ} (htr : tr ∈ Set.Icc dampedOscParams.t₁ dampedOscParams.t₂) :
    dampedOscParams.b₅ tr ≤ dampedOscParams.T := by
  unfold USRParams.b₅ USRParams.b₄ USRParams.b₃ USRParams.δ_h dampedOscParams at *
  dsimp at htr ⊢
  linarith [htr.1, htr.2]

/-- Exact rational Arias energy for canonical pure-inertia USR pulses: `879 / 440` for every
`tr ∈ [0.4, 1.2]`. -/
theorem canonicalDI_arias_exact {tr : ℝ}
    (htr : tr ∈ Set.Icc canonicalDIParams.t₁ canonicalDIParams.t₂) :
    ∫ t in (0 : ℝ)..canonicalDIParams.T, (f_usr canonicalDIParams tr t) ^ 2 = 879 / 440 := by
  rw [integral_f_usr_sq_eq canonicalDIParams htr.1 htr.2 (canonicalDI_b5_le_T htr)]
  unfold USRParams.ariasEnergy canonicalDIParams
  norm_num

/-- Exact rational Arias energy for damped-oscillator USR pulses: `395707 / 36960` for every
`tr ∈ [0.50, 1.15]`. -/
theorem dampedOsc_arias_exact {tr : ℝ}
    (htr : tr ∈ Set.Icc dampedOscParams.t₁ dampedOscParams.t₂) :
    ∫ t in (0 : ℝ)..dampedOscParams.T, (f_usr dampedOscParams tr t) ^ 2 = 395707 / 36960 := by
  rw [integral_f_usr_sq_eq dampedOscParams htr.1 htr.2 (dampedOsc_b5_le_T htr)]
  unfold USRParams.ariasEnergy dampedOscParams
  norm_num

end

end NoPreviewIsolation
