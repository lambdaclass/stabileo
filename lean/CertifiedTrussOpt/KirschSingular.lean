import Mathlib.Basic.Real.Basic
import Mathlib.Analysis.Real.Sqrt
import Mathlib.Tactic.Ring
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.Positivity
import Mathlib.Tactic.FieldSimp

/-!
# Symbolic Proof of the Canonical Kirsch (1990) 3-Bar Singular-Optimum Truss

Formalizes the canonical 3-bar symmetric pin-jointed elastic truss (Kirsch 1990; Cheng & Jiang
1992; Rozvany 2001) symbolically over `ℝ`:
- Free pin node at `(0, 0)` carrying external load `F = (1, -1)`.
- Bars 1 and 2 (symmetric area `A₁ = A₂ = x > 0`, length `L₁ = L₂ = √2`, anchors `(-1, 1)` and
  `(1, 1)`), allowable stress `|σ₁|, |σ₂| ≤ 1`.
- Bar 3 (vertical middle bar, area `A₃ ≥ 0`, length `L₃ = 1`, anchor `(0, 1)`), allowable stress
  `|σ₃| ≤ 1/4` **conditioned on presence** (`A₃ > 0 → |σ₃| ≤ 1/4`, design-dependent stress
  singularity!).
- Young's modulus `E = 1`, density `ρ = 1`, total weight `W(x, A₃) = 2√2 x + A₃`.

Core theorems proved over `ℝ` (zero `sorry`):
1. `kirsch_stiffness_solution`: raw equilibrium + elastic compatibility uniquely determines
   `u_x = √2 / x`, `u_y = -1 / (x / √2 + A₃)`, and all three bar stresses.
2. `kirsch_singular_whisker_feasible` & `kirsch_whisker_exact_optimum`: on the degenerate 1D
   whisker `A₃ = 0`, the exact minimum weight is `W_glob = 4` attained at `(√2, 0)`, where Bar 3's
   virtual stress is `σ₃ = 1` (4× over its `1/4` limit!).
3. `kirsch_interior_strict_lower_bound` & `kirsch_interior_optimum_attained`: on the entire
   non-degenerate interior `A₃ > 0`, EVERY feasible design satisfies `W ≥ 40 / 7 ≈ 5.7143`
   (attained at `(4√2 / 7, 24 / 7)`), proving an exact strict weight gap `ΔW = 12 / 7` (+42.86%).
4. `kirsch_topological_disconnection`: EVERY feasible interior design (`A₃ > 0`) lies at Euclidean
   distance `≥ √6` from `(√2, 0)`, proving topologically why continuous NLP solvers are trapped.
5. `kirsch_singular_optimum_exact_proof`: a single big-M-free binary topology disjunction
   `(A₃ = 0 ∨ A₃ > 0)` eliminates the singularity and certifies the exact global minimum `W ≥ 4`.
-/

namespace CertifiedTrussOpt

/-- Total weight of the symmetric 3-bar Kirsch truss (`L₁ = L₂ = √2`, `L₃ = 1`, `ρ = 1`). -/
noncomputable def kirschWeight (x A3 : ℝ) : ℝ :=
  2 * Real.sqrt 2 * x + A3

/-- Elastic axial stresses induced by nodal displacement `(ux, uy)` (with `E = 1`):
- Bar 1: `e₁ = (-1/√2, 1/√2)`, `L₁ = √2`, `σ₁ = -(e₁ · u)/L₁ = (ux - uy) / 2`.
- Bar 2: `e₂ = (1/√2, 1/√2)`, `L₂ = √2`, `σ₂ = -(e₂ · u)/L₂ = (-ux - uy) / 2`.
- Bar 3: `e₃ = (0, 1)`, `L₃ = 1`, `σ₃ = -(e₃ · u)/L₃ = -uy`. -/
noncomputable def kirschSig1 (ux uy : ℝ) : ℝ := (ux - uy) / 2
noncomputable def kirschSig2 (ux uy : ℝ) : ℝ := (-ux - uy) / 2
def kirschSig3 (uy : ℝ) : ℝ := -uy

