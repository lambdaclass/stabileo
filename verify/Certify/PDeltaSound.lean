/-
Soundness of the executable P-Delta bundle checker (`Certify.PDeltaCheck`).

* `check_sound` — if `check b = true`, then for the exact P-Delta finite-element equations
  `F(x) = [(K + K_G(u)) u - f]_F` (`u = [x; ũ_R]`, `K_G(u) = Σ_e N_e(u) G_e`) denoted by
  the bundle `b`, there exists an exact equilibrium solution `uStar` with
  `F(uStar) = 0`, `‖uStar - ũ_F‖₂ ≤ b.radius`, and `uStar` is the unique equilibrium inside
  the certified uniqueness ball (globally when `β = 0`, or `‖u' - ũ_F‖₂ < r_u` when `β > 0`).
* `check_sound_stability` — when the optional stability certificate is present and
  `check b = true`, the exact second-order tangent stiffness `K + K_G(uStar)` at the true
  equilibrium `uStar` is strictly positive definite with coercivity margin `≥ st.margin > 0`.

The proof combines:
* `Certify.BundleSound` (`gershSums_val`, `resid_eq`) and `Certify.coercive_of_gram` for
  the interval Gram/Gershgorin coercivity certificates of `sym(J(ũ))` and `sym(A₀)`;
* `Certify.pdelta_coercive_jacobian_norm_bound` for `J⁻¹` invertibility and the Newton-step
  bound `‖J⁻¹ F(ũ)‖₂ ≤ η`;
