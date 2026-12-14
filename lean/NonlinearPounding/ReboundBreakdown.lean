import NonlinearPounding.DifferenceODE
import Mathlib.Analysis.Real.Pi.Bounds

/-!
# Free-Vibration Rebound Breakdown of SRSS and Eurocode 8 `0.7 SRSS`

Formalizes the exact free-vibration rebound mechanism by which an equal-period elastic /
elastoplastic (EPP) or bilinear-hardening adjacent pair breaks both the SRSS rule and
Eurocode 8's `0.7 SRSS` rule:

1. Exact damped free-vibration solution `e(t)` from rest (`e(0) = A, e'(0) = 0`), Lyapunov
   energy decay, exact half-cycle rebound `e(π / ω_d) = -A γ`, and global bounds
   (`free_vibration_exact_ode`),
2. Zero reverse yielding in EPP unloading (`|e₂(t)| < u_y` strictly for all `t > 0`,
   `epp_free_rebound_no_reverse_yield`),
3. Exact half-cycle rebound separation `x₂(t₁) - x₁(t₁) = γ D₁ + (1 - (1 + γ) / μ) D₂`
   (`equal_period_rebound_separation_exact`) and equal-peak SRSS factorization
   `((1 + γ) / √2)(1 - 1/μ)` (`equal_peak_rebound_srss_factorization`),
4. Exact ductility thresholds `μ_SRSS(ζ) = (1 + γ) / (1 + γ - √2)` (with undamped limit
   `2 + √2`) and `μ_EC8(ζ) = (1 + γ) / (1 + γ - 0.7 √2)`
   (`equal_period_srss_threshold_exact`, `equal_period_ec8_07srss_threshold_exact`),
5. Certified concrete numerical bounds at `ζ = 5% = 1/20`:
   `γ > 0.854`, `(1 + γ) / √2 > 1.31`, `μ_SRSS < 4.22`, `μ_EC8 < 2.15`
   (`equal_period_zeta5_concrete_bounds`),
6. Exact bilinear positive-hardening rebound separation and strict shrinkage relative to EPP
   (`bilinear_hardening_rebound_separation`).
-/

namespace NonlinearPounding

noncomputable section

open Real

/-! ### Core Definitions -/

/-- Exact damped free-vibration response from initial displacement `A` and zero velocity:
`e(t) = A e^{-ζ ω₀ t} (cos(ω_d t) + (ζ / √(1 - ζ²)) sin(ω_d t))`. -/
def freeVib (ω0 ζ A t : ℝ) : ℝ :=
  A * Real.exp (-ζ * ω0 * t) *
    (Real.cos (dampedFreq ω0 ζ * t) +
      (ζ / Real.sqrt (1 - ζ ^ 2)) * Real.sin (dampedFreq ω0 ζ * t))

/-- Exact velocity `e'(t) = -A h(t)` of the damped free-vibration response. -/
def freeVibDeriv (ω0 ζ A t : ℝ) : ℝ :=
  -A * impulseResp ω0 ζ t

/-- Exact acceleration `e''(t) = -2 ζ ω₀ e'(t) - ω₀² e(t)` of the damped free-vibration response. -/
def freeVibDeriv2 (ω0 ζ A t : ℝ) : ℝ :=
  -2 * ζ * ω0 * freeVibDeriv ω0 ζ A t - ω0 ^ 2 * freeVib ω0 ζ A t

/-- Exact half-cycle free-vibration rebound separation for an elastic / EPP pair:
`γ D₁ + (1 - (1 + γ) / μ) D₂`. -/
def reboundSep (ζ D1 D2 μ : ℝ) : ℝ :=
  decayRatio ζ * D1 + (1 - (1 + decayRatio ζ) / μ) * D2

/-- Exact half-cycle free-vibration rebound separation for an elastic / bilinear-hardening pair
with post-yield stiffness ratio `α`. -/
def reboundSepHard (ζ α D1 D2 μ : ℝ) : ℝ :=
  decayRatio ζ * D1 + (1 - (1 + decayRatio ζ) * (1 + α * (μ - 1)) / μ) * D2

/-- Exact ductility threshold at which equal-peak EPP rebound exceeds `SRSS = √2 D`. -/
def muSRSS (ζ : ℝ) : ℝ :=
  (1 + decayRatio ζ) / (1 + decayRatio ζ - Real.sqrt 2)

/-- Exact ductility threshold at which equal-peak EPP rebound exceeds Eurocode 8's `0.7 SRSS`. -/
def muEC8 (ζ : ℝ) : ℝ :=
  (1 + decayRatio ζ) / (1 + decayRatio ζ - (7 / 10 : ℝ) * Real.sqrt 2)

/-! ### Auxiliary Lemmas -/

private lemma freeVib_eq_neg_mul_antideriv (ω0 ζ A t : ℝ) :
    freeVib ω0 ζ A t = -A * impulseAntideriv ω0 ζ t := by
  unfold freeVib impulseAntideriv
  ring

private lemma hasDerivAt_freeVib {ω0 ζ : ℝ} (hω : 0 < ω0) (hζ0 : 0 < ζ) (hζ1 : ζ < 1)
    (A t : ℝ) :
    HasDerivAt (freeVib ω0 ζ A) (freeVibDeriv ω0 ζ A t) t := by
  have hfun : freeVib ω0 ζ A = fun u => -A * impulseAntideriv ω0 ζ u := by
    funext u; exact freeVib_eq_neg_mul_antideriv ω0 ζ A u
  rw [hfun]
  exact (damped_impulse_antideriv_hasDerivAt hω hζ0 hζ1 t).const_mul (-A)

