import Mathlib.Basic.Real.Basic
import Mathlib.Data.Fin.Basic
import Mathlib.Algebra.BigOperators.Group.Finset.Basic
import Mathlib.Algebra.BigOperators.Ring.Finset
import Mathlib.Algebra.BigOperators.Fin
import Mathlib.Algebra.Order.BigOperators.Group.Finset
import Mathlib.Analysis.Real.Sqrt
import Mathlib.Tactic.Ring
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.LinearCombination
import Mathlib.Tactic.Positivity
import Mathlib.Tactic.FieldSimp

/-!
# Certified Minimum-Weight Truss Optimization with Euler Buckling & Stress Singularities

Core mathematical model over `ℝ` for pin-jointed truss ground structures with:
- Static equilibrium `B N = f`,
- Tension and compression yield constraints `-σ_C A_e ≤ N_e ≤ σ_T A_e`,
- Nonlinear Euler buckling `-N_e ≤ c_e A_e^2` (for geometrically similar sections `I_e = κ A_e^2`),
- Stress-singularity complementarity (`A_e > 0 → σ_min ≤ N_e / A_e ≤ σ_max`).

Core theorems proved in this module (zero `sorry`):
1. `virtual_work_truss` and `equilibrium_virtual_work`: exact nodal virtual work identity.
2. `michell_lp_dual_lower_bound`: classical convex Michell LP dual lower bound.
3. `quadratic_amgm_sos`: exact completing-the-square / AM-GM identity
   `d * A^2 + λ^2 / (4 * d) ≥ λ * A`.
4. `buckling_conic_dual_lower_bound` and `buckling_conic_dual_weight_bound`: single-shot,
   zero-branching degree-2 SOS conic dual certifying global minimum-weight lower bounds over ALL
   nonlinear Euler-buckling feasible trusses.
5. `buckling_secant_psatz` and `buckling_secant_dual_lower_bound`: exact degree-2 Positivstellensatz
   box-secant dual on arbitrary area intervals `[a_e, b_e]`.
6. `weight_cut_self_consistent_bound`: eliminates artificial area upper bounds `A_max` completely.
7. `euler_buckling_convex_envelope_tight` and `buckling_nonconvexity_economy_of_scale`: exact
   single-strut optimal area `A* = max(P/σ_C, √(P/c_e))`, transition threshold `P_trans = σ_C^2/c_e`,
   `W ∝ |N|^(1/2) L^2` scaling law, and exact `√2` nonconvexity penalty under parallel splitting.
-/

namespace CertifiedTrussOpt

open scoped BigOperators

/-- A pin-jointed truss ground structure with `ndof` nodal degrees of freedom and `m` candidate bars.
- `B k e`: equilibrium matrix entry (projection of axial force `N e` onto DOF `k`).
- `L e > 0`: bar length.
- `rho e > 0`: material mass/weight density per unit volume.
- `sigT e, sigC e > 0`: tension and compression yield stress limits.
- `cBuck e > 0`: Euler buckling coefficient `π² E κ / L_e²` (so `P_cr(A_e) = c_e A_e²`).
- `f k`: external nodal load on DOF `k`. -/
structure TrussProblem (ndof m : Nat) where
  B : Fin ndof → Fin m → ℝ
  L : Fin m → ℝ
  L_pos : ∀ e, 0 < L e
  rho : Fin m → ℝ
  rho_pos : ∀ e, 0 < rho e
  sigT : Fin m → ℝ
  sigT_pos : ∀ e, 0 < sigT e
  sigC : Fin m → ℝ
  sigC_pos : ∀ e, 0 < sigC e
  cBuck : Fin m → ℝ
  cBuck_pos : ∀ e, 0 < cBuck e
  f : Fin ndof → ℝ

/-- Weight per unit cross-sectional area of bar `e`: `w_e = ρ_e L_e > 0`. -/
def barWeight {ndof m : Nat} (P : TrussProblem ndof m) (e : Fin m) : ℝ :=
  P.rho e * P.L e

lemma barWeight_pos {ndof m : Nat} (P : TrussProblem ndof m) (e : Fin m) :
    0 < barWeight P e :=
  mul_pos (P.rho_pos e) (P.L_pos e)

/-- Total structural weight `W(A) = ∑_e ρ_e L_e A_e`. -/
def totalWeight {ndof m : Nat} (P : TrussProblem ndof m) (A : Fin m → ℝ) : ℝ :=
  ∑ e : Fin m, barWeight P e * A e