/-- Full physical feasibility of the canonical 3-bar Kirsch elastic truss with design-dependent
stress-singularity complementarity (`A₃ > 0 → |σ₃| ≤ 1/4`). -/
structure KirschFeasible (x A3 ux uy : ℝ) : Prop where
  x_pos : 0 < x
  A3_nonneg : 0 ≤ A3
  /-- Horizontal nodal equilibrium: `N₁ (-1/√2) + N₂ (1/√2) + 1 = 0`, where `N_i = A_i σ_i`. -/
  eqX : x * kirschSig1 ux uy * (-1 / Real.sqrt 2) +
        x * kirschSig2 ux uy * (1 / Real.sqrt 2) + 1 = 0
  /-- Vertical nodal equilibrium: `N₁ (1/√2) + N₂ (1/√2) + N₃ · 1 - 1 = 0`. -/
  eqY : x * kirschSig1 ux uy * (1 / Real.sqrt 2) +
        x * kirschSig2 ux uy * (1 / Real.sqrt 2) +
        A3 * kirschSig3 uy - 1 = 0
  /-- Outer bar stress limits `|σ₁| ≤ 1`, `|σ₂| ≤ 1`. -/
  sig1_bound : |kirschSig1 ux uy| ≤ 1
  sig2_bound : |kirschSig2 ux uy| ≤ 1
  /-- **Design-dependent stress-singularity complementarity**: Bar 3's stress constraint
  `|σ₃| ≤ 1/4` applies IF AND ONLY IF Bar 3 is physically present (`A₃ > 0`)! -/
  sig3_comp : 0 < A3 → |kirschSig3 uy| ≤ 1 / 4

/-- Exact closed-form elastic displacement solution from raw nodal equilibrium `K(x, A₃) u = F`. -/
theorem kirsch_stiffness_solution {x A3 ux uy : ℝ} (h : KirschFeasible x A3 ux uy) :
    ux = Real.sqrt 2 / x ∧
    uy = -1 / (x / Real.sqrt 2 + A3) ∧
    kirschSig1 ux uy = 1 / (Real.sqrt 2 * x) + 1 / (2 * (x / Real.sqrt 2 + A3)) ∧
    kirschSig3 uy = 1 / (x / Real.sqrt 2 + A3) := by
  have hsq2 : Real.sqrt 2 * Real.sqrt 2 = 2 := Real.mul_self_sqrt (by norm_num)
  have hsq2_pos : 0 < Real.sqrt 2 := Real.sqrt_pos.mpr (by norm_num)
  have hsq2_ne : Real.sqrt 2 ≠ 0 := ne_of_gt hsq2_pos
  have hx_ne : x ≠ 0 := ne_of_gt h.x_pos
  have hZ_pos : 0 < x / Real.sqrt 2 + A3 := by
    have : 0 < x / Real.sqrt 2 := div_pos h.x_pos hsq2_pos
    linarith [h.A3_nonneg]
  have hZ_ne : x / Real.sqrt 2 + A3 ≠ 0 := ne_of_gt hZ_pos
  have hux : ux = Real.sqrt 2 / x := by
    have heq := h.eqX
    unfold kirschSig1 kirschSig2 at heq
    have hsim : x * ux / Real.sqrt 2 = 1 := by
      have : x * ((ux - uy) / 2) * (-1 / Real.sqrt 2) +
          x * ((-ux - uy) / 2) * (1 / Real.sqrt 2) = -(x * ux / Real.sqrt 2) := by ring
      linarith
    field_simp at hsim ⊢
    linarith
  have huy : uy = -1 / (x / Real.sqrt 2 + A3) := by
    have heq := h.eqY
    unfold kirschSig1 kirschSig2 kirschSig3 at heq
    have hsim : (x / Real.sqrt 2 + A3) * uy = -1 := by
      have : x * ((ux - uy) / 2) * (1 / Real.sqrt 2) +
          x * ((-ux - uy) / 2) * (1 / Real.sqrt 2) + A3 * (-uy) =
          -(x / Real.sqrt 2 + A3) * uy := by ring
      linarith
    exact eq_div_of_mul_eq hZ_ne (by linarith)
  refine ⟨hux, huy, ?_, ?_⟩
  · unfold kirschSig1
    rw [hux, huy]
    have h2 : Real.sqrt 2 ^ 2 = 2 := Real.sq_sqrt (by norm_num)
    have hsum_ne : x + Real.sqrt 2 * A3 ≠ 0 := ne_of_gt (by have := h.x_pos; have := h.A3_nonneg; positivity)
    field_simp
    rw [h2]
    ring
  · unfold kirschSig3
    rw [huy]
    ring

