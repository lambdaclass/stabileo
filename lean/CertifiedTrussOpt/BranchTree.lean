import CertifiedTrussOpt.TrussModel
import Mathlib.Tactic.FinCases

/-!
# Big-M-Free Spatial-and-Topology Branching Positivstellensatz Trees over `ℝ`

Unifies spatial buckling disjunctions (`A_e ≤ θ ∨ θ ≤ A_e`) and topology singularity disjunctions
(`A_e = 0 ∨ 0 < A_e`) into a single sound certificate tree `TrussBranchTree P` over `ℝ`.

Core theorems proved here (zero `sorry`):
1. `truss_branch_tree_sound`: any valid mixed spatial-and-topology certificate tree certifies
   `tree.bound ≤ totalWeight P A` over ALL `BucklingFeasible P A N` designs.
2. `single_split_exact_for_buckling_strut`: a 1-split (2-leaf) spatial tree at `θ = √(P/c)`
   certifies the exact single-strut Euler-buckling optimum `W* = ρ L √(P/c)` with ZERO gap and
   ZERO artificial upper bound `A_max`.
3. `weight_cut_tree_sound`: combines `TrussBranchTree` with the Self-Consistent Weight-Cut Rule
   so every leaf automatically inherits the valid upper bound `A_e ≤ W_tree / (ρ_e L_e)`.
-/

namespace CertifiedTrussOpt

open scoped BigOperators

/-- Box-secant dual certificate at a leaf of a `TrussBranchTree`. -/
structure BoxDualCert {ndof m : Nat} (P : TrussProblem ndof m) where
  bound : ℝ
  lo : Fin m → ℝ
  hi : Fin m → Option ℝ
  forcedZero : Fin m → Bool
  u : Fin ndof → ℝ
  tau : Fin m → ℝ
  gamma : Fin m → ℝ
  beta : Fin m → ℝ
  alphaLo : Fin m → ℝ
  alphaHi : Fin m → ℝ
  tau_nonneg : ∀ e, 0 ≤ tau e
  gamma_nonneg : ∀ e, 0 ≤ gamma e
  beta_nonneg : ∀ e, 0 ≤ beta e
  alphaLo_nonneg : ∀ e, 0 ≤ alphaLo e
  alphaHi_nonneg : ∀ e, 0 ≤ alphaHi e
  beta_zero_if_unbounded : ∀ e, hi e = none → beta e = 0
  alphaHi_zero_if_unbounded : ∀ e, hi e = none → alphaHi e = 0
  dual_eq : ∀ e, forcedZero e = false → virtualElong P u e = tau e - gamma e - beta e
  dual_cost : ∀ e, forcedZero e = false →
    tau e * P.sigT e + gamma e * P.sigC e +
    beta e * P.cBuck e * (lo e + (hi e).getD 0) +
    alphaLo e - alphaHi e ≤ barWeight P e
  bound_le :
    bound ≤ extWork P u +
      ∑ e : Fin m,
        if forcedZero e then 0
        else beta e * P.cBuck e * lo e * (hi e).getD 0 +
             alphaLo e * lo e - alphaHi e * (hi e).getD 0

/-- Big-M-free spatial-and-topology branching certificate tree:
- `leaf`: certifies a lower bound via `BoxDualCert`.
- `splitArea e theta l r`: branches on `A e ≤ theta ∨ theta ≤ A e`.
- `splitTopology e z p`: branches on `A e = 0 ∨ 0 < A e`. -/
inductive TrussBranchTree {ndof m : Nat} (P : TrussProblem ndof m) where
  | leaf (cert : BoxDualCert P)
  | splitArea (e : Fin m) (theta : ℝ) (left right : TrussBranchTree P)
  | splitTopology (e : Fin m) (zeroBranch posBranch : TrussBranchTree P)

/-- Certified global lower bound of a `TrussBranchTree` (minimum over all leaves). -/
def TrussBranchTree.bound {ndof m : Nat} {P : TrussProblem ndof m} : TrussBranchTree P → ℝ
  | .leaf cert => cert.bound
  | .splitArea _ _ l r => min l.bound r.bound
  | .splitTopology _ z p => min z.bound p.bound

/-- Option upper-bound tightening: intersect current `hi` with `≤ theta`. -/
def tightenHi (cur : Option ℝ) (theta : ℝ) : Option ℝ :=
  match cur with
  | none => some theta
  | some b => some (min b theta)

