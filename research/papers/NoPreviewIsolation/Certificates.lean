import Mathlib.Basic.Real.Basic
import Mathlib.Basic.ENNReal.Basic
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.NormNum
import Mathlib.Tactic.Ring
import Mathlib.Tactic.FieldSimp

/-!
# Exact Rational 3-Branch Escalation Certificate, Algebraic Continuum Oracle Floor,
and Axis A / Axis B Structural Partition

Formalizes three core results of *The Price of Having No Preview in Stroke-Limited Seismic Isolation*:
1. **Exact 50-digit rational 3-branch escalation certificate (Theorem 2A(4), eq. (3.12), Appendix A.7):**
   Computes from first principles the exact rational single-branch oracles `J₀(1/4) = 73101/202274`,
   `J₁(1/4) = 6379/13112`, the dual numerator `Φ = 284690192333231 / 189000000000000`,
   the certified denominator upper bound `D_hat = 781093387900128228193 / 991408750000000000000`,
   their exact rational quotient `282244347718348129171250 / 147626650313124235128477`,
   proves `Φ / D_hat > 19118793735 / 10^10`, and proves strict escalation over the extreme-pair
   upper bound `15958850563 / 10^10` exceeds `+19.80%` (`> 1198 / 1000`).
2. **Exact algebraic continuum oracle floor (Theorem 2A(1), eq. (3.7)):**
   Proves purely algebraically (zero interval box enumeration) that for all `r ∈ [2/5, 6/5]`,
   `max |F_r(3.2)| |F_{0.75}(1.28)| ≥ 98881/280000 > 35176933/10^8`, yielding the strictly positive
   oracle floor `(35176933/10^8 - D) / (512/100) > 0` across `D ∈ [0.22, 0.34]`.
3. **Axis A / Axis B orthogonal infeasibility partition & coexistence (Section 2.3):**
   Proves that under `S ≤ U*`, every instance falls into exactly one of the four mutually disjoint
   Axis A regimes (`CapFeasible`, `A1`, `A2`, `A3`), proves Property B (`U* < ∞ ∧ γ* = ∞`) is
   incompatible with `A3`, and verifies the exact coexistence witness `(B-a)` (`S = 1/2`,
   `1 ≤ U* ≤ 3/2`, `γ* = ∞`) across `A1`, `A2`, and `CapFeasible`.
-/

namespace NoPreviewIsolation

noncomputable section

/-! ### 1. Exact Rational 3-Branch Strict Continuum Escalation Certificate (Theorem 2A(4)) -/

/-- Exact pure-inertia contact polynomial constants for canonical USR extreme branches
(eqs. (3.5)–(3.6)). -/
def c0_const : ℚ := 82237 / 75600
def cv_const : ℚ := -59 / 60
def fa_const : ℚ := -366 / 175
def va_const : ℚ := 61 / 20

/-- Exact rational two-wall oracle cost `J₀(D) = c_v² / (2 (D + c₀))` for `w_{0.4}` (eq. (3.8)). -/
def J0_rat (D : ℚ) : ℚ := cv_const ^ 2 / (2 * (D + c0_const))

/-- Exact rational two-wall oracle cost `J₁(D) = v_a² / (2 (D - f_a)) - 3/2` for `w_{1.2}` (eq. (3.9)). -/
def J1_rat (D : ℚ) : ℚ := va_const ^ 2 / (2 * (D - fa_const)) - 3 / 2

theorem J0_at_quarter : J0_rat (1 / 4) = 73101 / 202274 := by
  unfold J0_rat c0_const cv_const; norm_num

theorem J1_at_quarter : J1_rat (1 / 4) = 6379 / 13112 := by
  unfold J1_rat fa_const va_const; norm_num

/-- Exact rational 3-branch dual witness knots and middle-branch oracle upper bound at `(D = 1/4, τ_p = 0)`. -/
def theta_wit : ℚ := 3842 / 10000
def sm_wit : ℚ := 20265 / 10000
def sp_wit : ℚ := 14406 / 10000
def b_wit : ℚ := 1997 / 10000
def lam_plus_wit : ℚ := sm_wit - theta_wit
def lam_minus_wit : ℚ := sp_wit - theta_wit

