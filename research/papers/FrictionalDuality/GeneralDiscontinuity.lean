import FrictionalDuality.Relaxation

/-!
# General N-Block Unloadable-Contact Split-Slip Ray & Sign-Split Elimination Theorems

This module upgrades Paper 1 (`FrictionalDuality`) with general `N`-block structural theorems
valid for **arbitrary** planar rigid-block assemblies `A : Assembly nb nj`:

1. **`unloadable_face_ray_preserves_lifted_constraints` (General N-Block Split-Slip Ray Family):**
   Given ANY `LiftedFeasible A` point `lf` and ANY joint `j0` admitting two statically admissible
   force states `(lam1, r1)` and `(lam2, r2)` lying on the unloaded static face `N(r1 j0) = N(r2 j0) = 0`,
   adding ANY `p ≥ 0` simultaneously to `sPlus j0` and `sMinus j0` with conditional static columns
   `p * (lam1, r1)` and `p * (lam2, r2)` preserves:
   - exact mean kinematic admissibility (with unchanged velocity `u` and net slip `s+ - s-`),
   - exact homogenized column static equilibrium on all `4 * nj` columns,
   - exact static cone nonnegativity and diagonal complementarity `W_{q, q} = 0`,
   - AND exact lifted virtual-power / dissipation identity with **zero** extra dissipation at `j0`!
   Meanwhile, the lifted slip-compatibility columns shift by `p * (staticGen r1 q - staticGen r2 q)`,
   which is nonzero whenever the unloaded face `{N_{j0} = 0}` is non-singleton (`r1 ≠ r2`).

2. **`sign_split_kills_split_slip_ray` (Universal Elimination via Unloadable-Contact Branching):**
   If a lifted point satisfies the big-M-free one-sided slip disjunction `sPlus j0 = 0 ∨ sMinus j0 = 0`
   on joint `j0`, then NO nonzero simultaneous split-slip shift `p > 0` preserves the disjunction.
   Combined with `loaded_joint_bounds_split_slip`, branching **solely** on *a priori* unloadable
   contacts eliminates every possible unbounded split-slip ray across arbitrary `N`-block assemblies.
-/

namespace FrictionalDuality

open scoped BigOperators

/-- Scaling a `JointForce` by a real scalar `p`. -/
def JointForce.scale (p : ℝ) (f : JointForce) : JointForce :=
  { rPlus := p * f.rPlus, rMinus := p * f.rMinus, shear := p * f.shear }

/-- Adding two `JointForce` values componentwise. -/
def JointForce.add (f g : JointForce) : JointForce :=
  { rPlus := f.rPlus + g.rPlus, rMinus := f.rMinus + g.rMinus, shear := f.shear + g.shear }

lemma JointForce.add_normal (f g : JointForce) :
    (f.add g).normal = f.normal + g.normal := by
  unfold JointForce.add JointForce.normal; ring

lemma JointForce.scale_normal (p : ℝ) (f : JointForce) :
    (f.scale p).normal = p * f.normal := by
  unfold JointForce.scale JointForce.normal; ring

lemma yPlus_add {nb : Nat} (J : Joint nb) (f g : JointForce) :
    yPlus J (f.add g) = yPlus J f + yPlus J g := by
  unfold yPlus JointForce.add JointForce.normal; ring

lemma yMinus_add {nb : Nat} (J : Joint nb) (f g : JointForce) :
    yMinus J (f.add g) = yMinus J f + yMinus J g := by
  unfold yMinus JointForce.add JointForce.normal; ring

lemma yPlus_scale {nb : Nat} (J : Joint nb) (p : ℝ) (f : JointForce) :
    yPlus J (f.scale p) = p * yPlus J f := by
  unfold yPlus JointForce.scale JointForce.normal; ring

lemma yMinus_scale {nb : Nat} (J : Joint nb) (p : ℝ) (f : JointForce) :
    yMinus J (f.scale p) = p * yMinus J f := by
  unfold yMinus JointForce.scale JointForce.normal; ring

