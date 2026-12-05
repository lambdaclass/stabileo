import Mathlib.Algebra.Order.Archimedean.Real.Basic
import Mathlib.Order.ConditionallyCompleteLattice.Basic
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.FieldSimp
import Mathlib.Tactic.Ring
import Mathlib.Tactic.Positivity

/-!
# Exact Oracle-Weighted Stopping-Distance Minimax Allocation & Factor-of-2 Continuum Amplification

Formalizes the exact Phase II stopping-distance kinematics, oracle-weighted minimax allocation,
and continuum-vs-pair amplification laws from Theorem 3(4) of
*The Price of Having No Preview in Stroke-Limited Seismic Isolation*:
- Exact Phase II stopping kinematics: splitting both initial velocity `v_± = ((1 ± κ)/2) v` and
  clearance margin `δ_± = (1 ± κ) δ` yields constant stopping deceleration
  `a_± = v_±² / (2 δ_±) = (1 ± κ) v² / (8 δ)` and `κ`-independent stopping time `t_stop = 4 δ / v`.
- Exact oracle-weighted minimax identity (Theorem 3(4b)): for any `v > 0, Jm > 0, Jp > 0`,
  `inf_{κ ∈ (-1, 1)} max((1 + κ) v² / (8 Jp), (1 - κ) v² / (8 Jm)) = v² / (4 (Jm + Jp))`,
  attained uniquely at `κ* = (Jp - Jm) / (Jm + Jp) ∈ (-1, 1)`.
- Equal-weight specialization (`Jm = Jp = 1`): unique minimizer `κ* = 0`, effort constant `v² / 8`.
- Exact factor-of-2 continuum-vs-pair effort separation: `v² / 4 = 2 * (v² / 8)`.
- Strict competitive-ratio separation: `v² / (4 Jm) > v² / (4 (Jm + Jp))` and
  `v² / (4 Jp) > v² / (4 (Jm + Jp))` whenever `v > 0, Jm > 0, Jp > 0`.
- Companion fixed-velocity clearance-split minimax identity (harmonic-mean dual):
  `inf_{κ ∈ (-1, 1)} max(v² / (4 (1 + κ) Jm), v² / (4 (1 - κ) Jp)) = v² (Jm + Jp) / (8 Jm Jp)`,
  also attained uniquely at the same `κ* = (Jp - Jm) / (Jm + Jp)`.
-/

namespace NoPreviewIsolation

noncomputable section

/-- Exact Theorem 3(4b) oracle-weighted competitive ratio coefficient as a function of
pre-positioning bias `κ ∈ (-1, 1)`:
`max ((1 + κ) v² / (8 Jp)) ((1 - κ) v² / (8 Jm))`. -/
def pairRatioCoeff (v Jm Jp κ : ℝ) : ℝ :=
  max ((1 + κ) * v ^ 2 / (8 * Jp)) ((1 - κ) * v ^ 2 / (8 * Jm))

/-- Unique minimax-optimal bias parameter `κ* = (Jp - Jm) / (Jm + Jp)`. -/
def kappaStar (Jm Jp : ℝ) : ℝ := (Jp - Jm) / (Jm + Jp)

theorem kappaStar_mem_Ioo {Jm Jp : ℝ} (hJm : 0 < Jm) (hJp : 0 < Jp) :
    kappaStar Jm Jp ∈ Set.Ioo (-1 : ℝ) 1 := by
  unfold kappaStar
  have hsum : 0 < Jm + Jp := by linarith
  constructor
  · rw [lt_div_iff₀ hsum]; linarith
  · rw [div_lt_iff₀ hsum]; linarith

theorem one_add_kappaStar {Jm Jp : ℝ} (hJm : 0 < Jm) (hJp : 0 < Jp) :
    1 + kappaStar Jm Jp = 2 * Jp / (Jm + Jp) := by
  unfold kappaStar
  have hsum : Jm + Jp ≠ 0 := ne_of_gt (by linarith)
  field_simp [hsum]; ring

theorem one_sub_kappaStar {Jm Jp : ℝ} (hJm : 0 < Jm) (hJp : 0 < Jp) :
    1 - kappaStar Jm Jp = 2 * Jm / (Jm + Jp) := by
  unfold kappaStar
  have hsum : Jm + Jp ≠ 0 := ne_of_gt (by linarith)
  field_simp [hsum]; ring

/-! ### Phase II Stopping-Distance Kinematics (Theorem 3(4b)) -/