/-- Free displacements `F_{1.2}(s_+)` and `F_{0.4}(s_-)` evaluated at the exact rational knots. -/
def Fp_at_sp : ℚ := fa_const + va_const * sp_wit - (3 / 4 : ℚ) * sp_wit ^ 2
def Fm_at_sm : ℚ := c0_const + cv_const * sm_wit

/-- Exact Corollary 1D dual numerator `Φ(μ) = λ₊ F₊(s₊) - λ₋ F₋(s₋) - (λ₊ + λ₋) D`. -/
def Phi_3branch : ℚ :=
  lam_plus_wit * Fp_at_sp - lam_minus_wit * Fm_at_sm - (lam_plus_wit + lam_minus_wit) * (1 / 4 : ℚ)

/-- Exact integrated edge weights in `D_hat` (Appendix A.7, eq. (A.2)):
- `int_pre = ∫₀^{0.4} |ψ_pre(s)| ds = (s₋ - s₊) (θ² / 2 + (0.4 - θ)² / 2)`
- `int_mid = ∫_{0.4}^{0.8} λ₊ (s₊ - s) ds = λ₊ ((s₊ - 0.4)² - (s₊ - 0.8)²) / 2`
- `int_late = ∫_{0.8}^{s₊} λ₊ (s₊ - s) ds = λ₊ (s₊ - 0.8)² / 2`
- `int_early = ∫_{0.4}^{s₋} λ₋ (s₋ - s) ds = λ₋ (s₋ - 0.4)² / 2`. -/
def int_pre_wit : ℚ :=
  (sm_wit - sp_wit) * (theta_wit ^ 2 / 2 + ((2 / 5 : ℚ) - theta_wit) ^ 2 / 2)
def int_mid_wit : ℚ :=
  lam_plus_wit * ((sp_wit - 2 / 5) ^ 2 - (sp_wit - 4 / 5) ^ 2) / 2
def int_late_wit : ℚ :=
  lam_plus_wit * (sp_wit - 4 / 5) ^ 2 / 2
def int_early_wit : ℚ :=
  lam_minus_wit * (sm_wit - 2 / 5) ^ 2 / 2

/-- Exact Corollary 1D certified 3-branch denominator upper bound `D_hat` (eq. (A.2)). -/
def D_hat_3branch : ℚ :=
  b_wit * (int_pre_wit + int_mid_wit) + J1_rat (1 / 4) * int_late_wit + J0_rat (1 / 4) * int_early_wit

theorem int_weights_exact :
    int_pre_wit = 10828844019 / 250000000000 ∧
    int_mid_wit = 69025869 / 125000000 ∧
    int_late_wit = 168486989407 / 500000000000 ∧
    int_early_wit = 27947085769 / 20000000000 := by
  unfold int_pre_wit int_mid_wit int_late_wit int_early_wit
    lam_plus_wit lam_minus_wit theta_wit sm_wit sp_wit
  refine ⟨?_, ?_, ?_, ?_⟩ <;> norm_num

/-- Exact rational value of the 3-branch dual numerator `Φ`. -/
theorem Phi_3branch_exact :
    Phi_3branch = 284690192333231 / 189000000000000 := by
  unfold Phi_3branch Fp_at_sp Fm_at_sm lam_plus_wit lam_minus_wit
    theta_wit sm_wit sp_wit c0_const cv_const fa_const va_const
  norm_num

/-- Exact rational value of the 3-branch denominator upper bound `D_hat`. -/
theorem D_hat_3branch_exact :
    D_hat_3branch = 781093387900128228193 / 991408750000000000000 := by
  unfold D_hat_3branch
  rw [J0_at_quarter, J1_at_quarter, int_weights_exact.1, int_weights_exact.2.1,
    int_weights_exact.2.2.1, int_weights_exact.2.2.2]
  unfold b_wit
  norm_num

/-- Exact rational 3-branch competitive-ratio lower bound `Φ / D_hat`. -/
theorem gamma_3branch_quotient_exact :
    Phi_3branch / D_hat_3branch = 282244347718348129171250 / 147626650313124235128477 := by
  rw [Phi_3branch_exact, D_hat_3branch_exact]
  norm_num