/-- The singular global optimum `(x*, A₃*) = (√2, 0)` is physically feasible with exact weight
`W = 4` and virtual Bar-3 stress `σ₃ = 1` (4× higher than `1/4`). -/
theorem kirsch_singular_whisker_feasible :
    KirschFeasible (Real.sqrt 2) 0 1 (-1) ∧
    kirschWeight (Real.sqrt 2) 0 = 4 ∧
    kirschSig3 (-1) = 1 := by
  have hsq2_pos : 0 < Real.sqrt 2 := Real.sqrt_pos.mpr (by norm_num)
  have hsq2_ne : Real.sqrt 2 ≠ 0 := ne_of_gt hsq2_pos
  have hsq2_sq : Real.sqrt 2 * Real.sqrt 2 = 2 := Real.mul_self_sqrt (by norm_num)
  refine ⟨{
    x_pos := hsq2_pos
    A3_nonneg := le_refl 0
    eqX := by
      unfold kirschSig1 kirschSig2
      field_simp
      ring
    eqY := by
      unfold kirschSig1 kirschSig2 kirschSig3
      field_simp
      ring
    sig1_bound := by unfold kirschSig1; norm_num
    sig2_bound := by unfold kirschSig2; norm_num
    sig3_comp := fun hpos => absurd hpos (lt_irrefl 0)
  }, ?_, ?_⟩
  · unfold kirschWeight
    nlinarith [hsq2_sq]
  · unfold kirschSig3; norm_num

/-- On the singular whisker branch `A₃ = 0`, EVERY feasible design satisfies `4 ≤ W(x, 0)`. -/
theorem kirsch_whisker_exact_optimum {x ux uy : ℝ} (h : KirschFeasible x 0 ux uy) :
    4 ≤ kirschWeight x 0 := by
  rcases kirsch_stiffness_solution h with ⟨_, _, hsig1, _⟩
  have hsq2_pos : 0 < Real.sqrt 2 := Real.sqrt_pos.mpr (by norm_num)
  have hsq2_sq : Real.sqrt 2 * Real.sqrt 2 = 2 := Real.mul_self_sqrt (by norm_num)
  have hsig1_le : kirschSig1 ux uy ≤ 1 := (abs_le.mp h.sig1_bound).2
  rw [hsig1, add_zero] at hsig1_le
  have hsimpl : 1 / (Real.sqrt 2 * x) + 1 / (2 * (x / Real.sqrt 2)) = Real.sqrt 2 / x := by
    have h2 : Real.sqrt 2 ^ 2 = 2 := Real.sq_sqrt (by norm_num)
    have hsq2_ne : Real.sqrt 2 ≠ 0 := ne_of_gt hsq2_pos
    have hx_ne : x ≠ 0 := ne_of_gt h.x_pos
    field_simp
    rw [h2]
    ring
  rw [hsimpl] at hsig1_le
  have hx_ge : Real.sqrt 2 ≤ x := by
    have := (div_le_iff₀ h.x_pos).mp hsig1_le
    linarith
  unfold kirschWeight
  nlinarith [hsq2_sq, hsq2_pos]