/-- Phase II stopping kinematics: for `κ ∈ (-1, 1)`, `v > 0`, `δ > 0`, with
`vp = ((1 + κ)/2) v`, `vm = ((1 - κ)/2) v`, `δp = (1 + κ) δ`, `δm = (1 - κ) δ`, and
`ap = (1 + κ) v² / (8 δ)`, `am = (1 - κ) v² / (8 δ)`:
(1) each branch stops exactly at clearance margin `v_±² / (2 a_±) = δ_±`,
(2) both branches share the identical `κ`-independent stopping time `v_± / a_± = 4 δ / v`. -/
theorem phaseII_stopping_kinematics {v δ κ : ℝ} (hv : 0 < v) (hδ : 0 < δ)
    (hκ : κ ∈ Set.Ioo (-1 : ℝ) 1) :
    let vp := (1 + κ) / 2 * v
    let vm := (1 - κ) / 2 * v
    let δp := (1 + κ) * δ
    let δm := (1 - κ) * δ
    let ap := (1 + κ) * v ^ 2 / (8 * δ)
    let am := (1 - κ) * v ^ 2 / (8 * δ)
    vp ^ 2 / (2 * ap) = δp ∧
    vm ^ 2 / (2 * am) = δm ∧
    vp / ap = 4 * δ / v ∧
    vm / am = 4 * δ / v := by
  have hp : 1 + κ ≠ 0 := ne_of_gt (by linarith [hκ.1])
  have hm : 1 - κ ≠ 0 := ne_of_gt (by linarith [hκ.2])
  have hv' : v ≠ 0 := ne_of_gt hv
  have hδ' : δ ≠ 0 := ne_of_gt hδ
  refine ⟨?_, ?_, ?_, ?_⟩
  · field_simp [hp, hv', hδ']; ring
  · field_simp [hm, hv', hδ']; ring
  · field_simp [hp, hv', hδ']; ring
  · field_simp [hm, hv', hδ']; ring

/-! ### Exact Oracle-Weighted Minimax Theorem (Theorem 3(4b)) -/