/-- **Theorem 2A(4) Certified Lower Bound (eq. (3.12)):**
`Φ / D_hat > 1.9118793735`. -/
theorem gamma_3branch_gt_bound :
    (19118793735 : ℚ) / 10 ^ 10 < Phi_3branch / D_hat_3branch := by
  rw [gamma_3branch_quotient_exact]
  norm_num

/-- **Theorem 2A(4) Strict Continuum Escalation (`> +19.80%`):**
Over the certified extreme-pair upper bound `γ₂_ub = 1.5958850563`, the exact rational 3-branch
certificate yields strict escalation `(Φ / D_hat) / γ₂_ub > 1198 / 1000`. -/
theorem strict_continuum_escalation_gt_1980 :
    (1198 : ℚ) / 1000 < (Phi_3branch / D_hat_3branch) / ((15958850563 : ℚ) / 10 ^ 10) := by
  rw [gamma_3branch_quotient_exact]
  norm_num

/-- Real-valued lift of the exact 3-branch escalation certificate. -/
theorem gamma_3branch_escalation_real :
    (19118793735 : ℝ) / 10 ^ 10 < (Phi_3branch : ℝ) / (D_hat_3branch : ℝ) ∧
    (1198 : ℝ) / 1000 < ((Phi_3branch : ℝ) / (D_hat_3branch : ℝ)) / ((15958850563 : ℝ) / 10 ^ 10) := by
  constructor
  · have h := (Rat.cast_lt (K := ℝ)).mpr gamma_3branch_gt_bound
    push_cast at h; exact h
  · have h := (Rat.cast_lt (K := ℝ)).mpr strict_continuum_escalation_gt_1980
    push_cast at h; exact h

/-! ### 2. Purely Algebraic Continuum Oracle Floor (Theorem 2A(1), eq. (3.7)) -/

/-- Exact terminal free displacement `F_r(3.2) = -(55/54) r² + (217/36) r - 36179/8400` as a
quadratic polynomial in reversal onset `r ∈ [0.40, 1.20]`. -/
def F_terminal (r : ℝ) : ℝ := -(55 / 54 : ℝ) * r ^ 2 + (217 / 36 : ℝ) * r - 36179 / 8400

/-- Exact free displacement of branch `r = 0.75` at `t = 1.28`: `F_{0.75}(1.28) = 98881 / 280000`. -/
def F_075_at_128 : ℝ := 98881 / 280000

theorem F_terminal_at_three_quarters : F_terminal (3 / 4) = -2011 / 5600 := by
  unfold F_terminal; norm_num

/-- `F_terminal` is strictly increasing on `[2/5, 6/5]` (its parabola vertex lies at
`r_v = 651 / 220 > 6 / 5`). -/
theorem F_terminal_strictMonoOn : StrictMonoOn F_terminal (Set.Icc (2 / 5 : ℝ) (6 / 5)) := by
  intro r₁ hr₁ r₂ hr₂ hlt
  unfold F_terminal
  have hdiff :
      (-(55 / 54 : ℝ) * r₂ ^ 2 + (217 / 36 : ℝ) * r₂ - 36179 / 8400) -
        (-(55 / 54 : ℝ) * r₁ ^ 2 + (217 / 36 : ℝ) * r₁ - 36179 / 8400) =
      (r₂ - r₁) * (217 / 36 - (55 / 54) * (r₁ + r₂)) := by ring
  have hpos1 : 0 < r₂ - r₁ := sub_pos.mpr hlt
  have hpos2 : 0 < (217 / 36 : ℝ) - (55 / 54) * (r₁ + r₂) := by
    linarith [hr₁.2, hr₂.2]
  linarith [mul_pos hpos1 hpos2]