* elementwise Cauchy-Schwarz for `‖q(x, y)‖₂ ≤ β ‖x‖₂ ‖y‖₂`;
* Mathlib's Banach fixed-point theorem (`ContractingWith.exists_fixedPoint'`) on the closed
  ball of radius `r` in `EuclideanSpace ℝ (Fin b.nFree)`;
* `Certify.pdelta_exact_solution_stability_margin` for `A₀ + dA ≻ 0`.
-/
import Mathlib.Topology.MetricSpace.Contracting
import Certify.BundleSound
import Certify.PDelta
import Certify.PDeltaCheck

open Matrix Finset

namespace Certify.PDelta

open Certify Certify.Bundle Certify.Interval
open Certify.Bundle.Dy (val val_add val_neg val_sub val_mul val_abs val_max)

/-! ### Dyadic interval exactness -/

lemma dyLt_iff (a b : Dy) : dyLt a b = true ↔ a.val < b.val := by
  rw [dyLt, Dy.pos_iff, val_sub, sub_pos]

lemma val_dsum (l : List Dy) : (dsum l).val = (l.map Dy.val).sum := Dy.val_foldr_add l

lemma cast_dsum_map {α : Type} (l : List α) (g : α → Dy) :
    (((dsum (l.map g)).val : ℚ) : ℝ) = (l.map fun a => (((g a).val : ℚ) : ℝ)).sum := by
  induction l with
  | nil => simp [dsum]
  | cons a l ih =>
    simp only [dsum, List.map_cons, List.foldr_cons, val_add, Rat.cast_add, List.sum_cons] at ih ⊢
    rw [ih]

lemma val_dyHalf (x : Dy) : (DyIv.dyHalf x).val = x.val / 2 := by
  simp only [DyIv.dyHalf, Dy.val, sub_eq_add_neg, zpow_add₀ (by norm_num : (2 : ℚ) ≠ 0)]
  norm_num
  ring

lemma val_mid (a : DyIv) : a.mid.val = (a.lo.val + a.hi.val) / 2 := by
  rw [DyIv.mid, val_dyHalf, val_add]

lemma val_rad (a : DyIv) : a.rad.val = (a.hi.val - a.lo.val) / 2 := by
  rw [DyIv.rad, val_dyHalf, val_sub]

/-- Real membership in a dyadic interval `[lo, hi]`. -/
def DyIv.mem (x : ℝ) (a : DyIv) : Prop := (a.lo.val : ℝ) ≤ x ∧ x ≤ (a.hi.val : ℝ)

lemma DyIv.mem_zero : DyIv.mem (0 : ℝ) 0 := by
  simp [DyIv.mem, (show (0 : DyIv) = ⟨0, 0⟩ from rfl)]

lemma DyIv.mem_point (x : Dy) : DyIv.mem (x.val : ℝ) (DyIv.point x) := by
  exact ⟨le_rfl, le_rfl⟩

lemma DyIv.mem_add {x y : ℝ} {a b : DyIv} (hx : DyIv.mem x a) (hy : DyIv.mem y b) :
    DyIv.mem (x + y) (DyIv.add a b) := by
  simp only [DyIv.mem, DyIv.add, val_add, Rat.cast_add]
  exact ⟨add_le_add hx.1 hy.1, add_le_add hx.2 hy.2⟩

lemma DyIv.mem_neg {x : ℝ} {a : DyIv} (hx : DyIv.mem x a) :
    DyIv.mem (-x) (DyIv.neg a) := by
  simp only [DyIv.mem, DyIv.neg, val_neg, Rat.cast_neg]
  exact ⟨neg_le_neg hx.2, neg_le_neg hx.1⟩

lemma DyIv.mem_sub {x y : ℝ} {a b : DyIv} (hx : DyIv.mem x a) (hy : DyIv.mem y b) :
    DyIv.mem (x - y) (DyIv.sub a b) := by
  rw [sub_eq_add_neg]
  exact DyIv.mem_add hx (DyIv.mem_neg hy)

lemma DyIv.mem_scale (c : Dy) {x : ℝ} {a : DyIv} (hx : DyIv.mem x a) :
    DyIv.mem ((c.val : ℝ) * x) (DyIv.scale c a) := by
  unfold DyIv.scale
  split_ifs with h
  · have hc : (0 : ℝ) ≤ c.val := by exact_mod_cast (Dy.nonneg_iff c).mp h
    simp only [DyIv.mem, val_mul, Rat.cast_mul]
    exact ⟨mul_le_mul_of_nonneg_left hx.1 hc, mul_le_mul_of_nonneg_left hx.2 hc⟩
  · have hc : (c.val : ℝ) ≤ 0 := by
      have : ¬ (0 : ℚ) ≤ c.val := mt (Dy.nonneg_iff c).mpr h
      exact_mod_cast le_of_not_ge this
    simp only [DyIv.mem, val_mul, Rat.cast_mul]
    exact ⟨mul_le_mul_of_nonpos_left hx.2 hc, mul_le_mul_of_nonpos_left hx.1 hc⟩

lemma DyIv.abs_sub_mid_le_rad {x : ℝ} {a : DyIv} (hx : DyIv.mem x a) :
    |x - (a.mid.val : ℝ)| ≤ (a.rad.val : ℝ) := by
  rw [val_mid, val_rad]
  push_cast
  rw [abs_le]
  constructor <;> linarith [hx.1, hx.2]

lemma DyIv.abs_le_mag {x : ℝ} {a : DyIv} (hx : DyIv.mem x a) :
    |x| ≤ (a.mag.val : ℝ) := by
  rw [DyIv.mag, val_max, val_abs, val_abs]
  push_cast
  rw [abs_le]
  have h1 : -(a.lo.val : ℝ) ≤ |(a.lo.val : ℝ)| := neg_le_abs _
  have h2 : (a.hi.val : ℝ) ≤ |(a.hi.val : ℝ)| := le_abs_self _
  constructor
  · linarith [hx.1, le_max_left |(a.lo.val : ℝ)| |(a.hi.val : ℝ)|]
  · linarith [hx.2, le_max_right |(a.lo.val : ℝ)| |(a.hi.val : ℝ)|]

lemma DyIv.rad_nonneg {a : DyIv} (h : a.lo.val ≤ a.hi.val) : (0 : ℚ) ≤ a.rad.val := by
  rw [val_rad]; linarith

/-! ### Exact P-Delta model denoted by `PDBundle` -/

/-- Full candidate displacement `ũ ∈ ℝ^{nTotal}`. -/
noncomputable def uFull (b : PDBundle) : Fin b.nTotal → ℝ :=
  fun i => ((b.u.getD i.val 0).val : ℝ)

/-- Free candidate displacement `ũ_F ∈ ℝ^{nFree}`. -/
noncomputable def uFree (b : PDBundle) : Fin b.nFree → ℝ :=
  fun i => ((b.u.getD i.val 0).val : ℝ)

/-- Free load vector `f_F ∈ ℝ^{nFree}`. -/
noncomputable def fVec (b : PDBundle) : Fin b.nFree → ℝ :=
  fun i => ((b.f.getD i.val 0).val : ℝ)

/-- Newton step vector `d ∈ ℝ^{nFree}` (untrusted witness). -/
noncomputable def dVec (b : PDBundle) : Fin b.nFree → ℝ :=
  fun i => ((b.d.getD i.val 0).val : ℝ)

/-- Lift a free-DOF vector `x` to full DOFs by keeping prescribed restrained values `ũ_R`. -/
noncomputable def liftVec (b : PDBundle) (x : Fin b.nFree → ℝ) : Fin b.nTotal → ℝ :=
  fun i => if h : i.val < b.nFree then x ⟨i.val, h⟩ else uFull b i

/-- Zero-extended free-DOF perturbation `[δ; 0] ∈ ℝ^{nTotal}`. -/
noncomputable def liftDelta (b : PDBundle) (δ : Fin b.nFree → ℝ) : Fin b.nTotal → ℝ :=
  fun i => if h : i.val < b.nFree then δ ⟨i.val, h⟩ else 0

lemma liftVec_uFree (b : PDBundle) : liftVec b (uFree b) = uFull b := by
  ext i
  unfold liftVec uFree uFull
  split_ifs <;> rfl

lemma liftVec_add (b : PDBundle) (δ : Fin b.nFree → ℝ) :
    liftVec b (uFree b + δ) = uFull b + liftDelta b δ := by
  ext i
  unfold liftVec liftDelta uFree uFull
  simp only [Pi.add_apply]
  split_ifs <;> ring

/-- Full symmetric stiffness matrix `K_full` denoted by `b.kEnt`. -/
noncomputable def kFullMat (b : PDBundle) : Matrix (Fin b.nTotal) (Fin b.nTotal) ℝ :=
  fun i j => (((b.kEnt.map (kTerm i.val j.val)).sum : ℚ) : ℝ)

/-- Free-free block of `K_full`. -/
noncomputable def kFreeMat (b : PDBundle) : Matrix (Fin b.nFree) (Fin b.nFree) ℝ :=
  fun i j => (((b.kEnt.map (kTerm i.val j.val)).sum : ℚ) : ℝ)

/-- Exact axial stiffness ratio `c_e = E A / L`. -/
noncomputable def termC (t : Term) : ℝ :=
  ((t.e.val : ℝ) * (t.a.val : ℝ)) / (t.l.val : ℝ)

/-- Exact elongation `t_eᵀ v` for a full vector `v`. -/
noncomputable def termElong (b : PDBundle) (t : Term) (v : Fin b.nTotal → ℝ) : ℝ :=
  (t.elongation.map fun p =>
    if h : p.1 < b.nTotal then (p.2.val : ℝ) * v ⟨p.1, h⟩ else 0).sum

/-- Free-DOF elongation `t_{e,F}ᵀ δ` for a free perturbation `δ`. -/
noncomputable def termElongFree (b : PDBundle) (t : Term) (δ : Fin b.nFree → ℝ) : ℝ :=
  (t.elongation.map fun p =>
    if h : p.1 < b.nFree then (p.2.val : ℝ) * δ ⟨p.1, h⟩ else 0).sum

lemma termElong_add_liftDelta (b : PDBundle) (hfn : b.nFree ≤ b.nTotal)
    (t : Term) (v : Fin b.nTotal → ℝ) (δ : Fin b.nFree → ℝ) :
    termElong b t (v + liftDelta b δ) = termElong b t v + termElongFree b t δ := by
  unfold termElong termElongFree
  induction t.elongation with
  | nil => simp
  | cons p ps ih =>
    simp only [List.map_cons, List.sum_cons] at ih ⊢
    rw [ih]
    have hpt :
        (if h : p.1 < b.nTotal then (p.2.val : ℝ) * (v + liftDelta b δ) ⟨p.1, h⟩ else 0) =
        (if h : p.1 < b.nTotal then (p.2.val : ℝ) * v ⟨p.1, h⟩ else 0) +
        (if h : p.1 < b.nFree then (p.2.val : ℝ) * δ ⟨p.1, h⟩ else 0) := by
      by_cases hf : p.1 < b.nFree
      · have ht : p.1 < b.nTotal := lt_of_lt_of_le hf hfn
        simp only [hf, ht, dite_true, Pi.add_apply, liftDelta]
        ring
      · by_cases ht : p.1 < b.nTotal
        · simp only [hf, ht, dite_true, dite_false, Pi.add_apply, liftDelta]; ring
        · simp only [hf, ht, dite_false]; ring
    linarith

/-- Exact axial force `N_e(v) = E A (t_eᵀ v / L - α ΔT)`. -/
noncomputable def termN (b : PDBundle) (t : Term) (v : Fin b.nTotal → ℝ) : ℝ :=
  ((t.e.val : ℝ) * (t.a.val : ℝ)) * (termElong b t v / (t.l.val : ℝ) - (t.alpha.val : ℝ) * (t.dt.val : ℝ))

lemma termN_add_liftDelta (b : PDBundle) (hfn : b.nFree ≤ b.nTotal)
    (t : Term) (v : Fin b.nTotal → ℝ) (δ : Fin b.nFree → ℝ) :
    termN b t (v + liftDelta b δ) = termN b t v + termC t * termElongFree b t δ := by
  unfold termN termC
  rw [termElong_add_liftDelta b hfn t v δ]
  ring

/-- Element geometric stiffness matrix `G_e` embedded in `nTotal × nTotal`. -/
noncomputable def termGMat (b : PDBundle) (t : Term) : Matrix (Fin b.nTotal) (Fin b.nTotal) ℝ :=
  fun i j =>
    ((List.range t.dofs.size).map fun r =>
      if t.dofs.getD r 0 = i.val then
        ((List.range t.dofs.size).map fun s =>
          if t.dofs.getD s 0 = j.val then ((t.g.getD (r * t.dofs.size + s) 0).val : ℝ) else 0).sum
      else 0).sum

/-- Element free-free geometric stiffness matrix `G_{e,FF}`. -/
noncomputable def termGFF (b : PDBundle) (t : Term) : Matrix (Fin b.nFree) (Fin b.nFree) ℝ :=
  fun i j =>
    ((List.range t.dofs.size).map fun r =>
      if t.dofs.getD r 0 = i.val then
        ((List.range t.dofs.size).map fun s =>
          if t.dofs.getD s 0 = j.val then ((t.g.getD (r * t.dofs.size + s) 0).val : ℝ) else 0).sum
      else 0).sum

/-- Rank-1 Jacobian term `c_e (G_e ũ)_F t_{e,F}ᵀ`. -/
noncomputable def termRank1 (b : PDBundle) (t : Term) : Matrix (Fin b.nFree) (Fin b.nFree) ℝ :=
  fun i j =>
    termC t *
      ((List.range t.dofs.size).map fun r =>
        if t.dofs.getD r 0 = i.val then
          ((List.range t.dofs.size).map fun s =>
            if h : t.dofs.getD s 0 < b.nTotal then
              ((t.g.getD (r * t.dofs.size + s) 0).val : ℝ) * uFull b ⟨t.dofs.getD s 0, h⟩
            else 0).sum
        else 0).sum *
      ((t.elongation.map fun p => if p.1 = j.val then (p.2.val : ℝ) else 0).sum)

/-- Exact nonlinear P-Delta free-DOF residual `F(x) = [(K + K_G(u)) u - f]_F`. -/
noncomputable def pdeltaRes (b : PDBundle) (hfn : b.nFree ≤ b.nTotal)
    (x : Fin b.nFree → ℝ) : Fin b.nFree → ℝ :=
  fun i =>
    let u := liftVec b x
    let iT : Fin b.nTotal := ⟨i.val, lt_of_lt_of_le i.isLt hfn⟩
    (kFullMat b *ᵥ u) iT +
      (b.terms.toList.map fun t => termN b t u * (termGMat b t *ᵥ u) iT).sum -
      fVec b i

/-- Exact free-free tangent stiffness `A(x) = (K + K_G(u))_FF`. -/
noncomputable def tangentStiff (b : PDBundle) (x : Fin b.nFree → ℝ) :
    Matrix (Fin b.nFree) (Fin b.nFree) ℝ :=
  kFreeMat b + (b.terms.toList.map fun t => termN b t (liftVec b x) • termGFF b t).sum

/-- Exact P-Delta Jacobian `J(ũ) = A(ũ_F) + Σ_e c_e (G_e ũ)_F t_{e,F}ᵀ`. -/
noncomputable def jacMat (b : PDBundle) : Matrix (Fin b.nFree) (Fin b.nFree) ℝ :=
  tangentStiff b (uFree b) + (b.terms.toList.map (termRank1 b)).sum

/-- Exact bilinear quadratic remainder `q(x, y) = Σ_e c_e (t_{e,F}ᵀ x) (G_{e,FF} y)`. -/
noncomputable def quadMap (b : PDBundle) (x y : Fin b.nFree → ℝ) : Fin b.nFree → ℝ :=
  (b.terms.toList.map fun t => (termC t * termElongFree b t x) • (termGFF b t *ᵥ y)).sum

/-! ### Exact algebraic Taylor expansion of `pdeltaRes` and `tangentStiff` -/

lemma sum_fin_liftDelta {nf nt : ℕ} (hfn : nf ≤ nt) (g : ℕ → ℝ) (δ : Fin nf → ℝ) :
    ∑ j : Fin nt, g j.val * (if h : j.val < nf then δ ⟨j.val, h⟩ else 0) =
    ∑ j : Fin nf, g j.val * δ j := by
  have h1 :
      ∑ j : Fin nt, g j.val * (if h : j.val < nf then δ ⟨j.val, h⟩ else 0) =
      ∑ j ∈ Finset.range nt, g j * (if h : j < nf then δ ⟨j, h⟩ else 0) :=
    Fin.sum_univ_eq_sum_range (fun j => g j * (if h : j < nf then δ ⟨j, h⟩ else 0)) nt
  have h2 :
      ∑ j : Fin nf, g j.val * δ j =
      ∑ j ∈ Finset.range nf, g j * (if h : j < nf then δ ⟨j, h⟩ else 0) := by
    rw [← Fin.sum_univ_eq_sum_range (fun j => g j * (if h : j < nf then δ ⟨j, h⟩ else 0)) nf]
    refine Finset.sum_congr rfl fun j _ => by simp [j.isLt]
  rw [h1, h2]
  symm
  refine Finset.sum_subset (Finset.range_mono hfn) ?_
  intro j _ hj
  have hlt : ¬ j < nf := by simpa [Finset.mem_range] using hj
  simp [hlt]

lemma kFullMat_mulVec_liftDelta (b : PDBundle) (hfn : b.nFree ≤ b.nTotal)
    (δ : Fin b.nFree → ℝ) (i : Fin b.nFree) :
    (kFullMat b *ᵥ liftDelta b δ) ⟨i.val, lt_of_lt_of_le i.isLt hfn⟩ = (kFreeMat b *ᵥ δ) i := by
  simp only [Matrix.mulVec, dotProduct, kFullMat, kFreeMat, liftDelta]
  exact sum_fin_liftDelta hfn (fun j => (((b.kEnt.map (kTerm i.val j)).sum : ℚ) : ℝ)) δ

lemma termGMat_mulVec_liftDelta (b : PDBundle) (hfn : b.nFree ≤ b.nTotal)
    (t : Term) (δ : Fin b.nFree → ℝ) (i : Fin b.nFree) :
    (termGMat b t *ᵥ liftDelta b δ) ⟨i.val, lt_of_lt_of_le i.isLt hfn⟩ = (termGFF b t *ᵥ δ) i := by
  simp only [Matrix.mulVec, dotProduct, termGMat, termGFF, liftDelta]
  exact sum_fin_liftDelta hfn (fun j =>
    ((List.range t.dofs.size).map fun r =>
      if t.dofs.getD r 0 = i.val then
        ((List.range t.dofs.size).map fun s =>
          if t.dofs.getD s 0 = j then ((t.g.getD (r * t.dofs.size + s) 0).val : ℝ) else 0).sum
      else 0).sum) δ

lemma list_sum_fin_apply {α : Type} {n : ℕ} (l : List α) (g : α → Fin n → ℝ) (i : Fin n) :
    (l.map g).sum i = (l.map fun a => g a i).sum := by
  induction l with
  | nil => simp
  | cons a l ih => simp [ih]

lemma list_sum_mulVec {α : Type} {n : ℕ} (l : List α) (g : α → Matrix (Fin n) (Fin n) ℝ)
    (v : Fin n → ℝ) :
    (l.map g).sum *ᵥ v = (l.map fun a => g a *ᵥ v).sum := by
  induction l with
  | nil => simp
  | cons a l ih => simp [Matrix.add_mulVec, ih]

lemma list_range_sum_real {n : ℕ} (f : ℕ → ℝ) :
    ((List.range n).map f).sum = ∑ i : Fin n, f i.val := by
  induction n with
  | zero => simp
  | succ k ih =>
    rw [List.range_succ, List.map_append, List.sum_append, List.map_singleton, List.sum_singleton,
      ih, Fin.sum_univ_castSucc]
    rfl

lemma list_sum_finset_real {α : Type} {n : ℕ} (l : List α) (g : Fin n → α → ℝ) :
    ∑ j : Fin n, (l.map (g j)).sum = (l.map fun a => ∑ j : Fin n, g j a).sum := by
  induction l with
  | nil => simp
  | cons a l ih => simp only [List.map_cons, List.sum_cons, Finset.sum_add_distrib, ih]

lemma termGMat_mulVec_eq_sum (b : PDBundle) (t : Term) (v : Fin b.nTotal → ℝ)
    (i : Fin b.nTotal) :
    (termGMat b t *ᵥ v) i =
      ((List.range t.dofs.size).map fun r =>
        if t.dofs.getD r 0 = i.val then
          ((List.range t.dofs.size).map fun s =>
            if h : t.dofs.getD s 0 < b.nTotal then
              ((t.g.getD (r * t.dofs.size + s) 0).val : ℝ) * v ⟨t.dofs.getD s 0, h⟩
            else 0).sum
        else 0).sum := by
  simp only [Matrix.mulVec, dotProduct, termGMat]
  simp_rw [← List.sum_map_mul_right]
  rw [list_sum_finset_real]
  congr 1
  refine List.map_congr_left fun r _ => ?_
  by_cases hr : t.dofs.getD r 0 = i.val
  · simp only [hr, ite_true, ← List.sum_map_mul_right]
    rw [list_sum_finset_real]
    congr 1
    refine List.map_congr_left fun s _ => ?_
    by_cases hs : t.dofs.getD s 0 < b.nTotal
    · simp only [hs, dite_true]
      rw [Finset.sum_eq_single ⟨t.dofs.getD s 0, hs⟩]
      · simp only [ite_true]
      · intro j _ hj
        have hne : t.dofs.getD s 0 ≠ j.val := fun he => hj (Fin.ext he.symm)
        simp only [hne, ite_false, zero_mul]
      · intro habs; exact (habs (Finset.mem_univ _)).elim
    · simp only [hs, dite_false]
      refine Finset.sum_eq_zero fun j _ => ?_
      have hne : t.dofs.getD s 0 ≠ j.val := fun he => hs (he ▸ j.isLt)
      simp only [hne, ite_false, zero_mul]
  · simp only [hr, ite_false, zero_mul, Finset.sum_const_zero]

lemma termRank1_mulVec (b : PDBundle) (hfn : b.nFree ≤ b.nTotal)
    (t : Term) (δ : Fin b.nFree → ℝ) (i : Fin b.nFree) :
    (termRank1 b t *ᵥ δ) i =
      termC t * termElongFree b t δ *
        (termGMat b t *ᵥ uFull b) ⟨i.val, lt_of_lt_of_le i.isLt hfn⟩ := by
  rw [termGMat_mulVec_eq_sum]
  simp only [Matrix.mulVec, dotProduct, termRank1]
  set rowSum : ℝ :=
    ((List.range t.dofs.size).map fun r =>
      if t.dofs.getD r 0 = i.val then
        ((List.range t.dofs.size).map fun s =>
          if h : t.dofs.getD s 0 < b.nTotal then
            ((t.g.getD (r * t.dofs.size + s) 0).val : ℝ) * uFull b ⟨t.dofs.getD s 0, h⟩
          else 0).sum
      else 0).sum
  have h1 :
      ∑ j : Fin b.nFree,
        termC t * rowSum * (t.elongation.map fun p => if p.1 = j.val then (p.2.val : ℝ) else 0).sum * δ j =
      termC t * rowSum *
        ∑ j : Fin b.nFree,
          (t.elongation.map fun p => if p.1 = j.val then (p.2.val : ℝ) * δ j else 0).sum := by
    rw [Finset.mul_sum]
    refine Finset.sum_congr rfl fun j _ => ?_
    rw [mul_assoc, ← List.sum_map_mul_right]
    congr 2
    refine List.map_congr_left fun p _ => ?_
    split_ifs <;> ring
  rw [h1, list_sum_finset_real]
  have h2 :
      (t.elongation.map fun p => ∑ j : Fin b.nFree, if p.1 = j.val then (p.2.val : ℝ) * δ j else 0).sum =
      termElongFree b t δ := by
    unfold termElongFree
    congr 1
    refine List.map_congr_left fun p _ => ?_
    by_cases hp : p.1 < b.nFree
    · simp only [hp, dite_true]
      rw [Finset.sum_eq_single ⟨p.1, hp⟩]
      · simp
      · intro j _ hj
        have hne : p.1 ≠ j.val := fun he => hj (Fin.ext he.symm)
        simp [hne]
      · simp
    · simp only [hp, dite_false]
      refine Finset.sum_eq_zero fun j _ => ?_
      have hne : p.1 ≠ j.val := fun he => hp (he ▸ j.isLt)
      simp [hne]
  rw [h2]
  ring

/-- Exact quadratic Taylor identity: `F(ũ_F + δ) = F(ũ_F) + J(ũ) δ + q(δ, δ)`. -/
theorem pdeltaRes_taylor (b : PDBundle) (hfn : b.nFree ≤ b.nTotal) (δ : Fin b.nFree → ℝ) :
    pdeltaRes b hfn (uFree b + δ) = pdeltaRes b hfn (uFree b) + jacMat b *ᵥ δ + quadMap b δ δ := by
  ext i
  simp only [Pi.add_apply, pdeltaRes, jacMat, tangentStiff, quadMap, liftVec_uFree, liftVec_add,
    Matrix.add_mulVec, list_sum_mulVec, list_sum_fin_apply, Matrix.smul_mulVec, Pi.smul_apply,
    smul_eq_mul]
  rw [Matrix.mulVec_add, Pi.add_apply, kFullMat_mulVec_liftDelta b hfn δ i]
  have hterms :
      (b.terms.toList.map fun t =>
        termN b t (uFull b + liftDelta b δ) *
          (termGMat b t *ᵥ (uFull b + liftDelta b δ)) ⟨i.val, lt_of_lt_of_le i.isLt hfn⟩).sum =
      (b.terms.toList.map fun t =>
        termN b t (uFull b) * (termGMat b t *ᵥ uFull b) ⟨i.val, lt_of_lt_of_le i.isLt hfn⟩).sum +
      (b.terms.toList.map fun t => termN b t (uFull b) * (termGFF b t *ᵥ δ) i).sum +
      (b.terms.toList.map fun t => (termRank1 b t *ᵥ δ) i).sum +
      (b.terms.toList.map fun t => termC t * termElongFree b t δ * (termGFF b t *ᵥ δ) i).sum := by
    induction b.terms.toList with
    | nil => simp
    | cons t ts ih =>
      simp only [List.map_cons, List.sum_cons] at ih ⊢
      rw [termN_add_liftDelta b hfn t (uFull b) δ, Matrix.mulVec_add, Pi.add_apply,
        termGMat_mulVec_liftDelta b hfn t δ i, termRank1_mulVec b hfn t δ i]
      linarith
  rw [hterms]
  ring

/-- Exact tangent-stiffness perturbation identity: `(A(ũ_F + δ) - A(ũ_F)) *ᵥ x = q(δ, x)`. -/
theorem tangentStiff_sub_mulVec (b : PDBundle) (hfn : b.nFree ≤ b.nTotal)
    (δ x : Fin b.nFree → ℝ) :
    (tangentStiff b (uFree b + δ) - tangentStiff b (uFree b)) *ᵥ x = quadMap b δ x := by
  ext i
  simp only [Matrix.sub_mulVec, Pi.sub_apply, tangentStiff, quadMap, liftVec_uFree, liftVec_add,
    Matrix.add_mulVec, list_sum_mulVec, list_sum_fin_apply, Matrix.smul_mulVec, Pi.smul_apply,
    smul_eq_mul, Pi.add_apply]
  have hterms :
      (b.terms.toList.map fun t => termN b t (uFull b + liftDelta b δ) * (termGFF b t *ᵥ x) i).sum -
      (b.terms.toList.map fun t => termN b t (uFull b) * (termGFF b t *ᵥ x) i).sum =
      (b.terms.toList.map fun t => termC t * termElongFree b t δ * (termGFF b t *ᵥ x) i).sum := by
    induction b.terms.toList with
    | nil => simp
    | cons t ts ih =>
      simp only [List.map_cons, List.sum_cons] at ih ⊢
      rw [termN_add_liftDelta b hfn t (uFull b) δ]
      linarith
  linarith

/-! ### Interval Gram/Gershgorin soundness -/

/-- Radius contribution of one entry `(a, b, iv)` to entry `(i, j)`. -/
def radTerm (i j : ℕ) (e : ℕ × ℕ × DyIv) : ℚ :=
  (if (e.1, e.2.1) = (i, j) then e.2.2.rad.val else 0) +
    (if e.1 = e.2.1 then 0 else if (e.2.1, e.1) = (i, j) then e.2.2.rad.val else 0)

/-- Radius contribution of one entry `(a, b, iv)` to row `t`. -/
def radRowTerm (t : ℕ) (e : ℕ × ℕ × DyIv) : ℚ :=
  (if e.1 = t then e.2.2.rad.val else 0) +
    (if e.1 = e.2.1 then 0 else if e.2.1 = t then e.2.2.rad.val else 0)

lemma getD_addDyAt (w : Array Dy) (i t : ℕ) (v : Dy) (ht : t < w.size) :
    ((addDyAt w i v).getD t 0).val = (w.getD t 0).val + if i = t then v.val else 0 := by
  unfold addDyAt
  have hsz : (w.modify i (· + v)).size = w.size := Array.size_modify ..
  simp only [Array.getD_eq_getD_getElem?, Array.getElem?_eq_getElem ht,
    Array.getElem?_eq_getElem (hsz.symm ▸ ht), Option.getD_some, Array.getElem_modify]
  split_ifs with h
  · simp [val_add]
  · simp

lemma radRows_size_and_getD (n : ℕ) (ents : List (ℕ × ℕ × DyIv)) (t : ℕ) (ht : t < n) :
    (radRows n ents).size = n ∧
      ((radRows n ents).getD t 0).val = (ents.map (radRowTerm t)).sum := by
  unfold radRows
  suffices ∀ (l : List (ℕ × ℕ × DyIv)) (w : Array Dy), w.size = n →
      (l.foldl (fun w e =>
        let r := e.2.2.rad
        let w := addDyAt w e.1 r
        if e.1 == e.2.1 then w else addDyAt w e.2.1 r) w).size = n ∧
      ((l.foldl (fun w e =>
        let r := e.2.2.rad
        let w := addDyAt w e.1 r
        if e.1 == e.2.1 then w else addDyAt w e.2.1 r) w).getD t 0).val =
      (w.getD t 0).val + (l.map (radRowTerm t)).sum by
    have h := this ents (Array.replicate n 0) (by simp)
    refine ⟨h.1, ?_⟩
    rw [h.2]
    simp [Array.getD_eq_getD_getElem?, ht]
  intro l
  induction l with
  | nil =>
    intro w hw
    exact ⟨hw, by simp⟩
  | cons e l ih =>
    intro w hw
    let r := e.2.2.rad
    let w1 := addDyAt w e.1 r
    have hw1 : w1.size = n := by simpa [w1, addDyAt] using hw
    let w2 := if e.1 == e.2.1 then w1 else addDyAt w1 e.2.1 r
    have hw2 : w2.size = n := by
      dsimp only [w2]; split_ifs
      · exact hw1
      · simpa [addDyAt] using hw1
    have hstep : (w2.getD t 0).val = (w.getD t 0).val + radRowTerm t e := by
      have h1 : (w1.getD t 0).val = (w.getD t 0).val + if e.1 = t then r.val else 0 :=
        getD_addDyAt w e.1 t r (hw.symm ▸ ht)
      dsimp only [w2, radRowTerm]
      by_cases he : e.1 = e.2.1
      · simp only [he, beq_self_eq_true, ite_true, h1]; ring
      · have hbeq : (e.1 == e.2.1) = false := beq_false_of_ne he
        simp only [hbeq, he, Bool.false_eq_true, ite_false]
        rw [getD_addDyAt w1 e.2.1 t r (hw1.symm ▸ ht), h1]
        ring
    have hrec := ih w2 hw2
    refine ⟨hrec.1, ?_⟩
    simp only [List.foldl_cons, List.map_cons, List.sum_cons]
    rw [hrec.2, hstep]
    ring

lemma radRowTerm_eq_sum {n : ℕ} (t : Fin n) (e : ℕ × ℕ × DyIv)
    (he1 : e.1 < n) (he2 : e.2.1 < n) :
    ∑ j : Fin n, radTerm t.val j.val e = radRowTerm t.val e := by
  obtain ⟨a, b, iv⟩ := e
  simp only at he1 he2
  have hsplit : ∀ j : Fin n, radTerm t.val j.val (a, b, iv) =
      (if b = j.val then (if a = t.val then iv.rad.val else 0) else 0) +
      (if a = j.val then (if a = b then 0 else if b = t.val then iv.rad.val else 0) else 0) := by
    intro j
    simp only [radTerm, Prod.mk.injEq]
    by_cases h1 : a = t.val <;> by_cases h2 : b = j.val <;> by_cases h3 : a = b <;>
      by_cases h4 : b = t.val <;> by_cases h5 : a = j.val <;> simp_all
  simp only [hsplit, Finset.sum_add_distrib]
  rw [sum_if_val_eq b he2 (fun _ => if a = t.val then iv.rad.val else 0),
    sum_if_val_eq a he1 (fun _ => if a = b then 0 else if b = t.val then iv.rad.val else 0)]
  simp [radRowTerm]

/-- Entrywise symmetric interval enclosure of a real matrix `M` by `ents`. -/
def SymEnclosed {n : ℕ} (ents : List (ℕ × ℕ × DyIv)) (M : Matrix (Fin n) (Fin n) ℝ) : Prop :=
  ∀ i j : Fin n,
    |symPart M i j - (((ents.map fun e => kTerm i.val j.val (e.1, e.2.1, e.2.2.mid)).sum : ℚ) : ℝ)| ≤
      (((ents.map (radTerm i.val j.val)).sum : ℚ) : ℝ)

lemma symPart_add_eq {n : ℕ} (A B : Matrix (Fin n) (Fin n) ℝ) :
    symPart (A + B) = symPart A + symPart B := by
  ext i j
  simp only [symPart, Matrix.smul_apply, Matrix.add_apply, Matrix.transpose_apply, smul_eq_mul]
  ring

lemma symPart_of_symm_eq {n : ℕ} {A : Matrix (Fin n) (Fin n) ℝ} (hA : Aᵀ = A) :
    symPart A = A := by
  ext i j
  simp only [symPart, hA, Matrix.smul_apply, Matrix.add_apply, smul_eq_mul]
  ring

/-- Soundness of `ivGershgorinOk`: certifies `∀ x, μ ‖x‖₂² ≤ xᵀ M x` by reusing
`BundleSound.gershSums_val` and `Certify.coercive_of_gram`. -/
theorem ivGershgorinOk_sound {n : ℕ} (ents : List (ℕ × ℕ × DyIv))
    (perm : Array ℕ) (lCols : Array (List (ℕ × Dy))) (mu : Dy)
    (M : Matrix (Fin n) (Fin n) ℝ)
    (hlc : lCols.size = n)
    (hrange : ∀ e ∈ ents, e.1 < n ∧ e.2.1 < n)
    (henc : SymEnclosed ents M)
    (hok : ivGershgorinOk n ents perm lCols mu = true) :
    ∀ x : Fin n → ℝ, (mu.val : ℝ) * vnorm x ^ 2 ≤ x ⬝ᵥ (M *ᵥ x) := by
  let mb : Bundle := midBundle n ents perm lCols mu
  have hmb_lc : mb.lCols.size = mb.n := hlc
  have hrow_all : ∀ i : Fin n,
      mu.val + ((radRows n ents).getD i.val 0).val ≤
        ((gershSums mb (prep mb)).getD i.val 0 : ℚ) * 2 ^ (prep mb).E2 := by
    intro i
    simp only [ivGershgorinOk, List.all_eq_true] at hok
    have hi := hok i.val (List.mem_range.mpr i.isLt)
    rw [Dy.le_iff, val_add] at hi
    exact hi
  let L : Matrix (Fin n) (Fin n) ℝ := lMat mb
  refine coercive_of_gram M L
    (fun i j => point ((symPart M - L * Lᵀ) i j))
    (fun i j => mem_point _) ?_
  intro t
  simp only [point, mag, max_self]
  have hgersh_q :
      ((gershSums mb (prep mb)).getD t.val 0 : ℚ) * 2 ^ (prep mb).E2 =
        rq mb t.val t.val - ∑ j ∈ univ.erase t, |rq mb t.val j.val| := by
    rw [fin_erase_sum (fun j => |rq mb t.val j|) t]
    exact gershSums_val mb hmb_lc t.isLt
  have hrad_q :
      ((radRows n ents).getD t.val 0).val =
        ∑ j : Fin n, (ents.map (radTerm t.val j.val)).sum := by
    rw [(radRows_size_and_getD n ents t.val t.isLt).2, list_sum_finset_comm]
    congr 1
    exact List.map_congr_left fun e he => (radRowTerm_eq_sum t e (hrange e he).1 (hrange e he).2).symm
  have hrad_split :
      ∑ j : Fin n, (((ents.map (radTerm t.val j.val)).sum : ℚ) : ℝ) =
        (((ents.map (radTerm t.val t.val)).sum : ℚ) : ℝ) +
          ∑ j ∈ univ.erase t, (((ents.map (radTerm t.val j.val)).sum : ℚ) : ℝ) := by
    rw [← Finset.add_sum_erase _ _ (Finset.mem_univ t)]
  let Kmb : Matrix (Fin n) (Fin n) ℝ := kMat mb
  have hKmb_sym : Kmbᵀ = Kmb := by
    ext p q
    change (kMat mb) q p = (kMat mb) p q
    simp only [kMat, kAt]
    congr 2
    refine List.map_congr_left fun e _ => ?_
    simp only [kTerm, Prod.mk.injEq]
    by_cases h1 : e.1 = e.2.1 <;> by_cases h2 : e.1 = p.val <;> by_cases h3 : e.2.1 = q.val <;>
      by_cases h4 : e.1 = q.val <;> by_cases h5 : e.2.1 = p.val <;> simp_all
  have hmid_eq : ∀ i j : Fin n,
      symPart Kmb i j =
        (((ents.map fun e => kTerm i.val j.val (e.1, e.2.1, e.2.2.mid)).sum : ℚ) : ℝ) := by
    intro i j
    rw [symPart_of_symm_eq hKmb_sym]
    change (((mb.kEnt.map (kTerm i.val j.val)).sum : ℚ) : ℝ) = _
    dsimp only [mb, midBundle]
    rw [List.map_map]
    rfl
  have hdiff : ∀ i j : Fin n,
      |(symPart M - L * Lᵀ) i j - (rq mb i.val j.val : ℝ)| ≤
        (((ents.map (radTerm i.val j.val)).sum : ℚ) : ℝ) := by
    intro i j
    have hres : (symPart Kmb - L * Lᵀ) i j = (rq mb i.val j.val : ℝ) := resid_eq mb i j
    rw [← hres]
    have hsub :
        (symPart M - L * Lᵀ) i j - (symPart Kmb - L * Lᵀ) i j =
        symPart M i j - symPart Kmb i j := by
      simp only [Matrix.sub_apply]; ring
    rw [hsub, hmid_eq i j]
    exact henc i j
  have hdiag : (rq mb t.val t.val : ℝ) - (((ents.map (radTerm t.val t.val)).sum : ℚ) : ℝ) ≤
      (symPart M - L * Lᵀ) t t := by
    have h := (abs_le.mp (hdiff t t)).1
    linarith
  have hoff :
      ∑ j ∈ univ.erase t, |(symPart M - L * Lᵀ) t j| ≤
        ∑ j ∈ univ.erase t, |(rq mb t.val j.val : ℝ)| +
          ∑ j ∈ univ.erase t, (((ents.map (radTerm t.val j.val)).sum : ℚ) : ℝ) := by
    rw [← Finset.sum_add_distrib]
    refine Finset.sum_le_sum fun j _ => ?_
    have h1 := hdiff t j
    have h2 : |(symPart M - L * Lᵀ) t j| - |(rq mb t.val j.val : ℝ)| ≤
        |(symPart M - L * Lᵀ) t j - (rq mb t.val j.val : ℝ)| :=
      abs_sub_abs_le_abs_sub _ _
    linarith
  have hrow_r :
      (mu.val : ℝ) + ∑ j : Fin n, (((ents.map (radTerm t.val j.val)).sum : ℚ) : ℝ) ≤
        (rq mb t.val t.val : ℝ) - ∑ j ∈ univ.erase t, |(rq mb t.val j.val : ℝ)| := by
    have hq := hrow_all t
    rw [hgersh_q, hrad_q] at hq
    have hr :
        ((mu.val + ∑ j : Fin n, (ents.map (radTerm t.val j.val)).sum : ℚ) : ℝ) ≤
        ((rq mb t.val t.val - ∑ j ∈ univ.erase t, |rq mb t.val j.val| : ℚ) : ℝ) := by
      exact_mod_cast hq
    simpa only [Rat.cast_add, Rat.cast_sub, Rat.cast_sum, Rat.cast_abs] using hr
  linarith [hrow_r, hrad_split, hdiag, hoff]

/-! ### Term enclosure facts -/

lemma nodupArr_inj (a : Array ℕ) (hnd : nodupArr a = true) {r s : ℕ}
    (hr : r < a.size) (hs : s < a.size) (heq : a.getD r 0 = a.getD s 0) : r = s := by
  by_contra hne
  simp only [nodupArr, List.all_eq_true, decide_eq_true_eq, bne_iff_ne] at hnd
  rcases lt_or_gt_of_ne hne with hlt | hgt
  · have hmem1 : r ∈ List.range a.size := List.mem_range.mpr hr
    have hmem2 : s ∈ List.range' (r + 1) (a.size - (r + 1)) :=
      List.mem_range'.mpr ⟨s - (r + 1), by omega, by omega⟩
    exact hnd r hmem1 s hmem2 heq
  · have hmem1 : s ∈ List.range a.size := List.mem_range.mpr hs
    have hmem2 : r ∈ List.range' (s + 1) (a.size - (s + 1)) :=
      List.mem_range'.mpr ⟨r - (s + 1), by omega, by omega⟩
    exact hnd s hmem1 r hmem2 heq.symm

/-- Extracted facts from `termOk`. -/
structure TermFacts (b : PDBundle) (t : Term) : Prop where
  l_pos : (0 : ℝ) < t.l.val
  dofs_lt : ∀ r < t.dofs.size, t.dofs.getD r 0 < b.nTotal
  dofs_inj : ∀ r s, r < t.dofs.size → s < t.dofs.size → t.dofs.getD r 0 = t.dofs.getD s 0 → r = s
  elong_lt : ∀ p ∈ t.elongation, p.1 < b.nTotal
  elong_free_mem : ∀ p ∈ t.elongation, p.1 < b.nFree → ∃ r < t.dofs.size, t.dofs.getD r 0 = p.1
  c_mem : DyIv.mem (termC t) ⟨t.cLo, t.cHi⟩
  n_mem : DyIv.mem (termN b t (uFull b)) ⟨t.nLo, t.nHi⟩
  c_ord : t.cLo.val ≤ t.cHi.val
  n_ord : t.nLo.val ≤ t.nHi.val
  w_nonneg : (0 : ℝ) ≤ t.w.val
  w_sq : (DyIv.mag ⟨t.cLo, t.cHi⟩).val ^ 2 *
      ((tFreeNorm2 b.nFree t).val * (gFreeFrob2 b.nFree t).val) ≤ t.w.val ^ 2

lemma termFacts_of_termOk (b : PDBundle) (t : Term)
    (hok : termOk b.nTotal b.nFree b.u t = true) : TermFacts b t := by
  simp only [termOk, Bool.and_eq_true, beq_iff_eq, decide_eq_true_eq,
    Array.all_eq_true_iff_forall_mem, List.all_eq_true, Bool.or_eq_true,
    Array.any_eq_true] at hok
  obtain ⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨_, hl⟩, hdofs⟩, hnd⟩, helong⟩, hcord⟩, hclo⟩, hchi⟩, hnord⟩, ⟨hnlo, hnhi⟩⟩, hw0⟩, hwsq⟩ := hok
  have hl_q : (0 : ℚ) < t.l.val := (Dy.pos_iff _).mp hl
  have hl_r : (0 : ℝ) < t.l.val := by exact_mod_cast hl_q
  have hdofs_lt : ∀ r < t.dofs.size, t.dofs.getD r 0 < b.nTotal := by
    intro r hr
    rw [Array.getD_eq_getD_getElem?, Array.getElem?_eq_getElem hr, Option.getD_some]
    exact hdofs _ (Array.getElem_mem hr)
  have helong_lt : ∀ p ∈ t.elongation, p.1 < b.nTotal := fun p hp => (helong p hp).1
  have helong_mem : ∀ p ∈ t.elongation, p.1 < b.nFree → ∃ r < t.dofs.size, t.dofs.getD r 0 = p.1 := by
    intro p hp hpf
    rcases (helong p hp).2 with hge | ⟨r, hr, heq⟩
    · omega
    · refine ⟨r, hr, ?_⟩
      rw [Array.getD_eq_getD_getElem?, Array.getElem?_eq_getElem hr, Option.getD_some]
      exact heq
  have hc_mem : DyIv.mem (termC t) ⟨t.cLo, t.cHi⟩ := by
    have h1 : (t.cLo.val : ℝ) * (t.l.val : ℝ) ≤ (t.e.val : ℝ) * (t.a.val : ℝ) := by
      have := (Dy.le_iff _ _).mp hclo
      simp only [val_mul] at this
      exact_mod_cast this
    have h2 : (t.e.val : ℝ) * (t.a.val : ℝ) ≤ (t.cHi.val : ℝ) * (t.l.val : ℝ) := by
      have := (Dy.le_iff _ _).mp hchi
      simp only [val_mul] at this
      exact_mod_cast this
    exact ⟨(le_div_iff₀ hl_r).mpr h1, (div_le_iff₀ hl_r).mpr h2⟩
  have helongU :
      (((elongDot t (fun i => b.u.getD i 0)).val : ℚ) : ℝ) = termElong b t (uFull b) := by
    unfold elongDot termElong uFull
    rw [cast_dsum_map]
    congr 1
    refine List.map_congr_left fun p hp => ?_
    have hlt := helong_lt p hp
    simp [hlt, val_mul]
  have hn_mem : DyIv.mem (termN b t (uFull b)) ⟨t.nLo, t.nHi⟩ := by
    have h1 : (t.nLo.val : ℝ) * (t.l.val : ℝ) ≤
        ((t.e.val : ℝ) * (t.a.val : ℝ)) *
          (termElong b t (uFull b) - (t.alpha.val : ℝ) * (t.dt.val : ℝ) * (t.l.val : ℝ)) := by
      have := (Dy.le_iff _ _).mp hnlo
      simp only [val_mul, val_sub] at this
      have hr :
          ((t.nLo.val * t.l.val : ℚ) : ℝ) ≤
          (((t.e.val * t.a.val) *
            ((elongDot t (fun i => b.u.getD i 0)).val - t.alpha.val * t.dt.val * t.l.val) : ℚ) : ℝ) := by
        exact_mod_cast this
      push_cast at hr
      rwa [helongU] at hr
    have h2 :
        ((t.e.val : ℝ) * (t.a.val : ℝ)) *
          (termElong b t (uFull b) - (t.alpha.val : ℝ) * (t.dt.val : ℝ) * (t.l.val : ℝ)) ≤
        (t.nHi.val : ℝ) * (t.l.val : ℝ) := by
      have := (Dy.le_iff _ _).mp hnhi
      simp only [val_mul, val_sub] at this
      have hr :
          (((t.e.val * t.a.val) *
            ((elongDot t (fun i => b.u.getD i 0)).val - t.alpha.val * t.dt.val * t.l.val) : ℚ) : ℝ) ≤
          ((t.nHi.val * t.l.val : ℚ) : ℝ) := by
        exact_mod_cast this
      push_cast at hr
      rwa [helongU] at hr
    have hmul : termN b t (uFull b) * (t.l.val : ℝ) =
        ((t.e.val : ℝ) * (t.a.val : ℝ)) *
          (termElong b t (uFull b) - (t.alpha.val : ℝ) * (t.dt.val : ℝ) * (t.l.val : ℝ)) := by
      unfold termN
      field_simp [hl_r.ne']
    exact ⟨by nlinarith [h1, hmul], by nlinarith [h2, hmul]⟩
  have hwsq_q : (DyIv.mag ⟨t.cLo, t.cHi⟩).val ^ 2 *
      ((tFreeNorm2 b.nFree t).val * (gFreeFrob2 b.nFree t).val) ≤ t.w.val ^ 2 := by
    have := (Dy.le_iff _ _).mp hwsq
    simp only [val_mul] at this
    linarith [sq (DyIv.mag ⟨t.cLo, t.cHi⟩).val, sq t.w.val]
  exact ⟨hl_r, hdofs_lt, fun r s hr hs he => nodupArr_inj t.dofs hnd hr hs he,
    helong_lt, helong_mem, hc_mem, hn_mem, (Dy.le_iff _ _).mp hcord, (Dy.le_iff _ _).mp hnord,
    by exact_mod_cast (Dy.nonneg_iff _).mp hw0, hwsq_q⟩

/-! ### `SymEnclosed` for `a0Entries` and `jEntries` -/

lemma filterMap_eq_flatMap {α β : Type} (l : List α) (f : α → Option β) :
    l.filterMap f = l.flatMap (fun a => (f a).toList) := by
  induction l with
  | nil => simp
  | cons a l ih =>
    simp only [List.filterMap_cons, List.flatMap_cons]
    cases f a <;> simp [ih]

lemma symEnclosed_append {n : ℕ} {l1 l2 : List (ℕ × ℕ × DyIv)} {M1 M2 : Matrix (Fin n) (Fin n) ℝ}
    (h1 : SymEnclosed l1 M1) (h2 : SymEnclosed l2 M2) :
    SymEnclosed (l1 ++ l2) (M1 + M2) := by
  intro i j
  simp only [symPart_add_eq, Matrix.add_apply, List.map_append, List.sum_append, Rat.cast_add]
  have htri :
      |(symPart M1 i j + symPart M2 i j) -
        ((((l1.map fun e => kTerm i.val j.val (e.1, e.2.1, e.2.2.mid)).sum : ℚ) : ℝ) +
         (((l2.map fun e => kTerm i.val j.val (e.1, e.2.1, e.2.2.mid)).sum : ℚ) : ℝ))| ≤
      |symPart M1 i j - (((l1.map fun e => kTerm i.val j.val (e.1, e.2.1, e.2.2.mid)).sum : ℚ) : ℝ)| +
      |symPart M2 i j - (((l2.map fun e => kTerm i.val j.val (e.1, e.2.1, e.2.2.mid)).sum : ℚ) : ℝ)| := by
    have : (symPart M1 i j + symPart M2 i j) -
        ((((l1.map fun e => kTerm i.val j.val (e.1, e.2.1, e.2.2.mid)).sum : ℚ) : ℝ) +
         (((l2.map fun e => kTerm i.val j.val (e.1, e.2.1, e.2.2.mid)).sum : ℚ) : ℝ)) =
      (symPart M1 i j - (((l1.map fun e => kTerm i.val j.val (e.1, e.2.1, e.2.2.mid)).sum : ℚ) : ℝ)) +
      (symPart M2 i j - (((l2.map fun e => kTerm i.val j.val (e.1, e.2.1, e.2.2.mid)).sum : ℚ) : ℝ)) := by ring
    rw [this]
    exact abs_add_le _ _
  linarith [h1 i j, h2 i j]

lemma symEnclosed_flatMap {α : Type} {n : ℕ} (l : List α)
    (f : α → List (ℕ × ℕ × DyIv)) (g : α → Matrix (Fin n) (Fin n) ℝ)
    (h : ∀ a ∈ l, SymEnclosed (f a) (g a)) :
    SymEnclosed (l.flatMap f) (l.map g).sum := by
  induction l with
  | nil =>
    intro i j
    simp [symPart]
  | cons a l ih =>
    simp only [List.flatMap_cons, List.map_cons, List.sum_cons]
    exact symEnclosed_append (h a (List.mem_cons_self ..))
      (ih fun b hb => h b (List.mem_cons_of_mem _ hb))

/-- One elementary rank-1 entry `v * E_{dx, dy}` enclosed by `dx, dy, scale v iv`. -/
lemma symEnclosed_entry {n : ℕ} (dx dy : ℕ) (v : Dy) {s : ℝ} {iv : DyIv} (hs : DyIv.mem s iv) :
    let M : Matrix (Fin n) (Fin n) ℝ :=
      fun i j => if dx = i.val ∧ dy = j.val then s * (v.val : ℝ) else 0
    let ent : List (ℕ × ℕ × DyIv) :=
      if v.m == 0 then []
      else if dx == dy then [(dx, dx, DyIv.scale v iv)]
      else [(max dx dy, min dx dy, DyIv.scale (DyIv.dyHalf v) iv)]
    SymEnclosed ent M := by
  intro M ent i j
  have hsymM : symPart M i j =
      (1 / 2 : ℝ) * ((if dx = i.val ∧ dy = j.val then s * (v.val : ℝ) else 0) +
        (if dx = j.val ∧ dy = i.val then s * (v.val : ℝ) else 0)) := by
    simp only [symPart, Matrix.smul_apply, Matrix.add_apply, Matrix.transpose_apply, smul_eq_mul]
    rfl
  rw [hsymM]
  by_cases hvm : v.m = 0
  · have hv0 : (v.val : ℝ) = 0 := by simp [Dy.val, hvm]
    have hent : ent = [] := by dsimp only [ent]; simp [hvm]
    rw [hent]
    simp [hv0]
  · have hvmf : (v.m == 0) = false := beq_false_of_ne hvm
    by_cases hxy : dx = dy
    · subst hxy
      have hent : ent = [(dx, dx, DyIv.scale v iv)] := by simp [ent, hvmf]
      rw [hent]
      simp only [List.map_singleton, List.sum_singleton, kTerm, radTerm, Prod.mk.injEq, ite_true, add_zero]
      by_cases h1 : dx = i.val ∧ dx = j.val
      · have h2 : dx = j.val ∧ dx = i.val := ⟨h1.2, h1.1⟩
        simp only [eq_true h1, eq_true h2, ite_true]
        have hmem : DyIv.mem ((v.val : ℝ) * s) (DyIv.scale v iv) := DyIv.mem_scale v hs
        have habs := DyIv.abs_sub_mid_le_rad hmem
        have : (1 / 2 : ℝ) * (s * (v.val : ℝ) + s * (v.val : ℝ)) = (v.val : ℝ) * s := by ring
        rwa [this]
      · have h2 : ¬ (dx = j.val ∧ dx = i.val) := fun h => h1 ⟨h.2, h.1⟩
        simp only [eq_false h1, eq_false h2, ite_false]
        simp
    · have hxyf : (dx == dy) = false := beq_false_of_ne hxy
      have hne_mm : max dx dy ≠ min dx dy := by omega
      have hent : ent = [(max dx dy, min dx dy, DyIv.scale (DyIv.dyHalf v) iv)] := by
        simp [ent, hvmf, hxyf]
      rw [hent]
      simp only [List.map_singleton, List.sum_singleton, kTerm, radTerm, Prod.mk.injEq, hne_mm, ite_false]
      have hmem : DyIv.mem (((DyIv.dyHalf v).val : ℝ) * s) (DyIv.scale (DyIv.dyHalf v) iv) :=
        DyIv.mem_scale (DyIv.dyHalf v) hs
      have habs := DyIv.abs_sub_mid_le_rad hmem
      have hhalf : ((DyIv.dyHalf v).val : ℝ) * s = (1 / 2 : ℝ) * (s * (v.val : ℝ)) := by
        rw [val_dyHalf]; push_cast; ring
      rw [hhalf] at habs
      have hcases :
          (max dx dy = i.val ∧ min dx dy = j.val) ∨ (min dx dy = i.val ∧ max dx dy = j.val) ↔
          (dx = i.val ∧ dy = j.val) ∨ (dx = j.val ∧ dy = i.val) := by
        rcases lt_or_gt_of_ne hxy with hlt | hgt
        · rw [max_eq_right hlt.le, min_eq_left hlt.le]; tauto
        · rw [max_eq_left hgt.le, min_eq_right hgt.le]; tauto
      by_cases h1 : dx = i.val ∧ dy = j.val
      · have h2 : ¬ (dx = j.val ∧ dy = i.val) := by omega
        rcases hcases.mpr (Or.inl h1) with hm1 | hm2
        · have hm2 : ¬ (min dx dy = i.val ∧ max dx dy = j.val) := by omega
          simp only [eq_true h1, eq_false h2, eq_true hm1, eq_false hm2, ite_true, ite_false]
          simpa using habs
        · have hm1 : ¬ (max dx dy = i.val ∧ min dx dy = j.val) := by omega
          simp only [eq_true h1, eq_false h2, eq_false hm1, eq_true hm2, ite_true, ite_false]
          simpa using habs
      · by_cases h2 : dx = j.val ∧ dy = i.val
        · rcases hcases.mpr (Or.inr h2) with hm1 | hm2
          · have hm2 : ¬ (min dx dy = i.val ∧ max dx dy = j.val) := by omega
            simp only [eq_false h1, eq_true h2, eq_true hm1, eq_false hm2, ite_true, ite_false]
            simpa using habs
          · have hm1 : ¬ (max dx dy = i.val ∧ min dx dy = j.val) := by omega
            simp only [eq_false h1, eq_true h2, eq_false hm1, eq_true hm2, ite_true, ite_false]
            simpa using habs
        · have hnot : ¬ ((max dx dy = i.val ∧ min dx dy = j.val) ∨
              (min dx dy = i.val ∧ max dx dy = j.val)) := mt hcases.mp (by tauto)
          have hm1 : ¬ (max dx dy = i.val ∧ min dx dy = j.val) := fun h => hnot (Or.inl h)
          have hm2 : ¬ (min dx dy = i.val ∧ max dx dy = j.val) := fun h => hnot (Or.inr h)
          simp only [eq_false h1, eq_false h2, eq_false hm1, eq_false hm2, ite_false]
          simp

lemma symEnclosed_kFree (b : PDBundle) :
    SymEnclosed
      (b.kEnt.filterMap fun e =>
        if e.1 < b.nFree && e.2.1 < b.nFree then some (e.1, e.2.1, DyIv.point e.2.2) else none)
      (kFreeMat b) := by
  intro i j
  have hsym : (kFreeMat b)ᵀ = kFreeMat b := by
    ext p q
    simp only [Matrix.transpose_apply, kFreeMat]
    congr 2
    refine List.map_congr_left fun e _ => ?_
    simp only [kTerm, Prod.mk.injEq]
    by_cases h1 : e.1 = e.2.1 <;> by_cases h2 : e.1 = p.val <;> by_cases h3 : e.2.1 = q.val <;>
      by_cases h4 : e.1 = q.val <;> by_cases h5 : e.2.1 = p.val <;> simp_all
  rw [symPart_of_symm_eq hsym]
  have hmid :
      ((b.kEnt.filterMap fun e =>
          if e.1 < b.nFree && e.2.1 < b.nFree then some (e.1, e.2.1, DyIv.point e.2.2) else none).map
        fun e => kTerm i.val j.val (e.1, e.2.1, e.2.2.mid)).sum =
      (b.kEnt.map (kTerm i.val j.val)).sum := by
    induction b.kEnt with
    | nil => simp
    | cons e es ih =>
      simp only [List.filterMap_cons, List.map_cons, List.sum_cons]
      by_cases he : e.1 < b.nFree ∧ e.2.1 < b.nFree
      · have hcond : (e.1 < b.nFree && e.2.1 < b.nFree) = true := by simp [he]
        have hmid_pt : (DyIv.point e.2.2).mid.val = e.2.2.val := by
          rw [val_mid]; simp only [DyIv.point]; ring
        simp only [hcond, ite_true, List.map_cons, List.sum_cons, ih]
        congr 1
        simp [kTerm, hmid_pt]
      · have hcond : (e.1 < b.nFree && e.2.1 < b.nFree) = false := by
          simp only [Bool.and_eq_false_iff, decide_eq_false_iff_not]; tauto
        have hzero : kTerm i.val j.val e = 0 := by
          simp only [kTerm, Prod.mk.injEq]
          have hne1 : ¬ (e.1 = i.val ∧ e.2.1 = j.val) := fun ⟨h1, h2⟩ => he ⟨h1 ▸ i.isLt, h2 ▸ j.isLt⟩
          have hne2 : ¬ (e.2.1 = i.val ∧ e.1 = j.val) := fun ⟨h1, h2⟩ => he ⟨h2 ▸ j.isLt, h1 ▸ i.isLt⟩
          simp [hne1, hne2]
        simp only [hcond, Bool.false_eq_true, ite_false, ih, hzero, zero_add]
  have hrad_nonneg :
      (0 : ℚ) ≤ ((b.kEnt.filterMap fun e =>
          if e.1 < b.nFree && e.2.1 < b.nFree then some (e.1, e.2.1, DyIv.point e.2.2) else none).map
        (radTerm i.val j.val)).sum := by
    refine List.sum_nonneg ?_
    intro q hq
    rcases List.mem_map.mp hq with ⟨e, he, rfl⟩
    rcases List.mem_filterMap.mp he with ⟨e0, _, hsome⟩
    split_ifs at hsome with hc
    · injection hsome with hsome'
      subst hsome'
      have : (DyIv.point e0.2.2).rad.val = 0 := by rw [val_rad]; simp [DyIv.point]
      simp [radTerm, this]
  simp only [kFreeMat, hmid, sub_self, abs_zero]
  exact_mod_cast hrad_nonneg

lemma list_sum_mat_apply {α : Type} {n : ℕ} (l : List α)
    (g : α → Matrix (Fin n) (Fin n) ℝ) (i j : Fin n) :
    (l.map g).sum i j = (l.map fun a => g a i j).sum := by
  induction l with
  | nil => simp
  | cons a l ih => simp [ih]

lemma symEnclosed_a0 (b : PDBundle) (ht : ∀ t ∈ b.terms, TermFacts b t) :
    SymEnclosed (a0Entries b) (tangentStiff b (uFree b)) := by
  unfold a0Entries tangentStiff
  rw [liftVec_uFree]
  refine symEnclosed_append (symEnclosed_kFree b) ?_
  refine symEnclosed_flatMap b.terms.toList _ _ fun t htm => ?_
  have htf := ht t (Array.mem_toList_iff.mp htm)
  let rowMat : ℕ → Matrix (Fin b.nFree) (Fin b.nFree) ℝ := fun r =>
    if t.dofs.getD r 0 < b.nFree then
      ((List.range t.dofs.size).map fun s =>
        if t.dofs.getD s 0 < b.nFree then
          Matrix.of fun i j : Fin b.nFree =>
            if t.dofs.getD r 0 = i.val ∧ t.dofs.getD s 0 = j.val then
              termN b t (uFull b) * ((t.g.getD (r * t.dofs.size + s) 0).val : ℝ)
            else 0
        else 0).sum
    else 0
  have hmat : termN b t (uFull b) • termGFF b t = ((List.range t.dofs.size).map rowMat).sum := by
    ext i j
    rw [list_sum_mat_apply]
    simp only [Matrix.smul_apply, smul_eq_mul, termGFF, ← List.sum_map_mul_left]
    congr 1
    refine List.map_congr_left fun r _ => ?_
    dsimp only [rowMat]
    by_cases hdx : t.dofs.getD r 0 < b.nFree
    · simp only [hdx, ite_true, list_sum_mat_apply]
      by_cases hri : t.dofs.getD r 0 = i.val
      · simp only [hri, ite_true, ← List.sum_map_mul_left]
        congr 1
        refine List.map_congr_left fun s _ => ?_
        by_cases hdy : t.dofs.getD s 0 < b.nFree
        · simp only [hdy, ite_true, Matrix.of_apply, true_and]; split_ifs <;> ring
        · have hsj : t.dofs.getD s 0 ≠ j.val := fun h => hdy (h ▸ j.isLt)
          simp only [hdy, hsj, ite_false, mul_zero, Matrix.zero_apply]
      · simp only [hri, ite_false, mul_zero]
        symm
        refine List.sum_eq_zero fun x hx => ?_
        rcases List.mem_map.mp hx with ⟨s, _, rfl⟩
        by_cases hdy : t.dofs.getD s 0 < b.nFree
        · simp only [hdy, ite_true, Matrix.of_apply, hri, false_and, ite_false]
        · simp only [hdy, ite_false, Matrix.zero_apply]
    · have hri : t.dofs.getD r 0 ≠ i.val := fun h => hdx (h ▸ i.isLt)
      simp only [hdx, hri, ite_false, mul_zero, Matrix.zero_apply]
  rw [hmat]
  refine symEnclosed_flatMap (List.range t.dofs.size) _ rowMat fun r _ => ?_
  dsimp only [rowMat]
  by_cases hdx : t.dofs.getD r 0 < b.nFree
  · simp only [hdx, ite_true]
    rw [filterMap_eq_flatMap]
    refine symEnclosed_flatMap (List.range t.dofs.size) _ _ fun s _ => ?_
    by_cases hdy : t.dofs.getD s 0 < b.nFree
    · simp only [hdy, ite_true]
      have htoList :
          (let g := t.g.getD (r * t.dofs.size + s) 0
           if g.m == 0 then none
           else if t.dofs.getD r 0 == t.dofs.getD s 0 then some (t.dofs.getD r 0, t.dofs.getD r 0, DyIv.scale g ⟨t.nLo, t.nHi⟩)
           else some (max (t.dofs.getD r 0) (t.dofs.getD s 0), min (t.dofs.getD r 0) (t.dofs.getD s 0), DyIv.scale (DyIv.dyHalf g) ⟨t.nLo, t.nHi⟩)).toList =
          (let g := t.g.getD (r * t.dofs.size + s) 0
           if g.m == 0 then []
           else if t.dofs.getD r 0 == t.dofs.getD s 0 then [(t.dofs.getD r 0, t.dofs.getD r 0, DyIv.scale g ⟨t.nLo, t.nHi⟩)]
           else [(max (t.dofs.getD r 0) (t.dofs.getD s 0), min (t.dofs.getD r 0) (t.dofs.getD s 0), DyIv.scale (DyIv.dyHalf g) ⟨t.nLo, t.nHi⟩)]) := by
        dsimp only; split_ifs <;> rfl
      rw [htoList]
      exact symEnclosed_entry (t.dofs.getD r 0) (t.dofs.getD s 0)
        (t.g.getD (r * t.dofs.size + s) 0) htf.n_mem
    · simp only [hdy, ite_false, Option.toList_none]
      intro i j; simp [symPart]
  · simp only [hdx, ite_false]
    intro i j; simp [symPart]

lemma gMulRow_val (b : PDBundle) (t : Term) (ht : TermFacts b t) (r : ℕ) :
    (((gMulRow t (fun i => b.u.getD i 0) r).val : ℚ) : ℝ) =
      ((List.range t.dofs.size).map fun s =>
        if h : t.dofs.getD s 0 < b.nTotal then
          ((t.g.getD (r * t.dofs.size + s) 0).val : ℝ) * uFull b ⟨t.dofs.getD s 0, h⟩
        else 0).sum := by
  unfold gMulRow uFull
  rw [cast_dsum_map]
  congr 1
  refine List.map_congr_left fun s hs => ?_
  have hlt := ht.dofs_lt s (List.mem_range.mp hs)
  simp only [hlt, dite_true, val_mul, Rat.cast_mul]

lemma symEnclosed_j (b : PDBundle) (ht : ∀ t ∈ b.terms, TermFacts b t) :
    SymEnclosed (jEntries b) (jacMat b) := by
  unfold jEntries jacMat
  refine symEnclosed_append (symEnclosed_a0 b ht) ?_
  refine symEnclosed_flatMap b.terms.toList _ _ fun t htm => ?_
  have htf := ht t (Array.mem_toList_iff.mp htm)
  let uAt : ℕ → Dy := fun i => b.u.getD i 0
  let r1Row : ℕ → Matrix (Fin b.nFree) (Fin b.nFree) ℝ := fun r =>
    if t.dofs.getD r 0 < b.nFree then
      let gu := gMulRow t uAt r
      if gu.m == 0 then 0
      else
        (t.elongation.map fun p =>
          if p.1 < b.nFree then
            Matrix.of fun i j : Fin b.nFree =>
              if t.dofs.getD r 0 = i.val ∧ p.1 = j.val then
                termC t * ((gu * p.2).val : ℝ)
              else 0
          else 0).sum
    else 0
  have hmat : termRank1 b t = ((List.range t.dofs.size).map r1Row).sum := by
    ext i j
    rw [list_sum_mat_apply]
    simp only [termRank1]
    have hmul : ∀ (c : ℝ) (l : List ℝ) (d : ℝ), c * l.sum * d = (l.map fun x => c * x * d).sum := by
      intro c l d
      induction l with
      | nil => simp
      | cons a rest ih => simp only [List.sum_cons, List.map_cons]; rw [← ih]; ring
    rw [hmul, List.map_map]
    congr 1
    refine List.map_congr_left fun r _ => ?_
    dsimp only [r1Row, Function.comp]
    by_cases hdx : t.dofs.getD r 0 < b.nFree
    · simp only [hdx, ite_true]
      by_cases hri : t.dofs.getD r 0 = i.val
      · simp only [hri, ite_true, ← gMulRow_val b t htf r]
        by_cases hgu0 : (gMulRow t uAt r).m = 0
        · have hv0 : (((gMulRow t uAt r).val : ℚ) : ℝ) = 0 := by simp [Dy.val, hgu0]
          simp only [uAt, hgu0, beq_self_eq_true, ite_true, hv0, mul_zero, zero_mul, Matrix.zero_apply]
        · have hguf : ((gMulRow t uAt r).m == 0) = false := beq_false_of_ne hgu0
          simp only [hguf, Bool.false_eq_true, ite_false, list_sum_mat_apply, ← List.sum_map_mul_left]
          congr 1
          refine List.map_congr_left fun p _ => ?_
          by_cases hdy : p.1 < b.nFree
          · simp only [hdy, ite_true, Matrix.of_apply, true_and, val_mul, Rat.cast_mul, uAt]
            split_ifs <;> ring
          · have hpj : p.1 ≠ j.val := fun h => hdy (h ▸ j.isLt)
            simp only [hdy, hpj, ite_false, mul_zero, Matrix.zero_apply]
      · simp only [hri, ite_false, mul_zero, zero_mul]
        symm
        by_cases hgu0 : (gMulRow t uAt r).m = 0
        · simp only [hgu0, beq_self_eq_true, ite_true, Matrix.zero_apply]
        · have hguf : ((gMulRow t uAt r).m == 0) = false := beq_false_of_ne hgu0
          simp only [hguf, Bool.false_eq_true, ite_false, list_sum_mat_apply]
          refine List.sum_eq_zero fun x hx => ?_
          rcases List.mem_map.mp hx with ⟨p, _, rfl⟩
          by_cases hdy : p.1 < b.nFree
          · simp only [hdy, ite_true, Matrix.of_apply, hri, false_and, ite_false]
          · simp only [hdy, ite_false, Matrix.zero_apply]
    · have hri : t.dofs.getD r 0 ≠ i.val := fun h => hdx (h ▸ i.isLt)
      simp only [hdx, hri, ite_false, mul_zero, zero_mul, Matrix.zero_apply]
  rw [hmat]
  refine symEnclosed_flatMap (List.range t.dofs.size) _ r1Row fun r _ => ?_
  dsimp only [r1Row]
  set gu := gMulRow t uAt r
  set dx := t.dofs.getD r 0
  by_cases hdx : dx < b.nFree
  · simp only [hdx, ite_true]
    by_cases hgu0 : gu.m = 0
    · simp only [hgu0, beq_self_eq_true, ite_true]
      intro i j; simp [symPart]
    · have hguf : (gu.m == 0) = false := beq_false_of_ne hgu0
      simp only [hguf, Bool.false_eq_true, ite_false]
      let optF : ℕ × Dy → Option (ℕ × ℕ × DyIv) := fun p =>
        if p.1 < b.nFree then
          let v := gu * p.2
          if v.m == 0 then none
          else if dx == p.1 then some (dx, dx, DyIv.scale v ⟨t.cLo, t.cHi⟩)
          else some (max dx p.1, min dx p.1, DyIv.scale (DyIv.dyHalf v) ⟨t.cLo, t.cHi⟩)
        else none
      let matG : ℕ × Dy → Matrix (Fin b.nFree) (Fin b.nFree) ℝ := fun p =>
        if p.1 < b.nFree then
          Matrix.of fun i j : Fin b.nFree =>
            if dx = i.val ∧ p.1 = j.val then termC t * ((gu * p.2).val : ℝ) else 0
        else 0
      change SymEnclosed (t.elongation.filterMap optF) (t.elongation.map matG).sum
      rw [filterMap_eq_flatMap]
      refine symEnclosed_flatMap t.elongation (fun p => (optF p).toList) matG fun p _ => ?_
      dsimp only [optF, matG]
      by_cases hdy : p.1 < b.nFree
      · simp only [hdy, ite_true]
        have htoList :
            (let v := gu * p.2
             if v.m == 0 then none
             else if dx == p.1 then some (dx, dx, DyIv.scale v ⟨t.cLo, t.cHi⟩)
             else some (max dx p.1, min dx p.1, DyIv.scale (DyIv.dyHalf v) ⟨t.cLo, t.cHi⟩)).toList =
            (let v := gu * p.2
             if v.m == 0 then []
             else if dx == p.1 then [(dx, dx, DyIv.scale v ⟨t.cLo, t.cHi⟩)]
             else [(max dx p.1, min dx p.1, DyIv.scale (DyIv.dyHalf v) ⟨t.cLo, t.cHi⟩)]) := by
          dsimp only; split_ifs <;> rfl
        rw [htoList]
        exact symEnclosed_entry dx p.1 (gu * p.2) htf.c_mem
      · simp only [hdy, ite_false, Option.toList_none]
        intro i j; simp [symPart]
  · simp only [hdx, ite_false]
    intro i j; simp [symPart]

lemma a0Entries_range (b : PDBundle) :
    ∀ e ∈ a0Entries b, e.1 < b.nFree ∧ e.2.1 < b.nFree := by
  intro e he
  unfold a0Entries at he
  dsimp +zeta at he
  rcases List.mem_append.mp he with hk | hkg
  · rcases List.mem_filterMap.mp hk with ⟨e0, _, hs⟩
    split_ifs at hs with hc
    · injection hs with hs'; subst hs'
      simp only [Bool.and_eq_true, decide_eq_true_eq] at hc
      exact hc
  · rcases List.mem_flatMap.mp hkg with ⟨t, _, hr⟩
    rcases List.mem_flatMap.mp hr with ⟨r, _, hs⟩
    split_ifs at hs with hdx
    · rcases List.mem_filterMap.mp hs with ⟨s, _, hsome⟩
      by_cases hdy : t.dofs.getD s 0 < b.nFree
      · simp only [hdy, ite_true] at hsome
        split_ifs at hsome with _ _
        · injection hsome with hsome'; subst hsome'; exact ⟨hdx, hdx⟩
        · injection hsome with hsome'; subst hsome'
          exact ⟨max_lt hdx hdy, lt_of_le_of_lt (min_le_left _ _) hdx⟩
      · simp only [hdy, ite_false] at hsome; simp at hsome
    · simp at hs

lemma jEntries_range (b : PDBundle) :
    ∀ e ∈ jEntries b, e.1 < b.nFree ∧ e.2.1 < b.nFree := by
  intro e he
  unfold jEntries at he
  dsimp +zeta at he
  rcases List.mem_append.mp he with ha | hr1
  · exact a0Entries_range b e ha
  · rcases List.mem_flatMap.mp hr1 with ⟨t, _, hr⟩
    rcases List.mem_flatMap.mp hr with ⟨r, _, hp⟩
    split_ifs at hp with hdx hgu
    · simp at hp
    · rcases List.mem_filterMap.mp hp with ⟨p, _, hsome⟩
      by_cases hdy : p.1 < b.nFree
      · simp only [hdy, ite_true] at hsome
        split_ifs at hsome with _ _
        · injection hsome with hsome'; subst hsome'; exact ⟨hdx, hdx⟩
        · injection hsome with hsome'; subst hsome'
          exact ⟨max_lt hdx hdy, lt_of_le_of_lt (min_le_left _ _) hdx⟩
      · simp only [hdy, ite_false] at hsome; simp at hsome
    · simp at hp

/-! ### Newton-step residual soundness (`newtonResIv`) -/

lemma getD_addIvAt (w : Array DyIv) (i t : ℕ) (v : DyIv) (ht : t < w.size) :
    (addIvAt w i v).getD t 0 = if i = t then DyIv.add (w.getD t 0) v else w.getD t 0 := by
  unfold addIvAt
  have hsz : (w.modify i (fun a => DyIv.add a v)).size = w.size := Array.size_modify ..
  simp only [Array.getD_eq_getD_getElem?, Array.getElem?_eq_getElem ht,
    Array.getElem?_eq_getElem (hsz.symm ▸ ht), Option.getD_some, Array.getElem_modify]

lemma foldl_addIvAt_mem {α : Type} {n : ℕ} (l : List α)
    (step : Array DyIv → α → Array DyIv)
    (c : ℕ → α → ℝ)
    (hstep : ∀ (w : Array DyIv) (a : α), a ∈ l → w.size = n →
      (step w a).size = n ∧
      ∀ (t : ℕ), t < n → ∀ (x : ℝ), DyIv.mem x (w.getD t 0) →
        DyIv.mem (x + c t a) ((step w a).getD t 0)) :
    ∀ (w : Array DyIv) (_ : w.size = n),
      (l.foldl step w).size = n ∧
      ∀ (t : ℕ), t < n → ∀ (x : ℝ), DyIv.mem x (w.getD t 0) →
        DyIv.mem (x + (l.map (c t)).sum) ((l.foldl step w).getD t 0) := by
  induction l with
  | nil =>
    intro w hw
    exact ⟨hw, fun t _ x hx => by simpa using hx⟩
  | cons a l ih =>
    intro w hw
    have hs := hstep w a (List.mem_cons_self ..) hw
    have hr := ih (fun w' a' ha' => hstep w' a' (List.mem_cons_of_mem _ ha')) (step w a) hs.1
    refine ⟨hr.1, fun t ht x hx => ?_⟩
    simp only [List.foldl_cons, List.map_cons, List.sum_cons]
    have h1 := hr.2 t ht (x + c t a) (hs.2 t ht x hx)
    rwa [add_assoc] at h1

lemma elongFreeDot_val (b : PDBundle) (t : Term) :
    (((elongFreeDot b.nFree t b.d).val : ℚ) : ℝ) = termElongFree b t (dVec b) := by
  unfold elongFreeDot termElongFree dVec
  rw [cast_dsum_map]
  congr 1
  refine List.map_congr_left fun p _ => ?_
  by_cases hp : p.1 < b.nFree
  · simp [hp, val_mul]
  · simp [hp]

lemma gMulRow_uMinusD_val (b : PDBundle) (t : Term) (ht : TermFacts b t) (r : ℕ) :
    (((gMulRow t (uMinusD b) r).val : ℚ) : ℝ) =
      ((List.range t.dofs.size).map fun s =>
        if h : t.dofs.getD s 0 < b.nTotal then
          ((t.g.getD (r * t.dofs.size + s) 0).val : ℝ) * (uFull b - liftDelta b (dVec b)) ⟨t.dofs.getD s 0, h⟩
        else 0).sum := by
  unfold gMulRow uMinusD uFull liftDelta dVec
  rw [cast_dsum_map]
  congr 1
  refine List.map_congr_left fun s hs => ?_
  have hlt := ht.dofs_lt s (List.mem_range.mp hs)
  simp only [hlt, dite_true, Pi.sub_apply, val_mul, Rat.cast_mul]
  by_cases hf : t.dofs.getD s 0 < b.nFree
  · simp only [hf, dite_true, ite_true, val_sub, Rat.cast_sub]
  · simp only [hf, dite_false, ite_false, sub_zero]

lemma newtonResIv_mem (b : PDBundle) (hfn : b.nFree ≤ b.nTotal)
    (hkr : ∀ e ∈ b.kEnt, e.1 < b.nTotal ∧ e.2.1 < b.nTotal)
    (ht : ∀ t ∈ b.terms, TermFacts b t) (i : Fin b.nFree) :
    DyIv.mem ((pdeltaRes b hfn (uFree b) - jacMat b *ᵥ dVec b) i)
      ((newtonResIv b).getD i.val 0) := by
  let umR : Fin b.nTotal → ℝ := uFull b - liftDelta b (dVec b)
  have hum_eq : ∀ j : Fin b.nTotal, (((uMinusD b j.val).val : ℚ) : ℝ) = umR j := by
    intro j
    unfold uMinusD umR uFull liftDelta dVec
    simp only [Pi.sub_apply]
    by_cases hj : j.val < b.nFree
    · simp [hj, val_sub]
    · simp [hj]
  let init : Array DyIv := Array.ofFn (n := b.nFree) fun k => DyIv.point (-(b.f.getD k.val 0))
  have hinit_sz : init.size = b.nFree := by simp [init]
  have hinit_mem : ∀ k : Fin b.nFree, DyIv.mem (-fVec b k) (init.getD k.val 0) := by
    intro k
    simp only [init, fVec, Array.getD_eq_getD_getElem?, Array.getElem?_ofFn, k.isLt, dite_true,
      Option.getD_some]
    simpa [val_neg, Rat.cast_neg] using DyIv.mem_point (-(b.f.getD k.val 0))
  let stepK : Array DyIv → ℕ × ℕ × Dy → Array DyIv := fun w e =>
    let w := if e.1 < b.nFree then addIvAt w e.1 (DyIv.point (e.2.2 * uMinusD b e.2.1)) else w
    if e.1 == e.2.1 then w
    else if e.2.1 < b.nFree then addIvAt w e.2.1 (DyIv.point (e.2.2 * uMinusD b e.1)) else w
  let cK : ℕ → ℕ × ℕ × Dy → ℝ := fun k e =>
    (if e.1 = k then (e.2.2.val : ℝ) * ((uMinusD b e.2.1).val : ℝ) else 0) +
    (if e.1 = e.2.1 then 0 else if e.2.1 = k then (e.2.2.val : ℝ) * ((uMinusD b e.1).val : ℝ) else 0)
  have hK := foldl_addIvAt_mem (n := b.nFree) b.kEnt stepK cK (by
    intro w e _ hw
    let w1 := if e.1 < b.nFree then addIvAt w e.1 (DyIv.point (e.2.2 * uMinusD b e.2.1)) else w
    have hw1 : w1.size = b.nFree := by
      dsimp only [w1]; split_ifs
      · simpa [addIvAt] using hw
      · exact hw
    have hw2 : (stepK w e).size = b.nFree := by
      dsimp only [stepK]
      change (if e.1 == e.2.1 then w1 else if e.2.1 < b.nFree then addIvAt w1 e.2.1 _ else w1).size = b.nFree
      split_ifs
      · exact hw1
      · simpa [addIvAt] using hw1
      · exact hw1
    refine ⟨hw2, fun k hk x hx => ?_⟩
    have hm1 : DyIv.mem (x + if e.1 = k then (e.2.2.val : ℝ) * ((uMinusD b e.2.1).val : ℝ) else 0) (w1.getD k 0) := by
      dsimp only [w1]
      by_cases he1 : e.1 < b.nFree
      · simp only [he1, ite_true]
        rw [getD_addIvAt w e.1 k _ (hw.symm ▸ hk)]
        by_cases hteq : e.1 = k
        · simp only [hteq, ite_true]
          simpa [val_mul, Rat.cast_mul] using DyIv.mem_add hx (DyIv.mem_point (e.2.2 * uMinusD b e.2.1))
        · simp only [hteq, ite_false, add_zero]; exact hx
      · have hteq : e.1 ≠ k := fun h => he1 (h ▸ hk)
        simp only [he1, hteq, ite_false, add_zero]; exact hx
    dsimp only [stepK, cK]
    change DyIv.mem _ ((if e.1 == e.2.1 then w1 else if e.2.1 < b.nFree then addIvAt w1 e.2.1 _ else w1).getD k 0)
    by_cases heq : e.1 = e.2.1
    · simp only [heq, beq_self_eq_true, ite_true, add_zero]
      simpa [heq] using hm1
    · have hbf : (e.1 == e.2.1) = false := beq_false_of_ne heq
      simp only [hbf, heq, Bool.false_eq_true, ite_false]
      by_cases he2 : e.2.1 < b.nFree
      · simp only [he2, ite_true]
        rw [getD_addIvAt w1 e.2.1 k _ (hw1.symm ▸ hk)]
        by_cases hteq2 : e.2.1 = k
        · simp only [eq_true hteq2, ite_true]
          rw [← add_assoc]
          simpa [val_mul, Rat.cast_mul] using DyIv.mem_add hm1 (DyIv.mem_point (e.2.2 * uMinusD b e.1))
        · simp only [eq_false hteq2, ite_false, add_zero]; exact hm1
      · have hteq2 : e.2.1 ≠ k := fun h => he2 (h ▸ hk)
        simp only [he2, hteq2, ite_false, add_zero]; exact hm1) init hinit_sz
  let stepT : Array DyIv → Term → Array DyIv := fun w t =>
    (List.range t.dofs.size).foldl (fun w r =>
      let dx := t.dofs.getD r 0
      if dx < b.nFree then
        let gUm := gMulRow t (uMinusD b) r
        let gu := gMulRow t (fun j => b.u.getD j 0) r
        let td := elongFreeDot b.nFree t b.d
        addIvAt w dx (DyIv.sub (DyIv.scale gUm ⟨t.nLo, t.nHi⟩) (DyIv.scale (td * gu) ⟨t.cLo, t.cHi⟩))
      else w) w
  let cT : ℕ → Term → ℝ := fun k t =>
    ((List.range t.dofs.size).map fun r =>
      if t.dofs.getD r 0 = k then
        termN b t (uFull b) * ((gMulRow t (uMinusD b) r).val : ℝ) -
          termC t * (((elongFreeDot b.nFree t b.d).val : ℝ) *
            ((gMulRow t (fun j => b.u.getD j 0) r).val : ℝ))
      else 0).sum
  have hT := foldl_addIvAt_mem (n := b.nFree) b.terms.toList stepT cT (by
    intro w t htm hw
    have htf := ht t (Array.mem_toList_iff.mp htm)
    let stepR : Array DyIv → ℕ → Array DyIv := fun w r =>
      let dx := t.dofs.getD r 0
      if dx < b.nFree then
        let gUm := gMulRow t (uMinusD b) r
        let gu := gMulRow t (fun j => b.u.getD j 0) r
        let td := elongFreeDot b.nFree t b.d
        addIvAt w dx (DyIv.sub (DyIv.scale gUm ⟨t.nLo, t.nHi⟩) (DyIv.scale (td * gu) ⟨t.cLo, t.cHi⟩))
      else w
    let cR : ℕ → ℕ → ℝ := fun k r =>
      if t.dofs.getD r 0 = k then
        termN b t (uFull b) * ((gMulRow t (uMinusD b) r).val : ℝ) -
          termC t * (((elongFreeDot b.nFree t b.d).val : ℝ) *
            ((gMulRow t (fun j => b.u.getD j 0) r).val : ℝ))
      else 0
    have hR := foldl_addIvAt_mem (n := b.nFree) (List.range t.dofs.size) stepR cR (by
      intro w' r _ hw'
      have hsz' : (stepR w' r).size = b.nFree := by
        dsimp only [stepR]; split_ifs
        · simpa [addIvAt] using hw'
        · exact hw'
      refine ⟨hsz', fun k hk x hx => ?_⟩
      dsimp only [stepR, cR]
      by_cases hdx : t.dofs.getD r 0 < b.nFree
      · simp only [hdx, ite_true]
        rw [getD_addIvAt w' (t.dofs.getD r 0) k _ (hw'.symm ▸ hk)]
        by_cases hreq : t.dofs.getD r 0 = k
        · simp only [hreq, ite_true]
          have hmN : DyIv.mem (((gMulRow t (uMinusD b) r).val : ℝ) * termN b t (uFull b))
              (DyIv.scale (gMulRow t (uMinusD b) r) ⟨t.nLo, t.nHi⟩) :=
            DyIv.mem_scale _ htf.n_mem
          have hmC : DyIv.mem ((((elongFreeDot b.nFree t b.d * gMulRow t (fun j => b.u.getD j 0) r).val : ℝ)) * termC t)
              (DyIv.scale (elongFreeDot b.nFree t b.d * gMulRow t (fun j => b.u.getD j 0) r) ⟨t.cLo, t.cHi⟩) :=
            DyIv.mem_scale _ htf.c_mem
          have hmSub := DyIv.mem_add hx (DyIv.mem_sub hmN hmC)
          have heq_val :
              x + (termN b t (uFull b) * ((gMulRow t (uMinusD b) r).val : ℝ) -
                termC t * (((elongFreeDot b.nFree t b.d).val : ℝ) *
                  ((gMulRow t (fun j => b.u.getD j 0) r).val : ℝ))) =
              x + (((gMulRow t (uMinusD b) r).val : ℝ) * termN b t (uFull b) -
                (((elongFreeDot b.nFree t b.d * gMulRow t (fun j => b.u.getD j 0) r).val : ℝ)) * termC t) := by
            simp only [val_mul, Rat.cast_mul]; ring
          rwa [heq_val]
        · simp only [hreq, ite_false, add_zero]; exact hx
      · have hreq : t.dofs.getD r 0 ≠ k := fun h => hdx (h ▸ hk)
        simp only [hdx, hreq, ite_false, add_zero]; exact hx) w hw
    exact hR) (b.kEnt.foldl stepK init) hK.1
  have hmem_all := hT.2 i.val i.isLt (-fVec b i + (b.kEnt.map (cK i.val)).sum)
    (hK.2 i.val i.isLt (-fVec b i) (hinit_mem i))
  have hfold_eq : newtonResIv b = b.terms.toList.foldl stepT (b.kEnt.foldl stepK init) := by
    unfold newtonResIv
    rw [← Array.foldl_toList]
  rw [hfold_eq]
  -- Show the exact real value matches (-fVec b i + Σ cK + Σ cT)
  have hK_eq : (b.kEnt.map (cK i.val)).sum =
      (kFullMat b *ᵥ umR) ⟨i.val, lt_of_lt_of_le i.isLt hfn⟩ := by
    simp only [Matrix.mulVec, dotProduct, kFullMat]
    have hq :
        ∑ j : Fin b.nTotal, (((b.kEnt.map (kTerm i.val j.val)).sum : ℚ) : ℝ) * umR j =
        (b.kEnt.map fun e => ∑ j : Fin b.nTotal, (kTerm i.val j.val e : ℝ) * umR j).sum := by
      have hcast : ∀ j : Fin b.nTotal,
          (((b.kEnt.map (kTerm i.val j.val)).sum : ℚ) : ℝ) * umR j =
          (b.kEnt.map fun e => (kTerm i.val j.val e : ℝ) * umR j).sum := by
        intro j
        rw [Rat.cast_list_sum, List.map_map, ← List.sum_map_mul_right]
        rfl
      simp_rw [hcast]
      exact list_sum_finset_real b.kEnt (fun j e => (kTerm i.val j.val e : ℝ) * umR j)
    rw [hq]
    congr 1
    refine List.map_congr_left fun e he => ?_
    obtain ⟨a, c, v⟩ := e
    have ha := (hkr (a, c, v) he).1
    have hc := (hkr (a, c, v) he).2
    simp only at ha hc
    have hsplit : ∀ j : Fin b.nTotal, (kTerm i.val j.val (a, c, v) : ℝ) * umR j =
        (if c = j.val then (if a = i.val then (v.val : ℝ) * umR j else 0) else 0) +
        (if a = j.val then (if a = c then 0 else if c = i.val then (v.val : ℝ) * umR j else 0) else 0) := by
      intro j
      unfold kTerm
      simp only [Prod.mk.injEq]
      split_ifs <;> first | (exfalso; omega) | (push_cast; ring)
    simp only [hsplit, Finset.sum_add_distrib]
    have hs1 : ∑ j : Fin b.nTotal, (if c = j.val then if a = i.val then (v.val : ℝ) * umR j else 0 else 0) =
        if a = i.val then (v.val : ℝ) * umR ⟨c, hc⟩ else 0 := by
      rw [Finset.sum_eq_single ⟨c, hc⟩]
      · simp
      · intro j _ hj; have : c ≠ j.val := fun h => hj (Fin.ext h.symm); simp [this]
      · simp
    have hs2 : ∑ j : Fin b.nTotal, (if a = j.val then if a = c then 0 else if c = i.val then (v.val : ℝ) * umR j else 0 else 0) =
        if a = c then 0 else if c = i.val then (v.val : ℝ) * umR ⟨a, ha⟩ else 0 := by
      rw [Finset.sum_eq_single ⟨a, ha⟩]
      · simp
      · intro j _ hj; have : a ≠ j.val := fun h => hj (Fin.ext h.symm); simp [this]
      · simp
    rw [hs1, hs2, ← hum_eq ⟨c, hc⟩, ← hum_eq ⟨a, ha⟩]
  have hT_eq : (b.terms.toList.map (cT i.val)).sum =
      (b.terms.toList.map fun t =>
        termN b t (uFull b) * (termGMat b t *ᵥ umR) ⟨i.val, lt_of_lt_of_le i.isLt hfn⟩ -
          (termRank1 b t *ᵥ dVec b) i).sum := by
    congr 1
    refine List.map_congr_left fun t htm => ?_
    have htf := ht t (Array.mem_toList_iff.mp htm)
    rw [termGMat_mulVec_eq_sum, termRank1_mulVec b hfn t (dVec b) i, termGMat_mulVec_eq_sum]
    dsimp only [cT]
    have hsub :
        ((List.range t.dofs.size).map fun r =>
          if t.dofs.getD r 0 = i.val then
            termN b t (uFull b) * ((gMulRow t (uMinusD b) r).val : ℝ) -
              termC t * (((elongFreeDot b.nFree t b.d).val : ℝ) *
                ((gMulRow t (fun j => b.u.getD j 0) r).val : ℝ))
          else 0).sum =
        ((List.range t.dofs.size).map fun r =>
          if t.dofs.getD r 0 = i.val then
            termN b t (uFull b) * ((gMulRow t (uMinusD b) r).val : ℝ)
          else 0).sum -
        ((List.range t.dofs.size).map fun r =>
          if t.dofs.getD r 0 = i.val then
            termC t * (((elongFreeDot b.nFree t b.d).val : ℝ) *
              ((gMulRow t (fun j => b.u.getD j 0) r).val : ℝ))
          else 0).sum := by
      induction (List.range t.dofs.size) with
      | nil => simp
      | cons r rs ih =>
        simp only [List.map_cons, List.sum_cons, ih]
        split_ifs <;> ring
    rw [hsub, elongFreeDot_val]
    congr 1
    · rw [← List.sum_map_mul_left]
      congr 1
      refine List.map_congr_left fun r _ => ?_
      split_ifs with hri
      · rw [gMulRow_uMinusD_val b t htf r]
      · ring
    · rw [← List.sum_map_mul_left]
      congr 1
      refine List.map_congr_left fun r _ => ?_
      split_ifs with hri
      · rw [gMulRow_val b t htf r]; ring
      · ring
  have hval :
      (pdeltaRes b hfn (uFree b) - jacMat b *ᵥ dVec b) i =
      -fVec b i + (b.kEnt.map (cK i.val)).sum + (b.terms.toList.map (cT i.val)).sum := by
    rw [hK_eq, hT_eq]
    simp only [Pi.sub_apply, pdeltaRes, jacMat, tangentStiff, liftVec_uFree,
      Matrix.add_mulVec, list_sum_mulVec, list_sum_fin_apply, Matrix.smul_mulVec,
      Pi.smul_apply, smul_eq_mul, Pi.add_apply]
    have hk_sub :
        (kFullMat b *ᵥ umR) ⟨i.val, lt_of_lt_of_le i.isLt hfn⟩ =
        (kFullMat b *ᵥ uFull b) ⟨i.val, lt_of_lt_of_le i.isLt hfn⟩ - (kFreeMat b *ᵥ dVec b) i := by
      dsimp only [umR]
      rw [Matrix.mulVec_sub, Pi.sub_apply, kFullMat_mulVec_liftDelta b hfn (dVec b) i]
    have hts_sub :
        (b.terms.toList.map fun t =>
          termN b t (uFull b) * (termGMat b t *ᵥ umR) ⟨i.val, lt_of_lt_of_le i.isLt hfn⟩ -
            (termRank1 b t *ᵥ dVec b) i).sum =
        (b.terms.toList.map fun t =>
          termN b t (uFull b) * (termGMat b t *ᵥ uFull b) ⟨i.val, lt_of_lt_of_le i.isLt hfn⟩).sum -
        (b.terms.toList.map fun t => termN b t (uFull b) * (termGFF b t *ᵥ dVec b) i).sum -
        (b.terms.toList.map fun t => (termRank1 b t *ᵥ dVec b) i).sum := by
      induction b.terms.toList with
      | nil => simp
      | cons t ts ih =>
        simp only [List.map_cons, List.sum_cons, ih]
        dsimp only [umR]
        rw [Matrix.mulVec_sub, Pi.sub_apply, termGMat_mulVec_liftDelta b hfn t (dVec b) i]
        ring
    rw [hk_sub, hts_sub]
    ring
  rwa [hval]

lemma newtonStepOk_sound (b : PDBundle) (hfn : b.nFree ≤ b.nTotal)
    (hkr : ∀ e ∈ b.kEnt, e.1 < b.nTotal ∧ e.2.1 < b.nTotal)
    (ht : ∀ t ∈ b.terms, TermFacts b t)
    (hμ0 : (0 : ℝ) < b.mu.val)
    (hcoerc : ∀ x : Fin b.nFree → ℝ, (b.mu.val : ℝ) * (x ⬝ᵥ x) ≤ x ⬝ᵥ (jacMat b *ᵥ x))
    (hstep : newtonStepOk b = true) :
    ∀ x : Fin b.nFree → ℝ, jacMat b *ᵥ x = pdeltaRes b hfn (uFree b) →
      vnorm x ≤ (b.eta.val : ℝ) := by
  simp only [newtonStepOk, Bool.and_eq_true] at hstep
  obtain ⟨⟨⟨hdn0, hd2⟩, hrem0⟩, he2⟩ := hstep
  have hdn_nn : (0 : ℝ) ≤ b.dn.val := by exact_mod_cast (Dy.nonneg_iff _).mp hdn0
  have hrem_nn : (0 : ℝ) ≤ (b.eta.val : ℝ) - (b.dn.val : ℝ) := by
    have := (Dy.nonneg_iff _).mp hrem0
    rw [val_sub] at this
    exact_mod_cast this
  have hd_le : vnorm (dVec b) ≤ (b.dn.val : ℝ) := by
    have hsq : ∑ i : Fin b.nFree, (dVec b i) ^ 2 ≤ (b.dn.val : ℝ) ^ 2 := by
      have hq := (Dy.le_iff _ _).mp hd2
      rw [dNorm2, val_dsum, List.map_map, val_mul] at hq
      have hr : (((List.range b.nFree).map fun i => (b.d.getD i 0 * b.d.getD i 0).val).sum : ℝ) ≤
          ((b.dn.val * b.dn.val : ℚ) : ℝ) := by exact_mod_cast hq
      rw [list_range_sum] at hr
      push_cast at hr
      convert hr using 1
      · refine Finset.sum_congr rfl fun i _ => ?_
        simp [dVec, val_mul, sq]
      · ring
    calc vnorm (dVec b) = Real.sqrt (∑ i : Fin b.nFree, (dVec b i) ^ 2) := rfl
      _ ≤ Real.sqrt ((b.dn.val : ℝ) ^ 2) := Real.sqrt_le_sqrt hsq
      _ = (b.dn.val : ℝ) := Real.sqrt_sq hdn_nn
  have he_le : vnorm (pdeltaRes b hfn (uFree b) - jacMat b *ᵥ dVec b) / (b.mu.val : ℝ) ≤
      (b.eta.val : ℝ) - (b.dn.val : ℝ) := by
    have hsq : ∑ i : Fin b.nFree, ((pdeltaRes b hfn (uFree b) - jacMat b *ᵥ dVec b) i) ^ 2 ≤
        (((b.eta.val : ℝ) - (b.dn.val : ℝ)) * (b.mu.val : ℝ)) ^ 2 := by
      have h1 : ∑ i : Fin b.nFree, ((pdeltaRes b hfn (uFree b) - jacMat b *ᵥ dVec b) i) ^ 2 ≤
          ∑ i : Fin b.nFree, (((newtonResIv b).getD i.val 0).mag.val : ℝ) ^ 2 := by
        refine Finset.sum_le_sum fun i _ => ?_
        have hm := DyIv.abs_le_mag (newtonResIv_mem b hfn hkr ht i)
        rw [← sq_abs ((pdeltaRes b hfn (uFree b) - jacMat b *ᵥ dVec b) i)]
        exact sq_le_sq' (by linarith [abs_nonneg ((pdeltaRes b hfn (uFree b) - jacMat b *ᵥ dVec b) i)]) hm
      have hq := (Dy.le_iff _ _).mp he2
      rw [newtonResNorm2, val_dsum, List.map_map, val_mul, val_mul, val_sub] at hq
      have hr :
          (((List.range b.nFree).map fun i =>
            (((newtonResIv b).getD i 0).mag * ((newtonResIv b).getD i 0).mag).val).sum : ℝ) ≤
          ((((b.eta.val - b.dn.val) * b.mu.val) * ((b.eta.val - b.dn.val) * b.mu.val) : ℚ) : ℝ) := by
        exact_mod_cast hq
      rw [list_range_sum] at hr
      push_cast at hr
      have hsum_eq :
          ∑ i : Fin b.nFree, (((newtonResIv b).getD i.val 0).mag.val : ℝ) ^ 2 =
          ∑ i : Fin b.nFree, ((((newtonResIv b).getD i.val 0).mag * ((newtonResIv b).getD i.val 0).mag).val : ℝ) := by
        refine Finset.sum_congr rfl fun i _ => ?_
        simp [val_mul, sq]
      linarith [h1, hsum_eq, hr]
    exact sqrt_div_le_of_sq_le hμ0 hrem_nn hsq
  intro x hJx
  have hbound := (pdelta_coercive_jacobian_norm_bound (jacMat b) hμ0 hcoerc).2
    x (dVec b) (pdeltaRes b hfn (uFree b)) hJx
  simp only [← vnorm_sq_eq_dot, Real.sqrt_sq (vnorm_nonneg _)] at hbound
  linarith [hbound, hd_le, he_le]

/-! ### Quadratic curvature bound `‖q(x, y)‖₂ ≤ β ‖x‖₂ ‖y‖₂` -/

lemma vnorm_add_le' {n : ℕ} (x y : Fin n → ℝ) : vnorm (x + y) ≤ vnorm x + vnorm y := by
  simp only [vnorm_eq_euclidean, WithLp.toLp_add]
  exact norm_add_le _ _

lemma vnorm_smul' {n : ℕ} (c : ℝ) (x : Fin n → ℝ) : vnorm (c • x) = |c| * vnorm x := by
  simp only [vnorm_eq_euclidean, WithLp.toLp_smul, norm_smul, Real.norm_eq_abs]

lemma vnorm_list_sum_le' {n : ℕ} {α : Type} (l : List α) (g : α → Fin n → ℝ) :
    vnorm (l.map g).sum ≤ (l.map fun a => vnorm (g a)).sum := by
  induction l with
  | nil =>
    simp only [List.map_nil, List.sum_nil]
    exact le_of_eq (vnorm_eq_zero.mpr rfl)
  | cons a l ih =>
    simp only [List.map_cons, List.sum_cons]
    exact (vnorm_add_le' _ _).trans (add_le_add le_rfl ih)

lemma term_local_bound (b : PDBundle) (t : Term) (ht : TermFacts b t)
    (x y : Fin b.nFree → ℝ) :
    vnorm ((termC t * termElongFree b t x) • (termGFF b t *ᵥ y)) ≤
      (t.w.val : ℝ) *
        Real.sqrt (∑ r : Fin t.dofs.size,
          if h : t.dofs.getD r.val 0 < b.nFree then x ⟨t.dofs.getD r.val 0, h⟩ ^ 2 else 0) *
        Real.sqrt (∑ r : Fin t.dofs.size,
          if h : t.dofs.getD r.val 0 < b.nFree then y ⟨t.dofs.getD r.val 0, h⟩ ^ 2 else 0) := by
  set xLocSq : ℝ := ∑ r : Fin t.dofs.size,
    if h : t.dofs.getD r.val 0 < b.nFree then x ⟨t.dofs.getD r.val 0, h⟩ ^ 2 else 0
  set yLocSq : ℝ := ∑ r : Fin t.dofs.size,
    if h : t.dofs.getD r.val 0 < b.nFree then y ⟨t.dofs.getD r.val 0, h⟩ ^ 2 else 0
  have hxLoc_nn : 0 ≤ xLocSq := Finset.sum_nonneg fun r _ => by split_ifs <;> positivity
  have hyLoc_nn : 0 ≤ yLocSq := Finset.sum_nonneg fun r _ => by split_ifs <;> positivity
  -- 1. |termC t| ≤ (DyIv.mag ⟨cLo, cHi⟩).val
  have hc_abs : |termC t| ≤ ((DyIv.mag ⟨t.cLo, t.cHi⟩).val : ℝ) := DyIv.abs_le_mag ht.c_mem
  -- 2. (termElongFree b t x)^2 ≤ tFreeNorm2 * xLocSq
  have helong_eq :
      termElongFree b t x =
      ∑ r : Fin t.dofs.size,
        if h : t.dofs.getD r.val 0 < b.nFree then
          ((tCoef t (t.dofs.getD r.val 0)).val : ℝ) * x ⟨t.dofs.getD r.val 0, h⟩
        else 0 := by
    unfold termElongFree tCoef
    have hterm : ∀ r : Fin t.dofs.size,
        (if h : t.dofs.getD r.val 0 < b.nFree then
          (((dsum (t.elongation.map fun p => if p.1 == t.dofs.getD r.val 0 then p.2 else 0)).val : ℚ) : ℝ) *
            x ⟨t.dofs.getD r.val 0, h⟩
        else 0) =
        (t.elongation.map fun p =>
          if h : t.dofs.getD r.val 0 < b.nFree then
            if p.1 = t.dofs.getD r.val 0 then (p.2.val : ℝ) * x ⟨t.dofs.getD r.val 0, h⟩ else 0
          else 0).sum := by
      intro r
      by_cases hr : t.dofs.getD r.val 0 < b.nFree
      · simp only [hr, dite_true, cast_dsum_map, ← List.sum_map_mul_right]
        congr 1
        refine List.map_congr_left fun p _ => ?_
        by_cases hpe : p.1 = t.dofs.getD r.val 0
        · simp only [hpe, beq_self_eq_true, ite_true]
        · have hbf : (p.1 == t.dofs.getD r.val 0) = false := beq_false_of_ne hpe
          simp only [hpe, hbf, Bool.false_eq_true, ite_false, Dy.val_zero, Rat.cast_zero, zero_mul]
      · simp only [hr, dite_false]
        symm
        refine List.sum_eq_zero fun z hz => ?_
        rcases List.mem_map.mp hz with ⟨_, _, rfl⟩; rfl
    simp_rw [hterm]
    rw [list_sum_finset_real]
    congr 1
    refine List.map_congr_left fun p hp => ?_
    by_cases hpf : p.1 < b.nFree
    · simp only [hpf, dite_true]
      obtain ⟨r0, hr0, heq⟩ := ht.elong_free_mem p hp hpf
      rw [Finset.sum_eq_single ⟨r0, hr0⟩]
      · simp only [heq, hpf, dite_true, ite_true]
      · intro r _ hne
        have hne_val : p.1 ≠ t.dofs.getD r.val 0 := fun h =>
          hne (Fin.ext (ht.dofs_inj r.val r0 r.isLt hr0 (h.symm.trans heq.symm)))
        by_cases hr : t.dofs.getD r.val 0 < b.nFree
        · simp only [hr, dite_true, hne_val, ite_false]
        · simp only [hr, dite_false]
      · intro habs; exact (habs (Finset.mem_univ _)).elim
    · simp only [hpf, dite_false]
      symm
      refine Finset.sum_eq_zero fun r _ => ?_
      by_cases hr : t.dofs.getD r.val 0 < b.nFree
      · have hne : p.1 ≠ t.dofs.getD r.val 0 := fun h => hpf (h ▸ hr)
        simp only [hr, dite_true, hne, ite_false]
      · simp only [hr, dite_false]
  have ht_norm_eq :
      ((tFreeNorm2 b.nFree t).val : ℝ) =
      ∑ r : Fin t.dofs.size,
        if t.dofs.getD r.val 0 < b.nFree then ((tCoef t (t.dofs.getD r.val 0)).val : ℝ) ^ 2 else 0 := by
    unfold tFreeNorm2
    rw [cast_dsum_map, list_range_sum_real]
    refine Finset.sum_congr rfl fun r _ => ?_
    dsimp only
    split_ifs <;> simp [val_mul, sq]
  have helong_sq : (termElongFree b t x) ^ 2 ≤ ((tFreeNorm2 b.nFree t).val : ℝ) * xLocSq := by
    rw [helong_eq, ht_norm_eq]
    have hcs := Finset.sum_mul_sq_le_sq_mul_sq (s := Finset.univ)
      (f := fun r : Fin t.dofs.size =>
        if t.dofs.getD r.val 0 < b.nFree then ((tCoef t (t.dofs.getD r.val 0)).val : ℝ) else 0)
      (g := fun r : Fin t.dofs.size =>
        if h : t.dofs.getD r.val 0 < b.nFree then x ⟨t.dofs.getD r.val 0, h⟩ else 0)
    have h1 : (∑ r : Fin t.dofs.size,
        (if t.dofs.getD r.val 0 < b.nFree then ((tCoef t (t.dofs.getD r.val 0)).val : ℝ) else 0) *
        (if h : t.dofs.getD r.val 0 < b.nFree then x ⟨t.dofs.getD r.val 0, h⟩ else 0)) =
      ∑ r : Fin t.dofs.size,
        if h : t.dofs.getD r.val 0 < b.nFree then
          ((tCoef t (t.dofs.getD r.val 0)).val : ℝ) * x ⟨t.dofs.getD r.val 0, h⟩
        else 0 := by
      refine Finset.sum_congr rfl fun r _ => by split_ifs <;> ring
    have h2 : ∑ r : Fin t.dofs.size,
        (if t.dofs.getD r.val 0 < b.nFree then ((tCoef t (t.dofs.getD r.val 0)).val : ℝ) else 0) ^ 2 =
      ∑ r : Fin t.dofs.size,
        if t.dofs.getD r.val 0 < b.nFree then ((tCoef t (t.dofs.getD r.val 0)).val : ℝ) ^ 2 else 0 := by
      refine Finset.sum_congr rfl fun r _ => by split_ifs <;> ring
    have h3 : ∑ r : Fin t.dofs.size,
        (if h : t.dofs.getD r.val 0 < b.nFree then x ⟨t.dofs.getD r.val 0, h⟩ else 0) ^ 2 = xLocSq := by
      refine Finset.sum_congr rfl fun r _ => by split_ifs <;> ring
    rw [h1, h2, h3] at hcs
    exact hcs
  -- 3. vnorm (termGFF b t *ᵥ y)^2 ≤ gFreeFrob2 * yLocSq
  have hg_frob_eq :
      ((gFreeFrob2 b.nFree t).val : ℝ) =
      ∑ r : Fin t.dofs.size,
        if t.dofs.getD r.val 0 < b.nFree then
          ∑ s : Fin t.dofs.size,
            if t.dofs.getD s.val 0 < b.nFree then
              ((t.g.getD (r.val * t.dofs.size + s.val) 0).val : ℝ) ^ 2
            else 0
        else 0 := by
    unfold gFreeFrob2
    rw [cast_dsum_map, list_range_sum_real]
    refine Finset.sum_congr rfl fun r _ => ?_
    dsimp only
    split_ifs with hr
    · rw [cast_dsum_map, list_range_sum_real]
      refine Finset.sum_congr rfl fun s _ => ?_
      split_ifs <;> simp [val_mul, sq]
    · simp
  have hg_row_eq : ∀ i : Fin b.nFree,
      (termGFF b t *ᵥ y) i =
      ∑ r : Fin t.dofs.size,
        if t.dofs.getD r.val 0 = i.val then
          ∑ s : Fin t.dofs.size,
            if h : t.dofs.getD s.val 0 < b.nFree then
              ((t.g.getD (r.val * t.dofs.size + s.val) 0).val : ℝ) * y ⟨t.dofs.getD s.val 0, h⟩
            else 0
        else 0 := by
    intro i
    simp only [Matrix.mulVec, dotProduct, termGFF]
    simp_rw [← List.sum_map_mul_right]
    rw [list_sum_finset_real, list_range_sum_real]
    refine Finset.sum_congr rfl fun r _ => ?_
    by_cases hri : t.dofs.getD r.val 0 = i.val
    · simp only [hri, ite_true, ← List.sum_map_mul_right]
      rw [list_sum_finset_real, list_range_sum_real]
      refine Finset.sum_congr rfl fun s _ => ?_
      by_cases hs : t.dofs.getD s.val 0 < b.nFree
      · simp only [hs, dite_true]
        rw [Finset.sum_eq_single ⟨t.dofs.getD s.val 0, hs⟩]
        · simp only [ite_true]
        · intro j _ hj; have hne : t.dofs.getD s.val 0 ≠ j.val := fun h => hj (Fin.ext h.symm); simp only [hne, ite_false, zero_mul]
        · intro habs; exact (habs (Finset.mem_univ _)).elim
      · simp only [hs, dite_false]
        refine Finset.sum_eq_zero fun j _ => ?_
        have hne : t.dofs.getD s.val 0 ≠ j.val := fun h => hs (h ▸ j.isLt)
        simp only [hne, ite_false, zero_mul]
    · simp only [hri, ite_false, zero_mul, Finset.sum_const_zero]
  have hg_sq : vnorm (termGFF b t *ᵥ y) ^ 2 ≤ ((gFreeFrob2 b.nFree t).val : ℝ) * yLocSq := by
    rw [vnorm_sq, hg_frob_eq, Finset.sum_mul]
    have hrow_sq : ∀ i : Fin b.nFree,
        ((termGFF b t *ᵥ y) i) ^ 2 =
        ∑ r : Fin t.dofs.size,
          if t.dofs.getD r.val 0 = i.val then
            (∑ s : Fin t.dofs.size,
              if h : t.dofs.getD s.val 0 < b.nFree then
                ((t.g.getD (r.val * t.dofs.size + s.val) 0).val : ℝ) * y ⟨t.dofs.getD s.val 0, h⟩
              else 0) ^ 2
          else 0 := by
      intro i
      rw [hg_row_eq i]
      by_cases hex : ∃ r0 : Fin t.dofs.size, t.dofs.getD r0.val 0 = i.val
      · obtain ⟨r0, hr0⟩ := hex
        have huniq : ∀ r : Fin t.dofs.size, r ≠ r0 → t.dofs.getD r.val 0 ≠ i.val := fun r hne h =>
          hne (Fin.ext (ht.dofs_inj r.val r0.val r.isLt r0.isLt (h.trans hr0.symm)))
        have hL :
            (∑ r : Fin t.dofs.size,
              if t.dofs.getD r.val 0 = i.val then
                ∑ s : Fin t.dofs.size,
                  if h : t.dofs.getD s.val 0 < b.nFree then
                    ((t.g.getD (r.val * t.dofs.size + s.val) 0).val : ℝ) * y ⟨t.dofs.getD s.val 0, h⟩
                  else 0
              else 0) =
            ∑ s : Fin t.dofs.size,
              if h : t.dofs.getD s.val 0 < b.nFree then
                ((t.g.getD (r0.val * t.dofs.size + s.val) 0).val : ℝ) * y ⟨t.dofs.getD s.val 0, h⟩
              else 0 := by
          rw [Finset.sum_eq_single r0 (fun r _ hne => by simp only [huniq r hne, ite_false]) (fun h => (h (Finset.mem_univ _)).elim)]
          simp only [hr0, ite_true]
        have hR :
            (∑ r : Fin t.dofs.size,
              if t.dofs.getD r.val 0 = i.val then
                (∑ s : Fin t.dofs.size,
                  if h : t.dofs.getD s.val 0 < b.nFree then
                    ((t.g.getD (r.val * t.dofs.size + s.val) 0).val : ℝ) * y ⟨t.dofs.getD s.val 0, h⟩
                  else 0) ^ 2
              else 0) =
            (∑ s : Fin t.dofs.size,
              if h : t.dofs.getD s.val 0 < b.nFree then
                ((t.g.getD (r0.val * t.dofs.size + s.val) 0).val : ℝ) * y ⟨t.dofs.getD s.val 0, h⟩
              else 0) ^ 2 := by
          rw [Finset.sum_eq_single r0 (fun r _ hne => by simp only [huniq r hne, ite_false]) (fun h => (h (Finset.mem_univ _)).elim)]
          simp only [hr0, ite_true]
        rw [hL, hR]
      · have h1 : ∀ r : Fin t.dofs.size, t.dofs.getD r.val 0 ≠ i.val := fun r h => hex ⟨r, h⟩
        simp only [h1, ite_false, Finset.sum_const_zero, ne_eq, OfNat.ofNat_ne_zero, not_false_eq_true, zero_pow]
    simp_rw [hrow_sq]
    rw [Finset.sum_comm]
    refine Finset.sum_le_sum fun r _ => ?_
    by_cases hr : t.dofs.getD r.val 0 < b.nFree
    · simp only [hr, ite_true]
      rw [Finset.sum_eq_single ⟨t.dofs.getD r.val 0, hr⟩]
      · simp only [ite_true]
        have hcs := Finset.sum_mul_sq_le_sq_mul_sq (s := Finset.univ)
          (f := fun s : Fin t.dofs.size =>
            if t.dofs.getD s.val 0 < b.nFree then ((t.g.getD (r.val * t.dofs.size + s.val) 0).val : ℝ) else 0)
          (g := fun s : Fin t.dofs.size =>
            if h : t.dofs.getD s.val 0 < b.nFree then y ⟨t.dofs.getD s.val 0, h⟩ else 0)
        have h1 : (∑ s : Fin t.dofs.size,
            (if t.dofs.getD s.val 0 < b.nFree then ((t.g.getD (r.val * t.dofs.size + s.val) 0).val : ℝ) else 0) *
            (if h : t.dofs.getD s.val 0 < b.nFree then y ⟨t.dofs.getD s.val 0, h⟩ else 0)) =
          ∑ s : Fin t.dofs.size,
            if h : t.dofs.getD s.val 0 < b.nFree then
              ((t.g.getD (r.val * t.dofs.size + s.val) 0).val : ℝ) * y ⟨t.dofs.getD s.val 0, h⟩
            else 0 := by
          refine Finset.sum_congr rfl fun s _ => by split_ifs <;> ring
        have h2 : ∑ s : Fin t.dofs.size,
            (if t.dofs.getD s.val 0 < b.nFree then ((t.g.getD (r.val * t.dofs.size + s.val) 0).val : ℝ) else 0) ^ 2 =
          ∑ s : Fin t.dofs.size,
            if t.dofs.getD s.val 0 < b.nFree then ((t.g.getD (r.val * t.dofs.size + s.val) 0).val : ℝ) ^ 2 else 0 := by
          refine Finset.sum_congr rfl fun s _ => by split_ifs <;> ring
        have h3 : ∑ s : Fin t.dofs.size,
            (if h : t.dofs.getD s.val 0 < b.nFree then y ⟨t.dofs.getD s.val 0, h⟩ else 0) ^ 2 = yLocSq := by
          refine Finset.sum_congr rfl fun s _ => by split_ifs <;> ring
        rw [h1, h2, h3] at hcs
        exact hcs
      · intro i _ hi
        have hne : t.dofs.getD r.val 0 ≠ i.val := fun h => hi (Fin.ext h.symm)
        simp only [hne, ite_false]
      · intro habs; exact (habs (Finset.mem_univ _)).elim
    · simp only [hr, ite_false, zero_mul]
      have hz : ∀ i : Fin b.nFree, t.dofs.getD r.val 0 ≠ i.val := fun i h => hr (h ▸ i.isLt)
      simp only [hz, ite_false, Finset.sum_const_zero, le_refl]
  -- 4. Combine squares and take sqrt
  rw [vnorm_smul', abs_mul]
  have hwsq_r : ((DyIv.mag ⟨t.cLo, t.cHi⟩).val : ℝ) ^ 2 *
      (((tFreeNorm2 b.nFree t).val : ℝ) * ((gFreeFrob2 b.nFree t).val : ℝ)) ≤
      (t.w.val : ℝ) ^ 2 := by
    exact_mod_cast ht.w_sq
  have htn_nn : (0 : ℝ) ≤ (tFreeNorm2 b.nFree t).val := by
    rw [ht_norm_eq]; exact Finset.sum_nonneg fun r _ => by split_ifs <;> positivity
  have hgn_nn : (0 : ℝ) ≤ (gFreeFrob2 b.nFree t).val := by
    rw [hg_frob_eq]; exact Finset.sum_nonneg fun r _ => by
      split_ifs
      · exact Finset.sum_nonneg fun s _ => by split_ifs <;> positivity
      · exact le_rfl
  have hprod_sq :
      (|termC t| * |termElongFree b t x| * vnorm (termGFF b t *ᵥ y)) ^ 2 ≤
      ((t.w.val : ℝ) * Real.sqrt xLocSq * Real.sqrt yLocSq) ^ 2 := by
    have hcm2 : |termC t| ^ 2 ≤ ((DyIv.mag ⟨t.cLo, t.cHi⟩).val : ℝ) ^ 2 :=
      sq_le_sq' (by linarith [abs_nonneg (termC t)]) hc_abs
    calc (|termC t| * |termElongFree b t x| * vnorm (termGFF b t *ᵥ y)) ^ 2
        = |termC t| ^ 2 * ((termElongFree b t x) ^ 2 * vnorm (termGFF b t *ᵥ y) ^ 2) := by
          rw [mul_pow, mul_pow, sq_abs (termElongFree b t x)]; ring
      _ ≤ ((DyIv.mag ⟨t.cLo, t.cHi⟩).val : ℝ) ^ 2 *
            ((((tFreeNorm2 b.nFree t).val : ℝ) * xLocSq) *
             (((gFreeFrob2 b.nFree t).val : ℝ) * yLocSq)) := by
          refine mul_le_mul hcm2 ?_ (by positivity) (by positivity)
          exact mul_le_mul helong_sq hg_sq (by positivity) (by positivity)
      _ = (((DyIv.mag ⟨t.cLo, t.cHi⟩).val : ℝ) ^ 2 *
            (((tFreeNorm2 b.nFree t).val : ℝ) * ((gFreeFrob2 b.nFree t).val : ℝ))) *
            (xLocSq * yLocSq) := by ring
      _ ≤ (t.w.val : ℝ) ^ 2 * (xLocSq * yLocSq) :=
          mul_le_mul_of_nonneg_right hwsq_r (mul_nonneg hxLoc_nn hyLoc_nn)
      _ = ((t.w.val : ℝ) * Real.sqrt xLocSq * Real.sqrt yLocSq) ^ 2 := by
          rw [mul_pow, mul_pow, Real.sq_sqrt hxLoc_nn, Real.sq_sqrt hyLoc_nn]; ring
  have hlhs_nn : 0 ≤ |termC t| * |termElongFree b t x| * vnorm (termGFF b t *ᵥ y) :=
    mul_nonneg (mul_nonneg (abs_nonneg _) (abs_nonneg _)) (vnorm_nonneg _)
  have hrhs_nn : 0 ≤ (t.w.val : ℝ) * Real.sqrt xLocSq * Real.sqrt yLocSq :=
    mul_nonneg (mul_nonneg ht.w_nonneg (Real.sqrt_nonneg _)) (Real.sqrt_nonneg _)
  nlinarith [sq_nonneg ((|termC t| * |termElongFree b t x| * vnorm (termGFF b t *ᵥ y)) -
    ((t.w.val : ℝ) * Real.sqrt xLocSq * Real.sqrt yLocSq)),
    Real.sqrt_le_sqrt hprod_sq, Real.sqrt_sq hlhs_nn, Real.sqrt_sq hrhs_nn]

/-- Soundness of `betaOk`: `‖q(x, y)‖₂ ≤ β ‖x‖₂ ‖y‖₂`. -/
theorem betaOk_sound (b : PDBundle) (ht : ∀ t ∈ b.terms, TermFacts b t)
    (hbeta : betaOk b = true) (x y : Fin b.nFree → ℝ) :
    vnorm (quadMap b x y) ≤ (b.beta.val : ℝ) * vnorm x * vnorm y := by
  simp only [betaOk, Bool.and_eq_true, List.all_eq_true] at hbeta
  obtain ⟨hβ0, hloads⟩ := hbeta
  have hβ_nn : (0 : ℝ) ≤ b.beta.val := by exact_mod_cast (Dy.nonneg_iff _).mp hβ0
  -- Characterize the `loads` array at every free DOF `k < nFree`
  have hload_val : ∀ (k : Fin b.nFree),
      (b.terms.toList.map fun t =>
        ((List.range t.dofs.size).map fun r =>
          if t.dofs.getD r 0 = k.val then (t.w.val : ℝ) else 0).sum).sum ≤ (b.beta.val : ℝ) := by
    intro k
    let stepD : Array Dy → Term → Array Dy := fun w t =>
      t.dofs.foldl (fun w d => if d < b.nFree then addDyAt w d t.w else w) w
    have hfold : ∀ (ts : List Term) (w : Array Dy), w.size = b.nFree →
        (ts.foldl stepD w).size = b.nFree ∧
        ((ts.foldl stepD w).getD k.val 0).val = (w.getD k.val 0).val +
          (ts.map fun t =>
            ((List.range t.dofs.size).map fun r =>
              if t.dofs.getD r 0 = k.val then t.w.val else 0).sum).sum := by
      intro ts
      induction ts with
      | nil => intro w hw; exact ⟨hw, by simp⟩
      | cons t ts ih =>
        intro w hw
        have hinner : ∀ (ds : List ℕ) (w0 : Array Dy), w0.size = b.nFree →
            (ds.foldl (fun w d => if d < b.nFree then addDyAt w d t.w else w) w0).size = b.nFree ∧
            ((ds.foldl (fun w d => if d < b.nFree then addDyAt w d t.w else w) w0).getD k.val 0).val =
              (w0.getD k.val 0).val + (ds.map fun d => if d = k.val then t.w.val else 0).sum := by
          intro ds
          induction ds with
          | nil => intro w0 hw0; exact ⟨hw0, by simp⟩
          | cons d ds ihd =>
            intro w0 hw0
            let w1 := if d < b.nFree then addDyAt w0 d t.w else w0
            have hw1 : w1.size = b.nFree := by
              dsimp only [w1]; split_ifs
              · simpa [addDyAt] using hw0
              · exact hw0
            have h1 : (w1.getD k.val 0).val = (w0.getD k.val 0).val + if d = k.val then t.w.val else 0 := by
              dsimp only [w1]
              by_cases hd : d < b.nFree
              · simp only [hd, ite_true]
                rw [getD_addDyAt w0 d k.val t.w (hw0.symm ▸ k.isLt)]
              · have hdk : d ≠ k.val := fun h => hd (h ▸ k.isLt)
                simp only [hd, hdk, ite_false, add_zero]
            have hr := ihd w1 hw1
            refine ⟨hr.1, ?_⟩
            simp only [List.foldl_cons, List.map_cons, List.sum_cons]
            rw [hr.2, h1]; ring
        have hstep := hinner t.dofs.toList w hw
        have hdofs_map :
            (t.dofs.toList.map fun d => if d = k.val then t.w.val else 0) =
            ((List.range t.dofs.size).map fun r => if t.dofs.getD r 0 = k.val then t.w.val else 0) := by
          refine List.ext_getElem (by simp) fun r hr1 hr2 => ?_
          simp only [List.getElem_map, List.getElem_range]
          have hr : r < t.dofs.size := by simpa using hr1
          simp [Array.getD_eq_getD_getElem?, Array.getElem?_eq_getElem hr]
        have hstep_eq : stepD w t = t.dofs.toList.foldl (fun w d => if d < b.nFree then addDyAt w d t.w else w) w := by
          unfold stepD; rw [← Array.foldl_toList]
        have hrec := ih (stepD w t) (hstep_eq ▸ hstep.1)
        refine ⟨hrec.1, ?_⟩
        simp only [List.foldl_cons, List.map_cons, List.sum_cons]
        rw [hrec.2, hstep_eq, hstep.2, hdofs_map]; ring
    have h0 := (hfold b.terms.toList (Array.replicate b.nFree 0) (by simp)).2
    have hinit0 : ((Array.replicate b.nFree (0 : Dy)).getD k.val 0).val = 0 := by
      simp [Array.getD_eq_getD_getElem?, k.isLt]
    rw [hinit0, zero_add] at h0
    have hle_q := (Dy.le_iff _ _).mp (hloads k.val (List.mem_range.mpr k.isLt))
    have heq_arr : b.terms.foldl stepD (Array.replicate b.nFree 0) =
        b.terms.toList.foldl stepD (Array.replicate b.nFree 0) := (Array.foldl_toList ..).symm
    rw [heq_arr, h0] at hle_q
    have hle_r :
        (((b.terms.toList.map fun t =>
          ((List.range t.dofs.size).map fun r =>
            if t.dofs.getD r 0 = k.val then t.w.val else 0).sum).sum : ℚ) : ℝ) ≤ (b.beta.val : ℝ) := by
      exact_mod_cast hle_q
    have hcast_eq :
        (((b.terms.toList.map fun t =>
          ((List.range t.dofs.size).map fun r =>
            if t.dofs.getD r 0 = k.val then t.w.val else 0).sum).sum : ℚ) : ℝ) =
        (b.terms.toList.map fun t =>
          ((List.range t.dofs.size).map fun r =>
            if t.dofs.getD r 0 = k.val then (t.w.val : ℝ) else 0).sum).sum := by
      rw [Rat.cast_list_sum, List.map_map]
      congr 1
      refine List.map_congr_left fun t _ => ?_
      change (((List.range t.dofs.size).map fun r => if t.dofs.getD r 0 = k.val then t.w.val else 0).sum : ℝ) = _
      rw [Rat.cast_list_sum, List.map_map]
      congr 1
      refine List.map_congr_left fun r _ => ?_
      change ((if t.dofs.getD r 0 = k.val then t.w.val else 0 : ℚ) : ℝ) = _
      split_ifs <;> simp
    rwa [hcast_eq] at hle_r
  -- Apply triangle inequality + term_local_bound + Cauchy-Schwarz across terms
  set nT := b.terms.size
  let wT : Fin nT → ℝ := fun e => ((b.terms[e.val]).w.val : ℝ)
  let xSq : Fin nT → ℝ := fun e =>
    let t := b.terms[e.val]
    ∑ r : Fin t.dofs.size,
      if h : t.dofs.getD r.val 0 < b.nFree then x ⟨t.dofs.getD r.val 0, h⟩ ^ 2 else 0
  let ySq : Fin nT → ℝ := fun e =>
    let t := b.terms[e.val]
    ∑ r : Fin t.dofs.size,
      if h : t.dofs.getD r.val 0 < b.nFree then y ⟨t.dofs.getD r.val 0, h⟩ ^ 2 else 0
  have hwT_nn : ∀ e : Fin nT, 0 ≤ wT e := fun e => (ht _ (Array.getElem_mem e.isLt)).w_nonneg
  have hxSq_nn : ∀ e : Fin nT, 0 ≤ xSq e := fun e => Finset.sum_nonneg fun r _ => by split_ifs <;> positivity
  have hySq_nn : ∀ e : Fin nT, 0 ≤ ySq e := fun e => Finset.sum_nonneg fun r _ => by split_ifs <;> positivity
  have hsum_local : ∀ v : Fin b.nFree → ℝ,
      (∑ e : Fin nT, wT e *
        (∑ r : Fin (b.terms[e.val]).dofs.size,
          if h : (b.terms[e.val]).dofs.getD r.val 0 < b.nFree then
            v ⟨(b.terms[e.val]).dofs.getD r.val 0, h⟩ ^ 2
          else 0)) ≤ (b.beta.val : ℝ) * vnorm v ^ 2 := by
    intro v
    rw [vnorm_sq, Finset.mul_sum]
    have hrew : ∀ e : Fin nT,
        wT e * (∑ r : Fin (b.terms[e.val]).dofs.size,
          if h : (b.terms[e.val]).dofs.getD r.val 0 < b.nFree then
            v ⟨(b.terms[e.val]).dofs.getD r.val 0, h⟩ ^ 2
          else 0) =
        ∑ k : Fin b.nFree,
          ((List.range (b.terms[e.val]).dofs.size).map fun r =>
            if (b.terms[e.val]).dofs.getD r 0 = k.val then wT e else 0).sum * (v k) ^ 2 := by
      intro e
      set t := b.terms[e.val]
      rw [Finset.mul_sum]
      have hsub : ∀ r : Fin t.dofs.size,
          wT e * (if h : t.dofs.getD r.val 0 < b.nFree then v ⟨t.dofs.getD r.val 0, h⟩ ^ 2 else 0) =
          ∑ k : Fin b.nFree, (if t.dofs.getD r.val 0 = k.val then wT e else 0) * (v k) ^ 2 := by
        intro r
        by_cases hr : t.dofs.getD r.val 0 < b.nFree
        · simp only [hr, dite_true]
          rw [Finset.sum_eq_single ⟨t.dofs.getD r.val 0, hr⟩]
          · simp only [ite_true]
          · intro k _ hk; have hne : t.dofs.getD r.val 0 ≠ k.val := fun h => hk (Fin.ext h.symm); simp only [hne, ite_false, zero_mul]
          · intro habs; exact (habs (Finset.mem_univ _)).elim
        · simp only [hr, dite_false, mul_zero]
          symm
          refine Finset.sum_eq_zero fun k _ => ?_
          have hne : t.dofs.getD r.val 0 ≠ k.val := fun h => hr (h ▸ k.isLt)
          simp only [hne, ite_false, zero_mul]
      rw [Finset.sum_congr rfl fun r _ => hsub r]
      rw [Finset.sum_comm]
      refine Finset.sum_congr rfl fun k _ => ?_
      rw [← Finset.sum_mul, list_range_sum_real]
    simp_rw [hrew]
    rw [Finset.sum_comm]
    refine Finset.sum_le_sum fun k _ => ?_
    rw [← Finset.sum_mul]
    have hsum_eq :
        ∑ e : Fin nT,
          ((List.range (b.terms[e.val]).dofs.size).map fun r =>
            if (b.terms[e.val]).dofs.getD r 0 = k.val then wT e else 0).sum =
        (b.terms.toList.map fun t =>
          ((List.range t.dofs.size).map fun r =>
            if t.dofs.getD r 0 = k.val then (t.w.val : ℝ) else 0).sum).sum := by
      have hlist :
          b.terms.toList = (List.finRange nT).map fun e => b.terms[e.val] := by
        refine List.ext_getElem (by simp [nT]) fun i hi1 hi2 => ?_
        simp
      rw [hlist, List.map_map, Fin.sum_univ_def]
      rfl
    rw [hsum_eq]
    exact mul_le_mul_of_nonneg_right (hload_val k) (sq_nonneg _)
  have h1 : vnorm (quadMap b x y) ≤
      ∑ e : Fin nT, wT e * Real.sqrt (xSq e) * Real.sqrt (ySq e) := by
    unfold quadMap
    refine (vnorm_list_sum_le' _ _).trans ?_
    have hlist : b.terms.toList = (List.finRange nT).map fun e => b.terms[e.val] := by
      refine List.ext_getElem (by simp [nT]) fun i hi1 hi2 => ?_
      simp
    have hlhs :
        (b.terms.toList.map fun a => vnorm ((termC a * termElongFree b a x) • (termGFF b a *ᵥ y))).sum =
        ∑ e : Fin nT, vnorm ((termC b.terms[e.val] * termElongFree b b.terms[e.val] x) • (termGFF b b.terms[e.val] *ᵥ y)) := by
      rw [hlist, List.map_map, Fin.sum_univ_def]; rfl
    rw [hlhs]
    refine Finset.sum_le_sum fun e _ => ?_
    exact term_local_bound b (b.terms[e.val]) (ht _ (Array.getElem_mem e.isLt)) x y
  have hcs := Finset.sum_mul_sq_le_sq_mul_sq (s := Finset.univ)
    (f := fun e : Fin nT => Real.sqrt (wT e) * Real.sqrt (xSq e))
    (g := fun e : Fin nT => Real.sqrt (wT e) * Real.sqrt (ySq e))
  have hcs_lhs :
      (∑ e : Fin nT, (Real.sqrt (wT e) * Real.sqrt (xSq e)) * (Real.sqrt (wT e) * Real.sqrt (ySq e))) =
      ∑ e : Fin nT, wT e * Real.sqrt (xSq e) * Real.sqrt (ySq e) := by
    refine Finset.sum_congr rfl fun e _ => ?_
    calc (Real.sqrt (wT e) * Real.sqrt (xSq e)) * (Real.sqrt (wT e) * Real.sqrt (ySq e))
        = (Real.sqrt (wT e) * Real.sqrt (wT e)) * Real.sqrt (xSq e) * Real.sqrt (ySq e) := by ring
      _ = wT e * Real.sqrt (xSq e) * Real.sqrt (ySq e) := by rw [Real.mul_self_sqrt (hwT_nn e)]
  have hcs_fx :
      ∑ e : Fin nT, (Real.sqrt (wT e) * Real.sqrt (xSq e)) ^ 2 = ∑ e : Fin nT, wT e * xSq e := by
    refine Finset.sum_congr rfl fun e _ => ?_
    rw [mul_pow, Real.sq_sqrt (hwT_nn e), Real.sq_sqrt (hxSq_nn e)]
  have hcs_fy :
      ∑ e : Fin nT, (Real.sqrt (wT e) * Real.sqrt (ySq e)) ^ 2 = ∑ e : Fin nT, wT e * ySq e := by
    refine Finset.sum_congr rfl fun e _ => ?_
    rw [mul_pow, Real.sq_sqrt (hwT_nn e), Real.sq_sqrt (hySq_nn e)]
  rw [hcs_lhs, hcs_fx, hcs_fy] at hcs
  have hsum_x : ∑ e : Fin nT, wT e * xSq e ≤ (b.beta.val : ℝ) * vnorm x ^ 2 := hsum_local x
  have hsum_y : ∑ e : Fin nT, wT e * ySq e ≤ (b.beta.val : ℝ) * vnorm y ^ 2 := hsum_local y
  have hsq_rhs :
      (∑ e : Fin nT, wT e * Real.sqrt (xSq e) * Real.sqrt (ySq e)) ^ 2 ≤
      ((b.beta.val : ℝ) * vnorm x * vnorm y) ^ 2 := by
    refine hcs.trans ?_
    calc (∑ e : Fin nT, wT e * xSq e) * (∑ e : Fin nT, wT e * ySq e)
        ≤ ((b.beta.val : ℝ) * vnorm x ^ 2) * ((b.beta.val : ℝ) * vnorm y ^ 2) :=
          mul_le_mul hsum_x hsum_y (Finset.sum_nonneg fun e _ => mul_nonneg (hwT_nn e) (hySq_nn e))
            (by positivity)
      _ = ((b.beta.val : ℝ) * vnorm x * vnorm y) ^ 2 := by ring
  have hsum_nn : 0 ≤ ∑ e : Fin nT, wT e * Real.sqrt (xSq e) * Real.sqrt (ySq e) :=
    Finset.sum_nonneg fun e _ => mul_nonneg (mul_nonneg (hwT_nn e) (Real.sqrt_nonneg _)) (Real.sqrt_nonneg _)
  have hrhs_nn : 0 ≤ (b.beta.val : ℝ) * vnorm x * vnorm y :=
    mul_nonneg (mul_nonneg hβ_nn (vnorm_nonneg x)) (vnorm_nonneg y)
  have h2 : ∑ e : Fin nT, wT e * Real.sqrt (xSq e) * Real.sqrt (ySq e) ≤
      (b.beta.val : ℝ) * vnorm x * vnorm y := by
    calc ∑ e : Fin nT, wT e * Real.sqrt (xSq e) * Real.sqrt (ySq e)
        = Real.sqrt ((∑ e : Fin nT, wT e * Real.sqrt (xSq e) * Real.sqrt (ySq e)) ^ 2) :=
          (Real.sqrt_sq hsum_nn).symm
      _ ≤ Real.sqrt (((b.beta.val : ℝ) * vnorm x * vnorm y) ^ 2) := Real.sqrt_le_sqrt hsq_rhs
      _ = (b.beta.val : ℝ) * vnorm x * vnorm y := Real.sqrt_sq hrhs_nn
  exact h1.trans h2

/-! ### Bilinearity of `quadMap` and Banach fixed-point existence & uniqueness -/

lemma quadMap_sub_self (b : PDBundle) (x y : Fin b.nFree → ℝ) :
    quadMap b x x - quadMap b y y = quadMap b (x - y) x + quadMap b y (x - y) := by
  ext i
  simp only [Pi.sub_apply, Pi.add_apply, quadMap, list_sum_fin_apply, Pi.smul_apply, smul_eq_mul]
  have hterm : ∀ t : Term,
      termC t * termElongFree b t x * (termGFF b t *ᵥ x) i -
      termC t * termElongFree b t y * (termGFF b t *ᵥ y) i =
      termC t * termElongFree b t (x - y) * (termGFF b t *ᵥ x) i +
      termC t * termElongFree b t y * (termGFF b t *ᵥ (x - y)) i := by
    intro t
    have hel : termElongFree b t (x - y) = termElongFree b t x - termElongFree b t y := by
      unfold termElongFree
      induction t.elongation with
      | nil => simp
      | cons p ps ih =>
        simp only [List.map_cons, List.sum_cons, ih]
        by_cases hp : p.1 < b.nFree
        · simp only [hp, dite_true, Pi.sub_apply]; ring
        · simp only [hp, dite_false]; ring
    rw [hel, Matrix.mulVec_sub, Pi.sub_apply]
    ring
  induction b.terms.toList with
  | nil => simp
  | cons t ts ih =>
    simp only [List.map_cons, List.sum_cons] at ih ⊢
    have ht1 := hterm t
    linarith

lemma quadMap_zero (b : PDBundle) (x : Fin b.nFree → ℝ) : quadMap b 0 x = 0 := by
  ext i
  simp only [quadMap, list_sum_fin_apply, Pi.smul_apply, smul_eq_mul, Pi.zero_apply]
  refine List.sum_eq_zero fun v hv => ?_
  rcases List.mem_map.mp hv with ⟨t, _, rfl⟩
  have h0 : termElongFree b t 0 = 0 := by
    unfold termElongFree
    refine List.sum_eq_zero fun z hz => ?_
    rcases List.mem_map.mp hz with ⟨p, _, rfl⟩
    simp
  simp [h0]

/-- Invertibility of a coercive matrix `J` (`∀ x, μ ‖x‖² ≤ xᵀ J x`, `μ > 0`). -/
lemma coercive_isUnit {n : ℕ} (J : Matrix (Fin n) (Fin n) ℝ) {μ : ℝ} (hμ : 0 < μ)
    (hcoerc : ∀ x : Fin n → ℝ, μ * (x ⬝ᵥ x) ≤ x ⬝ᵥ (J *ᵥ x)) :
    IsUnit J.det := by
  have hinj : Function.Injective J.mulVec := by
    intro x y hxy
    have hsub : J *ᵥ (x - y) = 0 := by rw [Matrix.mulVec_sub, hxy, sub_self]
    have h0 : μ * ((x - y) ⬝ᵥ (x - y)) ≤ 0 := by
      have h := hcoerc (x - y)
      rw [hsub, dotProduct_zero] at h
      exact h
    have hdot : (x - y) ⬝ᵥ (x - y) = 0 :=
      le_antisymm (by nlinarith) (by rw [← vnorm_sq_eq_dot]; exact sq_nonneg _)
    have hv : vnorm (x - y) = 0 := by
      rw [← sq_eq_zero_iff, vnorm_sq_eq_dot]; exact hdot
    exact sub_eq_zero.mp (vnorm_eq_zero.mp hv)
  have hlin : LinearMap.ker (Matrix.mulVecLin J) = ⊥ := by
    rw [LinearMap.ker_eq_bot']
    intro x hx
    exact hinj (by simpa using hx)
  exact Matrix.isUnit_det_of_left_inverse (B := J⁻¹) (by
    have hbij : Function.Bijective (Matrix.mulVecLin J) :=
      LinearMap.injective_iff_surjective.mp (LinearMap.ker_eq_bot.mp hlin) |>
        fun hs => ⟨LinearMap.ker_eq_bot.mp hlin, hs⟩
    have hu : IsUnit J := (Matrix.isUnit_iff_isUnit_det J).mpr
      (isUnit_iff_ne_zero.mpr (fun hdet => by
        obtain ⟨v, hv0, hJv⟩ := Matrix.exists_mulVec_eq_zero_iff.mpr hdet
        exact hv0 (hinj (by simpa using hJv))))
    exact Matrix.nonsing_inv_mul J ((Matrix.isUnit_iff_isUnit_det J).mp hu))

/-- Banach fixed-point existence and uniqueness for the P-Delta quadratic equation
`F(ũ_F + δ) = F(ũ_F) + J δ + q(δ, δ) = 0`. -/
theorem pdelta_banach_exists_unique (b : PDBundle) (hfn : b.nFree ≤ b.nTotal)
    {μ β η r : ℝ} (hμ : 0 < μ) (hβ : 0 ≤ β) (_hη : 0 ≤ η) (hr : 0 ≤ r)
    (hcoerc : ∀ x : Fin b.nFree → ℝ, μ * (x ⬝ᵥ x) ≤ x ⬝ᵥ (jacMat b *ᵥ x))
    (hstep : ∀ x : Fin b.nFree → ℝ, jacMat b *ᵥ x = pdeltaRes b hfn (uFree b) → vnorm x ≤ η)
    (hquad : ∀ x y : Fin b.nFree → ℝ, vnorm (quadMap b x y) ≤ β * vnorm x * vnorm y)
    (hball : η * μ + β * r ^ 2 ≤ μ * r)
    (hcontr : 2 * β * r < μ) :
    ∃ δStar : Fin b.nFree → ℝ,
      pdeltaRes b hfn (uFree b + δStar) = 0 ∧
      vnorm δStar ≤ r ∧
      (∀ δ' : Fin b.nFree → ℝ, pdeltaRes b hfn (uFree b + δ') = 0 →
        (β = 0 ∨ 2 * β * vnorm δ' < μ) → δ' = δStar) := by
  set J := jacMat b
  have hdet : IsUnit J.det := coercive_isUnit J hμ hcoerc
  have hJ_mul_inv : ∀ v : Fin b.nFree → ℝ, J *ᵥ (J⁻¹ *ᵥ v) = v := fun v => by
    rw [Matrix.mulVec_mulVec, Matrix.mul_nonsing_inv J hdet, Matrix.one_mulVec]
  have hinv_mul_J : ∀ v : Fin b.nFree → ℝ, J⁻¹ *ᵥ (J *ᵥ v) = v := fun v => by
    rw [Matrix.mulVec_mulVec, Matrix.nonsing_inv_mul J hdet, Matrix.one_mulVec]
  have hinv_norm : ∀ v : Fin b.nFree → ℝ, vnorm (J⁻¹ *ᵥ v) ≤ vnorm v / μ := by
    intro v
    have h := (pdelta_coercive_jacobian_norm_bound J hμ hcoerc).1 (J⁻¹ *ᵥ v)
    rw [hJ_mul_inv, ← vnorm_sq_eq_dot, ← vnorm_sq_eq_dot] at h
    have hle : μ * vnorm (J⁻¹ *ᵥ v) ≤ vnorm v := by
      have h1 : (μ * vnorm (J⁻¹ *ᵥ v)) ^ 2 ≤ (vnorm v) ^ 2 := by nlinarith
      nlinarith [sq_nonneg (μ * vnorm (J⁻¹ *ᵥ v) - vnorm v),
        Real.sqrt_le_sqrt h1, Real.sqrt_sq (mul_nonneg hμ.le (vnorm_nonneg (J⁻¹ *ᵥ v))),
        Real.sqrt_sq (vnorm_nonneg v)]
    exact (le_div_iff₀ hμ).mpr (by linarith)
  have hη_bound : vnorm (J⁻¹ *ᵥ pdeltaRes b hfn (uFree b)) ≤ η :=
    hstep (J⁻¹ *ᵥ pdeltaRes b hfn (uFree b)) (hJ_mul_inv _)
  -- Fixed-point map T(δ) = -(J⁻¹ F(ũ) + J⁻¹ q(δ, δ)) on EuclideanSpace ℝ (Fin b.nFree)
  let Tfun : (Fin b.nFree → ℝ) → (Fin b.nFree → ℝ) :=
    fun δ => -(J⁻¹ *ᵥ (pdeltaRes b hfn (uFree b) + quadMap b δ δ))
  have hfixed_iff : ∀ δ : Fin b.nFree → ℝ, Tfun δ = δ ↔ pdeltaRes b hfn (uFree b + δ) = 0 := by
    intro δ
    rw [pdeltaRes_taylor b hfn δ]
    constructor
    · intro hT
      have h1 : J *ᵥ Tfun δ = J *ᵥ δ := congrArg (J *ᵥ ·) hT
      simp only [Tfun, Matrix.mulVec_neg, hJ_mul_inv] at h1
      ext i
      have hi := congrFun h1 i
      simp only [Pi.neg_apply, Pi.add_apply, Pi.zero_apply] at hi ⊢
      linarith
    · intro hF
      have h1 : pdeltaRes b hfn (uFree b) + quadMap b δ δ = -(J *ᵥ δ) := by
        ext i
        have hi := congrFun hF i
        simp only [Pi.add_apply, Pi.zero_apply, Pi.neg_apply] at hi ⊢
        linarith
      simp only [Tfun, h1, Matrix.mulVec_neg, hinv_mul_J, neg_neg]
  have hT_norm : ∀ δ : Fin b.nFree → ℝ, vnorm δ ≤ r → vnorm (Tfun δ) ≤ r := by
    intro δ hδ
    have h1 : Tfun δ = -(J⁻¹ *ᵥ pdeltaRes b hfn (uFree b)) + -(J⁻¹ *ᵥ quadMap b δ δ) := by
      dsimp only [Tfun]; rw [Matrix.mulVec_add, neg_add]
    have hneg : ∀ v : Fin b.nFree → ℝ, vnorm (-v) = vnorm v := fun v => by
      simp [vnorm]
    have hq_le : vnorm (J⁻¹ *ᵥ quadMap b δ δ) ≤ (β / μ) * r ^ 2 := by
      calc vnorm (J⁻¹ *ᵥ quadMap b δ δ)
          ≤ vnorm (quadMap b δ δ) / μ := hinv_norm _
        _ ≤ (β * vnorm δ * vnorm δ) / μ := div_le_div_of_nonneg_right (hquad δ δ) hμ.le
        _ ≤ (β * r * r) / μ := by
            refine div_le_div_of_nonneg_right ?_ hμ.le
            have := mul_le_mul hδ hδ (vnorm_nonneg δ) hr
            have h2 : β * (vnorm δ * vnorm δ) ≤ β * (r * r) := mul_le_mul_of_nonneg_left this hβ
            linarith
        _ = (β / μ) * r ^ 2 := by ring
    have hball' : η + (β / μ) * r ^ 2 ≤ r := by
      have := div_le_div_of_nonneg_right hball hμ.le
      have hl : (η * μ + β * r ^ 2) / μ = η + (β / μ) * r ^ 2 := by field_simp [hμ.ne']
      have hr' : (μ * r) / μ = r := by field_simp [hμ.ne']
      linarith
    calc vnorm (Tfun δ)
        = vnorm (-(J⁻¹ *ᵥ pdeltaRes b hfn (uFree b)) + -(J⁻¹ *ᵥ quadMap b δ δ)) := by rw [h1]
      _ ≤ vnorm (-(J⁻¹ *ᵥ pdeltaRes b hfn (uFree b))) + vnorm (-(J⁻¹ *ᵥ quadMap b δ δ)) :=
          vnorm_add_le' _ _
      _ = vnorm (J⁻¹ *ᵥ pdeltaRes b hfn (uFree b)) + vnorm (J⁻¹ *ᵥ quadMap b δ δ) := by
          rw [hneg, hneg]
      _ ≤ η + (β / μ) * r ^ 2 := add_le_add hη_bound hq_le
      _ ≤ r := hball'
  have hT_lip : ∀ δ1 δ2 : Fin b.nFree → ℝ,
      vnorm (Tfun δ1 - Tfun δ2) ≤ (β / μ) * (vnorm δ1 + vnorm δ2) * vnorm (δ1 - δ2) := by
    intro δ1 δ2
    have hsub : Tfun δ1 - Tfun δ2 = -(J⁻¹ *ᵥ (quadMap b δ1 δ1 - quadMap b δ2 δ2)) := by
      dsimp only [Tfun]
      rw [Matrix.mulVec_sub, Matrix.mulVec_add, Matrix.mulVec_add]
      ext i; simp; ring
    have hneg : ∀ v : Fin b.nFree → ℝ, vnorm (-v) = vnorm v := fun v => by simp [vnorm]
    rw [hsub, hneg, quadMap_sub_self]
    calc vnorm (J⁻¹ *ᵥ (quadMap b (δ1 - δ2) δ1 + quadMap b δ2 (δ1 - δ2)))
        ≤ vnorm (quadMap b (δ1 - δ2) δ1 + quadMap b δ2 (δ1 - δ2)) / μ := hinv_norm _
      _ ≤ (vnorm (quadMap b (δ1 - δ2) δ1) + vnorm (quadMap b δ2 (δ1 - δ2))) / μ :=
          div_le_div_of_nonneg_right (vnorm_add_le' _ _) hμ.le
      _ ≤ (β * vnorm (δ1 - δ2) * vnorm δ1 + β * vnorm δ2 * vnorm (δ1 - δ2)) / μ :=
          div_le_div_of_nonneg_right (add_le_add (hquad _ _) (hquad _ _)) hμ.le
      _ = (β / μ) * (vnorm δ1 + vnorm δ2) * vnorm (δ1 - δ2) := by ring
  -- Lift to EuclideanSpace ℝ (Fin b.nFree) to invoke ContractingWith.exists_fixedPoint'
  let toE : (Fin b.nFree → ℝ) → EuclideanSpace ℝ (Fin b.nFree) := WithLp.toLp 2
  let ofE : EuclideanSpace ℝ (Fin b.nFree) → (Fin b.nFree → ℝ) := WithLp.ofLp
  let TE : EuclideanSpace ℝ (Fin b.nFree) → EuclideanSpace ℝ (Fin b.nFree) :=
    fun x => toE (Tfun (ofE x))
  let s : Set (EuclideanSpace ℝ (Fin b.nFree)) := Metric.closedBall 0 r
  have hsc : IsComplete s := Metric.isClosed_closedBall.isComplete
  have hnorm_ofE : ∀ x : EuclideanSpace ℝ (Fin b.nFree), ‖x‖ = vnorm (ofE x) := fun x => by
    rw [vnorm_eq_euclidean]
  have hdist_ofE : ∀ x y : EuclideanSpace ℝ (Fin b.nFree),
      dist x y = vnorm (ofE x - ofE y) := fun x y => by
    rw [dist_eq_norm, hnorm_ofE]; rfl
  have hmaps : Set.MapsTo TE s s := by
    intro x hx
    simp only [s, Metric.mem_closedBall, dist_zero_right, hnorm_ofE] at hx ⊢
    exact hT_norm (ofE x) hx
  let K : NNReal := ⟨(2 * β * r) / μ, div_nonneg (by positivity) hμ.le⟩
  have hK_lt : K < 1 := by
    change ((2 * β * r) / μ : ℝ) < 1
    exact (div_lt_one hμ).mpr hcontr
  have hlip : LipschitzWith K (hmaps.restrict TE s s) := by
    rw [lipschitzWith_iff_dist_le_mul]
    intro ⟨x, hx⟩ ⟨y, hy⟩
    simp only [Subtype.dist_eq, Set.MapsTo.val_restrict_apply]
    simp only [s, Metric.mem_closedBall, dist_zero_right, hnorm_ofE] at hx hy
    rw [hdist_ofE (TE x) (TE y), hdist_ofE x y]
    have h1 : vnorm (Tfun (ofE x) - Tfun (ofE y)) ≤
        (β / μ) * (vnorm (ofE x) + vnorm (ofE y)) * vnorm (ofE x - ofE y) := hT_lip (ofE x) (ofE y)
    have h2 : (β / μ) * (vnorm (ofE x) + vnorm (ofE y)) ≤ (2 * β * r) / μ := by
      have hle1 : (β / μ) * (vnorm (ofE x) + vnorm (ofE y)) ≤ (β / μ) * (r + r) :=
        mul_le_mul_of_nonneg_left (add_le_add hx hy) (div_nonneg hβ hμ.le)
      have heq1 : (β / μ) * (r + r) = (2 * β * r) / μ := by ring
      linarith
    exact h1.trans (mul_le_mul_of_nonneg_right h2 (vnorm_nonneg _))
  have h0s : (0 : EuclideanSpace ℝ (Fin b.nFree)) ∈ s := by
    simp [s, Metric.mem_closedBall, hr]
  obtain ⟨yStar, hyMem, hyFix, _, _⟩ :=
    ContractingWith.exists_fixedPoint' (K := K) hsc hmaps ⟨hK_lt, hlip⟩ h0s (edist_ne_top _ _)
  refine ⟨ofE yStar, ?_, ?_, ?_⟩
  · exact (hfixed_iff (ofE yStar)).mp (congrArg ofE hyFix)
  · simp only [s, Metric.mem_closedBall, dist_zero_right, hnorm_ofE] at hyMem
    exact hyMem
  · intro δ' hF' huniq
    have hT' : Tfun δ' = δ' := (hfixed_iff δ').mpr hF'
    have hTstar : Tfun (ofE yStar) = ofE yStar := congrArg ofE hyFix
    have hyr : vnorm (ofE yStar) ≤ r := by
      simp only [s, Metric.mem_closedBall, dist_zero_right, hnorm_ofE] at hyMem
      exact hyMem
    have hdist_le := hT_lip δ' (ofE yStar)
    rw [hT', hTstar] at hdist_le
    have hc_lt : (β / μ) * (vnorm δ' + vnorm (ofE yStar)) < 1 := by
      rcases huniq with hβ0 | hru
      · simp [hβ0]
      · have hsum : 2 * β * (vnorm δ' + vnorm (ofE yStar)) < 2 * μ := by
          have : 2 * β * vnorm (ofE yStar) ≤ 2 * β * r :=
            mul_le_mul_of_nonneg_left hyr (by positivity)
          linarith
        have : β * (vnorm δ' + vnorm (ofE yStar)) < μ := by linarith
        rw [div_mul_eq_mul_div, div_lt_one hμ]
        exact this
    have hv0 : vnorm (δ' - ofE yStar) = 0 := by
      by_contra hne
      have hpos : 0 < vnorm (δ' - ofE yStar) := lt_of_le_of_ne (vnorm_nonneg _) (Ne.symm hne)
      have hstrict := mul_lt_mul_of_pos_right hc_lt hpos
      linarith
    exact sub_eq_zero.mp (vnorm_eq_zero.mp hv0)

/-! ### Top-level soundness theorems -/

/-- **Verified P-Delta checker.** If `check b = true`, then for the exact P-Delta
finite-element system `F(x) = [(K + K_G(u)) u - f]_F` denoted by `b`, there exists an
exact equilibrium displacement `uStar` with `F(uStar) = 0` and `‖uStar - ũ_F‖₂ ≤ radius`,
and `uStar` is the unique equilibrium inside the certified uniqueness ball (globally when
`β = 0`, or `‖u' - ũ_F‖₂ < r_u` when `β > 0`). -/
theorem check_sound (b : PDBundle) (h : check b = true) :
    ∃ (hfn : b.nFree ≤ b.nTotal) (uStar : Fin b.nFree → ℝ),
      pdeltaRes b hfn uStar = 0 ∧
      vnorm (uStar - uFree b) ≤ (b.radius.val : ℝ) ∧
      (∀ u' : Fin b.nFree → ℝ, pdeltaRes b hfn u' = 0 →
        (match b.uniquenessRadius with
         | none => True
         | some ru => vnorm (u' - uFree b) < (ru.val : ℝ)) →
        u' = uStar) := by
  have hAll := h
  simp only [check, Bool.and_eq_true] at hAll
  obtain ⟨⟨⟨⟨⟨hshape, hkant⟩, hbeta⟩, hgershJ⟩, hstep⟩, _⟩ := hAll
  simp only [shapeOk, Bool.and_eq_true, beq_iff_eq, decide_eq_true_eq,
    List.all_eq_true, Array.all_eq_true_iff_forall_mem] at hshape
  obtain ⟨⟨⟨⟨⟨⟨⟨⟨_, hfn⟩, _⟩, _⟩, _⟩, _⟩, hlJsz⟩, hkr⟩, hterms⟩ := hshape
  have ht : ∀ t ∈ b.terms, TermFacts b t := fun t hm => termFacts_of_termOk b t (hterms t hm)
  have hkr' : ∀ e ∈ b.kEnt, e.1 < b.nTotal ∧ e.2.1 < b.nTotal := fun e he => hkr e he
  have hcoercJ_vnorm : ∀ x : Fin b.nFree → ℝ, (b.mu.val : ℝ) * vnorm x ^ 2 ≤ x ⬝ᵥ (jacMat b *ᵥ x) :=
    ivGershgorinOk_sound (jEntries b) b.permJ b.lJCols b.mu (jacMat b)
      hlJsz (jEntries_range b) (symEnclosed_j b ht) hgershJ
  have hcoercJ : ∀ x : Fin b.nFree → ℝ, (b.mu.val : ℝ) * (x ⬝ᵥ x) ≤ x ⬝ᵥ (jacMat b *ᵥ x) := fun x => by
    simpa [vnorm_sq_eq_dot] using hcoercJ_vnorm x
  -- Extract Kantorovich inequalities
  unfold kantorovichOk at hkant
  simp only [Bool.and_eq_true] at hkant
  obtain ⟨⟨⟨⟨hμ0b, hβ0b⟩, hη0b⟩, hr0b⟩, hbranch⟩ := hkant
  have hμ : (0 : ℝ) < b.mu.val := by exact_mod_cast (Dy.pos_iff _).mp hμ0b
  have hβ : (0 : ℝ) ≤ b.beta.val := by exact_mod_cast (Dy.nonneg_iff _).mp hβ0b
  have hη : (0 : ℝ) ≤ b.eta.val := by exact_mod_cast (Dy.nonneg_iff _).mp hη0b
  have hr : (0 : ℝ) ≤ b.radius.val := by exact_mod_cast (Dy.nonneg_iff _).mp hr0b
  have hstep_s := newtonStepOk_sound b hfn hkr' ht hμ hcoercJ hstep
  have hquad_s := betaOk_sound b ht hbeta
  have hball : (b.eta.val : ℝ) * (b.mu.val : ℝ) + (b.beta.val : ℝ) * (b.radius.val : ℝ) ^ 2 ≤
      (b.mu.val : ℝ) * (b.radius.val : ℝ) := by
    by_cases hbm : b.beta.m = 0
    · have hβzero : (b.beta.val : ℝ) = 0 := by simp [Dy.val, hbm]
      simp only [hbm, beq_self_eq_true, ite_true, Bool.and_eq_true] at hbranch
      have hle : (b.eta.val : ℝ) ≤ (b.radius.val : ℝ) := by
        exact_mod_cast (Dy.le_iff _ _).mp hbranch.1
      rw [hβzero]; nlinarith
    · have hbmf : (b.beta.m == 0) = false := beq_false_of_ne hbm
      simp only [hbmf, Bool.false_eq_true, ite_false, Bool.and_eq_true] at hbranch
      have hq := (Dy.le_iff _ _).mp hbranch.1.1.2
      simp only [val_add, val_mul] at hq
      have hr' : ((b.eta.val * b.mu.val + b.beta.val * b.radius.val * b.radius.val : ℚ) : ℝ) ≤
          ((b.mu.val * b.radius.val : ℚ) : ℝ) := by exact_mod_cast hq
      push_cast at hr'
      nlinarith
  have hcontr : 2 * (b.beta.val : ℝ) * (b.radius.val : ℝ) < (b.mu.val : ℝ) := by
    by_cases hbm : b.beta.m = 0
    · have hβzero : (b.beta.val : ℝ) = 0 := by simp [Dy.val, hbm]
      rw [hβzero]; linarith
    · have hbmf : (b.beta.m == 0) = false := beq_false_of_ne hbm
      simp only [hbmf, Bool.false_eq_true, ite_false, Bool.and_eq_true] at hbranch
      have hq := (dyLt_iff _ _).mp hbranch.1.2
      simp only [val_mul] at hq
      have h2 : (⟨2, 0⟩ : Dy).val = 2 := by simp [Dy.val]
      rw [h2] at hq
      have hr' : ((2 * b.beta.val * b.radius.val : ℚ) : ℝ) < (b.mu.val : ℝ) := by exact_mod_cast hq
      push_cast at hr'
      exact hr'
  obtain ⟨δStar, hFStar, hδr, huniq⟩ :=
    pdelta_banach_exists_unique b hfn hμ hβ hη hr hcoercJ hstep_s hquad_s hball hcontr
  refine ⟨hfn, uFree b + δStar, hFStar, by simpa using hδr, ?_⟩
  intro u' hFu' hball'
  set δ' := u' - uFree b
  have hu'_eq : uFree b + δ' = u' := by simp [δ']
  have hcond : (b.beta.val : ℝ) = 0 ∨ 2 * (b.beta.val : ℝ) * vnorm δ' < (b.mu.val : ℝ) := by
    by_cases hbm : b.beta.m = 0
    · left; simp [Dy.val, hbm]
    · right
      have hbmf : (b.beta.m == 0) = false := beq_false_of_ne hbm
      simp only [hbmf, Bool.false_eq_true, ite_false, Bool.and_eq_true] at hbranch
      have hβpos : (0 : ℝ) < b.beta.val := by
        have hne : b.beta.val ≠ 0 := by
          unfold Dy.val
          exact mul_ne_zero (by exact_mod_cast hbm) (Dy.two_zpow_pos b.beta.e).ne'
        exact lt_of_le_of_ne hβ (Ne.symm (by exact_mod_cast hne))
      cases hru : b.uniquenessRadius with
      | none =>
        rw [hru] at hbranch
        simp at hbranch
      | some ru =>
        rw [hru] at hbranch hball'
        have hru_and := Bool.and_eq_true _ _ |>.mp hbranch.2
        have hq := (Dy.le_iff _ _).mp hru_and.2
        simp only [val_mul] at hq
        have h2 : (⟨2, 0⟩ : Dy).val = 2 := by simp [Dy.val]
        rw [h2] at hq
        have hle_r : 2 * (b.beta.val : ℝ) * (ru.val : ℝ) ≤ (b.mu.val : ℝ) := by
          have : ((2 * b.beta.val * ru.val : ℚ) : ℝ) ≤ (b.mu.val : ℝ) := by exact_mod_cast hq
          simpa using this
        have hlt_r : 2 * (b.beta.val : ℝ) * vnorm δ' < 2 * (b.beta.val : ℝ) * (ru.val : ℝ) :=
          mul_lt_mul_of_pos_left hball' (by positivity)
        linarith
  have hδeq := huniq δ' (hu'_eq.symm ▸ hFu') hcond
  rw [← hu'_eq, hδeq]

/-- **Verified second-order stability.** When the optional stability certificate `st` is
present and `check b = true`, the exact tangent stiffness `K + K_G(uStar)` at every
equilibrium within the certified radius `‖uStar - ũ_F‖₂ ≤ radius` is strictly positive
definite with coercivity margin at least `st.margin > 0`. -/
theorem check_sound_stability (b : PDBundle) (h : check b = true)
    (st : StabilityCert) (hst : b.stability = some st)
    (uStar : Fin b.nFree → ℝ) (hu : vnorm (uStar - uFree b) ≤ (b.radius.val : ℝ)) :
    (∀ x : Fin b.nFree → ℝ,
      (st.margin.val : ℝ) * (x ⬝ᵥ x) ≤ x ⬝ᵥ (tangentStiff b uStar *ᵥ x)) ∧
    (∀ x : Fin b.nFree → ℝ, x ≠ 0 → 0 < x ⬝ᵥ (tangentStiff b uStar *ᵥ x)) := by
  have hAll := h
  simp only [check, Bool.and_eq_true] at hAll
  obtain ⟨⟨⟨⟨⟨hshape, hkant⟩, hbeta⟩, _⟩, _⟩, hstab⟩ := hAll
  simp only [shapeOk, Bool.and_eq_true, beq_iff_eq, decide_eq_true_eq,
    List.all_eq_true, Array.all_eq_true_iff_forall_mem] at hshape
  obtain ⟨⟨⟨⟨⟨⟨⟨⟨_, hfn⟩, _⟩, _⟩, _⟩, _⟩, _⟩, _⟩, hterms⟩ := hshape
  have ht : ∀ t ∈ b.terms, TermFacts b t := fun t hm => termFacts_of_termOk b t (hterms t hm)
  unfold stabilityOk at hstab
  rw [hst] at hstab
  simp only [Bool.and_eq_true, beq_iff_eq] at hstab
  obtain ⟨⟨⟨⟨⟨_, hlAsz⟩, hμA0b⟩, hmarg0b⟩, hmarg_le⟩, hgershA⟩ := hstab
  unfold kantorovichOk at hkant
  simp only [Bool.and_eq_true] at hkant
  obtain ⟨⟨⟨⟨_, hβ0b⟩, _⟩, hr0b⟩, _⟩ := hkant
  have hμA : (0 : ℝ) < st.muA.val := by exact_mod_cast (Dy.pos_iff _).mp hμA0b
  have hmarg : (0 : ℝ) < st.margin.val := by exact_mod_cast (Dy.pos_iff _).mp hmarg0b
  have hβ : (0 : ℝ) ≤ b.beta.val := by exact_mod_cast (Dy.nonneg_iff _).mp hβ0b
  have hr : (0 : ℝ) ≤ b.radius.val := by exact_mod_cast (Dy.nonneg_iff _).mp hr0b
  have hle_marg : (st.margin.val : ℝ) + (b.beta.val : ℝ) * (b.radius.val : ℝ) ≤ (st.muA.val : ℝ) := by
    have hq := (Dy.le_iff _ _).mp hmarg_le
    simp only [val_add, val_mul] at hq
    exact_mod_cast hq
  have hcoercA_vnorm : ∀ x : Fin b.nFree → ℝ,
      (st.muA.val : ℝ) * vnorm x ^ 2 ≤ x ⬝ᵥ (tangentStiff b (uFree b) *ᵥ x) :=
    ivGershgorinOk_sound (a0Entries b) st.permA st.lACols st.muA (tangentStiff b (uFree b))
      hlAsz (a0Entries_range b) (symEnclosed_a0 b ht) hgershA
  have hcoercA : ∀ x : Fin b.nFree → ℝ,
      (st.muA.val : ℝ) * (x ⬝ᵥ x) ≤ x ⬝ᵥ (tangentStiff b (uFree b) *ᵥ x) := fun x => by
    simpa [vnorm_sq_eq_dot] using hcoercA_vnorm x
  set δ := uStar - uFree b
  have hu_eq : uFree b + δ = uStar := by simp [δ]
  set A0 := tangentStiff b (uFree b)
  set dA := tangentStiff b uStar - A0
  have hsum_A : A0 + dA = tangentStiff b uStar := by simp [dA]
  have hdA : ∀ x : Fin b.nFree → ℝ,
      (dA *ᵥ x) ⬝ᵥ (dA *ᵥ x) ≤ ((b.beta.val : ℝ) * (b.radius.val : ℝ)) ^ 2 * (x ⬝ᵥ x) := by
    intro x
    have hmul : dA *ᵥ x = quadMap b δ x := by
      dsimp only [dA, A0]
      rw [← hu_eq]
      exact tangentStiff_sub_mulVec b hfn δ x
    rw [hmul, ← vnorm_sq_eq_dot, ← vnorm_sq_eq_dot]
    have hq := betaOk_sound b ht hbeta δ x
    have hle : vnorm (quadMap b δ x) ≤ (b.beta.val : ℝ) * (b.radius.val : ℝ) * vnorm x := by
      have h1 : (b.beta.val : ℝ) * vnorm δ * vnorm x ≤ (b.beta.val : ℝ) * (b.radius.val : ℝ) * vnorm x :=
        mul_le_mul_of_nonneg_right (mul_le_mul_of_nonneg_left hu hβ) (vnorm_nonneg x)
      exact hq.trans h1
    calc vnorm (quadMap b δ x) ^ 2
        ≤ ((b.beta.val : ℝ) * (b.radius.val : ℝ) * vnorm x) ^ 2 :=
          sq_le_sq' (by linarith [vnorm_nonneg (quadMap b δ x)]) hle
      _ = ((b.beta.val : ℝ) * (b.radius.val : ℝ)) ^ 2 * vnorm x ^ 2 := by ring
  have hstab_thm := pdelta_exact_solution_stability_margin A0 dA hμA hβ hr
    (by linarith) hcoercA hdA
  rw [hsum_A] at hstab_thm
  constructor
  · intro x
    have h1 := hstab_thm.1 x
    have hdot_nn : 0 ≤ x ⬝ᵥ x := by rw [← vnorm_sq_eq_dot]; exact sq_nonneg _
    have h2 : (st.margin.val : ℝ) * (x ⬝ᵥ x) ≤ ((st.muA.val : ℝ) - (b.beta.val : ℝ) * (b.radius.val : ℝ)) * (x ⬝ᵥ x) :=
      mul_le_mul_of_nonneg_right (by linarith) hdot_nn
    linarith
  · exact hstab_thm.2

end Certify.PDelta