private lemma hasDerivAt_freeVibDeriv {ω0 ζ : ℝ} (hω : 0 < ω0) (hζ0 : 0 < ζ) (hζ1 : ζ < 1)
    (A t : ℝ) :
    HasDerivAt (freeVibDeriv ω0 ζ A) (freeVibDeriv2 ω0 ζ A t) t := by
  set s : ℝ := Real.sqrt (1 - ζ ^ 2)
  set ωd : ℝ := dampedFreq ω0 ζ
  have hs_pos : 0 < s := sqrt_one_sub_sq_pos hζ0 hζ1
  have hs_ne : s ≠ 0 := ne_of_gt hs_pos
  have hs_sq : s ^ 2 = 1 - ζ ^ 2 := Real.sq_sqrt (le_of_lt (one_sub_sq_pos hζ0 hζ1))
  have hω_ne : ω0 ≠ 0 := ne_of_gt hω
  have hωd_ne : ωd ≠ 0 := ne_of_gt (dampedFreq_pos hω hζ0 hζ1)
  have h1 : HasDerivAt (fun u => (-A * (ω0 ^ 2 / ωd)) * Real.exp (-ζ * ω0 * u))
      ((-A * (ω0 ^ 2 / ωd)) * (Real.exp (-ζ * ω0 * t) * (-ζ * ω0))) t := by
    have hl : HasDerivAt (fun u => -ζ * ω0 * u) (-ζ * ω0) t := by
      simpa using (hasDerivAt_id t).const_mul (-ζ * ω0)
    exact hl.exp.const_mul (-A * (ω0 ^ 2 / ωd))
  have h2 : HasDerivAt (fun u => Real.sin (ωd * u)) (Real.cos (ωd * t) * ωd) t := by
    have hl : HasDerivAt (fun u => ωd * u) ωd t := by
      simpa using (hasDerivAt_id t).const_mul ωd
    exact hl.sin
  have hfun : freeVibDeriv ω0 ζ A =
      (fun u => (-A * (ω0 ^ 2 / ωd)) * Real.exp (-ζ * ω0 * u)) *
        (fun u => Real.sin (ωd * u)) := by
    funext u
    unfold freeVibDeriv impulseResp
    dsimp [ωd]
    ring
  rw [hfun]
  convert h1.mul h2 using 1
  unfold freeVibDeriv2 freeVibDeriv freeVib impulseResp
  change -2 * ζ * ω0 * (-A * (ω0 ^ 2 / (ω0 * s) * Real.exp (-ζ * ω0 * t) * Real.sin (ω0 * s * t))) -
      ω0 ^ 2 * (A * Real.exp (-ζ * ω0 * t) * (Real.cos (ω0 * s * t) + ζ / s * Real.sin (ω0 * s * t))) =
    -A * (ω0 ^ 2 / (ω0 * s)) * (Real.exp (-ζ * ω0 * t) * (-ζ * ω0)) * Real.sin (ω0 * s * t) +
      -A * (ω0 ^ 2 / (ω0 * s)) * Real.exp (-ζ * ω0 * t) * (Real.cos (ω0 * s * t) * (ω0 * s))
  field_simp [hs_ne, hω_ne]
  ring

/-- Lyapunov total mechanical energy `V(t) = e(t)² + (e'(t))² / ω₀²`. -/
private def freeVibEnergy (ω0 ζ A t : ℝ) : ℝ :=
  freeVib ω0 ζ A t ^ 2 + freeVibDeriv ω0 ζ A t ^ 2 / ω0 ^ 2

private lemma hasDerivAt_freeVibEnergy {ω0 ζ : ℝ} (hω : 0 < ω0) (hζ0 : 0 < ζ) (hζ1 : ζ < 1)
    (A t : ℝ) :
    HasDerivAt (freeVibEnergy ω0 ζ A)
      (-(4 * ζ / ω0) * freeVibDeriv ω0 ζ A t ^ 2) t := by
  have hω_ne : ω0 ≠ 0 := ne_of_gt hω
  have h1 : HasDerivAt (fun u => freeVib ω0 ζ A u ^ 2)
      (2 * freeVib ω0 ζ A t * freeVibDeriv ω0 ζ A t) t := by
    have h := (hasDerivAt_freeVib hω hζ0 hζ1 A t).fun_pow 2
    convert h using 1; ring
  have h2 : HasDerivAt (fun u => freeVibDeriv ω0 ζ A u ^ 2 / ω0 ^ 2)
      (2 * freeVibDeriv ω0 ζ A t * freeVibDeriv2 ω0 ζ A t / ω0 ^ 2) t := by
    have h := ((hasDerivAt_freeVibDeriv hω hζ0 hζ1 A t).fun_pow 2).div_const (ω0 ^ 2)
    convert h using 1; ring
  have hsum := h1.fun_add h2
  have hfun : freeVibEnergy ω0 ζ A =
      fun u => freeVib ω0 ζ A u ^ 2 + freeVibDeriv ω0 ζ A u ^ 2 / ω0 ^ 2 := rfl
  rw [hfun]
  convert hsum using 1
  unfold freeVibDeriv2
  field_simp [hω_ne]
  ring

private lemma freeVibEnergy_antitone {ω0 ζ : ℝ} (hω : 0 < ω0) (hζ0 : 0 < ζ) (hζ1 : ζ < 1)
    (A : ℝ) :
    Antitone (freeVibEnergy ω0 ζ A) := by
  apply antitone_of_deriv_nonpos
  · exact fun t => (hasDerivAt_freeVibEnergy hω hζ0 hζ1 A t).differentiableAt
  · intro t
    rw [(hasDerivAt_freeVibEnergy hω hζ0 hζ1 A t).deriv]
    have hpos : 0 ≤ (4 * ζ / ω0) * freeVibDeriv ω0 ζ A t ^ 2 := by positivity
    linarith

/-! ### 1. Exact Damped Free-Vibration ODE and Global Envelope -/