/-- Static equilibrium residual on DOF `k`: `(B N)_k - f_k`. -/
def eqRes {ndof m : Nat} (P : TrussProblem ndof m) (N : Fin m → ℝ) (k : Fin ndof) : ℝ :=
  (∑ e : Fin m, P.B k e * N e) - P.f k

/-- Virtual elongation / dual force projection `(B^T u)_e = ∑_k B_{k,e} u_k`. -/
def virtualElong {ndof m : Nat} (P : TrussProblem ndof m) (u : Fin ndof → ℝ) (e : Fin m) : ℝ :=
  ∑ k : Fin ndof, P.B k e * u k

/-- External virtual work `f^T u = ∑_k f_k u_k`. -/
def extWork {ndof m : Nat} (P : TrussProblem ndof m) (u : Fin ndof → ℝ) : ℝ :=
  ∑ k : Fin ndof, P.f k * u k

/-- Classical Michell plastic/yield-only feasible truss design `(A, N)`. -/
structure MichellFeasible {ndof m : Nat} (P : TrussProblem ndof m)
    (A N : Fin m → ℝ) : Prop where
  area_nonneg : ∀ e, 0 ≤ A e
  eq : ∀ k, eqRes P N k = 0
  tension_yield : ∀ e, N e ≤ P.sigT e * A e
  comp_yield : ∀ e, -N e ≤ P.sigC e * A e

/-- Nonlinear Euler-buckling feasible truss design `(A, N)`: adds `-N_e ≤ c_e A_e²` to every bar. -/
structure BucklingFeasible {ndof m : Nat} (P : TrussProblem ndof m)
    (A N : Fin m → ℝ) : Prop extends MichellFeasible P A N where
  euler_buckling : ∀ e, -N e ≤ P.cBuck e * (A e) ^ 2

/-- Stress-singularity complementarity design (Kirsch 1990 / Rozvany 2001):
when `A_e > 0`, axial stress `N_e / A_e` must satisfy member-specific limits `[σ_min, σ_max]`,
whereas `A_e = 0` removes the bar and its stress constraint (`N_e = 0`). -/
structure StressSingularityFeasible {ndof m : Nat} (P : TrussProblem ndof m)
    (sigMin sigMax : Fin m → ℝ) (A N : Fin m → ℝ) : Prop where
  area_nonneg : ∀ e, 0 ≤ A e
  eq : ∀ k, eqRes P N k = 0
  zero_force_when_absent : ∀ e, A e = 0 → N e = 0
  stress_when_present : ∀ e, 0 < A e → sigMin e ≤ N e / A e ∧ N e / A e ≤ sigMax e

/-- **Exact Nodal Virtual Work Identity:**
`∑_k ((BN)_k - f_k) u_k = ∑_e (B^T u)_e N_e - f^T u`. -/
theorem virtual_work_truss {ndof m : Nat} (P : TrussProblem ndof m)
    (N : Fin m → ℝ) (u : Fin ndof → ℝ) :
    (∑ k : Fin ndof, eqRes P N k * u k) =
      (∑ e : Fin m, virtualElong P u e * N e) - extWork P u := by
  unfold eqRes virtualElong extWork
  have hsplit : (∑ k : Fin ndof, ((∑ e : Fin m, P.B k e * N e) - P.f k) * u k) =
      (∑ k : Fin ndof, (∑ e : Fin m, P.B k e * N e) * u k) - ∑ k : Fin ndof, P.f k * u k := by
    rw [← Finset.sum_sub_distrib]
    apply Finset.sum_congr rfl; intro k _; ring
  rw [hsplit]
  congr 1
  calc ∑ k : Fin ndof, (∑ e : Fin m, P.B k e * N e) * u k
      = ∑ k : Fin ndof, ∑ e : Fin m, (P.B k e * u k) * N e := by
        apply Finset.sum_congr rfl; intro k _
        rw [Finset.sum_mul]
        apply Finset.sum_congr rfl; intro e _; ring
    _ = ∑ e : Fin m, ∑ k : Fin ndof, (P.B k e * u k) * N e := Finset.sum_comm
    _ = ∑ e : Fin m, (∑ k : Fin ndof, P.B k e * u k) * N e := by
        apply Finset.sum_congr rfl; intro e _
        rw [Finset.sum_mul]

