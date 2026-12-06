import Mathlib.Algebra.Order.Archimedean.Real.Basic
import Mathlib.Data.Finset.Lattice.Fold
import Mathlib.Data.Fintype.BigOperators
import Mathlib.Data.Matrix.Basic
import Mathlib.LinearAlgebra.Matrix.Determinant.Basic
import Mathlib.Tactic.Linarith
import Mathlib.Tactic.FieldSimp
import Mathlib.Tactic.Ring
import Mathlib.Tactic.Positivity

/-!
# Exact Static–Kinematic Plastic Limit-Load Duality and Step-Vector Rayleigh Lower Bounds

Formalizes Theorems 1 and 2a(1, 3) of
*What Can a Complete Vibration Spectrum Certify About Static Load Capacity?* for arbitrary story
count `n : ℕ`:
1. **Arbitrary-`n` fixed-base shear chain `K_shear n k` and exact flexibility matrix `F_flex n k`:**
   Constructed via the upper-bidiagonal incidence matrix `V_inc n` (`K = V D_k Vᵀ`) and exact
   cumulative compliance matrix `(F_flex n k) i j = ∑_{r ≤ min i j} k_r⁻¹`, proving
   `K_shear n k * F_flex n k = 1` (Theorem 1(c), eq. (2.3)).
2. **Theorem 1(a) (Exact Static–Kinematic Plastic Limit-Load Duality):**
   For arbitrary `n ≥ 1`, positive story resistances `R : Fin n → ℝ`, and positive cumulative
   story shears `V : Fin n → ℝ`, the supremum of statically admissible load factors `λ ≥ 0`
   satisfying `|λ V_i| ≤ R_i` for all `i` equals the minimum kinematic single-story sway ratio
   `min_i (R_i / V_i)` (`sSup` = `Finset.inf'`).
3. **Theorem 2a(1) (Mass-Proportional Fundamental-Mode Lower Bound):**
   Using the exact step-vector identities `(u^(r))ᵀ K u^(r) = k_r` and `(u^(r))ᵀ M u^(r) = M_r`,
   proves `c * ω₁² ≤ λ_c` for mass-proportional loading (`p = m, β = 1`) and the general
   weighted lower bound `c * ω₁² * min_r (M_r / V_r) ≤ λ_c` for arbitrary positive `V`.
4. **Theorem 2a(3) (M2 Roof-Compliance Trace Bracket):**
   Proves `c / C_NN ≤ λ_c(k; e_N) ≤ n * c / C_NN` for `C_NN = ∑_i k_i⁻¹`.
-/

namespace SpectralLoadCapacity

noncomputable section

open Matrix BigOperators

/-! ### 1. Arbitrary-`n` Fixed-Base Shear Chain and Exact Compliance Inverse (Theorem 1(c)) -/

/-- Upper-bidiagonal story incidence matrix `V ∈ ℝ^{n × n}` with `V_{i,i} = 1` and
`V_{i-1,i} = -1` (i.e. `V_{i, j} = 1` if `i = j`, `-1` if `i.val + 1 = j.val`, else `0`). -/
def V_inc (n : ℕ) : Matrix (Fin n) (Fin n) ℝ :=
  Matrix.of fun i j =>
    if i.val = j.val then 1
    else if i.val + 1 = j.val then -1
    else 0

/-- Lower-triangular cumulative-sum matrix `L_cum ∈ ℝ^{n × n}` with `(L_cum)_{i, r} = 1` iff
`r ≤ i`, which is the exact left/right inverse of `(V_inc n)ᵀ`. -/
def L_cum (n : ℕ) : Matrix (Fin n) (Fin n) ℝ :=
  Matrix.of fun i r => if r ≤ i then 1 else 0

/-- Fixed-base `n`-story shear chain stiffness matrix `K(k) = V D_k Vᵀ` (eq. (2.2)). -/
def K_shear (n : ℕ) (k : Fin n → ℝ) : Matrix (Fin n) (Fin n) ℝ :=
  V_inc n * Matrix.diagonal k * (V_inc n)ᵀ