/-- **Strict Interior Lower Bound:** On the non-degenerate branch `A₃ > 0`, EVERY feasible design
satisfies `40 / 7 ≤ W(x, A₃)` (proved via the exact rational identity
`3 Z / (2 Z - 1) + Z - 40 / 7 = 2 (Z - 4) (7 Z - 5) / (7 (2 Z - 1)) ≥ 0` for `Z ≥ 4`). -/
theorem kirsch_interior_strict_lower_bound {x A3 ux uy : ℝ}
    (h : KirschFeasible x A3 ux uy) (hA3_pos : 0 < A3) :
    (40 : ℝ) / 7 ≤ kirschWeight x A3 := by
  rcases kirsch_stiffness_solution h with ⟨_, _, hsig1, hsig3⟩
  have hsq2_pos : 0 < Real.sqrt 2 := Real.sqrt_pos.mpr (by norm_num)
  have hsq2_sq : Real.sqrt 2 * Real.sqrt 2 = 2 := Real.mul_self_sqrt (by norm_num)
  set Z := x / Real.sqrt 2 + A3 with hZ_def
  have hZ_pos : 0 < Z := by
    have : 0 < x / Real.sqrt 2 := div_pos h.x_pos hsq2_pos
    linarith
  -- Step 1: |σ₃| ≤ 1/4 gives Z ≥ 4.
  have hsig3_le : kirschSig3 uy ≤ 1 / 4 := (abs_le.mp (h.sig3_comp hA3_pos)).2
  rw [hsig3] at hsig3_le
  have hZ_ge4 : 4 ≤ Z := by
    have h1 := (div_le_iff₀ hZ_pos).mp hsig3_le
    linarith
  -- Step 2: σ₁ ≤ 1 gives √2 * x ≥ 2 Z / (2 Z - 1).
  have hsig1_le : kirschSig1 ux uy ≤ 1 := (abs_le.mp h.sig1_bound).2
  rw [hsig1] at hsig1_le
  have h2Z1_pos : 0 < 2 * Z - 1 := by linarith
  have hsq2x_pos : 0 < Real.sqrt 2 * x := mul_pos hsq2_pos h.x_pos
  have hsq2x_ge : 2 * Z / (2 * Z - 1) ≤ Real.sqrt 2 * x := by
    have h1 : 1 / (Real.sqrt 2 * x) ≤ (2 * Z - 1) / (2 * Z) := by
      have hsub : 1 - 1 / (2 * Z) = (2 * Z - 1) / (2 * Z) := by
        have hZne : Z ≠ 0 := ne_of_gt hZ_pos
        field_simp
      linarith
    have h2 : 1 * (2 * Z) ≤ (2 * Z - 1) * (Real.sqrt 2 * x) :=
      (div_le_div_iff₀ hsq2x_pos (by linarith : 0 < 2 * Z)).mp h1
    exact (div_le_iff₀ h2Z1_pos).mpr (by linarith)
  -- Step 3: Rewrite W(x, A₃) = (3/2)(√2 x) + Z and factor W - 40/7 ≥ 2(Z-4)(7Z-5)/(7(2Z-1)) ≥ 0.
  have hW_eq : kirschWeight x A3 = (3 / 2) * (Real.sqrt 2 * x) + Z := by
    unfold kirschWeight
    rw [hZ_def]
    have hx_div : x / Real.sqrt 2 = (1 / 2) * (Real.sqrt 2 * x) := by
      field_simp; nlinarith [hsq2_sq]
    rw [hx_div]
    ring
  have hW_lb : 3 * Z / (2 * Z - 1) + Z ≤ kirschWeight x A3 := by
    rw [hW_eq]
    have hmul : (3 / 2) * (2 * Z / (2 * Z - 1)) ≤ (3 / 2) * (Real.sqrt 2 * x) :=
      mul_le_mul_of_nonneg_left hsq2x_ge (by norm_num)
    have hsimp : (3 / 2) * (2 * Z / (2 * Z - 1)) = 3 * Z / (2 * Z - 1) := by ring
    linarith
  have hfactor : 3 * Z / (2 * Z - 1) + Z - 40 / 7 =
      2 * (Z - 4) * (7 * Z - 5) / (7 * (2 * Z - 1)) := by
    have hne : 2 * Z - 1 ≠ 0 := ne_of_gt h2Z1_pos
    have h7ne : 7 * (2 * Z - 1) ≠ 0 := by positivity
    rw [eq_div_iff h7ne]
    have h1 : 3 * Z / (2 * Z - 1) * (7 * (2 * Z - 1)) = 21 * Z := by
      have : 3 * Z / (2 * Z - 1) * (2 * Z - 1) = 3 * Z := div_mul_cancel₀ _ hne
      linarith
    calc (3 * Z / (2 * Z - 1) + Z - 40 / 7) * (7 * (2 * Z - 1))
        = 3 * Z / (2 * Z - 1) * (7 * (2 * Z - 1)) + (Z - 40 / 7) * (7 * (2 * Z - 1)) := by ring
      _ = 21 * Z + (Z - 40 / 7) * (7 * (2 * Z - 1)) := by rw [h1]
      _ = 2 * (Z - 4) * (7 * Z - 5) := by ring
  have hnn : 0 ≤ 2 * (Z - 4) * (7 * Z - 5) / (7 * (2 * Z - 1)) :=
    div_nonneg (mul_nonneg (mul_nonneg (by norm_num) (by linarith)) (by linarith)) (by linarith)
  linarith