/-- Validity of leaf box/zero assumptions relative to path constraints accumulated from the root. -/
def TrussBranchTree.validPath {ndof m : Nat} {P : TrussProblem ndof m}
    (lo : Fin m → ℝ) (hi : Fin m → Option ℝ) (fz : Fin m → Bool) : TrussBranchTree P → Prop
  | .leaf cert =>
      (∀ e, cert.lo e ≤ lo e) ∧
      (∀ e b, cert.hi e = some b → ∃ b0, hi e = some b0 ∧ b0 ≤ b) ∧
      (∀ e, cert.forcedZero e = true → fz e = true)
  | .splitArea e theta l r =>
      l.validPath lo (fun i => if i = e then tightenHi (hi i) theta else hi i) fz ∧
      r.validPath (fun i => if i = e then max (lo i) theta else lo i) hi fz
  | .splitTopology e z p =>
      z.validPath lo (fun i => if i = e then some 0 else hi i) (fun i => fz i || decide (i = e)) ∧
      p.validPath lo hi fz

private lemma tree_sound_aux {ndof m : Nat} {P : TrussProblem ndof m}
    (t : TrussBranchTree P)
    (lo : Fin m → ℝ) (hi : Fin m → Option ℝ) (fz : Fin m → Bool)
    (hvalid : t.validPath lo hi fz)
    {A N : Fin m → ℝ} (hfeas : BucklingFeasible P A N)
    (hlo : ∀ e, lo e ≤ A e)
    (hhi : ∀ e b, hi e = some b → A e ≤ b)
    (hfz : ∀ e, fz e = true → A e = 0) :
    t.bound ≤ totalWeight P A := by
  induction t generalizing lo hi fz with
  | leaf cert =>
    rcases hvalid with ⟨hvlo, hvhi, hvfz⟩
    have hcert_lo : ∀ e, cert.lo e ≤ A e := fun e => le_trans (hvlo e) (hlo e)
    have hcert_hi : ∀ e b, cert.hi e = some b → A e ≤ b := by
      intro e b hb
      rcases hvhi e b hb with ⟨b0, hb0, hle⟩
      exact le_trans (hhi e b0 hb0) hle
    have hcert_fz : ∀ e, cert.forcedZero e = true → A e = 0 :=
      fun e he => hfz e (hvfz e he)
    exact le_trans cert.bound_le
      (buckling_secant_dual_lower_bound P cert.lo cert.hi cert.forcedZero
        cert.u cert.tau cert.gamma cert.beta cert.alphaLo cert.alphaHi
        cert.tau_nonneg cert.gamma_nonneg cert.beta_nonneg
        cert.alphaLo_nonneg cert.alphaHi_nonneg
        cert.beta_zero_if_unbounded cert.alphaHi_zero_if_unbounded
        cert.dual_eq cert.dual_cost hfeas hcert_lo hcert_hi hcert_fz)
  | splitArea e theta l r ihl ihr =>
    rcases hvalid with ⟨hl, hr⟩
    rcases le_total (A e) theta with hle | hge
    · refine le_trans (min_le_left _ _) ?_
      apply ihl _ _ _ hl hlo _ hfz
      intro i b hb
      by_cases hie : i = e
      · subst hie
        simp only [↓reduceIte, tightenHi] at hb
        cases hcur : hi i with
        | none =>
          rw [hcur] at hb; simp at hb; linarith
        | some b0 =>
          rw [hcur] at hb; simp at hb
          rw [← hb]
          exact le_min (hhi i b0 hcur) hle
      · simp only [hie, ↓reduceIte] at hb
        exact hhi i b hb
    · refine le_trans (min_le_right _ _) ?_
      apply ihr _ _ _ hr _ hhi hfz
      intro i
      by_cases hie : i = e
      · subst hie; simp only [↓reduceIte]; exact max_le (hlo i) hge
      · simp only [hie, ↓reduceIte]; exact hlo i
  | splitTopology e z p ihz ihp =>
    rcases hvalid with ⟨hz, hp⟩
    rcases eq_or_lt_of_le (hfeas.area_nonneg e) with h0 | _hpos
    · refine le_trans (min_le_left _ _) ?_
      apply ihz _ _ _ hz hlo _ _
      · intro i b hb
        by_cases hie : i = e
        · subst hie; simp only [↓reduceIte, Option.some.injEq] at hb; linarith
        · simp only [hie, ↓reduceIte] at hb; exact hhi i b hb
      · intro i hi_t
        simp only [Bool.or_eq_true, decide_eq_true_eq] at hi_t
        rcases hi_t with hold | rfl
        · exact hfz i hold
        · exact h0.symm
    · refine le_trans (min_le_right _ _) ?_
      exact ihp _ _ _ hp hlo hhi hfz

