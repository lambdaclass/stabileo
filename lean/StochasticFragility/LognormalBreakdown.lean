import StochasticFragility.ChernoffCore

/-!
# StochasticFragility — Module 4: Formal Breakdown of Smooth Lognormal Fragility Curves

Authors: Federico Carrone, Bautista Chesta, and Diego Kingston

Proves mathematically why standard FEMA P695 smooth lognormal fragility curves
`F_LN(x) = Φ(log(x / θ_m) / β)` fail in *both* directions relative to exact physics:
1. **Strict Positivity & Monotonicity of the Standard Normal CDF** (`stdNormalCDF_mem_Ioo`,
   `stdNormalCDF_strictMono`), defined genuinely via Mathlib's `ProbabilityTheory.gaussianReal 0 1`.
2. **Sub-Barrier Inadmissibility (`lognormal_fragility_violates_deterministic_barrier` &
   `lognormal_subbarrier_spurious_risk_mass`)**: For *every* parameter pair `(θ_m > 0, β > 0)` and
   *every* positive deterministic Lean 4 barrier `B* > 0`, smooth lognormal fragility assigns
   strictly positive collapse probability everywhere inside `(0, B*)`—and strictly positive
   integrated risk mass over any positive-measure sub-barrier hazard bin—where exact physical
   collapse probability is identically `0` (`deterministic_exclusion_zero_tail`).
3. **Exact Single-Mode Narrowband Tail & Unconservative Underestimation
   (`narrowband_single_mode_exact_tail` & `broadband_lognormal_underestimates_narrowband_pulse`)**:
   Proves that a single-mode resonant narrowband pulse `E = μ_E Z²` (`N_eff = 1`) has exact
   exceedance probability `ℙ(E ≥ B*) = 2 Φ(-√(B*/μ_E))`, and whenever a broadband-calibrated
   lognormal curve satisfies `log(μ_E / θ_m) / β < -√(B* / μ_E)`, it strictly and dangerously
   underestimates true narrowband collapse probability (`F_LN(μ_E) < (1/2) ℙ(E ≥ B*) < ℙ(E ≥ B*)`).
-/

open MeasureTheory ProbabilityTheory Set
open scoped ENNReal

namespace StochasticFragility

/-- Standard normal cumulative distribution function `Φ(z) = ℙ(Z ≤ z)` for `Z ~ gaussianReal 0 1`. -/
noncomputable def stdNormalCDF (z : ℝ) : ℝ :=
  (ProbabilityTheory.gaussianReal 0 1 (Set.Iic z)).toReal

/-- Standard FEMA P695 smooth lognormal fragility function `F_LN(x) = Φ(log(x / θ_m) / β)`. -/
noncomputable def lognormalFragility (θ_m β x : ℝ) : ℝ :=
  stdNormalCDF (Real.log (x / θ_m) / β)