/-- The interior lower bound `W = 40 / 7` is strictly attained at `(x, A₃) = (4√2 / 7, 24 / 7)`. -/
theorem kirsch_interior_optimum_attained :
    KirschFeasible (4 * Real.sqrt 2 / 7) (24 / 7) (7 / 4) (-1 / 4) ∧
    0 < (24 : ℝ) / 7 ∧
    kirschWeight (4 * Real.sqrt 2 / 7) (24 / 7) = 40 / 7 := by
  have hsq2_pos : 0 < Real.sqrt 2 := Real.sqrt_pos.mpr (by norm_num)
  have hsq2_ne : Real.sqrt 2 ≠ 0 := ne_of_gt hsq2_pos
  have hsq2_sq : Real.sqrt 2 * Real.sqrt 2 = 2 := Real.mul_self_sqrt (by norm_num)
  refine ⟨{
    x_pos := by positivity
    A3_nonneg := by norm_num
    eqX := by
      unfold kirschSig1 kirschSig2
      field_simp
      ring
    eqY := by
      unfold kirschSig1 kirschSig2 kirschSig3
      field_simp
      ring
    sig1_bound := by unfold kirschSig1; norm_num
    sig2_bound := by unfold kirschSig2; norm_num
    sig3_comp := fun _ => by unfold kirschSig3; norm_num
  }, by norm_num, ?_⟩
  unfold kirschWeight
  nlinarith [hsq2_sq]