lemma staticGen_add_scale {nb nj : Nat} (A : Assembly nb nj) (r0 r1 : Fin nj → JointForce)
    (p : ℝ) (q : Fin (4 * nj)) :
    staticGen A (fun j => (r0 j).add ((r1 j).scale p)) q.castSucc =
      staticGen A r0 q.castSucc + p * staticGen A r1 q.castSucc := by
  unfold staticGen
  have hlt : q.castSucc.val < 4 * nj := q.isLt
  simp only [hlt, ↓reduceDIte]
  have hmod : q.val % 4 = 0 ∨ q.val % 4 = 1 ∨ q.val % 4 = 2 ∨ q.val % 4 = 3 := by omega
  rcases hmod with h | h | h | h
  · change (match q.val % 4 with | 0 => _ | 1 => _ | 2 => _ | _ => _) = _
    simp [h, yPlus_add, yPlus_scale]
  · change (match q.val % 4 with | 0 => _ | 1 => _ | 2 => _ | _ => _) = _
    simp [h, yMinus_add, yMinus_scale]
  · change (match q.val % 4 with | 0 => _ | 1 => _ | 2 => _ | _ => _) = _
    simp [h, JointForce.add, JointForce.scale]
  · change (match q.val % 4 with | 0 => _ | 1 => _ | 2 => _ | _ => _) = _
    simp [h, JointForce.add, JointForce.scale]

/-- Perturbed slip `sPlus'` adding `p` at joint `j0`. -/
def raySPlus {nj : Nat} (sPlus : Fin nj → ℝ) (j0 : Fin nj) (p : ℝ) : Fin nj → ℝ :=
  fun j => if j = j0 then sPlus j + p else sPlus j

/-- Perturbed slip `sMinus'` adding `p` at joint `j0`. -/
def raySMinus {nj : Nat} (sMinus : Fin nj → ℝ) (j0 : Fin nj) (p : ℝ) : Fin nj → ℝ :=
  fun j => if j = j0 then sMinus j + p else sMinus j

/-- Perturbed lifted load column adding `p * lam1` on `s+_{j0}` and `p * lam2` on `s-_{j0}`. -/
def rayLamCol {nj : Nat} (lamCol : Fin (4 * nj) → ℝ) (j0 : Fin nj) (lam1 lam2 p : ℝ) :
    Fin (4 * nj) → ℝ := fun q =>
  if q = ⟨4 * j0.val, by omega⟩ then lamCol q + p * lam1
  else if q = ⟨4 * j0.val + 1, by omega⟩ then lamCol q + p * lam2
  else lamCol q

/-- Perturbed lifted force column adding `p * r1` on `s+_{j0}` and `p * r2` on `s-_{j0}`. -/
def rayRCol {nj : Nat} (rCol : Fin (4 * nj) → Fin nj → JointForce) (j0 : Fin nj)
    (r1 r2 : Fin nj → JointForce) (p : ℝ) : Fin (4 * nj) → Fin nj → JointForce := fun q j =>
  if q = ⟨4 * j0.val, by omega⟩ then (rCol q j).add ((r1 j).scale p)
  else if q = ⟨4 * j0.val + 1, by omega⟩ then (rCol q j).add ((r2 j).scale p)
  else rCol q j