/-- **Theorem (Soundness of Big-M-Free Spatial-and-Topology Branching Trees):**
Every valid `TrussBranchTree P` certifies `t.bound ≤ totalWeight P A` globally across ALL
`BucklingFeasible P A N` designs with zero big-M constants! -/
theorem truss_branch_tree_sound {ndof m : Nat} {P : TrussProblem ndof m}
    (t : TrussBranchTree P)
    (hvalid : t.validPath (fun _ => 0) (fun _ => none) (fun _ => false))
    {A N : Fin m → ℝ} (hfeas : BucklingFeasible P A N) :
    t.bound ≤ totalWeight P A :=
  tree_sound_aux t (fun _ => 0) (fun _ => none) (fun _ => false) hvalid hfeas
    hfeas.area_nonneg (fun _ _ h => by cases h) (fun _ h => by cases h)

/-- **Self-Consistent Weight-Cut Tree Soundness:**
A `TrussBranchTree` whose root automatically assumes the self-consistent upper bound
`A_e ≤ t.bound / (ρ_e L_e)` (zero artificial `A_max`!) is globally sound over ALL
`BucklingFeasible` trusses! -/
theorem weight_cut_tree_sound {ndof m : Nat} {P : TrussProblem ndof m}
    (t : TrussBranchTree P)
    (hvalid : t.validPath (fun _ => 0) (fun e => some (t.bound / barWeight P e)) (fun _ => false))
    {A N : Fin m → ℝ} (hfeas : BucklingFeasible P A N) :
    t.bound ≤ totalWeight P A := by
  apply weight_cut_self_consistent_bound P t.bound
  intro A' N' hfeas' hcap
  exact tree_sound_aux t (fun _ => 0) (fun e => some (t.bound / barWeight P e)) (fun _ => false)
    hvalid hfeas' hfeas'.area_nonneg (fun e b hb => by simp at hb; rw [← hb]; exact hcap e)
    (fun _ h => by cases h)
  exact hfeas