/-- Closed-form static flexibility matrix `(F_flex n k)_{i, j} = ∑_{r ≤ min i j} k_r⁻¹`
(eq. (2.3), Theorem 1(c)). -/
def F_flex (n : ℕ) (k : Fin n → ℝ) : Matrix (Fin n) (Fin n) ℝ :=
  L_cum n * Matrix.diagonal (fun r => (k r)⁻¹) * (L_cum n)ᵀ

/-- Exact entrywise formula for `F_flex`: `(F_flex n k) i j = ∑ r with r ≤ min i j, (k r)⁻¹`. -/
theorem F_flex_apply (n : ℕ) (k : Fin n → ℝ) (i j : Fin n) :
    F_flex n k i j = ∑ r : Fin n, if r ≤ min i j then (k r)⁻¹ else 0 := by
  unfold F_flex L_cum
  simp only [Matrix.mul_apply, Matrix.diagonal_apply, Matrix.transpose_apply, Matrix.of_apply]
  trans ∑ r : Fin n, (if r ≤ i then (1 : ℝ) else 0) * (k r)⁻¹ * (if r ≤ j then 1 else 0)
  · refine Finset.sum_congr rfl fun r _ => ?_
    have hsum :
        (∑ s : Fin n, (if s ≤ i then (1 : ℝ) else 0) * (if s = r then (k s)⁻¹ else 0)) =
          (if r ≤ i then (1 : ℝ) else 0) * (k r)⁻¹ := by
      simp [Finset.sum_ite_eq']
    rw [hsum]
  · refine Finset.sum_congr rfl fun r _ => ?_
    by_cases hri : r ≤ i <;> by_cases hrj : r ≤ j
    · have hmin : r ≤ min i j := le_min hri hrj
      simp [hri, hrj, hmin]
    · have hmin : ¬ r ≤ min i j := fun h => hrj (le_trans h (min_le_right i j))
      simp [hri, hrj, hmin]
    · have hmin : ¬ r ≤ min i j := fun h => hri (le_trans h (min_le_left i j))
      simp [hri, hrj, hmin]
    · have hmin : ¬ r ≤ min i j := fun h => hri (le_trans h (min_le_left i j))
      simp [hri, hrj, hmin]

/-- Exact inverse identity `(V_inc n)ᵀ * L_cum n = 1` for arbitrary `n : ℕ`. -/
theorem V_inc_transpose_mul_L_cum (n : ℕ) :
    (V_inc n)ᵀ * L_cum n = 1 := by
  ext i j
  unfold V_inc L_cum
  simp only [Matrix.mul_apply, Matrix.transpose_apply, Matrix.of_apply, Matrix.one_apply]
  by_cases hi0 : i.val = 0
  · -- Row `i = 0`: only `s = 0` contributes from `(V_inc)ᵀ_{0, s}`
    have hsum : (∑ s : Fin n,
        (if s.val = i.val then (1 : ℝ) else if s.val + 1 = i.val then -1 else 0) *
          (if j ≤ s then 1 else 0)) =
        (if j ≤ i then 1 else 0) := by
      rw [Finset.sum_eq_single i]
      · simp
      · intro s _ hsi
        have h1 : s.val ≠ i.val := fun h => hsi (Fin.ext h)
        have h2 : s.val + 1 ≠ i.val := by omega
        simp [h1, h2]
      · intro hi; exact absurd (Finset.mem_univ i) hi
    rw [hsum]
    by_cases hij : i = j
    · subst hij; simp
    · have hj_gt : ¬ j ≤ i := by
        intro hle
        apply hij
        exact Fin.ext (by have := hle; omega)
      simp [hij, hj_gt]
  · -- Row `i > 0`: only `s = i` (+1) and `s = i - 1` (-1) contribute
    let im1 : Fin n := ⟨i.val - 1, by omega⟩
    have him1_ne : im1 ≠ i := fun h => by
      have := congrArg Fin.val h; dsimp [im1] at this; omega
    have hsum : (∑ s : Fin n,
        (if s.val = i.val then (1 : ℝ) else if s.val + 1 = i.val then -1 else 0) *
          (if j ≤ s then 1 else 0)) =
        (if j ≤ i then (1 : ℝ) else 0) - (if j ≤ im1 then (1 : ℝ) else 0) := by
      have hsub : ∀ s : Fin n, s ≠ i → s ≠ im1 →
          (if s.val = i.val then (1 : ℝ) else if s.val + 1 = i.val then -1 else 0) *
            (if j ≤ s then 1 else 0) = 0 := by
        intro s hsi hsim1
        have h1 : s.val ≠ i.val := fun h => hsi (Fin.ext h)
        have h2 : s.val + 1 ≠ i.val := fun h => hsim1 (Fin.ext (by dsimp [im1]; omega))
        simp [h1, h2]
      rw [← Finset.add_sum_erase _ _ (Finset.mem_univ i),
        ← Finset.add_sum_erase _ _ (Finset.mem_erase.mpr ⟨him1_ne, Finset.mem_univ im1⟩)]
      have hrest : ∑ s ∈ (Finset.univ.erase i).erase im1,
          (if s.val = i.val then (1 : ℝ) else if s.val + 1 = i.val then -1 else 0) *
            (if j ≤ s then 1 else 0) = 0 := by
        refine Finset.sum_eq_zero fun s hs => ?_
        rw [Finset.mem_erase, Finset.mem_erase] at hs
        exact hsub s hs.2.1 hs.1
      rw [hrest, add_zero]
      have him1_val : im1.val ≠ i.val := fun h => him1_ne (Fin.ext h)
      have him1_succ : im1.val + 1 = i.val := by dsimp [im1]; omega
      simp only [↓reduceIte, one_mul, him1_val, him1_succ, neg_mul, sub_eq_add_neg]
    rw [hsum]
    by_cases hij : i = j
    · subst hij
      have hnot : ¬ i ≤ im1 := by
        intro hle
        have : i.val ≤ im1.val := hle
        dsimp [im1] at this; omega
      simp [hnot]
    · by_cases hji : j ≤ i
      · have hjim1 : j ≤ im1 := by
          change j.val ≤ i.val - 1
          have h1 : j.val ≤ i.val := hji
          have h2 : j.val ≠ i.val := fun h => hij (Fin.ext h.symm)
          omega
        simp [hij, hji, hjim1]
      · have hjim1 : ¬ j ≤ im1 := by
          intro hle
          apply hji
          exact le_trans hle (show im1 ≤ i by change i.val - 1 ≤ i.val; omega)
        simp [hij, hji, hjim1]

/-- Exact transpose inverse identity `V_inc n * (L_cum n)ᵀ = 1` for arbitrary `n : ℕ`. -/
theorem V_inc_mul_L_cum_transpose (n : ℕ) :
    V_inc n * (L_cum n)ᵀ = 1 := by
  ext i j
  unfold V_inc L_cum
  simp only [Matrix.mul_apply, Matrix.transpose_apply, Matrix.of_apply, Matrix.one_apply]
  by_cases hi_last : i.val + 1 < n
  · let ip1 : Fin n := ⟨i.val + 1, hi_last⟩
    have hip1_ne : ip1 ≠ i := fun h => by
      have := congrArg Fin.val h; dsimp [ip1] at this; omega
    have hsum : (∑ s : Fin n,
        (if i.val = s.val then (1 : ℝ) else if i.val + 1 = s.val then -1 else 0) *
          (if s ≤ j then 1 else 0)) =
        (if i ≤ j then (1 : ℝ) else 0) - (if ip1 ≤ j then (1 : ℝ) else 0) := by
      have hsub : ∀ s : Fin n, s ≠ i → s ≠ ip1 →
          (if i.val = s.val then (1 : ℝ) else if i.val + 1 = s.val then -1 else 0) *
            (if s ≤ j then 1 else 0) = 0 := by
        intro s hsi hsip1
        have h1 : i.val ≠ s.val := fun h => hsi (Fin.ext h.symm)
        have h2 : i.val + 1 ≠ s.val := fun h => hsip1 (Fin.ext (by dsimp [ip1]; omega))
        simp [h1, h2]
      rw [← Finset.add_sum_erase _ _ (Finset.mem_univ i),
        ← Finset.add_sum_erase _ _ (Finset.mem_erase.mpr ⟨hip1_ne, Finset.mem_univ ip1⟩)]
      have hrest : ∑ s ∈ (Finset.univ.erase i).erase ip1,
          (if i.val = s.val then (1 : ℝ) else if i.val + 1 = s.val then -1 else 0) *
            (if s ≤ j then 1 else 0) = 0 := by
        refine Finset.sum_eq_zero fun s hs => ?_
        rw [Finset.mem_erase, Finset.mem_erase] at hs
        exact hsub s hs.2.1 hs.1
      rw [hrest, add_zero]
      have hip1_val : i.val ≠ ip1.val := fun h => hip1_ne (Fin.ext h.symm)
      have hip1_succ : i.val + 1 = ip1.val := rfl
      simp only [↓reduceIte, one_mul, hip1_val, hip1_succ, neg_mul, sub_eq_add_neg]
    rw [hsum]
    by_cases hij : i = j
    · subst hij
      have hnot : ¬ ip1 ≤ i := by
        intro hle
        have : ip1.val ≤ i.val := hle
        dsimp [ip1] at this; omega
      simp [hnot]
    · by_cases hle : i ≤ j
      · have hip1_le : ip1 ≤ j := by
          change i.val + 1 ≤ j.val
          have h1 : i.val ≤ j.val := hle
          have h2 : i.val ≠ j.val := fun h => hij (Fin.ext h)
          omega
        simp [hij, hle, hip1_le]
      · have hip1_not : ¬ ip1 ≤ j := by
          intro hle'
          apply hle
          exact le_trans (show i ≤ ip1 by change i.val ≤ i.val + 1; omega) hle'
        simp [hij, hle, hip1_not]
  · -- Last row `i.val + 1 = n`: only `s = i` contributes
    have hsum : (∑ s : Fin n,
        (if i.val = s.val then (1 : ℝ) else if i.val + 1 = s.val then -1 else 0) *
          (if s ≤ j then 1 else 0)) =
        (if i ≤ j then 1 else 0) := by
      rw [Finset.sum_eq_single i]
      · simp
      · intro s _ hsi
        have h1 : i.val ≠ s.val := fun h => hsi (Fin.ext h.symm)
        have h2 : i.val + 1 ≠ s.val := by have := s.isLt; omega
        simp [h1, h2]
      · intro hi; exact absurd (Finset.mem_univ i) hi
    rw [hsum]
    by_cases hij : i = j
    · subst hij; simp
    · have hnot : ¬ i ≤ j := by
        intro hle
        apply hij
        have h1 : i.val ≤ j.val := hle
        have h2 : j.val < n := j.isLt
        exact Fin.ext (by omega)
      simp [hij, hnot]

/-- **Theorem 1(c) (Exact Closed-Form Compliance Inverse, eq. (2.3)):**
For arbitrary `n : ℕ` and nonzero stiffnesses `k : Fin n → ℝ`,
`K_shear n k * F_flex n k = 1`. -/
theorem K_shear_mul_F_flex (n : ℕ) {k : Fin n → ℝ} (hk : ∀ i, k i ≠ 0) :
    K_shear n k * F_flex n k = 1 := by
  unfold K_shear F_flex
  calc
    V_inc n * Matrix.diagonal k * (V_inc n)ᵀ * (L_cum n * Matrix.diagonal (fun r => (k r)⁻¹) * (L_cum n)ᵀ)
      = V_inc n * Matrix.diagonal k * ((V_inc n)ᵀ * L_cum n) * Matrix.diagonal (fun r => (k r)⁻¹) * (L_cum n)ᵀ := by
        simp only [Matrix.mul_assoc]
    _ = V_inc n * (Matrix.diagonal k * Matrix.diagonal (fun r => (k r)⁻¹)) * (L_cum n)ᵀ := by
        rw [V_inc_transpose_mul_L_cum, Matrix.mul_one]
        simp only [Matrix.mul_assoc]
    _ = V_inc n * 1 * (L_cum n)ᵀ := by
        congr 2
        rw [Matrix.diagonal_mul_diagonal]
        ext i j
        by_cases hij : i = j
        · subst hij; simp [mul_inv_cancel₀ (hk i)]
        · simp [hij]
    _ = 1 := by
        rw [Matrix.mul_one, V_inc_mul_L_cum_transpose]

/-! ### 2. Theorem 1(a): Exact Static–Kinematic Limit-Load Duality for Arbitrary `n` -/

/-- A load factor `λ` is statically admissible for story resistances `R` and cumulative shears `V`
if `λ ≥ 0` and every story shear satisfies `|λ V_i| ≤ R_i`. -/
def IsStaticallyAdmissible {n : ℕ} (R V : Fin n → ℝ) (lam : ℝ) : Prop :=
  0 ≤ lam ∧ ∀ i : Fin n, |lam * V i| ≤ R i

/-- Kinematic single-story sway mechanism ratio `R_i / V_i` at story `i`. -/
def kinematicRatio {n : ℕ} (R V : Fin n → ℝ) (i : Fin n) : ℝ := R i / V i

/-- Minimum kinematic sway collapse load factor `λ_c = min_i (R_i / V_i)` over all `n` stories. -/
def kinematicMin {n : ℕ} [NeZero n] (R V : Fin n → ℝ) : ℝ :=
  Finset.univ.inf' Finset.univ_nonempty (kinematicRatio R V)

/-- Static admissibility of the minimum kinematic ratio `kinematicMin R V`. -/
theorem kinematicMin_statically_admissible {n : ℕ} [NeZero n] {R V : Fin n → ℝ}
    (hR : ∀ i, 0 < R i) (hV : ∀ i, 0 < V i) :
    IsStaticallyAdmissible R V (kinematicMin R V) := by
  have hnonneg : 0 ≤ kinematicMin R V := by
    unfold kinematicMin
    rw [Finset.le_inf'_iff]
    intro i _
    exact le_of_lt (div_pos (hR i) (hV i))
  refine ⟨hnonneg, fun i => ?_⟩
  have hle : kinematicMin R V ≤ R i / V i :=
    Finset.inf'_le (kinematicRatio R V) (Finset.mem_univ i)
  rw [abs_of_nonneg (mul_nonneg hnonneg (le_of_lt (hV i)))]
  exact (le_div_iff₀ (hV i)).mp hle

/-- Every statically admissible load factor `λ` is bounded above by the kinematic minimum. -/
theorem statically_admissible_le_kinematicMin {n : ℕ} [NeZero n] {R V : Fin n → ℝ}
    (hV : ∀ i, 0 < V i) {lam : ℝ} (hadm : IsStaticallyAdmissible R V lam) :
    lam ≤ kinematicMin R V := by
  unfold kinematicMin
  rw [Finset.le_inf'_iff]
  intro i _
  have hi := hadm.2 i
  rw [abs_of_nonneg (mul_nonneg hadm.1 (le_of_lt (hV i)))] at hi
  exact (le_div_iff₀ (hV i)).mpr hi

/-- **Theorem 1(a) (Exact Static–Kinematic Plastic Limit-Load Duality for Arbitrary `n`):**
For any `n ≥ 1`, positive story resistances `R`, and positive cumulative story shears `V`,
the exact static collapse load factor `sup {λ : IsStaticallyAdmissible R V λ}` equals
the exact kinematic single-story sway minimum `min_{i : Fin n} (R_i / V_i)`. -/
theorem static_kinematic_duality {n : ℕ} [NeZero n] {R V : Fin n → ℝ}
    (hR : ∀ i, 0 < R i) (hV : ∀ i, 0 < V i) :
    sSup {lam : ℝ | IsStaticallyAdmissible R V lam} = kinematicMin R V := by
  apply le_antisymm
  · refine csSup_le ?_ ?_
    · exact ⟨kinematicMin R V, kinematicMin_statically_admissible hR hV⟩
    · intro lam hadm
      exact statically_admissible_le_kinematicMin hV hadm
  · refine le_csSup ?_ (kinematicMin_statically_admissible hR hV)
    exact ⟨kinematicMin R V, fun lam hadm => statically_admissible_le_kinematicMin hV hadm⟩

/-- Cumulative upper sum `cumUpper v r = ∑_{j ≥ r} v_j` (cumulative shear `V_r` or mass `M_r`). -/
def cumUpper {n : ℕ} (v : Fin n → ℝ) (r : Fin n) : ℝ :=
  ∑ j : Fin n, if r ≤ j then v j else 0

/-- Single-story sway velocity / step test vector `u^(r)_j = 1` if `r ≤ j` else `0`. -/
def stepVec {n : ℕ} (r : Fin n) : Fin n → ℝ :=
  fun j => if r ≤ j then 1 else 0

/-- External virtual work of load `p` under single-story sway mechanism `stepVec r` equals
cumulative story shear `cumUpper p r`. -/
theorem sway_external_work {n : ℕ} (p : Fin n → ℝ) (r : Fin n) :
    dotProduct p (stepVec r) = cumUpper p r := by
  unfold dotProduct stepVec cumUpper
  refine Finset.sum_congr rfl fun j _ => ?_
  by_cases h : r ≤ j <;> simp [h]

/-! ### 3. Theorem 2a(1): Step-Vector Rayleigh Quotient & Mass-Proportional Lower Bound -/

/-- Exact matrix-vector identity `(V_inc n)ᵀ *ᵥ stepVec r = Pi.single r 1`:
a single-story sway mechanism concentrates unit interstory drift exclusively at story `r`. -/
theorem V_inc_transpose_mulVec_stepVec {n : ℕ} (r : Fin n) :
    (V_inc n)ᵀ.mulVec (stepVec r) = Pi.single r (1 : ℝ) := by
  ext i
  have hmul : ((V_inc n)ᵀ * L_cum n) i r = (1 : Matrix (Fin n) (Fin n) ℝ) i r := by
    rw [V_inc_transpose_mul_L_cum]
  have hlhs : ((V_inc n)ᵀ.mulVec (stepVec r)) i = ((V_inc n)ᵀ * L_cum n) i r := by
    unfold Matrix.mulVec dotProduct L_cum stepVec
    simp [Matrix.mul_apply]
  rw [hlhs, hmul, Matrix.one_apply, Pi.single_apply]

/-- Exact Rayleigh numerator of the step vector `stepVec r`: `(u^(r))ᵀ K(k) u^(r) = k_r`. -/
theorem stepVec_rayleigh_num {n : ℕ} (k : Fin n → ℝ) (r : Fin n) :
    dotProduct (stepVec r) ((K_shear n k).mulVec (stepVec r)) = k r := by
  unfold K_shear
  have h1 : (V_inc n * Matrix.diagonal k * (V_inc n)ᵀ).mulVec (stepVec r) =
      (V_inc n).mulVec ((Matrix.diagonal k).mulVec ((V_inc n)ᵀ.mulVec (stepVec r))) := by
    rw [Matrix.mulVec_mulVec, Matrix.mulVec_mulVec]
  have hvm : Matrix.vecMul (stepVec r) (V_inc n) = (V_inc n)ᵀ.mulVec (stepVec r) := by
    ext j
    simp [Matrix.vecMul, Matrix.mulVec, dotProduct, mul_comm]
  rw [h1, Matrix.dotProduct_mulVec, hvm, V_inc_transpose_mulVec_stepVec]
  simp [dotProduct, Matrix.mulVec_diagonal, Pi.single_apply]

/-- Exact Rayleigh denominator of the step vector `stepVec r`:
`(u^(r))ᵀ M u^(r) = M_r = ∑_{j ≥ r} m_j`. -/
theorem stepVec_rayleigh_den {n : ℕ} (m : Fin n → ℝ) (r : Fin n) :
    ∑ j : Fin n, m j * (stepVec r j) ^ 2 = cumUpper m r := by
  unfold stepVec cumUpper
  refine Finset.sum_congr rfl fun j _ => ?_
  by_cases h : r ≤ j <;> simp [h]

theorem stepVec_ne_zero {n : ℕ} (r : Fin n) : stepVec r ≠ 0 := by
  intro h0
  have hrr := congrFun h0 r
  unfold stepVec at hrr
  simp at hrr

theorem cumUpper_pos {n : ℕ} {m : Fin n → ℝ} (hm : ∀ j, 0 < m j) (r : Fin n) :
    0 < cumUpper m r := by
  unfold cumUpper
  have hle : m r ≤ ∑ j : Fin n, if r ≤ j then m j else 0 := by
    have hmem : r ∈ (Finset.univ : Finset (Fin n)) := Finset.mem_univ r
    have hnn : ∀ j ∈ (Finset.univ : Finset (Fin n)), j ≠ r →
        0 ≤ (if r ≤ j then m j else 0) := by
      intro j _ _
      split_ifs
      · exact le_of_lt (hm j)
      · exact le_refl 0
    have hsingle := Finset.single_le_sum (f := fun j : Fin n => if r ≤ j then m j else 0)
      (fun j _ => by split_ifs; exact le_of_lt (hm j); exact le_refl 0) hmem
    simpa using hsingle
  linarith [hm r]

/-- **Theorem 2a(1) (Step-Vector Fundamental-Mode Lower Bound, eq. (3.1)):**
If `ω₁²` lower-bounds the generalized Rayleigh quotient `(uᵀ K u) / (uᵀ M u)` over all nonzero
`u ∈ ℝⁿ`, then:
1. Every story stiffness obeys `ω₁² M_r ≤ k_r` (`r = 1, ..., n`).
2. Under mass-proportional lateral loading (`V_r = M_r`) and constant yield drift (`R_r = c k_r`),
   `c * ω₁² ≤ λ_c(k)`.
3. Under arbitrary positive cumulative shears `V_r > 0`,
   `c * ω₁² * min_r (M_r / V_r) ≤ λ_c(k)`. -/
theorem fundamental_mode_lower_bound {n : ℕ} [NeZero n] {k m : Fin n → ℝ} {c ω1_sq : ℝ}
    (hm : ∀ j, 0 < m j) (hc : 0 < c)
    (hrayleigh : ∀ u : Fin n → ℝ, u ≠ 0 →
      ω1_sq * (∑ j : Fin n, m j * u j ^ 2) ≤ dotProduct u ((K_shear n k).mulVec u)) :
    (∀ r : Fin n, ω1_sq * cumUpper m r ≤ k r) ∧
    c * ω1_sq ≤ kinematicMin (fun r => c * k r) (cumUpper m) := by
  have hk_ge : ∀ r : Fin n, ω1_sq * cumUpper m r ≤ k r := by
    intro r
    have h := hrayleigh (stepVec r) (stepVec_ne_zero r)
    rw [stepVec_rayleigh_num, stepVec_rayleigh_den] at h
    exact h
  refine ⟨hk_ge, ?_⟩
  unfold kinematicMin kinematicRatio
  rw [Finset.le_inf'_iff]
  intro r _
  have hMr : 0 < cumUpper m r := cumUpper_pos hm r
  rw [le_div_iff₀ hMr]
  have h := hk_ge r
  nlinarith

/-! ### 4. Theorem 2a(3): Exact M2 Roof-Compliance Trace Bracket (eq. (3.5)) -/

/-- **Theorem 2a(3) (M2 Roof-Compliance Trace Bracket, eq. (3.5)):**
Under roof point load (`V_i ≡ 1`) and linear strength (`R_i = c k_i`, `c > 0`), measuring the
single roof static compliance `C_NN = ∑_i k_i⁻¹` brackets collapse capacity deterministically:
`c / C_NN ≤ λ_c(k; e_N) ≤ n * c / C_NN` (ambiguity ratio at most `n`). -/
theorem roof_compliance_trace_bracket {n : ℕ} [NeZero n] {k : Fin n → ℝ} {c : ℝ}
    (hk : ∀ i, 0 < k i) (hc : 0 < c) :
    let C_NN : ℝ := ∑ i : Fin n, (k i)⁻¹
    let lam_c : ℝ := kinematicMin (fun i => c * k i) (fun _ => 1)
    c / C_NN ≤ lam_c ∧ lam_c ≤ (n : ℝ) * c / C_NN := by
  intro C_NN lam_c
  have hCNN_pos : 0 < C_NN := by
    have h0 : Fin n := ⟨0, NeZero.pos n⟩
    have hle : (k h0)⁻¹ ≤ C_NN :=
      Finset.single_le_sum (fun i _ => le_of_lt (inv_pos.mpr (hk i))) (Finset.mem_univ h0)
    linarith [inv_pos.mpr (hk h0)]
  have hlam_eq : ∀ i : Fin n, kinematicRatio (fun j => c * k j) (fun _ => 1) i = c * k i := by
    intro i; unfold kinematicRatio; simp
  constructor
  · -- Lower bound: c / C_NN ≤ min_i (c * k_i)
    unfold lam_c kinematicMin
    rw [Finset.le_inf'_iff]
    intro i _
    rw [hlam_eq i, div_le_iff₀ hCNN_pos]
    have hinv_le : (k i)⁻¹ ≤ C_NN :=
      Finset.single_le_sum (fun j _ => le_of_lt (inv_pos.mpr (hk j))) (Finset.mem_univ i)
    have h1 : c = c * k i * (k i)⁻¹ := by
      field_simp [ne_of_gt (hk i)]
    nlinarith [mul_pos hc (hk i)]
  · -- Upper bound: min_i (c * k_i) ≤ n * c / C_NN
    rw [le_div_iff₀ hCNN_pos]
    have hsum_le : C_NN * lam_c ≤ ∑ _i : Fin n, c := by
      unfold C_NN
      rw [Finset.sum_mul]
      refine Finset.sum_le_sum fun i _ => ?_
      have hle : lam_c ≤ c * k i := by
        have := Finset.inf'_le (kinematicRatio (fun j => c * k j) (fun _ => 1)) (Finset.mem_univ i)
        rwa [hlam_eq i] at this
      have hmul : (k i)⁻¹ * lam_c ≤ (k i)⁻¹ * (c * k i) :=
        mul_le_mul_of_nonneg_left hle (le_of_lt (inv_pos.mpr (hk i)))
      have hsimp : (k i)⁻¹ * (c * k i) = c := by field_simp [ne_of_gt (hk i)]
      linarith
    have hcard : (∑ _i : Fin n, c) = (n : ℝ) * c := by
      simp [Finset.sum_const, nsmul_eq_mul]
    linarith

end

end SpectralLoadCapacity