/-- Under static equilibrium `B N = f`, external virtual work equals internal virtual work. -/
theorem equilibrium_virtual_work {ndof m : Nat} (P : TrussProblem ndof m)
    {N : Fin m → ℝ} (heq : ∀ k, eqRes P N k = 0) (u : Fin ndof → ℝ) :
    extWork P u = ∑ e : Fin m, virtualElong P u e * N e := by
  have h := virtual_work_truss P N u
  have hz : (∑ k : Fin ndof, eqRes P N k * u k) = 0 := by
    apply Finset.sum_eq_zero; intro k _; rw [heq k, zero_mul]
  linarith

/-- Total weight of any feasible truss is nonnegative. -/
theorem totalWeight_nonneg {ndof m : Nat} {P : TrussProblem ndof m} {A N : Fin m → ℝ}
    (hfeas : MichellFeasible P A N) : 0 ≤ totalWeight P A := by
  unfold totalWeight
  apply Finset.sum_nonneg
  intro e _
  exact mul_nonneg (le_of_lt (barWeight_pos P e)) (hfeas.area_nonneg e)

/-- Zero cross-sectional area forces zero axial force under yield constraints. -/
theorem zero_area_zero_force {ndof m : Nat} {P : TrussProblem ndof m} {A N : Fin m → ℝ}
    (hfeas : MichellFeasible P A N) {e : Fin m} (hA0 : A e = 0) : N e = 0 := by
  have ht := hfeas.tension_yield e
  have hc := hfeas.comp_yield e
  rw [hA0, mul_zero] at ht hc
  linarith

/-! ### Theorem 1: Classical Convex Michell LP Dual Lower Bound -/

/-- **Theorem 1 (Michell LP Dual Lower Bound):**
Any dual nodal displacement vector `u` and nonnegative yield multipliers `τ, γ ≥ 0` satisfying
`(B^T u)_e = τ_e - γ_e` and `τ_e σ_{T,e} + γ_e σ_{C,e} ≤ ρ_e L_e` certify the global volume/weight
lower bound `f^T u ≤ W(A)` over all `MichellFeasible` (hence all `BucklingFeasible`) trusses. -/
theorem michell_lp_dual_lower_bound {ndof m : Nat} (P : TrussProblem ndof m)
    (u : Fin ndof → ℝ) (tau gamma : Fin m → ℝ)
    (htau : ∀ e, 0 ≤ tau e)
    (hgamma : ∀ e, 0 ≤ gamma e)
    (hdual_eq : ∀ e, virtualElong P u e = tau e - gamma e)
    (hdual_cost : ∀ e, tau e * P.sigT e + gamma e * P.sigC e ≤ barWeight P e)
    {A N : Fin m → ℝ} (hfeas : MichellFeasible P A N) :
    extWork P u ≤ totalWeight P A := by
  rw [equilibrium_virtual_work P hfeas.eq u]
  unfold totalWeight
  apply Finset.sum_le_sum
  intro e _
  rw [hdual_eq e]
  have h1 : tau e * N e ≤ tau e * (P.sigT e * A e) :=
    mul_le_mul_of_nonneg_left (hfeas.tension_yield e) (htau e)
  have h2 : gamma e * (-N e) ≤ gamma e * (P.sigC e * A e) :=
    mul_le_mul_of_nonneg_left (hfeas.comp_yield e) (hgamma e)
  have h3 : (tau e * P.sigT e + gamma e * P.sigC e) * A e ≤ barWeight P e * A e :=
    mul_le_mul_of_nonneg_right (hdual_cost e) (hfeas.area_nonneg e)
  linarith

/-! ### Theorem 2: Global Quadratic-SOS Conic Dual for Nonlinear Euler-Buckling Trusses -/

/-- **Exact Quadratic / AM-GM Sum-of-Squares Identity:**
For every `d > 0` and all real `λ, A`, `d A² + λ² / (4 d) - λ A = d (A - λ / (2 d))² ≥ 0`,
so `λ A ≤ d A² + λ² / (4 d)`. -/
theorem quadratic_amgm_sos {d : ℝ} (hd : 0 < d) (lam A : ℝ) :
    lam * A ≤ d * A ^ 2 + lam ^ 2 / (4 * d) := by
  have hsq : 0 ≤ d * (A - lam / (2 * d)) ^ 2 := mul_nonneg (le_of_lt hd) (sq_nonneg _)
  have hid : d * A ^ 2 + lam ^ 2 / (4 * d) - lam * A = d * (A - lam / (2 * d)) ^ 2 := by
    field_simp
    ring
  linarith