/-- **Theorem (Exact 1-Split Certification of a Compressed Buckling Strut):**
For a single compressed strut (`ndof = 1, m = 1`, `B 0 0 = 1`, load `f 0 = -P < 0`), a single
spatial disjunction `A₀ ≤ θ ∨ θ ≤ A₀` at `θ = √(P / c₀)` yields a 2-leaf `TrussBranchTree`
certifying the exact global optimum `W* = ρ₀ L₀ √(P / c₀)` with ZERO gap and ZERO artificial
area upper bound! -/
theorem single_split_exact_for_buckling_strut
    (P : TrussProblem 1 1) (Pload : ℝ) (hPload : 0 < Pload)
    (hB : P.B 0 0 = 1) (hf : P.f 0 = -Pload) :
    ∃ t : TrussBranchTree P,
      t.validPath (fun _ => 0) (fun _ => none) (fun _ => false) ∧
      t.bound = barWeight P 0 * Real.sqrt (Pload / P.cBuck 0) ∧
      ∀ A N, BucklingFeasible P A N → barWeight P 0 * Real.sqrt (Pload / P.cBuck 0) ≤ totalWeight P A := by
  set c0 := P.cBuck 0
  have hc0 : 0 < c0 := P.cBuck_pos 0
  set theta := Real.sqrt (Pload / c0)
  have htheta_pos : 0 < theta := Real.sqrt_pos.mpr (div_pos hPload hc0)
  have htheta_sq : theta ^ 2 = Pload / c0 := Real.sq_sqrt (le_of_lt (div_pos hPload hc0))
  set Wstar := barWeight P 0 * theta
  have hw0 : 0 < barWeight P 0 := barWeight_pos P 0
  let leafL : BoxDualCert P := {
    bound := Wstar
    lo := fun _ => 0
    hi := fun _ => some theta
    forcedZero := fun _ => false
    u := fun _ => -(barWeight P 0 / (c0 * theta))
    tau := fun _ => 0
    gamma := fun _ => 0
    beta := fun _ => barWeight P 0 / (c0 * theta)
    alphaLo := fun _ => 0
    alphaHi := fun _ => 0
    tau_nonneg := fun _ => le_refl 0
    gamma_nonneg := fun _ => le_refl 0
    beta_nonneg := fun _ => div_nonneg (le_of_lt hw0) (le_of_lt (mul_pos hc0 htheta_pos))
    alphaLo_nonneg := fun _ => le_refl 0
    alphaHi_nonneg := fun _ => le_refl 0
    beta_zero_if_unbounded := fun _ h => by cases h
    alphaHi_zero_if_unbounded := fun _ h => by cases h
    dual_eq := fun e _ => by
      fin_cases e
      unfold virtualElong
      simp [hB]
    dual_cost := fun e _ => by
      fin_cases e
      change 0 * P.sigT 0 + 0 * P.sigC 0 +
        barWeight P 0 / (c0 * theta) * c0 * (0 + (some theta).getD 0) + 0 - 0 ≤ barWeight P 0
      simp only [Option.getD_some, zero_mul, add_zero, zero_add, sub_zero]
      have hne : c0 * theta ≠ 0 := ne_of_gt (mul_pos hc0 htheta_pos)
      have hsimp : barWeight P 0 / (c0 * theta) * c0 * theta = barWeight P 0 := by
        field_simp
      linarith
    bound_le := by
      unfold extWork
      simp only [Fin.sum_univ_one, hf, Bool.false_eq_true, ↓reduceIte, Option.getD_some,
        mul_zero, zero_mul, add_zero, sub_zero]
      have hc0_ne : c0 ≠ 0 := ne_of_gt hc0
      have hth_ne : theta ≠ 0 := ne_of_gt htheta_pos
      have hc0_th2 : c0 * theta ^ 2 = Pload := by
        rw [htheta_sq]; exact mul_div_cancel₀ Pload hc0_ne
      have hcalc : -Pload * -(barWeight P 0 / (c0 * theta)) = barWeight P 0 * theta := by
        field_simp
        nlinarith [hc0_th2]
      linarith
  }
  let leafR : BoxDualCert P := {
    bound := Wstar
    lo := fun _ => theta
    hi := fun _ => none
    forcedZero := fun _ => false
    u := fun _ => 0
    tau := fun _ => 0
    gamma := fun _ => 0
    beta := fun _ => 0
    alphaLo := fun _ => barWeight P 0
    alphaHi := fun _ => 0
    tau_nonneg := fun _ => le_refl 0
    gamma_nonneg := fun _ => le_refl 0
    beta_nonneg := fun _ => le_refl 0
    alphaLo_nonneg := fun _ => le_of_lt hw0
    alphaHi_nonneg := fun _ => le_refl 0
    beta_zero_if_unbounded := fun _ _ => rfl
    alphaHi_zero_if_unbounded := fun _ _ => rfl
    dual_eq := fun e _ => by fin_cases e; unfold virtualElong; simp
    dual_cost := fun e _ => by fin_cases e; simp
    bound_le := by
      unfold extWork
      simp [Wstar]
  }
  let t : TrussBranchTree P := .splitArea 0 theta (.leaf leafL) (.leaf leafR)
  have hvalid : t.validPath (fun _ => 0) (fun _ => none) (fun _ => false) := by
    refine ⟨?_, ?_⟩
    · refine ⟨fun e => by fin_cases e; exact le_refl 0,
              fun e b hb => by
                fin_cases e; simp [leafL] at hb
                exact ⟨theta, by simp [tightenHi], by linarith⟩,
              fun e h => by simp [leafL] at h⟩
    · refine ⟨fun e => by fin_cases e; simp [leafR],
              fun e b hb => by simp [leafR] at hb,
              fun e h => by simp [leafR] at h⟩
  have hbound : t.bound = Wstar := by simp [t, TrussBranchTree.bound, leafL, leafR]
  refine ⟨t, hvalid, hbound, fun A N hfeas => ?_⟩
  rw [← hbound]
  exact truss_branch_tree_sound t hvalid hfeas

end CertifiedTrussOpt
