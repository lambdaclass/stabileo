import Mathlib.Basic.Real.Basic
import Mathlib.Data.Fin.Basic
import Mathlib.Algebra.Order.BigOperators.Group.Finset
import Mathlib.Tactic.Linarith

/-!
# Shared Degree-2 Bilinear Tensor-Lifted Positivstellensatz & Big-M-Free Sign-Disjunction Core

This module factors the common mathematical proof engine shared by:
- `FrictionalDuality/Relaxation.lean` (Paper 10: dry frictional masonry limit analysis), and
- `GeomechanicsLimit/CohesiveContact.lean` (Paper 11: cohesive-frictional dilatant geomechanics).

Any non-associative contact limit-analysis problem with `nj` contact joints exposing `4 * nj + 1`
nonnegative static generators `S_p ≥ 0`, `4 * nj + 1` nonnegative kinematic generators `K_q ≥ 0`,
diagonal complementarity `S_i * K_i = 0` (`i < 4 * nj`), and unconditional one-sided slip
reduction `K_{4j} = 0 ∨ K_{4j+1} = 0` instantiates `BilinearRLTSystem nj`, immediately inheriting:
1. `bilinear_rlt_cert_sound`: global lower-bound soundness of any degree-2 Positivstellensatz
   certificate `BilinearRLTCert sys`, and
2. `bilinear_sign_split_tree_sound`: global lower-bound soundness of any big-M-free exact
   sign-disjunction tree `BilinearSignSplitTree sys`.
-/

namespace FrictionalDuality

open scoped BigOperators

/-- Abstract non-associative contact system on `nj` joints with `4 * nj + 1` nonnegative static
and kinematic generators, diagonal complementarity on `i < 4 * nj`, and unconditional reduction
to one-sided slip (`K_{4j} = 0 ∨ K_{4j+1} = 0`). -/
structure BilinearRLTSystem (nj : Nat) where
  State : Type
  lam : State → ℝ
  staticGen : State → Fin (4 * nj + 1) → ℝ
  kinGen : State → Fin (4 * nj + 1) → ℝ
  staticGen_nonneg : ∀ (cs : State) (p : Fin (4 * nj + 1)), 0 ≤ staticGen cs p
  kinGen_nonneg : ∀ (cs : State) (q : Fin (4 * nj + 1)), 0 ≤ kinGen cs q
  diag_comp_zero : ∀ (cs : State) (i : Fin (4 * nj + 1)), i.val < 4 * nj →
    staticGen cs i * kinGen cs i = 0
  one_sided_slip : ∀ (cs : State), ∃ cs' : State,
    lam cs' = lam cs ∧
    ∀ j : Fin nj,
      kinGen cs' ⟨4 * j.val, by omega⟩ = 0 ∨
      kinGen cs' ⟨4 * j.val + 1, by omega⟩ = 0

/-- Generic degree-2 bilinear Positivstellensatz certificate certifying `bound ≤ sys.lam cs` on
all collapse states satisfying its leaf zero-slip constraints `zeroK`. -/
structure BilinearRLTCert {nj : Nat} (sys : BilinearRLTSystem nj) where
  bound : ℝ
  zeroK : Fin (4 * nj + 1) → Bool
  coeff : Fin (4 * nj + 1) → Fin (4 * nj + 1) → ℝ
  coeff_nonneg : ∀ p q, ¬ (p = q ∧ p.val < 4 * nj) → zeroK q = false → 0 ≤ coeff p q
  identity : ∀ (cs : sys.State),
    (∀ q, zeroK q = true → sys.kinGen cs q = 0) →
    sys.lam cs - bound = ∑ p : Fin (4 * nj + 1), ∑ q : Fin (4 * nj + 1),
      coeff p q * (sys.staticGen cs p * sys.kinGen cs q)