/-- **Topological Disconnection of the Singular Optimum:**
Every feasible interior point `(x, A₃)` with `A₃ > 0` lies at squared Euclidean distance `≥ 6`
(i.e. Euclidean distance `≥ √6 ≈ 2.4495`) from the global optimum `(√2, 0)`, proving rigorously
why continuous interior-point / SQP optimizers starting in `{A₃ > 0}` are walled off from `(√2, 0)`. -/
theorem kirsch_topological_disconnection {x A3 ux uy : ℝ}
    (h : KirschFeasible x A3 ux uy) (hA3_pos : 0 < A3) :
    6 ≤ (x - Real.sqrt 2) ^ 2 + A3 ^ 2 := by
  rcases kirsch_stiffness_solution h with ⟨_, _, _, hsig3⟩
  have hsq2_pos : 0 < Real.sqrt 2 := Real.sqrt_pos.mpr (by norm_num)
  have hsq2_sq : Real.sqrt 2 * Real.sqrt 2 = 2 := Real.mul_self_sqrt (by norm_num)
  have hZ_pos : 0 < x / Real.sqrt 2 + A3 := by
    have : 0 < x / Real.sqrt 2 := div_pos h.x_pos hsq2_pos
    linarith
  have hsig3_le : kirschSig3 uy ≤ 1 / 4 := (abs_le.mp (h.sig3_comp hA3_pos)).2
  rw [hsig3] at hsig3_le
  have hZ_ge4 : 4 ≤ x / Real.sqrt 2 + A3 := by
    have := (div_le_iff₀ hZ_pos).mp hsig3_le
    linarith
  -- Cauchy-Schwarz in 2D: ((x - √2)/√2 + A3)² ≤ (1/2 + 1) * ((x - √2)² + A3²).
  have hdiff_ge3 : 3 ≤ (x - Real.sqrt 2) / Real.sqrt 2 + A3 := by
    have : (x - Real.sqrt 2) / Real.sqrt 2 = x / Real.sqrt 2 - 1 := by
      field_simp
    linarith
  have hcs : ((x - Real.sqrt 2) / Real.sqrt 2 + A3) ^ 2 ≤
      (3 / 2) * ((x - Real.sqrt 2) ^ 2 + A3 ^ 2) := by
    have hrem : (3 / 2) * ((x - Real.sqrt 2) ^ 2 + A3 ^ 2) -
        ((x - Real.sqrt 2) / Real.sqrt 2 + A3) ^ 2 =
        (x - Real.sqrt 2 - A3 / Real.sqrt 2) ^ 2 := by
      field_simp
      nlinarith [hsq2_sq]
    nlinarith [sq_nonneg (x - Real.sqrt 2 - A3 / Real.sqrt 2)]
  nlinarith

/-- **Master Theorem (Kirsch 1990 Singular Optimum & Single-Split Topology Elimination):**
1. The global optimum lies strictly on the degenerate 1D whisker `A₃ = 0` at `W_glob = 4`,
   strictly lighter than the best interior optimum `W_int = 40 / 7` by exact gap `ΔW = 12 / 7 > 0`.
2. A single binary topology disjunction (`A₃ = 0 ∨ A₃ > 0`) eliminates the singularity and certifies
   `4 ≤ kirschWeight x A3` globally across ALL `KirschFeasible` designs! -/
theorem kirsch_singular_optimum_exact_proof :
    (KirschFeasible (Real.sqrt 2) 0 1 (-1) ∧ kirschWeight (Real.sqrt 2) 0 = 4) ∧
    (KirschFeasible (4 * Real.sqrt 2 / 7) (24 / 7) (7 / 4) (-1 / 4) ∧
      kirschWeight (4 * Real.sqrt 2 / 7) (24 / 7) = 40 / 7) ∧
    ((40 : ℝ) / 7 - 4 = 12 / 7 ∧ (0 : ℝ) < 12 / 7) ∧
    (∀ x A3 ux uy, KirschFeasible x A3 ux uy →
      4 ≤ kirschWeight x A3 ∧ (0 < A3 → (40 : ℝ) / 7 ≤ kirschWeight x A3)) := by
  refine ⟨⟨kirsch_singular_whisker_feasible.1, kirsch_singular_whisker_feasible.2.1⟩,
          ⟨kirsch_interior_optimum_attained.1, kirsch_interior_optimum_attained.2.2⟩,
          ⟨by norm_num, by norm_num⟩, ?_⟩
  intro x A3 ux uy h
  refine ⟨?_, fun hpos => kirsch_interior_strict_lower_bound h hpos⟩
  -- Single binary topology disjunction: A₃ = 0 ∨ A₃ > 0
  rcases eq_or_lt_of_le h.A3_nonneg with h0 | hpos
  · rw [← h0] at h ⊢
    exact kirsch_whisker_exact_optimum h
  · have hint := kirsch_interior_strict_lower_bound h hpos
    linarith

end CertifiedTrussOpt