/-- For nonnegative bar weights `w_e ≥ 0` and areas `A_e ≥ 0`,
`(∑_e w_e A_e)² ≥ ∑_e (w_e A_e)²` (all cross terms `w_e w_{e'} A_e A_{e'} ≥ 0`). -/
theorem totalWeight_sq_ge_sum_sq {ndof m : Nat} (P : TrussProblem ndof m)
    {A : Fin m → ℝ} (hA : ∀ e, 0 ≤ A e) :
    (∑ e : Fin m, (barWeight P e) ^ 2 * (A e) ^ 2) ≤ (totalWeight P A) ^ 2 := by
  unfold totalWeight
  have hterm_nn : ∀ e : Fin m, 0 ≤ barWeight P e * A e :=
    fun e => mul_nonneg (le_of_lt (barWeight_pos P e)) (hA e)
  have hexp : (∑ e : Fin m, barWeight P e * A e) ^ 2 =
      ∑ e : Fin m, ∑ e' : Fin m, (barWeight P e * A e) * (barWeight P e' * A e') := by
    rw [sq, Finset.sum_mul]
    apply Finset.sum_congr rfl; intro e _
    rw [Finset.mul_sum]
  rw [hexp]
  apply Finset.sum_le_sum
  intro e _
  have hdiag : (barWeight P e) ^ 2 * (A e) ^ 2 =
      (barWeight P e * A e) * (barWeight P e * A e) := by ring
  rw [hdiag]
  exact Finset.single_le_sum
    (fun e' _ => mul_nonneg (hterm_nn e) (hterm_nn e')) (Finset.mem_univ e)

/-- **Theorem 2 (Global Quadratic-SOS Conic Dual for Euler-Buckling Trusses):**
Using zero spatial branching and zero artificial area upper bounds, any dual nodal displacement `u`,
nonnegative yield/buckling/AM-GM multipliers `(τ, γ, β, λ)`, and global weight coefficients
`μ₂, μ₁ ≥ 0` satisfy the exact degree-2 SOS lower bound:
`μ₂ W(A)² + μ₁ W(A) ≥ f^T u - ∑_e (if d_e > 0 then λ_e² / (4 d_e) else 0)`
over EVERY `BucklingFeasible` truss `(A, N)`, where `d_e = μ₂ w_e² - β_e c_e ≥ 0`. -/
theorem buckling_conic_dual_lower_bound {ndof m : Nat} (P : TrussProblem ndof m)
    (mu2 mu1 : ℝ) (hmu2 : 0 ≤ mu2) (_hmu1 : 0 ≤ mu1)
    (u : Fin ndof → ℝ) (tau gamma beta lam : Fin m → ℝ)
    (htau : ∀ e, 0 ≤ tau e)
    (hgamma : ∀ e, 0 ≤ gamma e)
    (hbeta : ∀ e, 0 ≤ beta e)
    (hdual_eq : ∀ e, virtualElong P u e = tau e - gamma e - beta e)
    (hquad_cap : ∀ e, beta e * P.cBuck e ≤ mu2 * (barWeight P e) ^ 2)
    (hlam_slack : ∀ e, lam e = 0 ∨ 0 < mu2 * (barWeight P e) ^ 2 - beta e * P.cBuck e)
    (hlin_cap : ∀ e, tau e * P.sigT e + gamma e * P.sigC e ≤ mu1 * barWeight P e + lam e)
    {A N : Fin m → ℝ} (hfeas : BucklingFeasible P A N) :
    extWork P u -
        (∑ e : Fin m,
          if 0 < mu2 * (barWeight P e) ^ 2 - beta e * P.cBuck e then
            (lam e) ^ 2 / (4 * (mu2 * (barWeight P e) ^ 2 - beta e * P.cBuck e))
          else 0)
      ≤ mu2 * (totalWeight P A) ^ 2 + mu1 * totalWeight P A := by
  have hvw := equilibrium_virtual_work P hfeas.eq u
  have hwsq := totalWeight_sq_ge_sum_sq P hfeas.area_nonneg
  have hmu2_sq : mu2 * (∑ e : Fin m, (barWeight P e) ^ 2 * (A e) ^ 2) ≤
      mu2 * (totalWeight P A) ^ 2 := mul_le_mul_of_nonneg_left hwsq hmu2
  have hmember : ∀ e : Fin m,
      virtualElong P u e * N e -
        (if 0 < mu2 * (barWeight P e) ^ 2 - beta e * P.cBuck e then
          (lam e) ^ 2 / (4 * (mu2 * (barWeight P e) ^ 2 - beta e * P.cBuck e))
        else 0)
      ≤ mu2 * ((barWeight P e) ^ 2 * (A e) ^ 2) + mu1 * (barWeight P e * A e) := by
    intro e
    rw [hdual_eq e]
    have ht : tau e * N e ≤ tau e * (P.sigT e * A e) :=
      mul_le_mul_of_nonneg_left (hfeas.tension_yield e) (htau e)
    have hg : gamma e * (-N e) ≤ gamma e * (P.sigC e * A e) :=
      mul_le_mul_of_nonneg_left (hfeas.comp_yield e) (hgamma e)
    have hb : beta e * (-N e) ≤ beta e * (P.cBuck e * (A e) ^ 2) :=
      mul_le_mul_of_nonneg_left (hfeas.euler_buckling e) (hbeta e)
    have hl : (tau e * P.sigT e + gamma e * P.sigC e) * A e ≤
        (mu1 * barWeight P e + lam e) * A e :=
      mul_le_mul_of_nonneg_right (hlin_cap e) (hfeas.area_nonneg e)
    set d := mu2 * (barWeight P e) ^ 2 - beta e * P.cBuck e
    by_cases hd : 0 < d
    · simp only [hd, ↓reduceIte]
      have hamgm := quadratic_amgm_sos hd (lam e) (A e)
      nlinarith
    · simp only [hd, ↓reduceIte]
      have hlam0 : lam e = 0 := by
        rcases hlam_slack e with h0 | hpos
        · exact h0
        · exact absurd hpos hd
      have hd_nn : 0 ≤ d := sub_nonneg.mpr (hquad_cap e)
      have hdsq : 0 ≤ d * (A e) ^ 2 := mul_nonneg hd_nn (sq_nonneg (A e))
      rw [hlam0, add_zero] at hl
      nlinarith
  have hsum := Finset.sum_le_sum (fun e (_ : e ∈ Finset.univ) => hmember e)
  rw [Finset.sum_sub_distrib, Finset.sum_add_distrib, ← Finset.mul_sum, ← Finset.mul_sum] at hsum
  unfold totalWeight at hmu2_sq ⊢
  linarith