/-- **Shared Soundness of Degree-2 Bilinear Positivstellensatz Duality:**
any valid `BilinearRLTCert sys` proves `cert.bound ≤ sys.lam cs` across all collapse states `cs`
matching its `zeroK` leaf constraints. -/
theorem bilinear_rlt_cert_sound {nj : Nat} {sys : BilinearRLTSystem nj}
    (cert : BilinearRLTCert sys) (cs : sys.State)
    (hbranch : ∀ q, cert.zeroK q = true → sys.kinGen cs q = 0) :
    cert.bound ≤ sys.lam cs := by
  have hid := cert.identity cs hbranch
  have hnn : 0 ≤ ∑ p : Fin (4 * nj + 1), ∑ q : Fin (4 * nj + 1),
      cert.coeff p q * (sys.staticGen cs p * sys.kinGen cs q) := by
    apply Finset.sum_nonneg
    intro p _
    apply Finset.sum_nonneg
    intro q _
    by_cases hdiag : p = q ∧ p.val < 4 * nj
    · rcases hdiag with ⟨rfl, hp⟩
      rw [sys.diag_comp_zero cs p hp, mul_zero]
    · by_cases hz : cert.zeroK q = true
      · rw [hbranch q hz, mul_zero, mul_zero]
      · have hzf : cert.zeroK q = false := by
          cases hzq : cert.zeroK q <;> simp_all
        exact mul_nonneg (cert.coeff_nonneg p q hdiag hzf)
          (mul_nonneg (sys.staticGen_nonneg cs p) (sys.kinGen_nonneg cs q))
  linarith

/-- Generic big-M-free exact sign-disjunction tree branching on `K_{4j} = 0 ∨ K_{4j+1} = 0`. -/
inductive BilinearSignSplitTree {nj : Nat} (sys : BilinearRLTSystem nj) where
  | leaf (cert : BilinearRLTCert sys)
  | splitSlip (j : Fin nj) (left right : BilinearSignSplitTree sys)

/-- Certified lower bound of a generic sign-split tree (minimum over all leaves). -/
def BilinearSignSplitTree.bound {nj : Nat} {sys : BilinearRLTSystem nj} :
    BilinearSignSplitTree sys → ℝ
  | .leaf cert => cert.bound
  | .splitSlip _ l r => min l.bound r.bound

/-- Validity of leaf `zeroK` constraints along every root-to-leaf path. -/
def BilinearSignSplitTree.validPath {nj : Nat} {sys : BilinearRLTSystem nj}
    (activeZeros : Fin (4 * nj + 1) → Bool) : BilinearSignSplitTree sys → Prop
  | .leaf cert => ∀ q, cert.zeroK q = true → activeZeros q = true
  | .splitSlip j l r =>
      let idxPlus : Fin (4 * nj + 1) := ⟨4 * j.val, by omega⟩
      let idxMinus : Fin (4 * nj + 1) := ⟨4 * j.val + 1, by omega⟩
      l.validPath (fun q => activeZeros q || decide (q = idxPlus)) ∧
      r.validPath (fun q => activeZeros q || decide (q = idxMinus))

private lemma bilinear_tree_sound_aux {nj : Nat} {sys : BilinearRLTSystem nj}
    (t : BilinearSignSplitTree sys) (activeZeros : Fin (4 * nj + 1) → Bool)
    (hvalid : t.validPath activeZeros) (cs : sys.State)
    (honesided : ∀ j : Fin nj,
      sys.kinGen cs ⟨4 * j.val, by omega⟩ = 0 ∨
      sys.kinGen cs ⟨4 * j.val + 1, by omega⟩ = 0)
    (hact : ∀ q, activeZeros q = true → sys.kinGen cs q = 0) :
    t.bound ≤ sys.lam cs := by
  induction t generalizing activeZeros with
  | leaf cert =>
    exact bilinear_rlt_cert_sound cert cs (fun q hq => hact q (hvalid q hq))
  | splitSlip j l r ihl ihr =>
    rcases hvalid with ⟨hl, hr⟩
    rcases honesided j with hsp | hsm
    · refine le_trans (min_le_left _ _) ?_
      apply ihl _ hl
      intro q hq
      simp only [Bool.or_eq_true, decide_eq_true_eq] at hq
      rcases hq with hq | rfl
      · exact hact q hq
      · exact hsp
    · refine le_trans (min_le_right _ _) ?_
      apply ihr _ hr
      intro q hq
      simp only [Bool.or_eq_true, decide_eq_true_eq] at hq
      rcases hq with hq | rfl
      · exact hact q hq
      · exact hsm

/-- **Shared Soundness of Big-M-Free Sign-Disjunction Trees:**
every valid sign-split tree certifies `t.bound ≤ sys.lam cs` unconditionally across all
physical collapse states `cs : sys.State`. -/
theorem bilinear_sign_split_tree_sound {nj : Nat} {sys : BilinearRLTSystem nj}
    (t : BilinearSignSplitTree sys) (hvalid : t.validPath (fun _ => false)) (cs : sys.State) :
    t.bound ≤ sys.lam cs := by
  rcases sys.one_sided_slip cs with ⟨cs', hlam, hone⟩
  rw [← hlam]
  exact bilinear_tree_sound_aux t (fun _ => false) hvalid cs' hone (by intro _ h; cases h)

end FrictionalDuality
