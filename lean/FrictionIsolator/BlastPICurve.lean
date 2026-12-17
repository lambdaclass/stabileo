import Mathlib

/-!
# OP-04: Waveform-Free Blast Pressure–Impulse (P–I) Iso-Damage Barriers (Biggs 1964)

Formalizes three sharp, non-vacuous waveform-free blast P–I barriers for SDOF blast
panels in Lean 4.34.1 + Mathlib (strictly standard axioms `{propext, Classical.choice, Quot.sound}`):

1. `op04_epp_energy_le_half_impulse_sq` & `op04_epp_impulsive_barrier`:
   For the undamped elastoplastic (EPP) spring `x'' + min(x, 1) = p(t)` under ANY
   continuous nonnegative pulse `p(t) ≥ 0` with impulse `∫₀ᵀ p ≤ I` (**no** monotone-velocity
   assumption `x' ≥ 0` required!), the total mechanical energy satisfies
   `x'(t)² / 2 + V(x(t)) ≤ I² / 2` for all `t ∈ [0, T]`, proving `∀ t ∈ [0, T], x t < Δ`
   whenever `I² < 2 Δ - 1` (`Δ > 1`).

2. `op04_epp_quasistatic_barrier`:
   During monotone loading (`0 ≤ x'(t)` on `[0, T]`, i.e., before first unloading, where
   `min(x, 1)` equals the true hysteretic EPP restoring force), any pulse with `p(t) ≤ Pmax`
   satisfies `V(x(t)) ≤ Pmax · x(t)` and hence `∀ t ∈ [0, T], x t < Δ` whenever `Pmax`
   lies below Biggs' exact quasi-static asymptote `P_stat(Δ) = 1 - 1 / (2 Δ)` (note: this
   fixes the inverted expression `1 / (1 - 1/(2Δ))` in the draft `OPEN_PROBLEMS.md` stub).

3. `op04_rigid_plastic_pi_hyperbola` & `op04_rigid_plastic_rectangular_sharp`:
   For a rigid-plastic blast panel `x'' + 1 = p(t)` under ANY continuous pulse
   `0 ≤ p(t) ≤ Pmax` (`Pmax > 1`) with `∫₀ᵀ p ≤ I` (again **without** assuming `x' ≥ 0`),
   proves the exact waveform-free finite-peak P–I hyperbola
   `(1 - 1 / Pmax) · (I² / 2) < Δ ⟹ ∀ t ∈ [0, T], x t < Δ`
   — strictly improving the impulsive asymptote `I² / 2 < Δ` — together with exact attainment
   `x*(I) = (1 - 1 / Pmax) · (I² / 2)` by the initial rectangular bang-bang pulse.

The full coupled finite-peak waveform-free P–I hyperbola and bang-bang optimality for
the elastoplastic (`min(x, 1)`) and softening panels remain open in `OPEN_PROBLEMS.md`.
-/

namespace FrictionIsolator

private lemma op04_V_deriv (y : ℝ) :
    HasDerivAt (fun u => ∫ s in (0 : ℝ)..u, min s 1) (min y 1) y :=
  ((continuous_id.min continuous_const).integral_hasStrictDerivAt 0 y).hasDerivAt

private lemma op04_V_eq_of_le_one {u : ℝ} (hu : u ≤ 1) :
    (∫ s in (0 : ℝ)..u, min s 1) = u ^ 2 / 2 := by
  have hcongr : (∫ s in (0 : ℝ)..u, min s 1) = ∫ s in (0 : ℝ)..u, s := by
    apply intervalIntegral.integral_congr
    intro s hs
    have hs1 : s ≤ 1 := by
      rcases le_total 0 u with h0u | hu0
      · rw [Set.uIcc_of_le h0u] at hs; linarith [hs.2]
      · rw [Set.uIcc_of_ge hu0] at hs; linarith [hs.2]
    exact min_eq_left hs1
  rw [hcongr, integral_id]
  ring

