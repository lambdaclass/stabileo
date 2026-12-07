import Mathlib

/-!
# The reliability ranking of code formats does not depend on the statistical model

Two codes designing the same member differ, on the gravity side, only in the nominal resistance they require.
For any probability space, any non-negative random resistance factor X (material, model and geometry uncertainty
relative to nominal) and any random load effect S, a larger required resistance gives a smaller failure probability.
So the ordering of β among codes that share the load and resistance statistics is the ordering of their required
resistances, which `crosscode.py` computes exactly; only the size of the gaps depends on the model.
-/

open MeasureTheory

theorem failure_prob_antitone {Ω : Type*} [MeasurableSpace Ω] (μ : Measure Ω) (X S : Ω → ℝ)
    (hX : ∀ ω, 0 ≤ X ω) {rA rB : ℝ} (h : rB ≤ rA) :
    μ {ω | rA * X ω < S ω} ≤ μ {ω | rB * X ω < S ω} :=
  measure_mono fun ω hω => lt_of_le_of_lt (mul_le_mul_of_nonneg_right h (hX ω)) hω

/-- At L/(D+L) = 0.5 the ASCE 7 + ACI format asks for Rn = 1.556·(Dn + Ln) and EN 6.10a/b for 1.522: whatever the
statistics, EN's member fails at least as often. -/
theorem en_610ab_not_safer_than_aci {Ω : Type*} [MeasurableSpace Ω] (μ : Measure Ω) (X S : Ω → ℝ)
    (hX : ∀ ω, 0 ≤ X ω) :
    μ {ω | (1.2 * 0.5 + 1.6 * 0.5) / 0.9 * X ω < S ω} ≤
      μ {ω | max (1.35 * 0.5 + 1.05 * 0.5) (0.85 * 1.35 * 0.5 + 1.5 * 0.5) * 1.15 * X ω < S ω} := by
  apply failure_prob_antitone μ X S hX
  rw [max_eq_right (by norm_num)]
  norm_num