/-- Corollary: translating the quadratic lower bound `μ₂ W² + μ₁ W ≥ R` directly into a certified
weight lower bound `W_cert ≤ W(A)` whenever `μ₂ W_cert² + μ₁ W_cert ≤ R` (`μ₂ + μ₁ > 0`, `W_cert ≥ 0`). -/
theorem buckling_conic_dual_weight_bound {mu2 mu1 R Wcert W : ℝ}
    (hmu2 : 0 ≤ mu2) (hmu1 : 0 ≤ mu1) (hpos : 0 < mu2 + mu1)
    (_hWcert : 0 ≤ Wcert) (hW : 0 ≤ W)
    (hcert : mu2 * Wcert ^ 2 + mu1 * Wcert ≤ R)
    (hquad : R ≤ mu2 * W ^ 2 + mu1 * W) :
    Wcert ≤ W := by
  by_contra hlt
  push Not at hlt
  have hdiff_pos : 0 < Wcert - W := by linarith
  have hfactor : (mu2 * Wcert ^ 2 + mu1 * Wcert) - (mu2 * W ^ 2 + mu1 * W) =
      (Wcert - W) * (mu2 * (Wcert + W) + mu1) := by ring
  have hstrict : 0 < mu2 * (Wcert + W) + mu1 := by
    by_cases h2 : 0 < mu2
    · have hsum_pos : 0 < Wcert + W := by linarith
      nlinarith
    · have h2z : mu2 = 0 := le_antisymm (not_lt.mp h2) hmu2
      rw [h2z] at hpos ⊢
      linarith
  have hgt : 0 < (Wcert - W) * (mu2 * (Wcert + W) + mu1) := mul_pos hdiff_pos hstrict
  linarith

/-! ### Theorem 3: Exact Degree-2 Buckling Secant Positivstellensatz & Self-Consistent Weight-Cut -/

/-- **Exact Degree-2 Buckling Secant Positivstellensatz Identity:**
On any area interval `a ≤ A ≤ b`, nonlinear Euler buckling `-N ≤ c A²` (`c > 0`) implies the
exact linear secant inequality `-N ≤ c (a + b) A - c a b` via the algebraic SOS/product identity
`c (a + b) A - c a b + N = (c A² + N) + c (A - a) (b - A) ≥ 0`. -/
theorem buckling_secant_psatz {c a b A N : ℝ} (hc : 0 < c)
    (hlo : a ≤ A) (hhi : A ≤ b) (hbuck : -N ≤ c * A ^ 2) :
    0 ≤ c * (a + b) * A - c * a * b + N := by
  have hid : c * (a + b) * A - c * a * b + N =
      (c * A ^ 2 + N) + c * ((A - a) * (b - A)) := by ring
  rw [hid]
  have h1 : 0 ≤ c * A ^ 2 + N := by linarith
  have h2 : 0 ≤ c * ((A - a) * (b - A)) :=
    mul_nonneg (le_of_lt hc) (mul_nonneg (by linarith) (by linarith))
  linarith