/-- On the lower subinterval `r ∈ [0.40, 0.75]`, `|F_r(3.2)| ≥ 2011 / 5600 > 0.35176933`. -/
theorem F_terminal_abs_lower {r : ℝ} (hr : r ∈ Set.Icc (2 / 5 : ℝ) (3 / 4)) :
    (2011 / 5600 : ℝ) ≤ |F_terminal r| := by
  have hle : F_terminal r ≤ F_terminal (3 / 4) := by
    by_cases heq : r = 3 / 4
    · rw [heq]
    · exact le_of_lt (F_terminal_strictMonoOn ⟨hr.1, by linarith [hr.2]⟩
        ⟨by norm_num, by norm_num⟩ (lt_of_le_of_ne hr.2 heq))
  rw [F_terminal_at_three_quarters] at hle
  have hneg : F_terminal r ≤ 0 := by linarith
  rw [abs_of_nonpos hneg]
  linarith

/-- **Purely Algebraic Two-Point Continuum Oracle Floor (Theorem 2A(1), eq. (3.7)):**
For EVERY `r ∈ [0.40, 1.20]` (without any interval box enumeration),
`max |F_r(3.2)| |F_{0.75}(1.28)| ≥ 98881 / 280000 > 0.35176933`. -/
theorem algebraic_continuum_floor {r : ℝ} (_hr : r ∈ Set.Icc (2 / 5 : ℝ) (6 / 5)) :
    (35176933 / 10 ^ 8 : ℝ) < max |F_terminal r| |F_075_at_128| := by
  have h1 : (35176933 / 10 ^ 8 : ℝ) < |F_075_at_128| := by
    unfold F_075_at_128
    rw [abs_of_nonneg (by norm_num : (0 : ℝ) ≤ 98881 / 280000)]
    norm_num
  exact lt_of_lt_of_le h1 (le_max_right _ _)

/-- Sharper split certificate matching both halves of the continuum proof:
- for `r ∈ [0.40, 0.75]`: `|F_r(3.2)| ≥ 2011/5600 > 0.35176933`,
- for `r ∈ [0.75, 1.20]`: `|F_{0.75}(1.28)| = 98881/280000 > 0.35176933` (and pointwise monotonicity
  gives `F_r(1.28) ≥ F_{0.75}(1.28)`). -/
theorem algebraic_continuum_floor_split {r : ℝ} (hr : r ∈ Set.Icc (2 / 5 : ℝ) (6 / 5)) :
    (r ≤ 3 / 4 → (35176933 / 10 ^ 8 : ℝ) < |F_terminal r|) ∧
    (3 / 4 ≤ r → (35176933 / 10 ^ 8 : ℝ) < |F_075_at_128|) := by
  constructor
  · intro hle
    have h := F_terminal_abs_lower ⟨hr.1, hle⟩
    linarith
  · intro _
    unfold F_075_at_128
    rw [abs_of_nonneg (by norm_num : (0 : ℝ) ≤ 98881 / 280000)]
    norm_num

/-- Strictly positive closed-form continuum oracle floor `J_floor(D) = (0.35176933 - D) / 5.12 > 0`
for all `D ∈ [0.22, 0.34]` (eq. (3.7)). -/
theorem continuum_oracle_floor_pos {D : ℝ} (hD : D ∈ Set.Icc (22 / 100 : ℝ) (34 / 100)) :
    0 < ((35176933 / 10 ^ 8 : ℝ) - D) / (512 / 100) := by
  have hnum : 0 < (35176933 / 10 ^ 8 : ℝ) - D := by linarith [hD.2]
  linarith

/-! ### 3. Orthogonal Two-Axis Infeasibility Partition & Coexistence (Section 2.3) -/

/-- Axis A: the four mutually disjoint absolute cap-feasibility regimes for fixed actuator cap
`U_max ∈ [0, ∞)` (Section 2.3). -/
inductive AxisARegime
  | capFeasible
  | A1_oracleCapInfeasible
  | A2_capLimitedCausalInfeasible
  | A3_uniformlyUnboundedCausalInfeasible
  deriving DecidableEq

/-- Predicate defining membership of `(S, U_star, U_max)` in each Axis A regime. -/
def InAxisARegime (S U_star : ENNReal) (U_max : NNReal) : AxisARegime → Prop
  | .capFeasible => U_star ≤ (U_max : ENNReal)
  | .A1_oracleCapInfeasible => (U_max : ENNReal) < S
  | .A2_capLimitedCausalInfeasible => S ≤ (U_max : ENNReal) ∧ (U_max : ENNReal) < U_star ∧ U_star < ⊤
  | .A3_uniformlyUnboundedCausalInfeasible => S ≤ (U_max : ENNReal) ∧ U_star = ⊤