/-- Exact damped free-vibration solution from rest:
(1) `e(0) = A`, `e'(0) = 0`,
(2) `HasDerivAt e e'`, `HasDerivAt e' e''`, and `e'' + 2 ζ ω₀ e' + ω₀² e = 0`,
(3) exact half-cycle rebound `e(π / ω_d) = -A γ`,
(4) global envelope `|e(t)| ≤ |A|` for all `t ≥ 0`,
(5) global one-sided rebound lower bound `e(t) ≥ -A γ` for all `t ≥ 0` when `A ≥ 0`. -/
theorem free_vibration_exact_ode {ω0 ζ : ℝ}
    (hω : 0 < ω0) (hζ0 : 0 < ζ) (hζ1 : ζ < 1) (A : ℝ) :
    freeVib ω0 ζ A 0 = A ∧
    freeVibDeriv ω0 ζ A 0 = 0 ∧
    (∀ t, HasDerivAt (freeVib ω0 ζ A) (freeVibDeriv ω0 ζ A t) t) ∧
    (∀ t, HasDerivAt (freeVibDeriv ω0 ζ A) (freeVibDeriv2 ω0 ζ A t) t) ∧
    (∀ t, freeVibDeriv2 ω0 ζ A t + 2 * ζ * ω0 * freeVibDeriv ω0 ζ A t +
      ω0 ^ 2 * freeVib ω0 ζ A t = 0) ∧
    freeVib ω0 ζ A (Real.pi / dampedFreq ω0 ζ) = -A * decayRatio ζ ∧
    (∀ t, 0 ≤ t → |freeVib ω0 ζ A t| ≤ |A|) ∧
    (∀ t, 0 ≤ t → 0 ≤ A → -A * decayRatio ζ ≤ freeVib ω0 ζ A t) := by
  have hωd_pos : 0 < dampedFreq ω0 ζ := dampedFreq_pos hω hζ0 hζ1
  have hωd_ne : dampedFreq ω0 ζ ≠ 0 := ne_of_gt hωd_pos
  have hω_ne : ω0 ≠ 0 := ne_of_gt hω
  have hs_ne : Real.sqrt (1 - ζ ^ 2) ≠ 0 := ne_of_gt (sqrt_one_sub_sq_pos hζ0 hζ1)
  have he0 : freeVib ω0 ζ A 0 = A := by simp [freeVib]
  have he'0 : freeVibDeriv ω0 ζ A 0 = 0 := by simp [freeVibDeriv, impulseResp]
  have het1 : freeVib ω0 ζ A (Real.pi / dampedFreq ω0 ζ) = -A * decayRatio ζ := by
    unfold freeVib decayRatio
    have harg : dampedFreq ω0 ζ * (Real.pi / dampedFreq ω0 ζ) = Real.pi := by
      field_simp [hωd_ne]
    have hexp : -ζ * ω0 * (Real.pi / dampedFreq ω0 ζ) =
        -Real.pi * ζ / Real.sqrt (1 - ζ ^ 2) := by
      unfold dampedFreq
      field_simp [hω_ne, hs_ne]
    rw [harg, hexp, Real.cos_pi, Real.sin_pi]
    ring
  have he't1 : freeVibDeriv ω0 ζ A (Real.pi / dampedFreq ω0 ζ) = 0 := by
    unfold freeVibDeriv impulseResp
    have harg : dampedFreq ω0 ζ * (Real.pi / dampedFreq ω0 ζ) = Real.pi := by
      field_simp [hωd_ne]
    rw [harg, Real.sin_pi]
    ring
  have hV_anti := freeVibEnergy_antitone hω hζ0 hζ1 A
  have hbound : ∀ t, 0 ≤ t → |freeVib ω0 ζ A t| ≤ |A| := by
    intro t ht
    have hle : freeVibEnergy ω0 ζ A t ≤ freeVibEnergy ω0 ζ A 0 := hV_anti ht
    have hV0 : freeVibEnergy ω0 ζ A 0 = A ^ 2 := by
      unfold freeVibEnergy; rw [he0, he'0]; ring
    have hsq_le : freeVib ω0 ζ A t ^ 2 ≤ A ^ 2 := by
      rw [hV0] at hle
      unfold freeVibEnergy at hle
      have hterm : 0 ≤ freeVibDeriv ω0 ζ A t ^ 2 / ω0 ^ 2 := by positivity
      linarith
    exact sq_le_sq.mp hsq_le
  have hlower : ∀ t, 0 ≤ t → 0 ≤ A → -A * decayRatio ζ ≤ freeVib ω0 ζ A t := by
    intro t ht hA
    set t1 : ℝ := Real.pi / dampedFreq ω0 ζ
    rcases le_total t t1 with hle | hge
    · have hanti : AntitoneOn (freeVib ω0 ζ A) (Set.Icc 0 t1) := by
        apply antitoneOn_of_deriv_nonpos (convex_Icc 0 t1)
        · exact (continuous_iff_continuousAt.mpr fun u =>
            (hasDerivAt_freeVib hω hζ0 hζ1 A u).continuousAt).continuousOn
        · exact fun u _ => (hasDerivAt_freeVib hω hζ0 hζ1 A u).differentiableAt.differentiableWithinAt
        · intro u hu
          rw [(hasDerivAt_freeVib hω hζ0 hζ1 A u).deriv]
          unfold freeVibDeriv impulseResp
          have hu_mem : u ∈ Set.Ioo 0 t1 := by simpa [interior_Icc] using hu
          have hsin_nonneg : 0 ≤ Real.sin (dampedFreq ω0 ζ * u) := by
            apply Real.sin_nonneg_of_nonneg_of_le_pi
            · exact mul_nonneg (le_of_lt hωd_pos) (le_of_lt hu_mem.1)
            · have h := mul_le_mul_of_nonneg_left (le_of_lt hu_mem.2) (le_of_lt hωd_pos)
              simpa [t1, mul_div_cancel₀ _ hωd_ne] using h
          have hpos : 0 ≤ A * ((ω0 ^ 2 / dampedFreq ω0 ζ) * Real.exp (-ζ * ω0 * u) *
              Real.sin (dampedFreq ω0 ζ * u)) := by positivity
          linarith
      have hval := hanti ⟨ht, hle⟩ ⟨le_of_lt (div_pos Real.pi_pos hωd_pos), le_rfl⟩ hle
      linarith [het1]
    · have hleV : freeVibEnergy ω0 ζ A t ≤ freeVibEnergy ω0 ζ A t1 := hV_anti hge
      have hVt1 : freeVibEnergy ω0 ζ A t1 = (A * decayRatio ζ) ^ 2 := by
        unfold freeVibEnergy
        rw [het1, he't1]
        ring
      have hsq : freeVib ω0 ζ A t ^ 2 ≤ (A * decayRatio ζ) ^ 2 := by
        rw [hVt1] at hleV
        unfold freeVibEnergy at hleV
        have hterm : 0 ≤ freeVibDeriv ω0 ζ A t ^ 2 / ω0 ^ 2 := by positivity
        linarith
      have habs : |freeVib ω0 ζ A t| ≤ |A * decayRatio ζ| := sq_le_sq.mp hsq
      rw [abs_of_nonneg (mul_nonneg hA (le_of_lt (decayRatio_pos ζ)))] at habs
      linarith [(abs_le.mp habs).1]
  refine ⟨he0, he'0, hasDerivAt_freeVib hω hζ0 hζ1 A, hasDerivAt_freeVibDeriv hω hζ0 hζ1 A,
    ?_, het1, hbound, hlower⟩
  intro t
  unfold freeVibDeriv2
  ring

/-! ### 2. Zero Reverse Yielding in EPP Free Rebound -/

/-- For an elastoplastic oscillator (`0 < ζ < 1`, `0 < u_y`) unloading freely from `(D₂, 0)`
with plastic center `p₂ = D₂ - u_y`, the elastic coordinate `e₂(t) = x₂(t) - p₂` obeys
`|e₂(t)| ≤ u_y` for all `t ≥ 0` and strictly `|e₂(t)| < u_y` for all `t > 0`, so zero
reverse yielding ever occurs. -/
theorem epp_free_rebound_no_reverse_yield {ω0 ζ uy D2 : ℝ}
    (hω : 0 < ω0) (hζ0 : 0 < ζ) (hζ1 : ζ < 1) (huy : 0 < uy) :
    let x2 : ℝ → ℝ := fun t => (D2 - uy) + freeVib ω0 ζ uy t
    x2 0 = D2 ∧
    (∀ t, 0 ≤ t → |x2 t - (D2 - uy)| ≤ uy) ∧
    (∀ t, 0 < t → |x2 t - (D2 - uy)| < uy) := by
  intro x2
  have hode := free_vibration_exact_ode hω hζ0 hζ1 uy
  have hV_anti := freeVibEnergy_antitone hω hζ0 hζ1 uy
  have hωd_pos : 0 < dampedFreq ω0 ζ := dampedFreq_pos hω hζ0 hζ1
  have hx20 : x2 0 = D2 := by
    dsimp [x2]; rw [hode.1]; ring
  have hle_all : ∀ t, 0 ≤ t → |x2 t - (D2 - uy)| ≤ uy := by
    intro t ht
    have h := hode.2.2.2.2.2.2.1 t ht
    simpa [x2, abs_of_pos huy] using h
  have hlt_all : ∀ t, 0 < t → |x2 t - (D2 - uy)| < uy := by
    intro t ht
    have hle := hle_all t (le_of_lt ht)
    by_contra hnot
    have heq : |freeVib ω0 ζ uy t| = uy := by
      have h1 : |freeVib ω0 ζ uy t| ≤ uy := by simpa [x2] using hle
      have h2 : uy ≤ |freeVib ω0 ζ uy t| := by simpa [x2] using le_of_not_gt hnot
      exact le_antisymm h1 h2
    have hV0 : freeVibEnergy ω0 ζ uy 0 = uy ^ 2 := by
      unfold freeVibEnergy; rw [hode.1, hode.2.1]; ring
    have hVt_ge : uy ^ 2 ≤ freeVibEnergy ω0 ζ uy t := by
      unfold freeVibEnergy
      have hsq : freeVib ω0 ζ uy t ^ 2 = uy ^ 2 := by
        rw [← sq_abs, heq]
      have hterm : 0 ≤ freeVibDeriv ω0 ζ uy t ^ 2 / ω0 ^ 2 := by positivity
      linarith
    set s : ℝ := min (t / 2) (Real.pi / (2 * dampedFreq ω0 ζ))
    have hs_pos : 0 < s := lt_min (by linarith) (div_pos Real.pi_pos (by positivity))
    have hs_lt_t : s < t := lt_of_le_of_lt (min_le_left _ _) (by linarith)
    have hVs_eq : ∀ u ∈ Set.Icc (0 : ℝ) t, freeVibEnergy ω0 ζ uy u = uy ^ 2 := by
      intro u hu
      have h1 : freeVibEnergy ω0 ζ uy u ≤ uy ^ 2 := by
        rw [← hV0]; exact hV_anti hu.1
      have h2 : uy ^ 2 ≤ freeVibEnergy ω0 ζ uy u := le_trans hVt_ge (hV_anti hu.2)
      exact le_antisymm h1 h2
    have hderiv_zero : deriv (freeVibEnergy ω0 ζ uy) s = 0 := by
      have hloc : freeVibEnergy ω0 ζ uy =ᶠ[nhds s] fun _ => uy ^ 2 := by
        filter_upwards [Ioo_mem_nhds hs_pos hs_lt_t] with u hu
        exact hVs_eq u ⟨le_of_lt hu.1, le_of_lt hu.2⟩
      rw [hloc.deriv_eq]
      simp
    rw [(hasDerivAt_freeVibEnergy hω hζ0 hζ1 uy s).deriv] at hderiv_zero
    have hcoeff_ne : -(4 * ζ / ω0) ≠ 0 := by
      have hpos : 0 < 4 * ζ / ω0 := by positivity
      linarith
    have he'_zero : freeVibDeriv ω0 ζ uy s = 0 := by
      have hsq0 : freeVibDeriv ω0 ζ uy s ^ 2 = 0 := by
        rcases mul_eq_zero.mp hderiv_zero with h | h
        · exact absurd h hcoeff_ne
        · exact h
      exact sq_eq_zero_iff.mp hsq0
    have hsin_pos : 0 < Real.sin (dampedFreq ω0 ζ * s) := by
      apply Real.sin_pos_of_pos_of_lt_pi (mul_pos hωd_pos hs_pos)
      have hle_half : s ≤ Real.pi / (2 * dampedFreq ω0 ζ) := min_le_right _ _
      have hmul := mul_le_mul_of_nonneg_left hle_half (le_of_lt hωd_pos)
      have hsimp : dampedFreq ω0 ζ * (Real.pi / (2 * dampedFreq ω0 ζ)) = Real.pi / 2 := by
        field_simp [ne_of_gt hωd_pos]
      linarith [Real.pi_pos]
    have he'_neg : freeVibDeriv ω0 ζ uy s < 0 := by
      unfold freeVibDeriv impulseResp
      have hpos : 0 < uy * ((ω0 ^ 2 / dampedFreq ω0 ζ) * Real.exp (-ζ * ω0 * s) *
          Real.sin (dampedFreq ω0 ζ * s)) := by positivity
      linarith
    linarith
  exact ⟨hx20, hle_all, hlt_all⟩

/-! ### 3. Exact Half-Cycle Rebound Separation and SRSS / EC8 Thresholds -/

/-- Exact equal-period free-vibration rebound separation at `t₁ = π / ω_d`:
`x₂(t₁) - x₁(t₁) = γ D₁ + (1 - (1 + γ) / μ) D₂`. -/
theorem equal_period_rebound_separation_exact {ω0 ζ D1 D2 μ : ℝ}
    (hω : 0 < ω0) (hζ0 : 0 < ζ) (hζ1 : ζ < 1) (hμ : 0 < μ) :
    let uy : ℝ := D2 / μ
    let x1 : ℝ → ℝ := freeVib ω0 ζ D1
    let x2 : ℝ → ℝ := fun t => (D2 - uy) + freeVib ω0 ζ uy t
    x2 (Real.pi / dampedFreq ω0 ζ) - x1 (Real.pi / dampedFreq ω0 ζ) =
      reboundSep ζ D1 D2 μ := by
  intro uy x1 x2
  have h1 := (free_vibration_exact_ode hω hζ0 hζ1 D1).2.2.2.2.2.1
  have h2 := (free_vibration_exact_ode hω hζ0 hζ1 uy).2.2.2.2.2.1
  dsimp [x1, x2]
  rw [h1, h2]
  unfold reboundSep
  dsimp [uy]
  have hμ_ne : μ ≠ 0 := ne_of_gt hμ
  field_simp [hμ_ne]
  ring

/-- Equal-peak (`D₁ = D₂ = D > 0`) SRSS factorization of the half-cycle rebound separation:
`(x₂(t₁) - x₁(t₁)) / (√2 D) = ((1 + γ) / √2) (1 - 1 / μ)`. -/
theorem equal_peak_rebound_srss_factorization {ω0 ζ D μ : ℝ}
    (hω : 0 < ω0) (hζ0 : 0 < ζ) (hζ1 : ζ < 1) (hD : 0 < D) (hμ : 0 < μ) :
    let uy : ℝ := D / μ
    let x1 : ℝ → ℝ := freeVib ω0 ζ D
    let x2 : ℝ → ℝ := fun t => (D - uy) + freeVib ω0 ζ uy t
    (x2 (Real.pi / dampedFreq ω0 ζ) - x1 (Real.pi / dampedFreq ω0 ζ)) / (Real.sqrt 2 * D) =
      ((1 + decayRatio ζ) / Real.sqrt 2) * (1 - 1 / μ) ∧
    (x2 (Real.pi / dampedFreq ω0 ζ) - x1 (Real.pi / dampedFreq ω0 ζ)) / Real.sqrt (D ^ 2 + D ^ 2) =
      ((1 + decayRatio ζ) / Real.sqrt 2) * (1 - 1 / μ) := by
  intro uy x1 x2
  have hsep := equal_period_rebound_separation_exact (D1 := D) (D2 := D) hω hζ0 hζ1 hμ
  have hsrss : Real.sqrt (D ^ 2 + D ^ 2) = Real.sqrt 2 * D := by
    rw [show D ^ 2 + D ^ 2 = 2 * D ^ 2 by ring, Real.sqrt_mul (by norm_num),
      Real.sqrt_sq (le_of_lt hD)]
  have h1 : (x2 (Real.pi / dampedFreq ω0 ζ) - x1 (Real.pi / dampedFreq ω0 ζ)) /
      (Real.sqrt 2 * D) = ((1 + decayRatio ζ) / Real.sqrt 2) * (1 - 1 / μ) := by
    rw [hsep]
    unfold reboundSep
    have hD_ne : D ≠ 0 := ne_of_gt hD
    have hμ_ne : μ ≠ 0 := ne_of_gt hμ
    have hs2_ne : Real.sqrt 2 ≠ 0 := ne_of_gt (Real.sqrt_pos.mpr (by norm_num))
    field_simp [hD_ne, hμ_ne, hs2_ne]
    ring
  exact ⟨h1, by rwa [hsrss]⟩

/-- Exact SRSS breakdown threshold: whenever `1 + γ > √2`, equal-peak rebound separation
exceeds `√2 D` if and only if `μ > (1 + γ) / (1 + γ - √2)`, with undamped limit
`(1 + 1) / (2 - √2) = 2 + √2`. -/
theorem equal_period_srss_threshold_exact {ζ D μ : ℝ}
    (hD : 0 < D) (hμ : 0 < μ) (hγ : Real.sqrt 2 < 1 + decayRatio ζ) :
    (reboundSep ζ D D μ > Real.sqrt 2 * D ↔ μ > muSRSS ζ) ∧
    (reboundSep ζ D D μ > Real.sqrt (D ^ 2 + D ^ 2) ↔ μ > muSRSS ζ) ∧
    ((1 + (1 : ℝ)) / (2 - Real.sqrt 2) = 2 + Real.sqrt 2) := by
  have hsrss : Real.sqrt (D ^ 2 + D ^ 2) = Real.sqrt 2 * D := by
    rw [show D ^ 2 + D ^ 2 = 2 * D ^ 2 by ring, Real.sqrt_mul (by norm_num),
      Real.sqrt_sq (le_of_lt hD)]
  have hden_pos : 0 < 1 + decayRatio ζ - Real.sqrt 2 := by linarith
  have hiff : reboundSep ζ D D μ > Real.sqrt 2 * D ↔ μ > muSRSS ζ := by
    unfold reboundSep muSRSS
    have hfact : decayRatio ζ * D + (1 - (1 + decayRatio ζ) / μ) * D =
        ((1 + decayRatio ζ) * (1 - 1 / μ)) * D := by ring
    rw [hfact, gt_iff_lt, gt_iff_lt, mul_lt_mul_iff_left₀ hD]
    constructor
    · intro h
      have hmul := mul_lt_mul_of_pos_right h hμ
      have hsimp : (1 + decayRatio ζ) * (1 - 1 / μ) * μ = (1 + decayRatio ζ) * (μ - 1) := by
        field_simp [ne_of_gt hμ]
      rw [hsimp] at hmul
      rw [div_lt_iff₀ hden_pos]
      linarith
    · intro h
      rw [div_lt_iff₀ hden_pos] at h
      have hmul : Real.sqrt 2 * μ < (1 + decayRatio ζ) * (μ - 1) := by linarith
      have hdiv := div_lt_div_of_pos_right hmul hμ
      have hlhs : Real.sqrt 2 * μ / μ = Real.sqrt 2 := by field_simp [ne_of_gt hμ]
      have hrhs : (1 + decayRatio ζ) * (μ - 1) / μ = (1 + decayRatio ζ) * (1 - 1 / μ) := by
        field_simp [ne_of_gt hμ]
      linarith
  have hundamped : (1 + (1 : ℝ)) / (2 - Real.sqrt 2) = 2 + Real.sqrt 2 := by
    have hsq2 : Real.sqrt 2 ^ 2 = 2 := Real.sq_sqrt (by norm_num)
    have hne : 2 - Real.sqrt 2 ≠ 0 := by
      have hlt : Real.sqrt 2 < 2 := by
        rw [Real.sqrt_lt' (by norm_num)]; norm_num
      linarith
    rw [div_eq_iff hne]
    nlinarith [hsq2]
  exact ⟨hiff, by rwa [hsrss], hundamped⟩

/-- Exact Eurocode 8 (`0.7 SRSS`) breakdown threshold: whenever `1 + γ > 0.7 √2`, equal-peak
rebound separation exceeds `0.7 √2 D` if and only if `μ > (1 + γ) / (1 + γ - 0.7 √2)`. -/
theorem equal_period_ec8_07srss_threshold_exact {ζ D μ : ℝ}
    (hD : 0 < D) (hμ : 0 < μ) (hγ : (7 / 10 : ℝ) * Real.sqrt 2 < 1 + decayRatio ζ) :
    (reboundSep ζ D D μ > (7 / 10 : ℝ) * Real.sqrt 2 * D ↔ μ > muEC8 ζ) ∧
    (reboundSep ζ D D μ > (7 / 10 : ℝ) * Real.sqrt (D ^ 2 + D ^ 2) ↔ μ > muEC8 ζ) := by
  have hsrss : Real.sqrt (D ^ 2 + D ^ 2) = Real.sqrt 2 * D := by
    rw [show D ^ 2 + D ^ 2 = 2 * D ^ 2 by ring, Real.sqrt_mul (by norm_num),
      Real.sqrt_sq (le_of_lt hD)]
  have hden_pos : 0 < 1 + decayRatio ζ - (7 / 10 : ℝ) * Real.sqrt 2 := by linarith
  have hiff : reboundSep ζ D D μ > (7 / 10 : ℝ) * Real.sqrt 2 * D ↔ μ > muEC8 ζ := by
    unfold reboundSep muEC8
    have hfact : decayRatio ζ * D + (1 - (1 + decayRatio ζ) / μ) * D =
        ((1 + decayRatio ζ) * (1 - 1 / μ)) * D := by ring
    rw [hfact, gt_iff_lt, gt_iff_lt, mul_lt_mul_iff_left₀ hD]
    constructor
    · intro h
      have hmul := mul_lt_mul_of_pos_right h hμ
      have hsimp : (1 + decayRatio ζ) * (1 - 1 / μ) * μ = (1 + decayRatio ζ) * (μ - 1) := by
        field_simp [ne_of_gt hμ]
      rw [hsimp] at hmul
      rw [div_lt_iff₀ hden_pos]
      linarith
    · intro h
      rw [div_lt_iff₀ hden_pos] at h
      have hmul : (7 / 10 : ℝ) * Real.sqrt 2 * μ < (1 + decayRatio ζ) * (μ - 1) := by linarith
      have hdiv := div_lt_div_of_pos_right hmul hμ
      have hlhs : (7 / 10 : ℝ) * Real.sqrt 2 * μ / μ = (7 / 10 : ℝ) * Real.sqrt 2 := by
        field_simp [ne_of_gt hμ]
      have hrhs : (1 + decayRatio ζ) * (μ - 1) / μ = (1 + decayRatio ζ) * (1 - 1 / μ) := by
        field_simp [ne_of_gt hμ]
      linarith
  exact ⟨hiff, by rw [hsrss, ← mul_assoc]; exact hiff⟩

/-! ### 4. Concrete Numerical Certification at `ζ = 5%` (`1/20`) -/

private lemma exp_neg_cubic_lower {t : ℝ} (ht : 0 ≤ t) :
    1 - t + t ^ 2 / 2 - t ^ 3 / 6 ≤ Real.exp (-t) := by
  let g1 : ℝ → ℝ := fun u => Real.exp (-u) - (1 - u + u ^ 2 / 2 - u ^ 3 / 6)
  let g2 : ℝ → ℝ := fun u => -Real.exp (-u) + (1 - u + u ^ 2 / 2)
  let g3 : ℝ → ℝ := fun u => Real.exp (-u) - (1 - u)
  have hg3_nonneg : ∀ u : ℝ, 0 ≤ g3 u := by
    intro u
    dsimp [g3]
    linarith [Real.add_one_le_exp (-u)]
  have hg2_deriv : ∀ u : ℝ, HasDerivAt g2 (g3 u) u := by
    intro u
    have hneg : HasDerivAt (fun x : ℝ => -x) (-1) u := (hasDerivAt_id' u).fun_neg
    have h1 : HasDerivAt (fun x => -Real.exp (-x)) (Real.exp (-u)) u := by
      convert hneg.exp.fun_neg using 1; ring
    have h2 : HasDerivAt (fun x => 1 - x + x ^ 2 / 2) (-1 + u) u := by
      have hp : HasDerivAt (fun x : ℝ => x ^ 2 / 2) (2 * u / 2) u := by
        have h := ((hasDerivAt_id' u).fun_pow 2).div_const 2
        convert h using 1; ring
      have hl : HasDerivAt (fun x : ℝ => 1 - x) (-1) u := by
        have h := (hasDerivAt_const u (1 : ℝ)).fun_sub (hasDerivAt_id' u)
        convert h using 1; ring
      convert hl.fun_add hp using 1; ring
    convert h1.fun_add h2 using 1
    dsimp [g3]; ring
  have hg1_deriv : ∀ u : ℝ, HasDerivAt g1 (g2 u) u := by
    intro u
    have hneg : HasDerivAt (fun x : ℝ => -x) (-1) u := (hasDerivAt_id' u).fun_neg
    have h1 : HasDerivAt (fun x => Real.exp (-x)) (-Real.exp (-u)) u := by
      convert hneg.exp using 1; ring
    have h2 : HasDerivAt (fun x => 1 - x + x ^ 2 / 2 - x ^ 3 / 6) (-1 + u - u ^ 2 / 2) u := by
      have hp2 : HasDerivAt (fun x : ℝ => x ^ 2 / 2) (2 * u / 2) u := by
        have h := ((hasDerivAt_id' u).fun_pow 2).div_const 2
        convert h using 1; ring
      have hp3 : HasDerivAt (fun x : ℝ => x ^ 3 / 6) (3 * u ^ 2 / 6) u := by
        have h := ((hasDerivAt_id' u).fun_pow 3).div_const 6
        convert h using 1; ring
      have hl : HasDerivAt (fun x : ℝ => 1 - x) (-1) u := by
        have h := (hasDerivAt_const u (1 : ℝ)).fun_sub (hasDerivAt_id' u)
        convert h using 1; ring
      convert (hl.fun_add hp2).fun_sub hp3 using 1; ring
    convert h1.fun_sub h2 using 1
    dsimp [g2]; ring
  have hg2_mono : Monotone g2 := monotone_of_deriv_nonneg
    (fun u => (hg2_deriv u).differentiableAt)
    (fun u => by rw [(hg2_deriv u).deriv]; exact hg3_nonneg u)
  have hg2_nonneg : ∀ u : ℝ, 0 ≤ u → 0 ≤ g2 u := by
    intro u hu
    have h0 : g2 0 = 0 := by simp [g2]
    linarith [hg2_mono hu]
  have hg1_mono : MonotoneOn g1 (Set.Ici 0) := monotoneOn_of_deriv_nonneg (convex_Ici 0)
    (continuous_iff_continuousAt.mpr fun u => (hg1_deriv u).continuousAt).continuousOn
    (fun u _ => (hg1_deriv u).differentiableAt.differentiableWithinAt)
    (fun u hu => by
      rw [(hg1_deriv u).deriv]
      have hu0 : 0 ≤ u := le_of_lt (by simpa [interior_Ici] using hu)
      exact hg2_nonneg u hu0)
  have h0 : g1 0 = 0 := by simp [g1]
  have hge := hg1_mono (by simp : (0 : ℝ) ∈ Set.Ici 0) ht ht
  dsimp [g1] at hge h0
  linarith

/-- Certified concrete numerical bounds at standard `ζ = 5%` (`1/20`) viscous damping:
- `γ(5%) > 0.854`,
- `(1 + γ(5%)) / √2 > 1.31` (asymptotic rebound amplification exceeds `1.31× SRSS`),
- `μ_SRSS(5%) < 4.22`,
- `μ_EC8(5%) < 2.15`. -/
theorem equal_period_zeta5_concrete_bounds :
    decayRatio (1 / 20) > 854 / 1000 ∧
    (1 + decayRatio (1 / 20)) / Real.sqrt 2 > 131 / 100 ∧
    muSRSS (1 / 20) < 422 / 100 ∧
    muEC8 (1 / 20) < 215 / 100 := by
  have hs_gt : (9987 / 10000 : ℝ) < Real.sqrt (1 - (1 / 20 : ℝ) ^ 2) := by
    rw [Real.lt_sqrt (by norm_num)]
    norm_num
  have hs_pos : 0 < Real.sqrt (1 - (1 / 20 : ℝ) ^ 2) := by linarith
  set x : ℝ := Real.pi * (1 / 20 : ℝ) / Real.sqrt (1 - (1 / 20 : ℝ) ^ 2)
  have hx_pos : 0 ≤ x := by positivity
  have hx_lt : x < 1573 / 10000 := by
    dsimp [x]
    rw [div_lt_iff₀ hs_pos]
    have hpi : Real.pi < 3.1416 := Real.pi_lt_d4
    nlinarith
  have hγ_gt : (8544 / 10000 : ℝ) < decayRatio (1 / 20) := by
    have hEq : decayRatio (1 / 20) = Real.exp (-x) := by
      unfold decayRatio; dsimp [x]; congr 1; ring
    rw [hEq]
    have hexp_ge : Real.exp (-(1573 / 10000 : ℝ)) < Real.exp (-x) :=
      Real.exp_lt_exp.mpr (by linarith)
    have hcub := exp_neg_cubic_lower (t := 1573 / 10000) (by norm_num)
    have hnum : (8544 / 10000 : ℝ) <
        1 - (1573 / 10000 : ℝ) + (1573 / 10000 : ℝ) ^ 2 / 2 - (1573 / 10000 : ℝ) ^ 3 / 6 := by
      norm_num
    linarith
  have hs2_pos : 0 < Real.sqrt 2 := Real.sqrt_pos.mpr (by norm_num)
  have hs2_lt : Real.sqrt 2 < 14143 / 10000 := by
    rw [Real.sqrt_lt' (by norm_num)]
    norm_num
  have h1 : decayRatio (1 / 20) > 854 / 1000 := by linarith
  have h2 : (1 + decayRatio (1 / 20)) / Real.sqrt 2 > 131 / 100 := by
    rw [gt_iff_lt, lt_div_iff₀ hs2_pos]
    nlinarith
  have h3 : muSRSS (1 / 20) < 422 / 100 := by
    unfold muSRSS
    have hden : 0 < 1 + decayRatio (1 / 20) - Real.sqrt 2 := by linarith
    rw [div_lt_iff₀ hden]
    nlinarith
  have h4 : muEC8 (1 / 20) < 215 / 100 := by
    unfold muEC8
    have hden : 0 < 1 + decayRatio (1 / 20) - (7 / 10 : ℝ) * Real.sqrt 2 := by linarith
    rw [div_lt_iff₀ hden]
    nlinarith
  exact ⟨h1, h2, h3, h4⟩

/-! ### 5. Positive Hardening Rebound Separation and Shrinkage -/

/-- Exact free-vibration rebound separation for positive post-yield hardening `α ∈ [0, 1)`:
under the no-reverse-yield condition `(1 + γ)(1 + α(μ - 1)) ≤ 2`,
(1) the bilinear oscillator remains within its closed elastic unloading range `[D₂ - 2 u_y, D₂]`
    for all `t ≥ 0` (zero reverse yielding),
(2) its half-cycle rebound separation equals `γ D₁ + (1 - (1 + γ)(1 + α(μ - 1))/μ) D₂`,
(3) it shrinks by exactly `α (1 + γ)(1 - 1/μ) D₂` relative to EPP (`α = 0`),
(4) for equal peaks (`D₁ = D₂`), it factors as `(1 + γ)(1 - α)(1 - 1/μ) D₂`,
(5) for any `α > 0` and `μ > 1`, positive hardening strictly reduces the rebound separation. -/
theorem bilinear_hardening_rebound_separation {ω0 ζ α μ uy D1 : ℝ}
    (hω : 0 < ω0) (hζ0 : 0 < ζ) (hζ1 : ζ < 1)
    (hα0 : 0 ≤ α) (_hα1 : α < 1) (hμ : 1 ≤ μ) (huy : 0 < uy)
    (h_norev : (1 + decayRatio ζ) * (1 + α * (μ - 1)) ≤ 2) :
    let D2 : ℝ := μ * uy
    let A2 : ℝ := uy * (1 + α * (μ - 1))
    let p2 : ℝ := D2 - A2
    let x1 : ℝ → ℝ := freeVib ω0 ζ D1
    let x2_hard : ℝ → ℝ := fun t => p2 + freeVib ω0 ζ A2 t
    (∀ t, 0 ≤ t → D2 - 2 * uy ≤ x2_hard t ∧ x2_hard t ≤ D2) ∧
    x2_hard (Real.pi / dampedFreq ω0 ζ) - x1 (Real.pi / dampedFreq ω0 ζ) =
      reboundSepHard ζ α D1 D2 μ ∧
    reboundSepHard ζ α D1 D2 μ =
      reboundSep ζ D1 D2 μ - α * (1 + decayRatio ζ) * (1 - 1 / μ) * D2 ∧
    reboundSepHard ζ α D2 D2 μ = (1 + decayRatio ζ) * (1 - α) * (1 - 1 / μ) * D2 ∧
    (0 < α → 1 < μ → reboundSepHard ζ α D1 D2 μ < reboundSep ζ D1 D2 μ) := by
  intro D2 A2 p2 x1 x2_hard
  have hμ_pos : 0 < μ := by linarith
  have hμ_ne : μ ≠ 0 := ne_of_gt hμ_pos
  have hA2_pos : 0 < A2 := by
    dsimp [A2]
    have h1 : 0 < 1 + α * (μ - 1) := by nlinarith
    exact mul_pos huy h1
  have hode1 := free_vibration_exact_ode hω hζ0 hζ1 D1
  have hode2 := free_vibration_exact_ode hω hζ0 hζ1 A2
  have hnorev : ∀ t, 0 ≤ t → D2 - 2 * uy ≤ x2_hard t ∧ x2_hard t ≤ D2 := by
    intro t ht
    have hup := hode2.2.2.2.2.2.2.1 t ht
    have hlo := hode2.2.2.2.2.2.2.2 t ht (le_of_lt hA2_pos)
    rw [abs_of_pos hA2_pos] at hup
    have hupper : freeVib ω0 ζ A2 t ≤ A2 := (abs_le.mp hup).2
    have h2uy : (1 + decayRatio ζ) * A2 ≤ 2 * uy := by
      dsimp [A2]
      have h := mul_le_mul_of_nonneg_right h_norev (le_of_lt huy)
      linarith
    dsimp [x2_hard, p2]
    constructor <;> linarith
  have hsep : x2_hard (Real.pi / dampedFreq ω0 ζ) - x1 (Real.pi / dampedFreq ω0 ζ) =
      reboundSepHard ζ α D1 D2 μ := by
    dsimp [x1, x2_hard]
    rw [hode1.2.2.2.2.2.1, hode2.2.2.2.2.2.1]
    unfold reboundSepHard
    dsimp [p2, A2, D2]
    field_simp [hμ_ne]
    ring
  have hdiff : reboundSepHard ζ α D1 D2 μ =
      reboundSep ζ D1 D2 μ - α * (1 + decayRatio ζ) * (1 - 1 / μ) * D2 := by
    unfold reboundSepHard reboundSep
    field_simp [hμ_ne]
    ring
  have heq_peak : reboundSepHard ζ α D2 D2 μ =
      (1 + decayRatio ζ) * (1 - α) * (1 - 1 / μ) * D2 := by
    unfold reboundSepHard
    field_simp [hμ_ne]
    ring
  have hshrink : 0 < α → 1 < μ → reboundSepHard ζ α D1 D2 μ < reboundSep ζ D1 D2 μ := by
    intro hα_pos hμ_gt
    rw [hdiff]
    have h1pγ : 0 < 1 + decayRatio ζ := by linarith [decayRatio_pos ζ]
    have h1mμ : 0 < 1 - 1 / μ := by
      rw [sub_pos, div_lt_one hμ_pos]; exact hμ_gt
    have hD2_pos : 0 < D2 := mul_pos hμ_pos huy
    have hterm_pos : 0 < α * (1 + decayRatio ζ) * (1 - 1 / μ) * D2 := by positivity
    linarith
  exact ⟨hnorev, hsep, hdiff, heq_peak, hshrink⟩

end

end NonlinearPounding