/-- **Theorem 3 (Box-Secant Positivstellensatz Dual Lower Bound):**
On any area box `lo e ≤ A e` (and `A e ≤ b` whenever `hi e = some b`) with optional forced-zero
bars `forcedZero e = true → A e = 0`, any dual tuple `(u, τ, γ, β, αLo, αHi)` certifies the exact
global weight lower bound
`f^T u + ∑_e (β_e c_e lo_e hi_e + αLo_e lo_e - αHi_e hi_e) ≤ W(A)`. -/
theorem buckling_secant_dual_lower_bound {ndof m : Nat} (P : TrussProblem ndof m)
    (lo : Fin m → ℝ) (hi : Fin m → Option ℝ) (forcedZero : Fin m → Bool)
    (u : Fin ndof → ℝ) (tau gamma beta alphaLo alphaHi : Fin m → ℝ)
    (htau : ∀ e, 0 ≤ tau e)
    (hgamma : ∀ e, 0 ≤ gamma e)
    (hbeta : ∀ e, 0 ≤ beta e)
    (halphaLo : ∀ e, 0 ≤ alphaLo e)
    (halphaHi : ∀ e, 0 ≤ alphaHi e)
    (hbeta_hi : ∀ e, hi e = none → beta e = 0)
    (halphaHi_hi : ∀ e, hi e = none → alphaHi e = 0)
    (hdual_eq : ∀ e, forcedZero e = false → virtualElong P u e = tau e - gamma e - beta e)
    (hdual_cost : ∀ e, forcedZero e = false →
      tau e * P.sigT e + gamma e * P.sigC e +
      beta e * P.cBuck e * (lo e + (hi e).getD 0) +
      alphaLo e - alphaHi e ≤ barWeight P e)
    {A N : Fin m → ℝ} (hfeas : BucklingFeasible P A N)
    (hlo : ∀ e, lo e ≤ A e)
    (hhi : ∀ e b, hi e = some b → A e ≤ b)
    (hzero : ∀ e, forcedZero e = true → A e = 0) :
    extWork P u +
      (∑ e : Fin m,
        if forcedZero e then (0 : ℝ)
        else beta e * P.cBuck e * lo e * (hi e).getD 0 +
             alphaLo e * lo e - alphaHi e * (hi e).getD 0)
      ≤ totalWeight P A := by
  rw [equilibrium_virtual_work P hfeas.eq u, ← Finset.sum_add_distrib]
  unfold totalWeight
  apply Finset.sum_le_sum
  intro e _
  cases hfz : forcedZero e with
  | true =>
    have hA0 : A e = 0 := hzero e hfz
    have hN0 : N e = 0 := zero_area_zero_force hfeas.toMichellFeasible hA0
    simp [hA0, hN0]
  | false =>
    simp only [Bool.false_eq_true, ↓reduceIte]
    have heq_e := hdual_eq e hfz
    have hcost_e := hdual_cost e hfz
    rw [heq_e]
    have ht : 0 ≤ tau e * (P.sigT e * A e - N e) :=
      mul_nonneg (htau e) (by linarith [hfeas.tension_yield e])
    have hg : 0 ≤ gamma e * (P.sigC e * A e + N e) :=
      mul_nonneg (hgamma e) (by linarith [hfeas.comp_yield e])
    have hlo_e : 0 ≤ alphaLo e * (A e - lo e) :=
      mul_nonneg (halphaLo e) (by linarith [hlo e])
    have hslack : 0 ≤ (barWeight P e - (tau e * P.sigT e + gamma e * P.sigC e +
        beta e * P.cBuck e * (lo e + (hi e).getD 0) + alphaLo e - alphaHi e)) * A e :=
      mul_nonneg (by linarith) (hfeas.area_nonneg e)
    cases hhi_e : hi e with
    | none =>
      have hb0 := hbeta_hi e hhi_e
      have ha0 := halphaHi_hi e hhi_e
      simp only [hhi_e, Option.getD_none, hb0, ha0] at hslack ⊢
      linarith
    | some b =>
      simp only [hhi_e, Option.getD_some] at hslack ⊢
      have hAb : A e ≤ b := hhi e b hhi_e
      have hsec := buckling_secant_psatz (P.cBuck_pos e) (hlo e) hAb (hfeas.euler_buckling e)
      have hbp : 0 ≤ beta e * (P.cBuck e * (lo e + b) * A e - P.cBuck e * lo e * b + N e) :=
        mul_nonneg (hbeta e) hsec
      have hhi_term : 0 ≤ alphaHi e * (b - A e) :=
        mul_nonneg (halphaHi e) (by linarith)
      linarith