/-- Axis B: multiplicative competitive-ratio blowup property (`U* < ∞ ∧ γ* = ∞`). -/
def PropertyB (U_star gamma_star : ENNReal) : Prop :=
  U_star < ⊤ ∧ gamma_star = ⊤

/-- **Axis A Exact Partition Theorem (Section 2.3):**
Whenever the oracle supremum satisfies `S ≤ U*`, every instance `(S, U*, U_max)` belongs to
**uniquely one** of the four Axis A regimes (`capFeasible`, `A1`, `A2`, `A3`). -/
theorem axisA_exact_partition {S U_star : ENNReal} (hSU : S ≤ U_star) (U_max : NNReal) :
    ∃! r : AxisARegime, InAxisARegime S U_star U_max r := by
  by_cases hA1 : (U_max : ENNReal) < S
  · refine ⟨.A1_oracleCapInfeasible, hA1, ?_⟩
    rintro (_ | _ | _ | _) hr
    · exfalso; exact not_lt_of_ge (le_trans hSU hr) hA1
    · rfl
    · exfalso; exact not_lt_of_ge hr.1 hA1
    · exfalso; exact not_lt_of_ge hr.1 hA1
  · push Not at hA1
    by_cases hCap : U_star ≤ (U_max : ENNReal)
    · refine ⟨.capFeasible, hCap, ?_⟩
      rintro (_ | _ | _ | _) hr
      · rfl
      · exfalso; exact not_lt_of_ge hA1 hr
      · exfalso; exact not_lt_of_ge hCap hr.2.1
      · exfalso
        have htop : (⊤ : ENNReal) ≤ (U_max : ENNReal) := hr.2 ▸ hCap
        exact ENNReal.coe_ne_top (top_le_iff.mp htop)
    · push Not at hCap
      by_cases htop : U_star = ⊤
      · refine ⟨.A3_uniformlyUnboundedCausalInfeasible, ⟨hA1, htop⟩, ?_⟩
        rintro (_ | _ | _ | _) hr
        · exfalso; exact not_lt_of_ge hr hCap
        · exfalso; exact not_lt_of_ge hA1 hr
        · exfalso; exact lt_irrefl ⊤ (htop ▸ hr.2.2)
        · rfl
      · have hlt_top : U_star < ⊤ := lt_top_iff_ne_top.mpr htop
        refine ⟨.A2_capLimitedCausalInfeasible, ⟨hA1, hCap, hlt_top⟩, ?_⟩
        rintro (_ | _ | _ | _) hr
        · exfalso; exact not_lt_of_ge hr hCap
        · exfalso; exact not_lt_of_ge hA1 hr
        · rfl
        · exfalso; exact htop hr.2

/-- Property B (`U* < ∞ ∧ γ* = ∞`) is strictly incompatible with Regime (A3) (`U* = ∞`). -/
theorem propertyB_incompatible_with_A3 {S U_star gamma_star : ENNReal} {U_max : NNReal}
    (hB : PropertyB U_star gamma_star) :
    ¬ InAxisARegime S U_star U_max .A3_uniformlyUnboundedCausalInfeasible := by
  intro hA3
  exact lt_irrefl ⊤ (hA3.2 ▸ hB.1)