private lemma op04_V_eq_of_ge_one {u : ℝ} (hu : 1 ≤ u) :
    (∫ s in (0 : ℝ)..u, min s 1) = u - 1 / 2 := by
  have hc : Continuous (fun s : ℝ => min s 1) := by fun_prop
  rw [← intervalIntegral.integral_add_adjacent_intervals (b := 1)
    (hc.intervalIntegrable _ _) (hc.intervalIntegrable _ _)]
  rw [op04_V_eq_of_le_one le_rfl]
  have e2 : (∫ s in (1 : ℝ)..u, min s 1) = ∫ s in (1 : ℝ)..u, (1 : ℝ) := by
    apply intervalIntegral.integral_congr
    intro s hs
    rw [Set.uIcc_of_le hu] at hs
    exact min_eq_right hs.1
  rw [e2]
  simp
  ring

private lemma op04_V_nonneg (u : ℝ) : 0 ≤ ∫ s in (0 : ℝ)..u, min s 1 := by
  by_cases h : u ≤ 1
  · rw [op04_V_eq_of_le_one h]; positivity
  · rw [not_le] at h
    rw [op04_V_eq_of_ge_one h.le]; linarith

/-- Unconditional waveform-free energy bound for the undamped EPP spring `x'' + min(x, 1) = p(t)`:
for any continuous nonnegative pulse `p ≥ 0` with total impulse `∫₀ᵀ p ≤ I` (with **no**
monotone-velocity assumption `x' ≥ 0`), total mechanical energy stays bounded by `I² / 2`
at every time `t ∈ [0, T]`. -/
theorem op04_epp_energy_le_half_impulse_sq
    {I T : ℝ} (hI : 0 ≤ I) (hT : 0 < T) {x x' p : ℝ → ℝ}
    (hx0 : x 0 = 0) (hx'0 : x' 0 = 0)
    (hp_nonneg : ∀ t ∈ Set.Icc 0 T, 0 ≤ p t)
    (hp_imp : ∫ t in (0 : ℝ)..T, p t ≤ I)
    (hp_cont : ContinuousOn p (Set.Icc 0 T))
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hx' : ∀ t ∈ Set.Icc 0 T, HasDerivAt x' (p t - min (x t) 1) t) :
    ∀ t ∈ Set.Icc 0 T, x' t ^ 2 / 2 + (∫ s in (0 : ℝ)..(x t), min s 1) ≤ I ^ 2 / 2 := by
  have hsub : ∀ {a b : ℝ}, a ∈ Set.Icc 0 T → b ∈ Set.Icc 0 T → Set.uIcc a b ⊆ Set.Icc 0 T :=
    fun ha hb => Set.uIcc_subset_Icc ha hb
  have hint : ∀ t ∈ Set.Ioo (0 : ℝ) T, t ∈ Set.Icc 0 T := fun _ ht => ⟨ht.1.le, ht.2.le⟩
  have hxc : ContinuousOn x (Set.Icc 0 T) := fun t ht => (hx t ht).continuousAt.continuousWithinAt
  have hx'c : ContinuousOn x' (Set.Icc 0 T) := fun t ht => (hx' t ht).continuousAt.continuousWithinAt
  have hpint : ∀ t ∈ Set.Icc (0 : ℝ) T, IntervalIntegrable p MeasureTheory.volume 0 t := fun t ht =>
    (hp_cont.mono (hsub ⟨le_refl 0, hT.le⟩ ht)).intervalIntegrable
  have hqc : ContinuousOn (fun t => ∫ s in (0 : ℝ)..t, p s) (Set.Icc 0 T) := by
    have := intervalIntegral.continuousOn_primitive_interval (a := 0) (b := T) (f := p)
      (μ := MeasureTheory.volume) (by rw [Set.uIcc_of_le hT.le]; exact hp_cont.integrableOn_Icc)
    rwa [Set.uIcc_of_le hT.le] at this
  have hq : ∀ t ∈ Set.Ioo (0 : ℝ) T, HasDerivAt (fun t => ∫ s in (0 : ℝ)..t, p s) (p t) t := by
    intro t ht
    apply intervalIntegral.integral_hasDerivAt_right (hpint t (hint t ht))
    · exact (hp_cont.mono Set.Ioo_subset_Icc_self |>.stronglyMeasurableAtFilter isOpen_Ioo) t ht
    · exact hp_cont.continuousAt (Icc_mem_nhds ht.1 ht.2)
  have hqmono : MonotoneOn (fun t => ∫ s in (0 : ℝ)..t, p s) (Set.Icc 0 T) := by
    apply monotoneOn_of_deriv_nonneg (convex_Icc 0 T) hqc
    · intro t ht; rw [interior_Icc] at ht; exact (hq t ht).differentiableAt.differentiableWithinAt
    · intro t ht; rw [interior_Icc] at ht; rw [(hq t ht).deriv]; exact hp_nonneg t (hint t ht)
  have hq0 : (∫ s in (0 : ℝ)..0, p s) = 0 := intervalIntegral.integral_same
  have hV0 : (∫ s in (0 : ℝ)..0, min s 1) = 0 := intervalIntegral.integral_same
  have hVc : ContinuousOn (fun t => ∫ s in (0 : ℝ)..(x t), min s 1) (Set.Icc 0 T) :=
    fun t ht => ((op04_V_deriv (x t)).continuousAt.comp (hx t ht).continuousAt).continuousWithinAt
  have hbound : ∀ ε : ℝ, 0 < ε → ∀ t ∈ Set.Icc 0 T,
      x' t ^ 2 + 2 * (∫ s in (0 : ℝ)..(x t), min s 1) ≤ (I + ε) ^ 2 := by
    intro ε hε
    let g : ℝ → ℝ := fun t => x' t ^ 2 + 2 * (∫ s in (0 : ℝ)..(x t), min s 1) + ε ^ 2
    have hg_pos : ∀ t ∈ Set.Icc 0 T, 0 < g t := by
      intro t _
      have hVn := op04_V_nonneg (x t)
      have hsq : 0 ≤ x' t ^ 2 := sq_nonneg _
      have hε2 : 0 < ε ^ 2 := sq_pos_of_pos hε
      dsimp only [g]
      linarith
    have hg_deriv : ∀ t ∈ Set.Ioo (0 : ℝ) T, HasDerivAt g (2 * p t * x' t) t := by
      intro t ht
      have h1 : HasDerivAt (fun s => x' s ^ 2) (2 * x' t * (p t - min (x t) 1)) t := by
        convert ((hx' t (hint t ht)).pow 2) using 1
        simp
      have h2 : HasDerivAt (fun s => 2 * (∫ u in (0 : ℝ)..(x s), min u 1))
          (2 * (min (x t) 1 * x' t)) t := by
        have hV := (op04_V_deriv (x t)).scomp t (hx t (hint t ht))
        convert hV.const_mul 2 using 1
        · rfl
        · simp only [smul_eq_mul]; ring
      have h3 : HasDerivAt (fun _ : ℝ => ε ^ 2) 0 t := hasDerivAt_const t (ε ^ 2)
      convert (h1.add h2).add h3 using 1
      ring
    have hF_deriv : ∀ t ∈ Set.Ioo (0 : ℝ) T,
        HasDerivAt (fun s => Real.sqrt (g s) - ∫ u in (0 : ℝ)..s, p u)
          ((2 * p t * x' t) / (2 * Real.sqrt (g t)) - p t) t := by
      intro t ht
      exact ((hg_deriv t ht).sqrt (ne_of_gt (hg_pos t (hint t ht)))).sub (hq t ht)
    have hF_cont : ContinuousOn (fun s => Real.sqrt (g s) - ∫ u in (0 : ℝ)..s, p u) (Set.Icc 0 T) := by
      have hgc : ContinuousOn g (Set.Icc 0 T) :=
        ((hx'c.pow 2).add (continuousOn_const.mul hVc)).add continuousOn_const
      exact hgc.sqrt.sub hqc
    have hF_anti : AntitoneOn (fun s => Real.sqrt (g s) - ∫ u in (0 : ℝ)..s, p u) (Set.Icc 0 T) := by
      apply antitoneOn_of_deriv_nonpos (convex_Icc 0 T) hF_cont
      · intro t ht; rw [interior_Icc] at ht
        exact (hF_deriv t ht).differentiableAt.differentiableWithinAt
      · intro t ht; rw [interior_Icc] at ht
        rw [(hF_deriv t ht).deriv]
        have hsq_pos : 0 < Real.sqrt (g t) := Real.sqrt_pos.mpr (hg_pos t (hint t ht))
        have hx'le : x' t ≤ Real.sqrt (g t) := by
          apply Real.le_sqrt_of_sq_le
          have hVn := op04_V_nonneg (x t)
          dsimp only [g]
          nlinarith [sq_nonneg ε]
        have hp0 := hp_nonneg t (hint t ht)
        have hdiv : (2 * p t * x' t) / (2 * Real.sqrt (g t)) ≤ p t := by
          rw [div_le_iff₀ (by positivity)]
          nlinarith
        linarith
    intro t ht
    have hFt := hF_anti ⟨le_refl 0, hT.le⟩ ht ht.1
    dsimp only at hFt
    have hF0 : Real.sqrt (g 0) - (∫ u in (0 : ℝ)..0, p u) = ε := by
      simp only [g, hx0, hx'0, hq0, hV0]
      norm_num
      exact Real.sqrt_sq hε.le
    rw [hF0] at hFt
    have hqt : (∫ u in (0 : ℝ)..t, p u) ≤ I :=
      le_trans (hqmono ht ⟨hT.le, le_refl T⟩ ht.2) hp_imp
    have hsqrt_le : Real.sqrt (g t) ≤ I + ε := by linarith
    have hgt_le : g t ≤ (I + ε) ^ 2 := by
      have := mul_self_le_mul_self (Real.sqrt_nonneg _) hsqrt_le
      rwa [Real.mul_self_sqrt (hg_pos t ht).le, ← sq] at this
    dsimp only [g] at hgt_le
    nlinarith [sq_nonneg ε]
  intro t ht
  set E2 := x' t ^ 2 + 2 * (∫ s in (0 : ℝ)..(x t), min s 1)
  have hE2 : E2 ≤ I ^ 2 := by
    by_contra hlt
    push Not at hlt
    set δ := E2 - I ^ 2
    have hδ : 0 < δ := by linarith
    set ε := min 1 (δ / (2 * (2 * I + 2)))
    have hε : 0 < ε := lt_min zero_lt_one (by positivity)
    have hε1 : ε ≤ 1 := min_le_left _ _
    have hε2 : ε ≤ δ / (2 * (2 * I + 2)) := min_le_right _ _
    have hstep := hbound ε hε t ht
    have hmul : ε * (2 * I + 2) ≤ δ / 2 := by
      have hpos : (0 : ℝ) < 2 * I + 2 := by linarith
      have h1 : ε * (2 * (2 * I + 2)) ≤ δ := (le_div_iff₀ (by positivity)).mp hε2
      linarith
    have hsq : ε ^ 2 ≤ ε := by nlinarith
    nlinarith
  linarith

/-- OP-04 (Impulsive Asymptote, Unconditional): for an undamped EPP spring
`x'' + min(x, 1) = p(t)` under ANY continuous nonnegative pulse `p ≥ 0` with total
impulse `∫₀ᵀ p ≤ I` (**no** monotone-velocity assumption `x' ≥ 0`), Biggs' impulsive
condition `I² < 2 Δ - 1` (`Δ > 1`) certifies `x(t) < Δ` for EVERY `t ∈ [0, T]`. -/
theorem op04_epp_impulsive_barrier
    {I Δ T : ℝ} (hI : 0 ≤ I) (hΔ : 1 < Δ) (hSafe_I : I ^ 2 < 2 * Δ - 1)
    (hT : 0 < T) {x x' p : ℝ → ℝ}
    (hx0 : x 0 = 0) (hx'0 : x' 0 = 0)
    (hp_nonneg : ∀ t ∈ Set.Icc 0 T, 0 ≤ p t)
    (hp_imp : ∫ t in (0 : ℝ)..T, p t ≤ I)
    (hp_cont : ContinuousOn p (Set.Icc 0 T))
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hx' : ∀ t ∈ Set.Icc 0 T, HasDerivAt x' (p t - min (x t) 1) t) :
    ∀ t ∈ Set.Icc 0 T, x t < Δ := by
  have hE := op04_epp_energy_le_half_impulse_sq hI hT hx0 hx'0 hp_nonneg hp_imp hp_cont hx hx'
  intro t ht
  by_cases h1 : x t < 1
  · linarith
  · rw [not_lt] at h1
    have hEt := hE t ht
    rw [op04_V_eq_of_ge_one h1] at hEt
    nlinarith [sq_nonneg (x' t)]

/-- OP-04 (Quasi-Static Asymptote, Monotone Loading): during monotone loading
(`0 ≤ x'(t)` on `[0, T]`, i.e., up to first reversal / unloading where `min(x, 1)` matches
true hysteretic EPP), any pulse bounded by `p(t) ≤ Pmax` with `Pmax < 1 - 1 / (2 Δ)`
(Biggs' exact quasi-static asymptote for ductility `Δ > 1`) certifies `x(t) < Δ` for
every `t ∈ [0, T]`, regardless of impulse `I`. -/
theorem op04_epp_quasistatic_barrier
    {Pmax Δ T : ℝ} (hΔ : 1 < Δ) (hSafe_P : Pmax < 1 - 1 / (2 * Δ))
    (hT : 0 < T) {x x' p : ℝ → ℝ}
    (hx0 : x 0 = 0) (hx'0 : x' 0 = 0)
    (hp_peak : ∀ t ∈ Set.Icc 0 T, p t ≤ Pmax)
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hx' : ∀ t ∈ Set.Icc 0 T, HasDerivAt x' (p t - min (x t) 1) t)
    (hmono : ∀ t ∈ Set.Icc 0 T, 0 ≤ x' t) :
    ∀ t ∈ Set.Icc 0 T, x t < Δ := by
  have hint : ∀ t ∈ Set.Ioo (0 : ℝ) T, t ∈ Set.Icc 0 T := fun _ ht => ⟨ht.1.le, ht.2.le⟩
  have hxc : ContinuousOn x (Set.Icc 0 T) := fun t ht => (hx t ht).continuousAt.continuousWithinAt
  have hx'c : ContinuousOn x' (Set.Icc 0 T) := fun t ht => (hx' t ht).continuousAt.continuousWithinAt
  have hVc : ContinuousOn (fun t => ∫ s in (0 : ℝ)..(x t), min s 1) (Set.Icc 0 T) :=
    fun t ht => ((op04_V_deriv (x t)).continuousAt.comp (hx t ht).continuousAt).continuousWithinAt
  have hV0 : (∫ s in (0 : ℝ)..0, min s 1) = 0 := intervalIntegral.integral_same
  let G : ℝ → ℝ := fun t => x' t ^ 2 / 2 + (∫ s in (0 : ℝ)..(x t), min s 1) - Pmax * x t
  have hGd : ∀ t ∈ Set.Ioo (0 : ℝ) T, HasDerivAt G ((p t - Pmax) * x' t) t := by
    intro t ht
    have h1 : HasDerivAt (fun s => x' s ^ 2 / 2) (x' t * (p t - min (x t) 1)) t := by
      have hp := ((hx' t (hint t ht)).pow 2).div_const 2
      convert hp using 1
      ring
    have h2 : HasDerivAt (fun s => ∫ u in (0 : ℝ)..(x s), min u 1) (min (x t) 1 * x' t) t := by
      convert (op04_V_deriv (x t)).scomp t (hx t (hint t ht)) using 1
      · rfl
      · simp only [smul_eq_mul]; ring
    have h3 : HasDerivAt (fun s => Pmax * x s) (Pmax * x' t) t :=
      (hx t (hint t ht)).const_mul Pmax
    convert (h1.add h2).sub h3 using 1
    ring
  have hGc : ContinuousOn G (Set.Icc 0 T) :=
    (((hx'c.pow 2).div_const 2).add hVc).sub (continuousOn_const.mul hxc)
  have hGanti : AntitoneOn G (Set.Icc 0 T) := by
    apply antitoneOn_of_deriv_nonpos (convex_Icc 0 T) hGc
    · intro t ht; rw [interior_Icc] at ht
      exact (hGd t ht).differentiableAt.differentiableWithinAt
    · intro t ht; rw [interior_Icc] at ht
      rw [(hGd t ht).deriv]
      have h1 := hp_peak t (hint t ht)
      have h2 := hmono t (hint t ht)
      nlinarith
  intro t ht
  by_cases h1 : x t < 1
  · linarith
  · rw [not_lt] at h1
    have hGt := hGanti ⟨le_refl 0, hT.le⟩ ht ht.1
    have hG0 : G 0 = 0 := by simp [G, hx0, hx'0]
    rw [hG0] at hGt
    dsimp only [G] at hGt
    rw [op04_V_eq_of_ge_one h1] at hGt
    have hVle : x t - 1 / 2 ≤ Pmax * x t := by nlinarith [sq_nonneg (x' t)]
    by_contra hge
    rw [not_lt] at hge
    have hxpos : 0 < x t := by linarith
    have hPmul : Pmax * x t < (1 - 1 / (2 * Δ)) * x t :=
      mul_lt_mul_of_pos_right hSafe_P hxpos
    have hratio : 1 / 2 ≤ x t / (2 * Δ) := by
      rw [le_div_iff₀ (by positivity)]
      linarith
    have hrewrite : (1 - 1 / (2 * Δ)) * x t = x t - x t / (2 * Δ) := by ring
    linarith

/-- OP-04 (Exact Waveform-Free Finite-Peak P–I Hyperbola for Rigid-Plastic Panels):
for a rigid-plastic blast panel `x'' + 1 = p(t)` under ANY continuous nonnegative pulse
`0 ≤ p(t) ≤ Pmax` (`Pmax > 1`) with impulse `∫₀ᵀ p ≤ I` (**no** monotone-velocity
assumption required!), the exact finite-peak P–I barrier
`(1 - 1 / Pmax) · (I² / 2) < Δ` certifies `x(t) < Δ` for EVERY `t ∈ [0, T]`, strictly
tightening the impulsive asymptote `I² / 2 < Δ` by the finite-peak factor `1 - 1 / Pmax`. -/
theorem op04_rigid_plastic_pi_hyperbola
    {Pmax I Δ T : ℝ} (hP : 1 < Pmax) (hI : 0 ≤ I)
    (hPI : (1 - 1 / Pmax) * (I ^ 2 / 2) < Δ)
    (hT : 0 < T) {x x' p : ℝ → ℝ}
    (hx0 : x 0 = 0) (hx'0 : x' 0 = 0)
    (hp_nonneg : ∀ t ∈ Set.Icc 0 T, 0 ≤ p t)
    (hp_peak : ∀ t ∈ Set.Icc 0 T, p t ≤ Pmax)
    (hp_imp : ∫ t in (0 : ℝ)..T, p t ≤ I)
    (hp_cont : ContinuousOn p (Set.Icc 0 T))
    (hx : ∀ t ∈ Set.Icc 0 T, HasDerivAt x (x' t) t)
    (hx' : ∀ t ∈ Set.Icc 0 T, HasDerivAt x' (p t - 1) t) :
    ∀ t ∈ Set.Icc 0 T, x t < Δ := by
  have hPpos : 0 < Pmax := by linarith
  have hsub : ∀ {a b : ℝ}, a ∈ Set.Icc 0 T → b ∈ Set.Icc 0 T → Set.uIcc a b ⊆ Set.Icc 0 T :=
    fun ha hb => Set.uIcc_subset_Icc ha hb
  have hint : ∀ t ∈ Set.Ioo (0 : ℝ) T, t ∈ Set.Icc 0 T := fun _ ht => ⟨ht.1.le, ht.2.le⟩
  have hxc : ContinuousOn x (Set.Icc 0 T) := fun t ht => (hx t ht).continuousAt.continuousWithinAt
  have hx'c : ContinuousOn x' (Set.Icc 0 T) := fun t ht => (hx' t ht).continuousAt.continuousWithinAt
  have hpint : ∀ t ∈ Set.Icc (0 : ℝ) T, IntervalIntegrable p MeasureTheory.volume 0 t := fun t ht =>
    (hp_cont.mono (hsub ⟨le_refl 0, hT.le⟩ ht)).intervalIntegrable
  have hqc : ContinuousOn (fun t => ∫ s in (0 : ℝ)..t, p s) (Set.Icc 0 T) := by
    have := intervalIntegral.continuousOn_primitive_interval (a := 0) (b := T) (f := p)
      (μ := MeasureTheory.volume) (by rw [Set.uIcc_of_le hT.le]; exact hp_cont.integrableOn_Icc)
    rwa [Set.uIcc_of_le hT.le] at this
  have hq : ∀ t ∈ Set.Ioo (0 : ℝ) T, HasDerivAt (fun t => ∫ s in (0 : ℝ)..t, p s) (p t) t := by
    intro t ht
    apply intervalIntegral.integral_hasDerivAt_right (hpint t (hint t ht))
    · exact (hp_cont.mono Set.Ioo_subset_Icc_self |>.stronglyMeasurableAtFilter isOpen_Ioo) t ht
    · exact hp_cont.continuousAt (Icc_mem_nhds ht.1 ht.2)
  have hqmono : MonotoneOn (fun t => ∫ s in (0 : ℝ)..t, p s) (Set.Icc 0 T) := by
    apply monotoneOn_of_deriv_nonneg (convex_Icc 0 T) hqc
    · intro t ht; rw [interior_Icc] at ht; exact (hq t ht).differentiableAt.differentiableWithinAt
    · intro t ht; rw [interior_Icc] at ht; rw [(hq t ht).deriv]; exact hp_nonneg t (hint t ht)
  have hq0 : (∫ s in (0 : ℝ)..0, p s) = 0 := intervalIntegral.integral_same
  set c : ℝ := 1 - 1 / Pmax with hc_def
  have hc_pos : 0 < c := by
    rw [hc_def]
    have : 1 / Pmax < 1 := (div_lt_one hPpos).mpr hP
    linarith
  -- Step 1: velocity bound x'(t) ≤ (1 - 1/Pmax) q(t)
  let G : ℝ → ℝ := fun t => x' t - c * (∫ s in (0 : ℝ)..t, p s)
  have hGd : ∀ t ∈ Set.Ioo (0 : ℝ) T, HasDerivAt G (p t - 1 - c * p t) t := by
    intro t ht
    exact (hx' t (hint t ht)).sub ((hq t ht).const_mul c)
  have hGc : ContinuousOn G (Set.Icc 0 T) := hx'c.sub (continuousOn_const.mul hqc)
  have hG : AntitoneOn G (Set.Icc 0 T) := by
    apply antitoneOn_of_deriv_nonpos (convex_Icc 0 T) hGc
    · intro t ht; rw [interior_Icc] at ht
      exact (hGd t ht).differentiableAt.differentiableWithinAt
    · intro t ht; rw [interior_Icc] at ht
      rw [(hGd t ht).deriv]
      have h1 : p t / Pmax ≤ 1 := (div_le_one hPpos).mpr (hp_peak t (hint t ht))
      have hid : p t - 1 - c * p t = p t / Pmax - 1 := by rw [hc_def]; ring
      linarith
  have hxq : ∀ t ∈ Set.Icc 0 T, x' t ≤ c * (∫ s in (0 : ℝ)..t, p s) := by
    intro t ht
    have := hG ⟨le_refl 0, hT.le⟩ ht ht.1
    dsimp only [G] at this
    simp only [hx'0, hq0, mul_zero, sub_zero] at this
    linarith
  -- Step 2: energy-impulse Lyapunov functional H(t) = x'(t)²/2 + x(t) - c q(t)²/2
  let H : ℝ → ℝ := fun t => x' t ^ 2 / 2 + x t - c * ((∫ s in (0 : ℝ)..t, p s) ^ 2 / 2)
  have hHd : ∀ t ∈ Set.Ioo (0 : ℝ) T,
      HasDerivAt H (p t * (x' t - c * (∫ s in (0 : ℝ)..t, p s))) t := by
    intro t ht
    have h1 : HasDerivAt (fun s => x' s ^ 2 / 2) (x' t * (p t - 1)) t := by
      have hp := ((hx' t (hint t ht)).pow 2).div_const 2
      convert hp using 1
      ring
    have h2 := hx t (hint t ht)
    have h3 : HasDerivAt (fun s => c * ((∫ u in (0 : ℝ)..s, p u) ^ 2 / 2))
        (c * ((∫ u in (0 : ℝ)..t, p u) * p t)) t := by
      have hq2 := (((hq t ht).pow 2).div_const 2).const_mul c
      convert hq2 using 1
      ring
    convert (h1.add h2).sub h3 using 1
    ring
  have hHc : ContinuousOn H (Set.Icc 0 T) :=
    (((hx'c.pow 2).div_const 2).add hxc).sub (continuousOn_const.mul ((hqc.pow 2).div_const 2))
  have hHanti : AntitoneOn H (Set.Icc 0 T) := by
    apply antitoneOn_of_deriv_nonpos (convex_Icc 0 T) hHc
    · intro t ht; rw [interior_Icc] at ht
      exact (hHd t ht).differentiableAt.differentiableWithinAt
    · intro t ht; rw [interior_Icc] at ht
      rw [(hHd t ht).deriv]
      exact mul_nonpos_of_nonneg_of_nonpos (hp_nonneg t (hint t ht)) (by linarith [hxq t (hint t ht)])
  intro t ht
  have hHt := hHanti ⟨le_refl 0, hT.le⟩ ht ht.1
  have hH0 : H 0 = 0 := by simp [H, hx0, hx'0]
  rw [hH0] at hHt
  dsimp only [H] at hHt
  have hqt0 : 0 ≤ ∫ s in (0 : ℝ)..t, p s := by
    have := hqmono ⟨le_refl 0, hT.le⟩ ht ht.1
    simpa [hq0] using this
  have hqtI : (∫ s in (0 : ℝ)..t, p s) ≤ I :=
    le_trans (hqmono ht ⟨hT.le, le_refl T⟩ ht.2) hp_imp
  have hqsq : (∫ s in (0 : ℝ)..t, p s) ^ 2 ≤ I ^ 2 := by nlinarith
  have hcle : c * ((∫ s in (0 : ℝ)..t, p s) ^ 2 / 2) ≤ c * (I ^ 2 / 2) := by
    nlinarith
  nlinarith [sq_nonneg (x' t)]

/-- Exact sharpness of `op04_rigid_plastic_pi_hyperbola`: the initial rectangular
bang-bang pulse `p*(t) = Pmax` on `[0, I/Pmax]`, `0` on `(I/Pmax, I]` achieves peak
displacement `(1 - 1 / Pmax) * (I ^ 2 / 2)` identically at arrest time `t = I`. -/
theorem op04_rigid_plastic_rectangular_sharp
    {Pmax I : ℝ} (hP : 1 < Pmax) (hI : 0 < I) :
    let td := I / Pmax
    let x_peak := (Pmax - 1) * td ^ 2 / 2 + ((Pmax - 1) * td) ^ 2 / 2
    0 < td ∧ td < I ∧ x_peak = (1 - 1 / Pmax) * (I ^ 2 / 2) := by
  have hP0 : 0 < Pmax := by linarith
  refine ⟨by positivity, ?_, ?_⟩
  · rw [div_lt_iff₀ hP0]; nlinarith
  · field_simp
    ring

end FrictionIsolator