/-- **Self-Consistent Weight-Cut Theorem:**
To certify `W_cert ≤ W(A)` over ALL `BucklingFeasible` trusses (with NO artificial upper bound
on cross-sectional areas `A_e`), it suffices to certify `W_cert ≤ W(A)` on the compact box
`∀ e, A e ≤ W_cert / (ρ_e L_e)`, since any design violating that box already exceeds `W_cert`! -/
theorem weight_cut_self_consistent_bound {ndof m : Nat} (P : TrussProblem ndof m)
    (Wcert : ℝ)
    (hboxed : ∀ A N, BucklingFeasible P A N →
      (∀ e, A e ≤ Wcert / barWeight P e) → Wcert ≤ totalWeight P A)
    {A N : Fin m → ℝ} (hfeas : BucklingFeasible P A N) :
    Wcert ≤ totalWeight P A := by
  by_cases hcap : ∀ e, A e ≤ Wcert / barWeight P e
  · exact hboxed A N hfeas hcap
  · push Not at hcap
    rcases hcap with ⟨e0, he0⟩
    have hw_pos := barWeight_pos P e0
    have hsingle : Wcert < barWeight P e0 * A e0 := by
      have := (div_lt_iff₀ hw_pos).mp he0
      linarith
    have hle_sum : barWeight P e0 * A e0 ≤ totalWeight P A := by
      unfold totalWeight
      exact Finset.single_le_sum
        (fun e _ => mul_nonneg (le_of_lt (barWeight_pos P e)) (hfeas.area_nonneg e))
        (Finset.mem_univ e0)
    linarith

/-! ### Theorem 4: Exact Single-Strut Optimal Area, Transition Slenderness, and `W ∝ |N|^(1/2) L²` Scaling -/

/-- **Theorem 4 (Exact Single-Strut Optimal Area, Buckling Transition, and `L²` Volume Scaling):**
For a single compressed strut carrying axial compression `P = -N > 0` with length `L > 0`,
yield stress `σ_C > 0`, and Euler buckling rigidity `K_E = π² E κ > 0` (`c = K_E / L²`):
1. Every feasible area `A ≥ 0` obeying `P ≤ σ_C A` and `P ≤ (K_E / L²) A²` satisfies
   `max (P / σ_C) (√(P / (K_E / L²))) ≤ A`, and this lower bound is strictly attained.
2. Buckling strictly governs yielding iff `P < σ_C² L² / K_E` (`P < σ_C² / c`).
3. In the buckling regime, exact minimum strut volume scales as `V_buck = √(P / K_E) * L²`
   (breaking Michell's linear `V_Michell = (P / σ_C) * L` scaling with strict ratio
   `V_buck / V_Michell = σ_C L / √(K_E P) > 1`). -/