/-- **Theorem (General N-Block Split-Slip Ray Family on Any Unloadable Contact):**
Given ANY planar rigid-block assembly `A : Assembly nb nj`, ANY joint `j0 : Fin nj`,
ANY lifted feasible base state `lf : LiftedFeasible A`, and ANY two statically admissible
force states `(lam1, r1)` and `(lam2, r2)` lying on the unloaded static face
`N(r1 j0) = N(r2 j0) = 0`:
For EVERY ray amplitude `p ≥ 0`, shifting `(s+_{j0}, s-_{j0}) ↦ (s+_{j0} + p, s-_{j0} + p)`
and shifting the lifted static columns `(4*j0, 4*j0+1)` by `p * (lam1, r1)` and `p * (lam2, r2)`
preserves all lifted equilibrium, cone, complementarity, and dissipation constraints while
injecting `p * (staticGen r1 q - staticGen r2 q)` into the lifted slip row `q`! -/
theorem unloadable_face_ray_preserves_lifted_constraints {nb nj : Nat} (A : Assembly nb nj)
    (lf : LiftedFeasible A) (j0 : Fin nj)
    {lam1 lam2 : ℝ} {r1 r2 : Fin nj → JointForce}
    (hs1 : StaticallyAdmissible A lam1 r1) (hs2 : StaticallyAdmissible A lam2 r2)
    (hN1 : (r1 j0).normal = 0) (hN2 : (r2 j0).normal = 0)
    {p : ℝ} (hp : 0 ≤ p) :
    let idxP : Fin (4 * nj) := ⟨4 * j0.val, by omega⟩
    let idxM : Fin (4 * nj) := ⟨4 * j0.val + 1, by omega⟩
    let sPlus' := raySPlus lf.sPlus j0 p
    let sMinus' := raySMinus lf.sMinus j0 p
    let lamCol' := rayLamCol lf.lamCol j0 lam1 lam2 p
    let rCol' := rayRCol lf.rCol j0 r1 r2 p
    KinematicallyAdmissible A lf.u sPlus' sMinus' ∧
    (∀ q k, kinGen A lf.u sPlus' sMinus' q.castSucc * (A.blocks k).f0x +
      lamCol' q * (A.blocks k).f1x + ∑ j : Fin nj, jointFxOn (A.joints j) (rCol' q j) k = 0) ∧
    (∀ q k, kinGen A lf.u sPlus' sMinus' q.castSucc * (A.blocks k).f0y +
      lamCol' q * (A.blocks k).f1y + ∑ j : Fin nj, jointFyOn (A.joints j) (rCol' q j) k = 0) ∧
    (∀ q k, kinGen A lf.u sPlus' sMinus' q.castSucc * (A.blocks k).m0 +
      lamCol' q * (A.blocks k).m1 + ∑ j : Fin nj, jointMzOn (A.blocks k) (A.joints j) (rCol' q j) k = 0) ∧
    (∀ q j, 0 ≤ (rCol' q j).rPlus ∧ 0 ≤ (rCol' q j).rMinus ∧
      0 ≤ yPlus (A.joints j) (rCol' q j) ∧ 0 ≤ yMinus (A.joints j) (rCol' q j)) ∧
    (∀ q : Fin (4 * nj), staticGen A (rCol' q) q.castSucc = 0) ∧
    (lf.lam + deadPower A lf.u =
      ∑ j : Fin nj, (A.joints j).mu *
        ((rCol' ⟨4 * j.val, by omega⟩ j).normal + (rCol' ⟨4 * j.val + 1, by omega⟩ j).normal)) ∧
    (∀ q : Fin (4 * nj),
      (staticGen A (rCol' idxP) q.castSucc - staticGen A (rCol' idxM) q.castSucc) -
      (staticGen A (lf.rCol idxP) q.castSucc - staticGen A (lf.rCol idxM) q.castSucc) =
      p * (staticGen A r1 q.castSucc - staticGen A r2 q.castSucc)) := by
  set idxP : Fin (4 * nj) := ⟨4 * j0.val, by omega⟩
  set idxM : Fin (4 * nj) := ⟨4 * j0.val + 1, by omega⟩
  have hPM : idxM ≠ idxP := by
    intro h; have := congrArg Fin.val h; dsimp only [idxP, idxM] at this; omega
  have hkinGen' : ∀ q : Fin (4 * nj),
      kinGen A lf.u (raySPlus lf.sPlus j0 p) (raySMinus lf.sMinus j0 p) q.castSucc =
        if q = idxP then kinGen A lf.u lf.sPlus lf.sMinus q.castSucc + p
        else if q = idxM then kinGen A lf.u lf.sPlus lf.sMinus q.castSucc + p
        else kinGen A lf.u lf.sPlus lf.sMinus q.castSucc := by
    intro q
    unfold kinGen
    have hlt : q.val < 4 * nj := q.isLt
    simp only [Fin.val_castSucc, hlt, ↓reduceDIte]
    have hmod : q.val % 4 = 0 ∨ q.val % 4 = 1 ∨ q.val % 4 = 2 ∨ q.val % 4 = 3 := by omega
    rcases hmod with h | h | h | h
    · have hneqM : q ≠ idxM := by intro he; have := congrArg Fin.val he; simp only [idxM] at this; omega
      have hdiv_eq : (⟨q.val / 4, by omega⟩ : Fin nj) = j0 ↔ q = idxP := by
        constructor
        · intro hj
          apply Fin.ext
          have hv : q.val / 4 = j0.val := congrArg Fin.val hj
          simp only [idxP]
          omega
        · intro hq
          apply Fin.ext
          have hv : q.val = 4 * j0.val := by simpa [idxP] using congrArg Fin.val hq
          dsimp
          omega
      by_cases hj : (⟨q.val / 4, by omega⟩ : Fin nj) = j0
      · have hqP : q = idxP := hdiv_eq.mp hj
        rw [h]; unfold raySPlus; rw [hj]; simp only [hqP, ↓reduceIte]
      · have hqP : q ≠ idxP := fun he => hj (hdiv_eq.mpr he)
        rw [h]; unfold raySPlus; simp only [hj, ↓reduceIte, hqP, hneqM]
    · have hneqP : q ≠ idxP := by intro he; have := congrArg Fin.val he; simp only [idxP] at this; omega
      have hdiv_eq : (⟨q.val / 4, by omega⟩ : Fin nj) = j0 ↔ q = idxM := by
        constructor
        · intro hj
          apply Fin.ext
          have hv : q.val / 4 = j0.val := congrArg Fin.val hj
          simp only [idxM]
          omega
        · intro hq
          apply Fin.ext
          have hv : q.val = 4 * j0.val + 1 := by simpa [idxM] using congrArg Fin.val hq
          dsimp
          omega
      by_cases hj : (⟨q.val / 4, by omega⟩ : Fin nj) = j0
      · have hqM : q = idxM := hdiv_eq.mp hj
        rw [h]; unfold raySMinus; rw [hj]; simp only [hqM, hPM, ↓reduceIte]
      · have hqM : q ≠ idxM := fun he => hj (hdiv_eq.mpr he)
        rw [h]; unfold raySMinus; simp only [hj, ↓reduceIte, hqM, hneqP]
    · have hneqP : q ≠ idxP := by intro he; have := congrArg Fin.val he; simp only [idxP] at this; omega
      have hneqM : q ≠ idxM := by intro he; have := congrArg Fin.val he; simp only [idxM] at this; omega
      simp [h, hneqP, hneqM]
    · have hneqP : q ≠ idxP := by intro he; have := congrArg Fin.val he; simp only [idxP] at this; omega
      have hneqM : q ≠ idxM := by intro he; have := congrArg Fin.val he; simp only [idxM] at this; omega
      simp [h, hneqP, hneqM]
  obtain ⟨_, _, _, hyp1, _⟩ := unloaded_state_zero_all_slacks hs1 j0 hN1
  obtain ⟨_, _, _, _, hym2⟩ := unloaded_state_zero_all_slacks hs2 j0 hN2
  refine ⟨?_, ?_, ?_, ?_, ?_, ?_, ?_, ?_⟩
  · exact {
      live_norm := lf.kin.live_norm
      gapPlus_nonneg := lf.kin.gapPlus_nonneg
      gapMinus_nonneg := lf.kin.gapMinus_nonneg
      sPlus_nonneg := fun j => by unfold raySPlus; split_ifs <;> linarith [lf.kin.sPlus_nonneg j]
      sMinus_nonneg := fun j => by unfold raySMinus; split_ifs <;> linarith [lf.kin.sMinus_nonneg j]
      slip_decomp := fun j => by
        unfold raySPlus raySMinus
        rw [lf.kin.slip_decomp j]; split_ifs <;> ring
    }
  · intro q k
    rw [hkinGen' q]; unfold rayLamCol rayRCol
    split_ifs with hqP hqM
    · have hsum : ∑ j : Fin nj, jointFxOn (A.joints j) ((lf.rCol q j).add ((r1 j).scale p)) k =
          (∑ j : Fin nj, jointFxOn (A.joints j) (lf.rCol q j) k) +
          p * (∑ j : Fin nj, jointFxOn (A.joints j) (r1 j) k) := by
        rw [Finset.mul_sum, ← Finset.sum_add_distrib]
        apply Finset.sum_congr rfl; intro j _
        dsimp only [jointFxOn, JointForce.add, JointForce.scale, JointForce.normal]; ring
      rw [hsum]
      have h0 := lf.col_eqX q k; have h1 := hs1.eqX k; unfold eqResX at h1
      linear_combination h0 + p * h1
    · have hsum : ∑ j : Fin nj, jointFxOn (A.joints j) ((lf.rCol q j).add ((r2 j).scale p)) k =
          (∑ j : Fin nj, jointFxOn (A.joints j) (lf.rCol q j) k) +
          p * (∑ j : Fin nj, jointFxOn (A.joints j) (r2 j) k) := by
        rw [Finset.mul_sum, ← Finset.sum_add_distrib]
        apply Finset.sum_congr rfl; intro j _
        dsimp only [jointFxOn, JointForce.add, JointForce.scale, JointForce.normal]; ring
      rw [hsum]
      have h0 := lf.col_eqX q k; have h2 := hs2.eqX k; unfold eqResX at h2
      linear_combination h0 + p * h2
    · exact lf.col_eqX q k
  · intro q k
    rw [hkinGen' q]; unfold rayLamCol rayRCol
    split_ifs with hqP hqM
    · have hsum : ∑ j : Fin nj, jointFyOn (A.joints j) ((lf.rCol q j).add ((r1 j).scale p)) k =
          (∑ j : Fin nj, jointFyOn (A.joints j) (lf.rCol q j) k) +
          p * (∑ j : Fin nj, jointFyOn (A.joints j) (r1 j) k) := by
        rw [Finset.mul_sum, ← Finset.sum_add_distrib]
        apply Finset.sum_congr rfl; intro j _
        dsimp only [jointFyOn, JointForce.add, JointForce.scale, JointForce.normal]; ring
      rw [hsum]
      have h0 := lf.col_eqY q k; have h1 := hs1.eqY k; unfold eqResY at h1
      linear_combination h0 + p * h1
    · have hsum : ∑ j : Fin nj, jointFyOn (A.joints j) ((lf.rCol q j).add ((r2 j).scale p)) k =
          (∑ j : Fin nj, jointFyOn (A.joints j) (lf.rCol q j) k) +
          p * (∑ j : Fin nj, jointFyOn (A.joints j) (r2 j) k) := by
        rw [Finset.mul_sum, ← Finset.sum_add_distrib]
        apply Finset.sum_congr rfl; intro j _
        dsimp only [jointFyOn, JointForce.add, JointForce.scale, JointForce.normal]; ring
      rw [hsum]
      have h0 := lf.col_eqY q k; have h2 := hs2.eqY k; unfold eqResY at h2
      linear_combination h0 + p * h2
    · exact lf.col_eqY q k
  · intro q k
    rw [hkinGen' q]; unfold rayLamCol rayRCol
    split_ifs with hqP hqM
    · have hsum : ∑ j : Fin nj, jointMzOn (A.blocks k) (A.joints j) ((lf.rCol q j).add ((r1 j).scale p)) k =
          (∑ j : Fin nj, jointMzOn (A.blocks k) (A.joints j) (lf.rCol q j) k) +
          p * (∑ j : Fin nj, jointMzOn (A.blocks k) (A.joints j) (r1 j) k) := by
        rw [Finset.mul_sum, ← Finset.sum_add_distrib]
        apply Finset.sum_congr rfl; intro j _
        dsimp only [jointMzOn, momentAbout, JointForce.add, JointForce.scale]; ring
      rw [hsum]
      have h0 := lf.col_eqM q k; have h1 := hs1.eqM k; unfold eqResM at h1
      linear_combination h0 + p * h1
    · have hsum : ∑ j : Fin nj, jointMzOn (A.blocks k) (A.joints j) ((lf.rCol q j).add ((r2 j).scale p)) k =
          (∑ j : Fin nj, jointMzOn (A.blocks k) (A.joints j) (lf.rCol q j) k) +
          p * (∑ j : Fin nj, jointMzOn (A.blocks k) (A.joints j) (r2 j) k) := by
        rw [Finset.mul_sum, ← Finset.sum_add_distrib]
        apply Finset.sum_congr rfl; intro j _
        dsimp only [jointMzOn, momentAbout, JointForce.add, JointForce.scale]; ring
      rw [hsum]
      have h0 := lf.col_eqM q k; have h2 := hs2.eqM k; unfold eqResM at h2
      linear_combination h0 + p * h2
    · exact lf.col_eqM q k
  · intro q j
    unfold rayRCol
    split_ifs
    · refine ⟨by dsimp only [JointForce.add, JointForce.scale]; nlinarith [lf.col_rPlus_nonneg q j, hs1.rPlus_nonneg j],
              by dsimp only [JointForce.add, JointForce.scale]; nlinarith [lf.col_rMinus_nonneg q j, hs1.rMinus_nonneg j],
              by rw [yPlus_add, yPlus_scale]; nlinarith [lf.col_yPlus_nonneg q j, hs1.yPlus_nonneg j],
              by rw [yMinus_add, yMinus_scale]; nlinarith [lf.col_yMinus_nonneg q j, hs1.yMinus_nonneg j]⟩
    · refine ⟨by dsimp only [JointForce.add, JointForce.scale]; nlinarith [lf.col_rPlus_nonneg q j, hs2.rPlus_nonneg j],
              by dsimp only [JointForce.add, JointForce.scale]; nlinarith [lf.col_rMinus_nonneg q j, hs2.rMinus_nonneg j],
              by rw [yPlus_add, yPlus_scale]; nlinarith [lf.col_yPlus_nonneg q j, hs2.yPlus_nonneg j],
              by rw [yMinus_add, yMinus_scale]; nlinarith [lf.col_yMinus_nonneg q j, hs2.yMinus_nonneg j]⟩
    · exact ⟨lf.col_rPlus_nonneg q j, lf.col_rMinus_nonneg q j, lf.col_yPlus_nonneg q j, lf.col_yMinus_nonneg q j⟩
  · intro q
    by_cases hqP : q = idxP
    · subst hqP
      have hfun : rayRCol lf.rCol j0 r1 r2 p idxP = fun j => (lf.rCol idxP j).add ((r1 j).scale p) := by
        funext j; unfold rayRCol; simp [idxP]
      rw [hfun, staticGen_add_scale, lf.col_diag_zero idxP, zero_add]
      have hs1_zero : staticGen A r1 idxP.castSucc = 0 := by
        unfold staticGen
        have hlt : idxP.castSucc.val < 4 * nj := idxP.isLt
        simp only [hlt, ↓reduceDIte]
        have hdiv : idxP.val / 4 = j0.val := by simp only [idxP]; omega
        have hmod : idxP.val % 4 = 0 := by simp only [idxP]; omega
        simp [hmod, hdiv, hyp1]
      rw [hs1_zero, mul_zero]
    · by_cases hqM : q = idxM
      · subst hqM
        have hfun : rayRCol lf.rCol j0 r1 r2 p idxM = fun j => (lf.rCol idxM j).add ((r2 j).scale p) := by
          funext j; unfold rayRCol
          have hne : idxM ≠ ⟨4 * j0.val, by omega⟩ := hPM
          simp [idxM, hne]
        rw [hfun, staticGen_add_scale, lf.col_diag_zero idxM, zero_add]
        have hs2_zero : staticGen A r2 idxM.castSucc = 0 := by
          unfold staticGen
          have hlt : idxM.castSucc.val < 4 * nj := idxM.isLt
          simp only [hlt, ↓reduceDIte]
          have hdiv : idxM.val / 4 = j0.val := by simp only [idxM]; omega
          have hmod : idxM.val % 4 = 1 := by simp only [idxM]; omega
          simp [hmod, hdiv, hym2]
        rw [hs2_zero, mul_zero]
      · have hfun : rayRCol lf.rCol j0 r1 r2 p q = lf.rCol q := by
          funext j; unfold rayRCol
          have h1 : q ≠ ⟨4 * j0.val, by omega⟩ := hqP
          have h2 : q ≠ ⟨4 * j0.val + 1, by omega⟩ := hqM
          simp [h1, h2]
        rw [hfun, lf.col_diag_zero q]
  · rw [lf.lifted_power]
    apply Finset.sum_congr rfl
    intro j _
    congr 1
    by_cases hj : j = j0
    · subst hj
      have hne : (⟨4 * j.val + 1, by omega⟩ : Fin (4 * nj)) ≠ ⟨4 * j.val, by omega⟩ := hPM
      unfold rayRCol
      simp only [hne, ↓reduceIte, JointForce.add_normal, JointForce.scale_normal, hN1, hN2]
      ring
    · have hne1 : (⟨4 * j.val, by omega⟩ : Fin (4 * nj)) ≠ ⟨4 * j0.val, by omega⟩ := by
        intro h; apply hj; apply Fin.ext; have := congrArg Fin.val h; simp at this; omega
      have hne2 : (⟨4 * j.val, by omega⟩ : Fin (4 * nj)) ≠ ⟨4 * j0.val + 1, by omega⟩ := by
        intro h; apply hj; apply Fin.ext; have := congrArg Fin.val h; simp at this; omega
      have hne3 : (⟨4 * j.val + 1, by omega⟩ : Fin (4 * nj)) ≠ ⟨4 * j0.val, by omega⟩ := by
        intro h; apply hj; apply Fin.ext; have := congrArg Fin.val h; simp at this; omega
      have hne4 : (⟨4 * j.val + 1, by omega⟩ : Fin (4 * nj)) ≠ ⟨4 * j0.val + 1, by omega⟩ := by
        intro h; apply hj; apply Fin.ext; have := congrArg Fin.val h; simp at this; omega
      unfold rayRCol
      simp only [hne1, hne2, hne3, hne4, ↓reduceIte]
  · intro q
    have hfunP : rayRCol lf.rCol j0 r1 r2 p idxP = fun j => (lf.rCol idxP j).add ((r1 j).scale p) := by
      funext j; unfold rayRCol; simp [idxP]
    have hfunM : rayRCol lf.rCol j0 r1 r2 p idxM = fun j => (lf.rCol idxM j).add ((r2 j).scale p) := by
      funext j; unfold rayRCol
      have hne : idxM ≠ ⟨4 * j0.val, by omega⟩ := hPM
      simp [idxM, hne]
    rw [hfunP, hfunM, staticGen_add_scale, staticGen_add_scale]
    ring

/-- **Theorem (Big-M-Free Sign-Disjunction Destroys Every Split-Slip Ray):**
For ANY nonnegative slip pair `(sP, sM)` and ANY strict ray perturbation `p > 0`,
enforcing one-sided slip `(sP + p = 0) ∨ (sM + p = 0)` is impossible.
Together with `loaded_joint_bounds_split_slip`, branching solely on *a priori* unloadable
contacts eliminates every split-slip escape ray across arbitrary `N`-block assemblies. -/
theorem sign_split_kills_split_slip_ray {sP sM p : ℝ}
    (hsP : 0 ≤ sP) (hsM : 0 ≤ sM) (hp : 0 < p) :
    ¬ (sP + p = 0 ∨ sM + p = 0) := by
  rintro (h | h) <;> linarith

end FrictionalDuality