/-- Auxiliary lemma: `gaussianReal 0 1` assigns strictly positive measure to every non-degenerate
closed interval `[a, b]` with `a < b`. -/
private lemma gaussianReal_Icc_pos {a b : ℝ} (hab : a < b) :
    0 < ProbabilityTheory.gaussianReal 0 1 (Set.Icc a b) := by
  have h1 : (1 : NNReal) ≠ 0 := one_ne_zero
  rw [ProbabilityTheory.gaussianReal_of_var_ne_zero 0 h1, withDensity_apply _ measurableSet_Icc]
  let M : ℝ := max |a| |b|
  let c : ℝ := (Real.sqrt (2 * Real.pi))⁻¹ * Real.exp (-(M ^ 2) / 2)
  have hc_pos : 0 < c := by
    dsimp only [c]
    exact mul_pos (inv_pos.mpr (Real.sqrt_pos.mpr (by positivity))) (Real.exp_pos _)
  have hle : ENNReal.ofReal c * volume (Set.Icc a b) ≤
      ∫⁻ x in Set.Icc a b, ProbabilityTheory.gaussianPDF 0 1 x := by
    calc
      ENNReal.ofReal c * volume (Set.Icc a b)
          = ∫⁻ _x in Set.Icc a b, ENNReal.ofReal c := by
              rw [setLIntegral_const]
      _ ≤ ∫⁻ x in Set.Icc a b, ProbabilityTheory.gaussianPDF 0 1 x := by
          refine setLIntegral_mono' measurableSet_Icc fun x hx => ?_
          rw [ProbabilityTheory.gaussianPDF, ProbabilityTheory.gaussianPDFReal_def]
          simp only [NNReal.coe_one, mul_one, sub_zero]
          refine ENNReal.ofReal_le_ofReal ?_
          dsimp only [c]
          refine mul_le_mul_of_nonneg_left (Real.exp_le_exp.mpr ?_)
            (inv_nonneg.mpr (Real.sqrt_nonneg _))
          have habs : |x| ≤ M := by
            dsimp only [M]
            rw [abs_le]
            have ha : -max |a| |b| ≤ a := by
              have h1' : -|a| ≤ a := neg_abs_le a
              have h2' : |a| ≤ max |a| |b| := le_max_left _ _
              linarith
            have hb : b ≤ max |a| |b| := le_trans (le_abs_self b) (le_max_right _ _)
            exact ⟨le_trans ha hx.1, le_trans hx.2 hb⟩
          have hsq : x ^ 2 ≤ M ^ 2 := by
            rw [← sq_abs x]
            exact pow_le_pow_left₀ (abs_nonneg x) habs 2
          linarith
  have hvol_pos : 0 < volume (Set.Icc a b) := by
    rw [Real.volume_Icc]
    exact ENNReal.ofReal_pos.mpr (sub_pos.mpr hab)
  have hprod_pos : 0 < ENNReal.ofReal c * volume (Set.Icc a b) :=
    ENNReal.mul_pos (ENNReal.ofReal_pos.mpr hc_pos).ne' hvol_pos.ne'
  exact lt_of_lt_of_le hprod_pos hle

/-- **Theorem 30 (Strict Positivity and Non-Saturation of Standard Normal CDF):**
For EVERY real z-score `z : ℝ`, `0 < stdNormalCDF z ∧ stdNormalCDF z < 1`. -/
theorem stdNormalCDF_mem_Ioo (z : ℝ) :
    0 < stdNormalCDF z ∧ stdNormalCDF z < 1 := by
  let g := ProbabilityTheory.gaussianReal 0 1
  have hne_top : g (Set.Iic z) ≠ ⊤ := measure_ne_top g _
  have hpos_meas : 0 < g (Set.Iic z) :=
    lt_of_lt_of_le (gaussianReal_Icc_pos (by linarith : z - 1 < z))
      (measure_mono (fun x hx => hx.2))
  have hpos : 0 < stdNormalCDF z := ENNReal.toReal_pos hpos_meas.ne' hne_top
  -- Upper bound < 1 via complement containing [z+1, z+2]
  have hcompl_pos : 0 < g (Set.Iic z)ᶜ :=
    lt_of_lt_of_le (gaussianReal_Icc_pos (by linarith : z + 1 < z + 2))
      (measure_mono (fun x hx => by
        simp only [Set.mem_compl_iff, Set.mem_Iic, not_le]
        linarith [hx.1]))
  have hadd : g (Set.Iic z) + g (Set.Iic z)ᶜ = 1 := by
    rw [measure_add_measure_compl measurableSet_Iic, measure_univ]
  have hlt_meas : g (Set.Iic z) < 1 := by
    rw [← hadd]
    exact ENNReal.lt_add_right hne_top hcompl_pos.ne'
  have hlt : stdNormalCDF z < 1 := by
    dsimp only [stdNormalCDF]
    rw [← ENNReal.toReal_one]
    exact (ENNReal.toReal_lt_toReal hne_top ENNReal.one_ne_top).mpr hlt_meas
  exact ⟨hpos, hlt⟩