theorem euler_buckling_convex_envelope_tight
    {P L sigC KE : ℝ} (hP : 0 < P) (hL : 0 < L) (hsigC : 0 < sigC) (hKE : 0 < KE) :
    let c := KE / L ^ 2
    let Astar := max (P / sigC) (Real.sqrt (P / c))
    (∀ A : ℝ, 0 ≤ A → P ≤ sigC * A → P ≤ c * A ^ 2 → Astar ≤ A) ∧
    (0 ≤ Astar ∧ P ≤ sigC * Astar ∧ P ≤ c * Astar ^ 2) ∧
    (P < sigC ^ 2 / c →
      Astar = Real.sqrt (P / c) ∧
      L * Astar = Real.sqrt (P / KE) * L ^ 2 ∧
      (P / sigC) * L < L * Astar) := by
  intro c Astar
  have hc : 0 < c := div_pos hKE (sq_pos_of_pos hL)
  have hPc_nonneg : 0 ≤ P / c := le_of_lt (div_pos hP hc)
  have hsqrt_sq : (Real.sqrt (P / c)) ^ 2 = P / c := Real.sq_sqrt hPc_nonneg
  refine ⟨?_, ?_, ?_⟩
  · -- Lower bound on all feasible A
    intro A hA hy hbu
    apply max_le
    · exact (div_le_iff₀ hsigC).mpr (by linarith)
    · have hA2 : P / c ≤ A ^ 2 := (div_le_iff₀ hc).mpr (by linarith)
      have hsq := Real.sqrt_le_sqrt hA2
      rwa [Real.sqrt_sq hA] at hsq
  · -- Attainment by Astar
    have hA_nn : 0 ≤ Astar := le_trans (le_of_lt (div_pos hP hsigC)) (le_max_left _ _)
    refine ⟨hA_nn, ?_, ?_⟩
    · have h1 : P / sigC ≤ Astar := le_max_left _ _
      have := (div_le_iff₀ hsigC).mp h1
      linarith
    · have h2 : Real.sqrt (P / c) ≤ Astar := le_max_right _ _
      have h2sq : (Real.sqrt (P / c)) ^ 2 ≤ Astar ^ 2 :=
        sq_le_sq' (by linarith [Real.sqrt_nonneg (P / c)]) h2
      rw [hsqrt_sq] at h2sq
      have := (div_le_iff₀ hc).mp h2sq
      linarith
  · -- Buckling-governed regime: P < σ_C² / c
    intro htrans
    have hlt : P / sigC < Real.sqrt (P / c) := by
      have h1 : (P / sigC) ^ 2 < P / c := by
        have hP_lt : P * c < sigC ^ 2 := (lt_div_iff₀ hc).mp htrans
        have hsig2 : 0 < sigC ^ 2 := sq_pos_of_pos hsigC
        rw [div_pow, div_lt_div_iff₀ hsig2 hc]
        nlinarith
      have hsq := Real.sqrt_lt_sqrt (sq_nonneg (P / sigC)) h1
      rwa [Real.sqrt_sq (le_of_lt (div_pos hP hsigC))] at hsq
    have hAeq : Astar = Real.sqrt (P / c) := max_eq_right (le_of_lt hlt)
    have hVeq : L * Real.sqrt (P / c) = Real.sqrt (P / KE) * L ^ 2 := by
      have hdiv : P / c = (P / KE) * L ^ 2 := by
        dsimp only [c]; field_simp
      rw [hdiv, Real.sqrt_mul (le_of_lt (div_pos hP hKE)), Real.sqrt_sq (le_of_lt hL)]
      ring
    refine ⟨hAeq, ?_, ?_⟩
    · rw [hAeq, hVeq]
    · rw [hAeq]
      nlinarith

/-- **Strict Nonconvexity / Economy of Scale in Euler Buckling:**
Splitting a compressive load `P > 0` equally across two identical parallel struts (each carrying
`P / 2`) requires total cross-sectional area `2 * √((P / 2) / c) = √2 * √(P / c)`, strictly
exceeding the single-strut area `√(P / c)` by the exact factor `√2 > 1`. -/
theorem buckling_nonconvexity_economy_of_scale {P c : ℝ} (hP : 0 < P) (hc : 0 < c) :
    2 * Real.sqrt ((P / 2) / c) = Real.sqrt 2 * Real.sqrt (P / c) ∧
    Real.sqrt (P / c) < 2 * Real.sqrt ((P / 2) / c) := by
  have hPc : 0 < P / c := div_pos hP hc
  have hsqrt2_sq : Real.sqrt 2 * Real.sqrt 2 = 2 := Real.mul_self_sqrt (by norm_num)
  have heq : 2 * Real.sqrt ((P / 2) / c) = Real.sqrt 2 * Real.sqrt (P / c) := by
    have hrewrite : (P / 2) / c = (P / c) / 2 := by ring
    rw [hrewrite, Real.sqrt_div (le_of_lt hPc)]
    have hsqrt2_ne : Real.sqrt 2 ≠ 0 := ne_of_gt (Real.sqrt_pos.mpr (by norm_num))
    field_simp
    nlinarith [hsqrt2_sq]
  refine ⟨heq, ?_⟩
  rw [heq]
  have h1 : (1 : ℝ) < Real.sqrt 2 := by
    have := Real.sqrt_lt_sqrt (by norm_num : (0 : ℝ) ≤ 1) (by norm_num : (1 : ℝ) < 2)
    simpa using this
  have hpos : 0 < Real.sqrt (P / c) := Real.sqrt_pos.mpr hPc
  nlinarith

end CertifiedTrussOpt