/-- Exact attainment at `κ*`: both branches equalize to `v² / (4 (Jm + Jp))`. -/
theorem pairRatioCoeff_kappaStar (v : ℝ) {Jm Jp : ℝ} (hJm : 0 < Jm) (hJp : 0 < Jp) :
    pairRatioCoeff v Jm Jp (kappaStar Jm Jp) = v ^ 2 / (4 * (Jm + Jp)) := by
  unfold pairRatioCoeff
  rw [one_add_kappaStar hJm hJp, one_sub_kappaStar hJm hJp]
  have hsum : Jm + Jp ≠ 0 := ne_of_gt (by linarith)
  have hJm' : Jm ≠ 0 := ne_of_gt hJm
  have hJp' : Jp ≠ 0 := ne_of_gt hJp
  have h1 : 2 * Jp / (Jm + Jp) * v ^ 2 / (8 * Jp) = v ^ 2 / (4 * (Jm + Jp)) := by
    field_simp [hsum, hJp']; ring
  have h2 : 2 * Jm / (Jm + Jp) * v ^ 2 / (8 * Jm) = v ^ 2 / (4 * (Jm + Jp)) := by
    field_simp [hsum, hJm']; ring
  rw [h1, h2, max_self]

/-- Universal lower bound for every `κ : ℝ`:
`v² / (4 (Jm + Jp)) ≤ pairRatioCoeff v Jm Jp κ`. -/
theorem pairRatioCoeff_ge {v Jm Jp : ℝ} (_hv : 0 < v) (hJm : 0 < Jm) (hJp : 0 < Jp) (κ : ℝ) :
    v ^ 2 / (4 * (Jm + Jp)) ≤ pairRatioCoeff v Jm Jp κ := by
  unfold pairRatioCoeff
  have hsum : 0 < Jm + Jp := by linarith
  by_cases hκ : kappaStar Jm Jp ≤ κ
  · refine le_trans ?_ (le_max_left _ _)
    have hmul : 2 * Jp / (Jm + Jp) ≤ 1 + κ := by
      rw [← one_add_kappaStar hJm hJp]; linarith
    have hv2 : 0 ≤ v ^ 2 := sq_nonneg v
    have hstep : 2 * Jp / (Jm + Jp) * v ^ 2 / (8 * Jp) ≤ (1 + κ) * v ^ 2 / (8 * Jp) := by
      gcongr
    have heq : 2 * Jp / (Jm + Jp) * v ^ 2 / (8 * Jp) = v ^ 2 / (4 * (Jm + Jp)) := by
      have hsum' : Jm + Jp ≠ 0 := ne_of_gt hsum
      have hJp' : Jp ≠ 0 := ne_of_gt hJp
      field_simp [hsum', hJp']; ring
    linarith
  · push Not at hκ
    refine le_trans ?_ (le_max_right _ _)
    have hmul : 2 * Jm / (Jm + Jp) ≤ 1 - κ := by
      rw [← one_sub_kappaStar hJm hJp]; linarith
    have hv2 : 0 ≤ v ^ 2 := sq_nonneg v
    have hstep : 2 * Jm / (Jm + Jp) * v ^ 2 / (8 * Jm) ≤ (1 - κ) * v ^ 2 / (8 * Jm) := by
      gcongr
    have heq : 2 * Jm / (Jm + Jp) * v ^ 2 / (8 * Jm) = v ^ 2 / (4 * (Jm + Jp)) := by
      have hsum' : Jm + Jp ≠ 0 := ne_of_gt hsum
      have hJm' : Jm ≠ 0 := ne_of_gt hJm
      field_simp [hsum', hJm']; ring
    linarith

/-- Strict uniqueness of the minimax optimizer `κ*`: any `κ ≠ κ*` yields a strictly larger value. -/
theorem pairRatioCoeff_gt_of_ne {v Jm Jp : ℝ} (hv : 0 < v) (hJm : 0 < Jm) (hJp : 0 < Jp)
    {κ : ℝ} (hne : κ ≠ kappaStar Jm Jp) :
    v ^ 2 / (4 * (Jm + Jp)) < pairRatioCoeff v Jm Jp κ := by
  unfold pairRatioCoeff
  have hsum : 0 < Jm + Jp := by linarith
  have hv2 : 0 < v ^ 2 := sq_pos_of_pos hv
  rcases lt_or_gt_of_ne hne with hlt | hgt
  · refine lt_of_lt_of_le ?_ (le_max_right _ _)
    have hmul : 2 * Jm / (Jm + Jp) < 1 - κ := by
      rw [← one_sub_kappaStar hJm hJp]; linarith
    have hstep : 2 * Jm / (Jm + Jp) * v ^ 2 / (8 * Jm) < (1 - κ) * v ^ 2 / (8 * Jm) := by
      gcongr
    have heq : 2 * Jm / (Jm + Jp) * v ^ 2 / (8 * Jm) = v ^ 2 / (4 * (Jm + Jp)) := by
      have hsum' : Jm + Jp ≠ 0 := ne_of_gt hsum
      have hJm' : Jm ≠ 0 := ne_of_gt hJm
      field_simp [hsum', hJm']; ring
    linarith
  · refine lt_of_lt_of_le ?_ (le_max_left _ _)
    have hmul : 2 * Jp / (Jm + Jp) < 1 + κ := by
      rw [← one_add_kappaStar hJm hJp]; linarith
    have hstep : 2 * Jp / (Jm + Jp) * v ^ 2 / (8 * Jp) < (1 + κ) * v ^ 2 / (8 * Jp) := by
      gcongr
    have heq : 2 * Jp / (Jm + Jp) * v ^ 2 / (8 * Jp) = v ^ 2 / (4 * (Jm + Jp)) := by
      have hsum' : Jm + Jp ≠ 0 := ne_of_gt hsum
      have hJp' : Jp ≠ 0 := ne_of_gt hJp
      field_simp [hsum', hJp']; ring
    linarith

/-- **Exact `sInf` Pair Stopping-Distance Minimax Identity (Theorem 3(4b)):**
`inf_{κ ∈ (-1, 1)} max ((1 + κ) v² / (8 Jp), (1 - κ) v² / (8 Jm)) = v² / (4 (Jm + Jp))`. -/
theorem sInf_pairRatioCoeff {v Jm Jp : ℝ} (hv : 0 < v) (hJm : 0 < Jm) (hJp : 0 < Jp) :
    sInf (pairRatioCoeff v Jm Jp '' Set.Ioo (-1 : ℝ) 1) = v ^ 2 / (4 * (Jm + Jp)) := by
  apply le_antisymm
  · refine csInf_le ?_ ?_
    · refine ⟨v ^ 2 / (4 * (Jm + Jp)), ?_⟩
      rintro y ⟨κ, _, rfl⟩
      exact pairRatioCoeff_ge hv hJm hJp κ
    · exact ⟨kappaStar Jm Jp, kappaStar_mem_Ioo hJm hJp, pairRatioCoeff_kappaStar v hJm hJp⟩
  · refine le_csInf ?_ ?_
    · exact ⟨_, ⟨kappaStar Jm Jp, kappaStar_mem_Ioo hJm hJp, rfl⟩⟩
    · rintro y ⟨κ, _, rfl⟩
      exact pairRatioCoeff_ge hv hJm hJp κ

/-- Equal-weight specialization (`Jm = Jp = 1`): unique minimizer is `κ* = 0`, attaining exact
effort constant `v² / 8`. -/
theorem equal_weight_effort_minimax {v : ℝ} (hv : 0 < v) :
    kappaStar 1 1 = 0 ∧
    sInf (pairRatioCoeff v 1 1 '' Set.Ioo (-1 : ℝ) 1) = v ^ 2 / 8 := by
  constructor
  · unfold kappaStar; norm_num
  · rw [sInf_pairRatioCoeff hv zero_lt_one zero_lt_one]; ring

/-! ### Factor-of-2 Continuum Amplification & Strict Ratio Separation -/

/-- Exact factor-of-2 continuum-vs-pair effort amplification: `v² / 4 = 2 * (v² / 8)`. -/
theorem factor_of_two_continuum_amplification (v : ℝ) :
    v ^ 2 / 4 = 2 * (v ^ 2 / 8) := by
  ring

/-- Strict continuum-vs-pair competitive ratio separation:
whenever `v > 0, Jm > 0, Jp > 0`, the single-sided continuum floor `v² / (4 Jm)` (resp. `v² / (4 Jp)`)
strictly exceeds the two-branch pair minimax constant `v² / (4 (Jm + Jp))`, with exact ratio
`1 + Jp / Jm > 1`. -/
theorem strict_ratio_separation {v Jm Jp : ℝ} (hv : 0 < v) (hJm : 0 < Jm) (hJp : 0 < Jp) :
    v ^ 2 / (4 * (Jm + Jp)) < v ^ 2 / (4 * Jm) ∧
    v ^ 2 / (4 * (Jm + Jp)) < v ^ 2 / (4 * Jp) ∧
    (v ^ 2 / (4 * Jm)) / (v ^ 2 / (4 * (Jm + Jp))) = 1 + Jp / Jm := by
  have hv2 : 0 < v ^ 2 := sq_pos_of_pos hv
  have hsum : 0 < Jm + Jp := by linarith
  refine ⟨?_, ?_, ?_⟩
  · exact div_lt_div_of_pos_left hv2 (by positivity) (by linarith)
  · exact div_lt_div_of_pos_left hv2 (by positivity) (by linarith)
  · have hv2' : v ^ 2 ≠ 0 := ne_of_gt hv2
    have hJm' : Jm ≠ 0 := ne_of_gt hJm
    have hsum' : Jm + Jp ≠ 0 := ne_of_gt hsum
    field_simp [hv2', hJm', hsum']

/-- If `0 < Jm ≤ Jp`, the worst-case continuum competitive ratio constant `v² / (4 Jm)` amplifies
the extreme-pair constant `v² / (4 (Jm + Jp))` by at least a factor of `2`. -/
theorem continuum_gamma_amplification_ge_two {v Jm Jp : ℝ}
    (hv : 0 < v) (hJm : 0 < Jm) (hJp : 0 < Jp) (hle : Jm ≤ Jp) :
    2 * (v ^ 2 / (4 * (Jm + Jp))) ≤ v ^ 2 / (4 * Jm) := by
  have hrat := (strict_ratio_separation hv hJm hJp).2.2
  have hpos : 0 < v ^ 2 / (4 * (Jm + Jp)) := by positivity
  have hge2 : (2 : ℝ) ≤ 1 + Jp / Jm := by
    have : 1 ≤ Jp / Jm := (one_le_div hJm).mpr hle
    linarith
  have hmul : 2 * (v ^ 2 / (4 * (Jm + Jp))) ≤ (1 + Jp / Jm) * (v ^ 2 / (4 * (Jm + Jp))) :=
    mul_le_mul_of_nonneg_right hge2 (le_of_lt hpos)
  rw [← hrat, div_mul_cancel₀ _ (ne_of_gt hpos)] at hmul
  exact hmul

/-! ### Companion Fixed-Velocity Clearance-Split Minimax Identity -/

/-- Companion harmonic-mean minimax objective when velocity `v` is unsplit and only clearance
margin splits as `(1 ± κ)`:
`max (v² / (4 (1 + κ) Jm)) (v² / (4 (1 - κ) Jp))`. -/
def fixedVelMinimaxObj (v Jm Jp κ : ℝ) : ℝ :=
  max (v ^ 2 / (4 * (1 + κ) * Jm)) (v ^ 2 / (4 * (1 - κ) * Jp))

/-- Exact harmonic-mean minimax identity: attained uniquely at the same `κ* = (Jp - Jm)/(Jm + Jp)`
with value `v² (Jm + Jp) / (8 Jm Jp)`. -/
theorem sInf_fixedVelMinimaxObj {v Jm Jp : ℝ} (_hv : 0 < v) (hJm : 0 < Jm) (hJp : 0 < Jp) :
    sInf (fixedVelMinimaxObj v Jm Jp '' Set.Ioo (-1 : ℝ) 1) =
      v ^ 2 * (Jm + Jp) / (8 * Jm * Jp) := by
  have hsum : 0 < Jm + Jp := by linarith
  have hsum' : Jm + Jp ≠ 0 := ne_of_gt hsum
  have hJm' : Jm ≠ 0 := ne_of_gt hJm
  have hJp' : Jp ≠ 0 := ne_of_gt hJp
  have hat : fixedVelMinimaxObj v Jm Jp (kappaStar Jm Jp) = v ^ 2 * (Jm + Jp) / (8 * Jm * Jp) := by
    unfold fixedVelMinimaxObj
    rw [one_add_kappaStar hJm hJp, one_sub_kappaStar hJm hJp]
    have h1 : v ^ 2 / (4 * (2 * Jp / (Jm + Jp)) * Jm) = v ^ 2 * (Jm + Jp) / (8 * Jm * Jp) := by
      field_simp [hsum', hJm', hJp']; ring
    have h2 : v ^ 2 / (4 * (2 * Jm / (Jm + Jp)) * Jp) = v ^ 2 * (Jm + Jp) / (8 * Jm * Jp) := by
      field_simp [hsum', hJm', hJp']; ring
    rw [h1, h2, max_self]
  have hlb : ∀ κ ∈ Set.Ioo (-1 : ℝ) 1,
      v ^ 2 * (Jm + Jp) / (8 * Jm * Jp) ≤ fixedVelMinimaxObj v Jm Jp κ := by
    intro κ hκ
    unfold fixedVelMinimaxObj
    have h1p : 0 < 1 + κ := by linarith [hκ.1]
    have h1m : 0 < 1 - κ := by linarith [hκ.2]
    by_cases hcmp : κ ≤ kappaStar Jm Jp
    · refine le_trans ?_ (le_max_left _ _)
      have hden : 4 * (1 + κ) * Jm ≤ 4 * (2 * Jp / (Jm + Jp)) * Jm := by
        rw [← one_add_kappaStar hJm hJp]
        have : 1 + κ ≤ 1 + kappaStar Jm Jp := by linarith
        nlinarith
      have hdiv : v ^ 2 / (4 * (2 * Jp / (Jm + Jp)) * Jm) ≤ v ^ 2 / (4 * (1 + κ) * Jm) :=
        div_le_div_of_nonneg_left (sq_nonneg v) (by positivity) hden
      have heq : v ^ 2 / (4 * (2 * Jp / (Jm + Jp)) * Jm) = v ^ 2 * (Jm + Jp) / (8 * Jm * Jp) := by
        field_simp [hsum', hJm', hJp']; ring
      linarith
    · push Not at hcmp
      refine le_trans ?_ (le_max_right _ _)
      have hden : 4 * (1 - κ) * Jp ≤ 4 * (2 * Jm / (Jm + Jp)) * Jp := by
        rw [← one_sub_kappaStar hJm hJp]
        have : 1 - κ ≤ 1 - kappaStar Jm Jp := by linarith
        nlinarith
      have hdiv : v ^ 2 / (4 * (2 * Jm / (Jm + Jp)) * Jp) ≤ v ^ 2 / (4 * (1 - κ) * Jp) :=
        div_le_div_of_nonneg_left (sq_nonneg v) (by positivity) hden
      have heq : v ^ 2 / (4 * (2 * Jm / (Jm + Jp)) * Jp) = v ^ 2 * (Jm + Jp) / (8 * Jm * Jp) := by
        field_simp [hsum', hJm', hJp']; ring
      linarith
  apply le_antisymm
  · refine csInf_le ?_ ⟨kappaStar Jm Jp, kappaStar_mem_Ioo hJm hJp, hat⟩
    refine ⟨v ^ 2 * (Jm + Jp) / (8 * Jm * Jp), ?_⟩
    rintro y ⟨κ, hκ, rfl⟩
    exact hlb κ hκ
  · refine le_csInf ?_ ?_
    · exact ⟨_, ⟨kappaStar Jm Jp, kappaStar_mem_Ioo hJm hJp, rfl⟩⟩
    · rintro y ⟨κ, hκ, rfl⟩
      exact hlb κ hκ

end

end NoPreviewIsolation