/-- **Theorem 31 (Strict Monotonicity of the Standard Normal CDF):**
For any `z₁ < z₂`, `stdNormalCDF z₁ < stdNormalCDF z₂`. -/
theorem stdNormalCDF_strictMono : StrictMono stdNormalCDF := by
  intro z₁ z₂ hlt
  let g := ProbabilityTheory.gaussianReal 0 1
  have hmid : (z₁ + z₂) / 2 < z₂ := by linarith
  have hgap_pos : 0 < g (Set.Icc ((z₁ + z₂) / 2) z₂) := gaussianReal_Icc_pos hmid
  have hdisj : Disjoint (Set.Iic z₁) (Set.Icc ((z₁ + z₂) / 2) z₂) := by
    rw [Set.disjoint_left]
    intro x hx1 hx2
    have h1 : x ≤ z₁ := hx1
    have h2 : (z₁ + z₂) / 2 ≤ x := hx2.1
    linarith
  have hsub : Set.Iic z₁ ∪ Set.Icc ((z₁ + z₂) / 2) z₂ ⊆ Set.Iic z₂ := by
    intro x hx
    rcases hx with hx1 | hx2
    · exact le_trans hx1 hlt.le
    · exact hx2.2
  have hle : g (Set.Iic z₁) + g (Set.Icc ((z₁ + z₂) / 2) z₂) ≤ g (Set.Iic z₂) := by
    rw [← measure_union hdisj measurableSet_Icc]
    exact measure_mono hsub
  have hne1 : g (Set.Iic z₁) ≠ ⊤ := measure_ne_top g _
  have hne2 : g (Set.Iic z₂) ≠ ⊤ := measure_ne_top g _
  have hne_g : g (Set.Icc ((z₁ + z₂) / 2) z₂) ≠ ⊤ := measure_ne_top g _
  have hstrict : g (Set.Iic z₁) < g (Set.Iic z₂) :=
    lt_of_lt_of_le (ENNReal.lt_add_right hne1 hgap_pos.ne') hle
  dsimp only [stdNormalCDF]
  exact (ENNReal.toReal_lt_toReal hne1 hne2).mpr hstrict

/-- **Theorem 32 (Smooth Lognormal Fragility Violates Every Positive Deterministic Barrier):**
For ANY FEMA P695 smooth lognormal parameters `(θ_m > 0, β > 0)`, ANY positive deterministic
Lean 4 barrier `B > 0`, and ANY sub-barrier intensity `0 < x < B`, the smooth lognormal fragility
curve assigns strictly positive collapse probability `0 < lognormalFragility θ_m β x`, whereas
exact physical collapse probability inside `{IM < B}` is identically `0`. -/
theorem lognormal_fragility_violates_deterministic_barrier
    {Ω : Type*} [MeasurableSpace Ω] (μ : Measure Ω)
    {Fail : Set Ω} {IM : Ω → ℝ} {θ_m β B x : ℝ}
    (_hθ : 0 < θ_m) (_hβ : 0 < β) (_hx0 : 0 < x) (_hxB : x < B)
    (hbarrier : Fail ⊆ {ω | B ≤ IM ω}) :
    0 < lognormalFragility θ_m β x ∧
    lognormalFragility θ_m β x < 1 ∧
    μ (Fail ∩ {ω | IM ω < B}) = 0 := by
  have hioo := stdNormalCDF_mem_Ioo (Real.log (x / θ_m) / β)
  exact ⟨hioo.1, hioo.2, (deterministic_exclusion_zero_tail μ hbarrier).1⟩

/-- **Theorem 33 (Strictly Positive Spurious Sub-Barrier Risk Mass of Smooth Lognormal Fragility):**
For ANY hazard probability measure `ν` on `ℝ` assigning positive probability `ν (Set.Ioo a B) > 0`
to a sub-barrier intensity window `(a, B)` with `0 < a < B`, integrating any smooth lognormal
fragility curve `(θ_m > 0, β > 0)` over `(a, B)` produces strictly positive spurious collapse mass:
  `0 < lognormalFragility θ_m β a * (ν (Set.Ioo a B)).toReal ≤ ∫ x in Set.Ioo a B, lognormalFragility θ_m β x ∂ν`,
while true certified sub-barrier collapse risk is identically `0`. -/
theorem lognormal_subbarrier_spurious_risk_mass
    (ν : Measure ℝ) [IsFiniteMeasure ν]
    {θ_m β a B : ℝ}
    (hθ : 0 < θ_m) (hβ : 0 < β) (ha0 : 0 < a) (_haB : a < B)
    (hν_pos : 0 < ν (Set.Ioo a B)) :
    0 < lognormalFragility θ_m β a * (ν (Set.Ioo a B)).toReal ∧
    lognormalFragility θ_m β a * (ν (Set.Ioo a B)).toReal ≤
      ∫ x in Set.Ioo a B, lognormalFragility θ_m β x ∂ν := by
  have hfa_pos : 0 < lognormalFragility θ_m β a := (stdNormalCDF_mem_Ioo _).1
  have hν_real_pos : 0 < (ν (Set.Ioo a B)).toReal :=
    ENNReal.toReal_pos hν_pos.ne' (measure_ne_top ν _)
  have hprod_pos : 0 < lognormalFragility θ_m β a * (ν (Set.Ioo a B)).toReal :=
    mul_pos hfa_pos hν_real_pos
  -- Bound the restricted integral using monotonicity of lognormalFragility on (a, B)
  have hmono_pt : ∀ x ∈ Set.Ioo a B,
      lognormalFragility θ_m β a ≤ lognormalFragility θ_m β x := by
    intro x hx
    have hlog_le : Real.log (a / θ_m) ≤ Real.log (x / θ_m) :=
      Real.log_le_log (div_pos ha0 hθ) (div_le_div_of_nonneg_right hx.1.le hθ.le)
    exact stdNormalCDF_strictMono.monotone (div_le_div_of_nonneg_right hlog_le hβ.le)
  have hmeas_ln : Measurable (lognormalFragility θ_m β) := by
    have hm1 : Measurable (fun x : ℝ => Real.log (x / θ_m) / β) :=
      ((measurable_id.div_const θ_m).log).div_const β
    exact stdNormalCDF_strictMono.monotone.measurable.comp hm1
  have hbd_ln : ∀ x : ℝ, ‖lognormalFragility θ_m β x‖ ≤ 1 := fun x => by
    have h := stdNormalCDF_mem_Ioo (Real.log (x / θ_m) / β)
    dsimp only [lognormalFragility]
    rw [Real.norm_eq_abs, abs_of_pos h.1]
    exact h.2.le
  have hint_ln : IntegrableOn (lognormalFragility θ_m β) (Set.Ioo a B) ν :=
    Integrable.of_bound hmeas_ln.aestronglyMeasurable 1 (Filter.Eventually.of_forall hbd_ln)
  have hconst_int : IntegrableOn (fun _ => lognormalFragility θ_m β a) (Set.Ioo a B) ν :=
    integrableOn_const (hs := measure_ne_top ν _)
  have hle_int :
      (∫ _x in Set.Ioo a B, lognormalFragility θ_m β a ∂ν) ≤
        ∫ x in Set.Ioo a B, lognormalFragility θ_m β x ∂ν := by
    refine setIntegral_mono_on hconst_int hint_ln measurableSet_Ioo hmono_pt
  have hconst_eval :
      (∫ _x in Set.Ioo a B, lognormalFragility θ_m β a ∂ν) =
        lognormalFragility θ_m β a * (ν (Set.Ioo a B)).toReal := by
    rw [setIntegral_const, smul_eq_mul, Measure.real_def, mul_comm]
  rw [hconst_eval] at hle_int
  exact ⟨hprod_pos, hle_int⟩

/-- **Theorem 34 (Exact Single-Mode Narrowband Pulse Exceedance Probability):**
For a single-mode resonant narrowband pulse `E(z) = μ_E * z²` (`N_eff = 1`) with `z ~ gaussianReal 0 1`,
`μ_E > 0`, and barrier `B > 0`, the exact exceedance probability is:
  `(gaussianReal 0 1 {z | B ≤ μ_E * z ^ 2}).toReal = 2 * stdNormalCDF (-Real.sqrt (B / μ_E))`. -/
theorem narrowband_single_mode_exact_tail
    {μ_E B : ℝ} (hμ : 0 < μ_E) (hB : 0 < B) :
    (ProbabilityTheory.gaussianReal 0 1 {z : ℝ | B ≤ μ_E * z ^ 2}).toReal =
      2 * stdNormalCDF (-Real.sqrt (B / μ_E)) := by
  let g := ProbabilityTheory.gaussianReal 0 1
  let a := Real.sqrt (B / μ_E)
  have ha_pos : 0 < a := Real.sqrt_pos.mpr (div_pos hB hμ)
  have hset : {z : ℝ | B ≤ μ_E * z ^ 2} = Set.Iic (-a) ∪ Set.Ici a := by
    ext z
    simp only [Set.mem_ofPred_eq, Set.mem_union, Set.mem_Iic, Set.mem_Ici]
    have ha2 : a ^ 2 = B / μ_E := Real.sq_sqrt (div_nonneg hB.le hμ.le)
    have hiff1 : B ≤ μ_E * z ^ 2 ↔ a ^ 2 ≤ z ^ 2 := by
      rw [ha2, div_le_iff₀ hμ, mul_comm]
    rw [hiff1, ← sq_abs z, ← sq_abs a, abs_of_pos ha_pos]
    constructor
    · intro h
      have habs : a ≤ |z| := by
        have h' := Real.sqrt_le_sqrt h
        rwa [Real.sqrt_sq ha_pos.le, Real.sqrt_sq (abs_nonneg z)] at h'
      rcases le_abs.mp habs with h1 | h2
      · exact Or.inr h1
      · exact Or.inl (by linarith)
    · rintro (h1 | h2)
      · have habs : a ≤ |z| := by rw [abs_of_neg (by linarith)]; linarith
        exact pow_le_pow_left₀ ha_pos.le habs 2
      · have habs : a ≤ |z| := by rw [abs_of_pos (by linarith)]; linarith
        exact pow_le_pow_left₀ ha_pos.le habs 2
  have hdisj : Disjoint (Set.Iic (-a)) (Set.Ici a) := by
    rw [Set.disjoint_left]
    intro x hx1 hx2
    have h1 : x ≤ -a := hx1
    have h2 : a ≤ x := hx2
    linarith
  -- Symmetry of gaussianReal 0 1 under x ↦ -x: g (Ici a) = g (Iic (-a))
  have hsym : g (Set.Ici a) = g (Set.Iic (-a)) := by
    have hmap : Measure.map (fun x : ℝ => -x) g = g := by
      dsimp only [g]
      simpa using ProbabilityTheory.gaussianReal_map_neg (μ := 0) (v := 1)
    have hpre : (fun x : ℝ => -x) ⁻¹' (Set.Iic (-a)) = Set.Ici a := by
      ext x; simp
    calc g (Set.Ici a) = g ((fun x : ℝ => -x) ⁻¹' (Set.Iic (-a))) := by rw [hpre]
      _ = Measure.map (fun x : ℝ => -x) g (Set.Iic (-a)) :=
          (Measure.map_apply measurable_neg measurableSet_Iic).symm
      _ = g (Set.Iic (-a)) := by rw [hmap]
  rw [hset, measure_union hdisj measurableSet_Ici, hsym,
    ENNReal.toReal_add (measure_ne_top g _) (measure_ne_top g _)]
  dsimp only [stdNormalCDF, g, a]
  ring

/-- **Theorem 35 (Broadband-Calibrated Lognormal Fragility Dangerously Underestimates Narrowband Pulses):**
Whenever a broadband-calibrated smooth lognormal curve `(θ_m, β)` satisfies
  `Real.log (μ_E / θ_m) / β < -Real.sqrt (B / μ_E)`
(equivalently, `μ_E < θ_m * Real.exp (-β * Real.sqrt (B / μ_E))`, which routinely occurs when
broadband IDA yields median collapse intensity `θ_m ≫ B`), the lognormal prediction strictly
underestimates even *half* the exact single-mode resonant narrowband exceedance probability:
  `lognormalFragility θ_m β μ_E < (1 / 2) * (gaussianReal 0 1 {z | B ≤ μ_E * z ^ 2}).toReal`
  `< (gaussianReal 0 1 {z | B ≤ μ_E * z ^ 2}).toReal`. -/
theorem broadband_lognormal_underestimates_narrowband_pulse
    {θ_m β μ_E B : ℝ}
    (hμ : 0 < μ_E) (hB : 0 < B)
    (hcal : Real.log (μ_E / θ_m) / β < -Real.sqrt (B / μ_E)) :
    lognormalFragility θ_m β μ_E <
      (1 / 2 : ℝ) * (ProbabilityTheory.gaussianReal 0 1 {z : ℝ | B ≤ μ_E * z ^ 2}).toReal ∧
    (1 / 2 : ℝ) * (ProbabilityTheory.gaussianReal 0 1 {z : ℝ | B ≤ μ_E * z ^ 2}).toReal <
      (ProbabilityTheory.gaussianReal 0 1 {z : ℝ | B ≤ μ_E * z ^ 2}).toReal := by
  rw [narrowband_single_mode_exact_tail hμ hB]
  have hlt := stdNormalCDF_strictMono hcal
  have hpos := (stdNormalCDF_mem_Ioo (-Real.sqrt (B / μ_E))).1
  dsimp only [lognormalFragility]
  constructor
  · linarith
  · linarith

end StochasticFragility