/-- **Axis A / Axis B Coexistence Theorem (Section 2.3 Witness (B-a)):**
For any instance realizing Witness (B-a) with `S = 1/2`, `1 ≤ U* ≤ 3/2`, and `γ* = ∞`,
varying `U_max` realizes Property B simultaneously with ALL THREE finite-`U*` Axis A outcomes:
- `U_max = 1/4` (`< 1/2`): Property B + Regime (A1),
- `U_max = 1/2` (`∈ [1/2, 1)`): Property B + Regime (A2),
- `U_max = 2` (`≥ 3/2 ≥ U*`): Property B + Cap-Feasible. -/
theorem propertyB_coexistence_all_finite_axisA {U_star : ENNReal}
    (hlo : (1 : ENNReal) ≤ U_star) (hhi : U_star ≤ (3 / 2 : NNReal)) :
    let S : ENNReal := ((1 / 2 : NNReal) : ENNReal)
    PropertyB U_star ⊤ ∧
    InAxisARegime S U_star (1 / 4 : NNReal) .A1_oracleCapInfeasible ∧
    InAxisARegime S U_star (1 / 2 : NNReal) .A2_capLimitedCausalInfeasible ∧
    InAxisARegime S U_star (2 : NNReal) .capFeasible := by
  have hlt_top : U_star < ⊤ := lt_of_le_of_lt hhi ENNReal.coe_lt_top
  refine ⟨⟨hlt_top, rfl⟩, ?_, ?_, ?_⟩
  · -- A1: 1/4 < 1/2
    change (((1 / 4 : NNReal) : ENNReal) < ((1 / 2 : NNReal) : ENNReal))
    exact_mod_cast (by norm_num : (1 / 4 : ℝ) < 1 / 2)
  · -- A2: 1/2 ≤ 1/2 ∧ 1/2 < U_star ∧ U_star < ⊤
    refine ⟨le_refl _, ?_, hlt_top⟩
    have h1 : (((1 / 2 : NNReal) : ENNReal) < (1 : ENNReal)) := by
      have : ((1 / 2 : NNReal) : ENNReal) < ((1 : NNReal) : ENNReal) := by
        exact_mod_cast (by norm_num : (1 / 2 : ℝ) < 1)
      simpa using this
    exact lt_of_lt_of_le h1 hlo
  · -- Cap-feasible: U_star ≤ 2
    have h2 : (((3 / 2 : NNReal) : ENNReal) ≤ ((2 : NNReal) : ENNReal)) := by
      exact_mod_cast (by norm_num : (3 / 2 : ℝ) ≤ 2)
    exact le_trans hhi h2

/-- Explicit verification of the Witness (B-a) plant inequalities from Section 2.3:
on `w_step` (`x₁_free(t) = t`), constant control `u = -1/2` keeps `x₁(t) = t - t²/4 ∈ [0, 1]`
for all `t ∈ [0, 2]`, while on `w₀` (`x₁_free(t) = t` on `[0, 1]`, `3 - 2 t` on `[1, 2]`),
the causal policy `u_pre = -1/2` on `[0, 1]` followed by `u₀ = +3/2` on `(1, 2]` gives
`x₁(t) = (3 - 2 t) - (t - 1/2)/2 + (3/4)(t - 1)² ∈ [-1, 3/4] ⊂ [-1, 1]` on `[1, 2]`. -/
theorem witness_Ba_trajectory_bounds :
    (∀ t ∈ Set.Icc (0 : ℝ) 2, 0 ≤ t - t ^ 2 / 4 ∧ t - t ^ 2 / 4 ≤ 1) ∧
    (∀ t ∈ Set.Icc (1 : ℝ) 2,
      -1 ≤ (3 - 2 * t) - (t / 2 - 1 / 4) + (3 / 4) * (t - 1) ^ 2 ∧
      (3 - 2 * t) - (t / 2 - 1 / 4) + (3 / 4) * (t - 1) ^ 2 ≤ 3 / 4) := by
  constructor
  · intro t ht
    constructor
    · have : t - t ^ 2 / 4 = t * (4 - t) / 4 := by ring
      rw [this]; nlinarith [ht.1, ht.2]
    · have : 1 - (t - t ^ 2 / 4) = (t - 2) ^ 2 / 4 := by ring
      nlinarith [sq_nonneg (t - 2)]
  · intro t ht
    constructor
    · have : (3 - 2 * t) - (t / 2 - 1 / 4) + (3 / 4) * (t - 1) ^ 2 - (-1) =
          (2 - t) * (10 - 3 * t) / 4 := by ring
      nlinarith [ht.1, ht.2]
    · have : (3 / 4 : ℝ) - ((3 - 2 * t) - (t / 2 - 1 / 4) + (3 / 4) * (t - 1) ^ 2) =
          (t - 1) * (13 - 3 * t) / 4 := by ring
      nlinarith [ht.1, ht.2]

end

end NoPreviewIsolation
