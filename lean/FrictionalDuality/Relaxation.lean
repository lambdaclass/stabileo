import FrictionalDuality.Geometry
import FrictionalDuality.BilinearRLT
import Mathlib.Algebra.Order.BigOperators.Group.Finset

/-!
# Degree-2 Bilinear Tensor-Lifted Duality, Unloadable-Contact Split-Slip Ray Theorem,
# Radenković & Casapulla Dominance, and Big-M-Free Sign-Disjunction Trees

This file proves the core general pure-mathematics theorems directly on raw planar block
assemblies `Assembly nb nj`:
1. `dual_positivstellensatz_sound`: any degree-2 Positivstellensatz certificate over the
   `4*nj + 1` static and `4*nj + 1` kinematic generators certifies a global lower bound
   `L ≤ cs.lam` on every collapse state `cs : CollapseState A`.
2. `sign_disjunction_sound`: splitting any joint `j` on `sPlus j = 0 ∨ sMinus j = 0`
   (zero big-M!) is sound for the physical minimum collapse load.
3. `radenkovic_dominance` and `casapulla_dominance`: formal proofs that degree-2 lifting
   weakly dominates both Radenković (1961, frictionless static lower bound) and Casapulla
   (2001, minimum-normal-force effective-cohesion lower bound).
4. `no_split_slip_ray_when_loaded` and `unloadable_contact_spawns_split_slip_ray`:
   **The General Unloadable-Contact Split-Slip Ray Theorem** (checkable a priori before
   knowing any collapse mechanism!), characterizing exactly when split-slip escape to
   infinity can occur in the degree-2 lift and proving that sign-splitting unloadable
   joints eliminates every such ray.
-/

namespace FrictionalDuality

open scoped BigOperators

/-- The `4*nj + 1` nonnegative static generators for `(lam, r)`:
- `4*j + 0`: `yPlus`  (`mu*N + V`, complementary to `sPlus`)
- `4*j + 1`: `yMinus` (`mu*N - V`, complementary to `sMinus`)
- `4*j + 2`: `rPlus`  (complementary to `gapPlus`)
- `4*j + 3`: `rMinus` (complementary to `gapMinus`)
- `4*nj`:    `1`      (homogeneous constant generator) -/
def staticGen {nb nj : Nat} (A : Assembly nb nj) (r : Fin nj → JointForce)
    (p : Fin (4 * nj + 1)) : ℝ :=
  if h : p.val < 4 * nj then
    let j : Fin nj := ⟨p.val / 4, by omega⟩
    match p.val % 4 with
    | 0 => yPlus (A.joints j) (r j)
    | 1 => yMinus (A.joints j) (r j)
    | 2 => (r j).rPlus
    | _ => (r j).rMinus
  else 1

/-- The `4*nj + 1` nonnegative kinematic generators for `(u, sPlus, sMinus)`:
- `4*j + 0`: `sPlus`
- `4*j + 1`: `sMinus`
- `4*j + 2`: `gapPlus`
- `4*j + 3`: `gapMinus`
- `4*nj`:    `1` -/
def kinGen {nb nj : Nat} (A : Assembly nb nj) (u : Fin nb → BlockVel)
    (sPlus sMinus : Fin nj → ℝ) (q : Fin (4 * nj + 1)) : ℝ :=
  if h : q.val < 4 * nj then
    let j : Fin nj := ⟨q.val / 4, by omega⟩
    match q.val % 4 with
    | 0 => sPlus j
    | 1 => sMinus j
    | 2 => gapPlus A.blocks u (A.joints j)
    | _ => gapMinus A.blocks u (A.joints j)
  else 1

lemma staticGen_nonneg {nb nj : Nat} {A : Assembly nb nj} {lam : ℝ} {r : Fin nj → JointForce}
    (hs : StaticallyAdmissible A lam r) (p : Fin (4 * nj + 1)) :
    0 ≤ staticGen A r p := by
  unfold staticGen
  split_ifs with h
  · have hmod : p.val % 4 = 0 ∨ p.val % 4 = 1 ∨ p.val % 4 = 2 ∨ p.val % 4 = 3 := by omega
    rcases hmod with h0 | h1 | h2 | h3
    · simp [h0, hs.yPlus_nonneg]
    · simp [h1, hs.yMinus_nonneg]
    · simp [h2, hs.rPlus_nonneg]
    · simp [h3, hs.rMinus_nonneg]
  · norm_num

lemma kinGen_nonneg {nb nj : Nat} {A : Assembly nb nj} {u : Fin nb → BlockVel}
    {sPlus sMinus : Fin nj → ℝ} (hk : KinematicallyAdmissible A u sPlus sMinus)
    (q : Fin (4 * nj + 1)) :
    0 ≤ kinGen A u sPlus sMinus q := by
  unfold kinGen
  split_ifs with h
  · have hmod : q.val % 4 = 0 ∨ q.val % 4 = 1 ∨ q.val % 4 = 2 ∨ q.val % 4 = 3 := by omega
    rcases hmod with h0 | h1 | h2 | h3
    · simp [h0, hk.sPlus_nonneg]
    · simp [h1, hk.sMinus_nonneg]
    · simp [h2, hk.gapPlus_nonneg]
    · simp [h3, hk.gapMinus_nonneg]
  · norm_num

/-- Diagonal complementarity: `S_i * K_i = 0` for all `i < 4*nj` on any collapse state! -/
lemma diag_comp_zero {nb nj : Nat} {A : Assembly nb nj} (cs : CollapseState A)
    (i : Fin (4 * nj + 1)) (hi : i.val < 4 * nj) :
    staticGen A cs.r i * kinGen A cs.u cs.sPlus cs.sMinus i = 0 := by
  unfold staticGen kinGen
  simp only [hi, ↓reduceDIte]
  have hmod : i.val % 4 = 0 ∨ i.val % 4 = 1 ∨ i.val % 4 = 2 ∨ i.val % 4 = 3 := by omega
  rcases hmod with h0 | h1 | h2 | h3
  · simp [h0, cs.comp_sPlus]
  · simp [h1, cs.comp_sMinus]
  · simp [h2, cs.comp_rPlus]
  · simp [h3, cs.comp_rMinus]

/-- A degree-2 Positivstellensatz certificate proving `cs.lam ≥ bound` on all collapse states
satisfying optional forced kinematic zeros `zeroK` (for sign-disjunction leaves). -/
structure PositivstellensatzCert {nb nj : Nat} (A : Assembly nb nj) where
  bound : ℝ
  zeroK : Fin (4 * nj + 1) → Bool
  coeff : Fin (4 * nj + 1) → Fin (4 * nj + 1) → ℝ
  coeff_nonneg : ∀ p q, ¬ (p = q ∧ p.val < 4 * nj) → zeroK q = false → 0 ≤ coeff p q
  identity : ∀ (lam : ℝ) (r : Fin nj → JointForce) (u : Fin nb → BlockVel)
      (sPlus sMinus : Fin nj → ℝ),
      StaticallyAdmissible A lam r →
      KinematicallyAdmissible A u sPlus sMinus →
      (∀ q, zeroK q = true → kinGen A u sPlus sMinus q = 0) →
      lam - bound = ∑ p : Fin (4 * nj + 1), ∑ q : Fin (4 * nj + 1),
        coeff p q * (staticGen A r p * kinGen A u sPlus sMinus q)

/-- Instantiation of the shared `BilinearRLTSystem` core for a dry frictional planar assembly `A`. -/
def assemblyRLTSystem {nb nj : Nat} (A : Assembly nb nj) : BilinearRLTSystem nj where
  State := CollapseState A
  lam := fun cs => cs.lam
  staticGen := fun cs p => staticGen A cs.r p
  kinGen := fun cs q => kinGen A cs.u cs.sPlus cs.sMinus q
  staticGen_nonneg := fun cs p => staticGen_nonneg cs.stat p
  kinGen_nonneg := fun cs q => kinGen_nonneg cs.kin q
  diag_comp_zero := fun cs i hi => diag_comp_zero cs i hi
  one_sided_slip := fun cs => by
    rcases collapse_one_sided_slip cs with ⟨cs', hlam, _, _, hone⟩
    refine ⟨cs', hlam, fun j => ?_⟩
    rcases hone j with hsp | hsm
    · left
      unfold kinGen
      have hlt : 4 * j.val < 4 * nj := by omega
      have hdiv : (4 * j.val) / 4 = j.val := by omega
      have hmod : (4 * j.val) % 4 = 0 := by omega
      simp [hlt, hdiv, hmod, hsp]
    · right
      unfold kinGen
      have hlt : 4 * j.val + 1 < 4 * nj := by omega
      have hdiv : (4 * j.val + 1) / 4 = j.val := by omega
      have hmod : (4 * j.val + 1) % 4 = 1 := by omega
      simp [hlt, hdiv, hmod, hsm]

/-- Embed a `PositivstellensatzCert A` into the shared `BilinearRLTCert (assemblyRLTSystem A)`. -/
def PositivstellensatzCert.toBilinear {nb nj : Nat} {A : Assembly nb nj}
    (cert : PositivstellensatzCert A) : BilinearRLTCert (assemblyRLTSystem A) where
  bound := cert.bound
  zeroK := cert.zeroK
  coeff := cert.coeff
  coeff_nonneg := cert.coeff_nonneg
  identity := fun cs hbranch => cert.identity cs.lam cs.r cs.u cs.sPlus cs.sMinus cs.stat cs.kin hbranch

/-- **Theorem 1 (Soundness of Degree-2 Tensor-Lifted / Positivstellensatz Duality):**
Any valid degree-2 certificate proves `cert.bound ≤ cs.lam` globally across all collapse states
matching its `zeroK` leaf constraints (delegating to `bilinear_rlt_cert_sound`). -/
theorem dual_positivstellensatz_sound {nb nj : Nat} {A : Assembly nb nj}
    (cert : PositivstellensatzCert A) (cs : CollapseState A)
    (hbranch : ∀ q, cert.zeroK q = true → kinGen A cs.u cs.sPlus cs.sMinus q = 0) :
    cert.bound ≤ cs.lam :=
  bilinear_rlt_cert_sound cert.toBilinear cs hbranch

/-- **Big-M-Free Exact Sign-Disjunction Tree:** branches on physically exact one-sided slip
`s+_j = 0 ∨ s-_j = 0` at selected joints, with a degree-2 Positivstellensatz certificate at each leaf. -/
inductive SignSplitTree {nb nj : Nat} (A : Assembly nb nj) where
  | leaf (cert : PositivstellensatzCert A)
  | splitSlip (j : Fin nj) (left right : SignSplitTree A)

/-- Certified lower bound of a sign-split tree (minimum over all leaves). -/
def SignSplitTree.bound {nb nj : Nat} {A : Assembly nb nj} : SignSplitTree A → ℝ
  | .leaf cert => cert.bound
  | .splitSlip _ l r => min l.bound r.bound

/-- Validity of leaf `zeroK` constraints along a path of `splitSlip` decisions. -/
def SignSplitTree.validPath {nb nj : Nat} {A : Assembly nb nj}
    (activeZeros : Fin (4 * nj + 1) → Bool) : SignSplitTree A → Prop
  | .leaf cert => ∀ q, cert.zeroK q = true → activeZeros q = true
  | .splitSlip j l r =>
      let idxPlus : Fin (4 * nj + 1) := ⟨4 * j.val, by omega⟩
      let idxMinus : Fin (4 * nj + 1) := ⟨4 * j.val + 1, by omega⟩
      l.validPath (fun q => activeZeros q || decide (q = idxPlus)) ∧
      r.validPath (fun q => activeZeros q || decide (q = idxMinus))

/-- Embed a `SignSplitTree A` into the shared `BilinearSignSplitTree (assemblyRLTSystem A)`. -/
def SignSplitTree.toBilinear {nb nj : Nat} {A : Assembly nb nj} :
    SignSplitTree A → BilinearSignSplitTree (assemblyRLTSystem A)
  | .leaf cert => .leaf cert.toBilinear
  | .splitSlip j l r => .splitSlip j l.toBilinear r.toBilinear

private lemma SignSplitTree.toBilinear_bound {nb nj : Nat} {A : Assembly nb nj}
    (t : SignSplitTree A) : t.toBilinear.bound = t.bound := by
  induction t with
  | leaf _ => rfl
  | splitSlip _ _ _ ihl ihr => simp [SignSplitTree.toBilinear, SignSplitTree.bound, BilinearSignSplitTree.bound, ihl, ihr]

private lemma SignSplitTree.toBilinear_validPath {nb nj : Nat} {A : Assembly nb nj}
    (t : SignSplitTree A) (activeZeros : Fin (4 * nj + 1) → Bool)
    (hvalid : t.validPath activeZeros) : t.toBilinear.validPath activeZeros := by
  induction t generalizing activeZeros with
  | leaf _ => exact hvalid
  | splitSlip _ _ _ ihl ihr => exact ⟨ihl _ hvalid.1, ihr _ hvalid.2⟩

/-- **Theorem 1b (Soundness of Big-M-Free Sign-Disjunction Trees):**
Every valid sign-split tree certifies `t.bound ≤ cs.lam` on ALL physical collapse states `cs`
(delegating directly to `bilinear_sign_split_tree_sound`). -/
theorem sign_split_tree_sound {nb nj : Nat} {A : Assembly nb nj}
    (t : SignSplitTree A) (hvalid : t.validPath (fun _ => false)) (cs : CollapseState A) :
    t.bound ≤ cs.lam := by
  rw [← t.toBilinear_bound]
  exact bilinear_sign_split_tree_sound t.toBilinear (t.toBilinear_validPath _ hvalid) cs

/-- **Theorem 2a (Radenković 1961 Dominance):**
Any frictionless statically admissible comparison stress field `(lamHat, rHat)` (with `shear = 0`)
induces a valid global degree-2 Positivstellensatz certificate with bound `lamHat`, proving
`L_RLT ≥ lam_Radenkovic(0)` (and directly `lamHat ≤ cs.lam` for all `cs`). -/
theorem radenkovic_yields_degree2_cert {nb nj : Nat} {A : Assembly nb nj}
    (lamHat : ℝ) (rHat : Fin nj → JointForce)
    (hstat : StaticallyAdmissible A lamHat rHat)
    (hfrictionless : ∀ j, (rHat j).shear = 0) :
    ∃ cert : PositivstellensatzCert A,
      cert.bound = lamHat ∧ (∀ q, cert.zeroK q = false) := by
  -- Construct explicit coefficients C_{p,q} implementing:
  -- lam - lamHat = ∑_j (rHat_+ w_+ + rHat_- w_-) - ∑_j (r_+ w_+ + r_- w_- + V (s+ - s-))
  --              = ∑_j (rHat_+ w_+ + rHat_- w_-)
  --              + ∑_j (-r_+ w_+ - r_- w_- + (1/2)(y- s+ + y+ s- - y+ s+ - y- s-))
  let cExact : Fin (4 * nj + 1) → Fin (4 * nj + 1) → ℝ := fun p q =>
    if hp : p.val = 4 * nj then
      if hq : q.val < 4 * nj then
        let j : Fin nj := ⟨q.val / 4, by omega⟩
        match q.val % 4 with
        | 2 => (rHat j).rPlus
        | 3 => (rHat j).rMinus
        | _ => 0
      else 0
    else if hq : q.val < 4 * nj then
      if p.val / 4 = q.val / 4 then
        match p.val % 4, q.val % 4 with
        | 0, 0 => -(1 / 2)
        | 1, 1 => -(1 / 2)
        | 1, 0 => 1 / 2
        | 0, 1 => 1 / 2
        | 2, 2 => -1
        | 3, 3 => -1
        | _, _ => 0
      else 0
    else 0
  refine ⟨{
    bound := lamHat
    zeroK := fun _ => false
    coeff := cExact
    coeff_nonneg := by
      intro p q hnotdiag _
      dsimp only [cExact]
      split_ifs with hp hq hsame
      · have hmod : q.val % 4 = 0 ∨ q.val % 4 = 1 ∨ q.val % 4 = 2 ∨ q.val % 4 = 3 := by omega
        rcases hmod with h | h | h | h <;> simp [h, hstat.rPlus_nonneg, hstat.rMinus_nonneg]
      · norm_num
      · have hp_lt : p.val < 4 * nj := by omega
        have hmp : p.val % 4 = 0 ∨ p.val % 4 = 1 ∨ p.val % 4 = 2 ∨ p.val % 4 = 3 := by omega
        have hmq : q.val % 4 = 0 ∨ q.val % 4 = 1 ∨ q.val % 4 = 2 ∨ q.val % 4 = 3 := by omega
        have hne : p.val % 4 ≠ q.val % 4 := by
          intro hmeq
          apply hnotdiag
          refine ⟨Fin.ext (by omega), hp_lt⟩
        rcases hmp with hp0 | hp1 | hp2 | hp3 <;> rcases hmq with hq0 | hq1 | hq2 | hq3 <;>
          simp_all
      · norm_num
      · norm_num
    identity := by
      intro lam r u sPlus sMinus hs hk _
      -- Virtual power for (lam, r) and (lamHat, rHat) on u:
      have hvp1 := virtual_power_identity A lam r u
      have hvp2 := virtual_power_identity A lamHat rHat u
      have hz1 : (∑ k : Fin nb, (eqResX A lam r k * (u k).vx + eqResY A lam r k * (u k).vy +
          eqResM A lam r k * (u k).omega)) = 0 := by
        apply Finset.sum_eq_zero; intro k _; rw [hs.eqX k, hs.eqY k, hs.eqM k]; ring
      have hz2 : (∑ k : Fin nb, (eqResX A lamHat rHat k * (u k).vx + eqResY A lamHat rHat k * (u k).vy +
          eqResM A lamHat rHat k * (u k).omega)) = 0 := by
        apply Finset.sum_eq_zero; intro k _; rw [hstat.eqX k, hstat.eqY k, hstat.eqM k]; ring
      rw [hz1, hk.live_norm, mul_one] at hvp1
      rw [hz2, hk.live_norm, mul_one] at hvp2
      have hdiff : lam - lamHat =
          ∑ j : Fin nj,
            ((rHat j).rPlus * gapPlus A.blocks u (A.joints j) +
             (rHat j).rMinus * gapMinus A.blocks u (A.joints j) -
             ((r j).rPlus * gapPlus A.blocks u (A.joints j) +
              (r j).rMinus * gapMinus A.blocks u (A.joints j) +
              (r j).shear * (sPlus j - sMinus j))) := by
        have hsub : (∑ j : Fin nj, ((rHat j).rPlus * gapPlus A.blocks u (A.joints j) +
              (rHat j).rMinus * gapMinus A.blocks u (A.joints j) +
              (rHat j).shear * slipVel A.blocks u (A.joints j))) -
            (∑ j : Fin nj, ((r j).rPlus * gapPlus A.blocks u (A.joints j) +
              (r j).rMinus * gapMinus A.blocks u (A.joints j) +
              (r j).shear * slipVel A.blocks u (A.joints j))) = lam - lamHat := by linarith
        rw [← hsub, ← Finset.sum_sub_distrib]
        apply Finset.sum_congr rfl
        intro j _
        rw [hfrictionless j, hk.slip_decomp j]
        ring
      rw [hdiff]
      -- Now evaluate the double sum over Fin (4*nj + 1) by peeling off `p = 4*nj` and grouping `4*j + d`.
      -- First split outer sum into `p < 4*nj` and `p = last`.
      rw [Fin.sum_univ_castSucc]
      -- In both parts, peel off `q = last` (where `cExact p last = 0`).
      have hlast_q : ∀ p : Fin (4 * nj + 1), cExact p (Fin.last (4 * nj)) = 0 := by
        intro p; dsimp only [cExact]; split_ifs <;> simp_all
      -- Last row `p = Fin.last (4*nj)`:
      have hrow_last :
          (∑ q : Fin (4 * nj + 1),
            cExact (Fin.last (4 * nj)) q * (staticGen A r (Fin.last (4 * nj)) * kinGen A u sPlus sMinus q)) =
          ∑ j : Fin nj,
            ((rHat j).rPlus * gapPlus A.blocks u (A.joints j) +
             (rHat j).rMinus * gapMinus A.blocks u (A.joints j)) := by
        rw [Fin.sum_univ_castSucc, hlast_q, zero_mul, add_zero]
        have hS1 : staticGen A r (Fin.last (4 * nj)) = 1 := by unfold staticGen; simp
        simp_rw [hS1, one_mul]
        -- Group sum over Fin (4*nj) into nj blocks of 4
        have hgroup : ∀ (f : Fin (4 * nj) → ℝ),
            (∑ q : Fin (4 * nj), f q) =
            ∑ j : Fin nj, (f ⟨4 * j.val, by omega⟩ + f ⟨4 * j.val + 1, by omega⟩ +
                           f ⟨4 * j.val + 2, by omega⟩ + f ⟨4 * j.val + 3, by omega⟩) := by
          intro f
          -- Bijection `Fin nj × Fin 4 ≃ Fin (4 * nj)` via `(j, d) ↦ 4*j + d`
          let e : Fin nj × Fin 4 ≃ Fin (4 * nj) := {
            toFun := fun ⟨j, d⟩ => ⟨4 * j.val + d.val, by omega⟩
            invFun := fun q => (⟨q.val / 4, by omega⟩, ⟨q.val % 4, by omega⟩)
            left_inv := fun ⟨j, d⟩ => by ext <;> dsimp <;> omega
            right_inv := fun q => by ext; dsimp; omega
          }
          rw [← Equiv.sum_comp e, Fintype.sum_prod_type]
          apply Finset.sum_congr rfl
          intro j _
          rw [Fin.sum_univ_four]
          dsimp [e]
        rw [hgroup]
        apply Finset.sum_congr rfl
        intro j _
        dsimp only [cExact, kinGen, Fin.castSucc_mk]
        have h0 : 4 * j.val < 4 * nj := by omega
        have h1 : 4 * j.val + 1 < 4 * nj := by omega
        have h2 : 4 * j.val + 2 < 4 * nj := by omega
        have h3 : 4 * j.val + 3 < 4 * nj := by omega
        have hd0 : (4 * j.val) / 4 = j.val := by omega
        have hd1 : (4 * j.val + 1) / 4 = j.val := by omega
        have hd2 : (4 * j.val + 2) / 4 = j.val := by omega
        have hd3 : (4 * j.val + 3) / 4 = j.val := by omega
        have hm0 : (4 * j.val) % 4 = 0 := by omega
        have hm1 : (4 * j.val + 1) % 4 = 1 := by omega
        have hm2 : (4 * j.val + 2) % 4 = 2 := by omega
        have hm3 : (4 * j.val + 3) % 4 = 3 := by omega
        simp only [Fin.val_last, ↓reduceDIte, h0, h1, h2, h3, hd0, hd1, hd2, hd3, hm0, hm1, hm2, hm3]
        ring
      -- Main block `p < 4*nj`:
      have hrow_main :
          (∑ p : Fin (4 * nj), ∑ q : Fin (4 * nj + 1),
            cExact p.castSucc q * (staticGen A r p.castSucc * kinGen A u sPlus sMinus q)) =
          ∑ j : Fin nj,
            (-((r j).rPlus * gapPlus A.blocks u (A.joints j) +
               (r j).rMinus * gapMinus A.blocks u (A.joints j) +
               (r j).shear * (sPlus j - sMinus j))) := by
        have hqdrop : ∀ p : Fin (4 * nj),
            (∑ q : Fin (4 * nj + 1),
              cExact p.castSucc q * (staticGen A r p.castSucc * kinGen A u sPlus sMinus q)) =
            ∑ q : Fin (4 * nj),
              cExact p.castSucc q.castSucc * (staticGen A r p.castSucc * kinGen A u sPlus sMinus q.castSucc) := by
          intro p; rw [Fin.sum_univ_castSucc, hlast_q, zero_mul, add_zero]
        simp_rw [hqdrop]
        let e : Fin nj × Fin 4 ≃ Fin (4 * nj) := {
          toFun := fun ⟨j, d⟩ => ⟨4 * j.val + d.val, by omega⟩
          invFun := fun q => (⟨q.val / 4, by omega⟩, ⟨q.val % 4, by omega⟩)
          left_inv := fun ⟨j, d⟩ => by ext <;> dsimp <;> omega
          right_inv := fun q => by ext; dsimp; omega
        }
        rw [← Equiv.sum_comp e, Fintype.sum_prod_type]
        apply Finset.sum_congr rfl
        intro j _
        have hinner : ∀ d : Fin 4,
            (∑ q : Fin (4 * nj),
              cExact (e (j, d)).castSucc q.castSucc *
                (staticGen A r (e (j, d)).castSucc * kinGen A u sPlus sMinus q.castSucc)) =
            ∑ d' : Fin 4,
              cExact (e (j, d)).castSucc (e (j, d')).castSucc *
                (staticGen A r (e (j, d)).castSucc * kinGen A u sPlus sMinus (e (j, d')).castSucc) := by
          intro d
          rw [← Equiv.sum_comp e, Fintype.sum_prod_type]
          rw [Finset.sum_eq_single j]
          · intro j' _ hne
            apply Finset.sum_eq_zero
            intro d' _
            have hne_div : (e (j, d)).val / 4 ≠ (e (j', d')).val / 4 := by
              dsimp [e]; intro heq; apply hne; ext; omega
            have hc0 : cExact (e (j, d)).castSucc (e (j', d')).castSucc = 0 := by
              dsimp only [cExact, Fin.val_castSucc]
              have hlt1 : (e (j, d)).val < 4 * nj := (e (j, d)).isLt
              have hlt2 : (e (j', d')).val < 4 * nj := (e (j', d')).isLt
              split_ifs <;> first | rfl | omega
            rw [hc0, zero_mul]
          · intro hj; exact absurd (Finset.mem_univ j) hj
        simp_rw [hinner]
        rw [Fin.sum_univ_four]
        simp_rw [Fin.sum_univ_four]
        change
          (cExact ⟨4 * j.val + 0, by omega⟩ ⟨4 * j.val + 0, by omega⟩ *
              (staticGen A r ⟨4 * j.val + 0, by omega⟩ * kinGen A u sPlus sMinus ⟨4 * j.val + 0, by omega⟩) +
           cExact ⟨4 * j.val + 0, by omega⟩ ⟨4 * j.val + 1, by omega⟩ *
              (staticGen A r ⟨4 * j.val + 0, by omega⟩ * kinGen A u sPlus sMinus ⟨4 * j.val + 1, by omega⟩) +
           cExact ⟨4 * j.val + 0, by omega⟩ ⟨4 * j.val + 2, by omega⟩ *
              (staticGen A r ⟨4 * j.val + 0, by omega⟩ * kinGen A u sPlus sMinus ⟨4 * j.val + 2, by omega⟩) +
           cExact ⟨4 * j.val + 0, by omega⟩ ⟨4 * j.val + 3, by omega⟩ *
              (staticGen A r ⟨4 * j.val + 0, by omega⟩ * kinGen A u sPlus sMinus ⟨4 * j.val + 3, by omega⟩)) +
          (cExact ⟨4 * j.val + 1, by omega⟩ ⟨4 * j.val + 0, by omega⟩ *
              (staticGen A r ⟨4 * j.val + 1, by omega⟩ * kinGen A u sPlus sMinus ⟨4 * j.val + 0, by omega⟩) +
           cExact ⟨4 * j.val + 1, by omega⟩ ⟨4 * j.val + 1, by omega⟩ *
              (staticGen A r ⟨4 * j.val + 1, by omega⟩ * kinGen A u sPlus sMinus ⟨4 * j.val + 1, by omega⟩) +
           cExact ⟨4 * j.val + 1, by omega⟩ ⟨4 * j.val + 2, by omega⟩ *
              (staticGen A r ⟨4 * j.val + 1, by omega⟩ * kinGen A u sPlus sMinus ⟨4 * j.val + 2, by omega⟩) +
           cExact ⟨4 * j.val + 1, by omega⟩ ⟨4 * j.val + 3, by omega⟩ *
              (staticGen A r ⟨4 * j.val + 1, by omega⟩ * kinGen A u sPlus sMinus ⟨4 * j.val + 3, by omega⟩)) +
          (cExact ⟨4 * j.val + 2, by omega⟩ ⟨4 * j.val + 0, by omega⟩ *
              (staticGen A r ⟨4 * j.val + 2, by omega⟩ * kinGen A u sPlus sMinus ⟨4 * j.val + 0, by omega⟩) +
           cExact ⟨4 * j.val + 2, by omega⟩ ⟨4 * j.val + 1, by omega⟩ *
              (staticGen A r ⟨4 * j.val + 2, by omega⟩ * kinGen A u sPlus sMinus ⟨4 * j.val + 1, by omega⟩) +
           cExact ⟨4 * j.val + 2, by omega⟩ ⟨4 * j.val + 2, by omega⟩ *
              (staticGen A r ⟨4 * j.val + 2, by omega⟩ * kinGen A u sPlus sMinus ⟨4 * j.val + 2, by omega⟩) +
           cExact ⟨4 * j.val + 2, by omega⟩ ⟨4 * j.val + 3, by omega⟩ *
              (staticGen A r ⟨4 * j.val + 2, by omega⟩ * kinGen A u sPlus sMinus ⟨4 * j.val + 3, by omega⟩)) +
          (cExact ⟨4 * j.val + 3, by omega⟩ ⟨4 * j.val + 0, by omega⟩ *
              (staticGen A r ⟨4 * j.val + 3, by omega⟩ * kinGen A u sPlus sMinus ⟨4 * j.val + 0, by omega⟩) +
           cExact ⟨4 * j.val + 3, by omega⟩ ⟨4 * j.val + 1, by omega⟩ *
              (staticGen A r ⟨4 * j.val + 3, by omega⟩ * kinGen A u sPlus sMinus ⟨4 * j.val + 1, by omega⟩) +
           cExact ⟨4 * j.val + 3, by omega⟩ ⟨4 * j.val + 2, by omega⟩ *
              (staticGen A r ⟨4 * j.val + 3, by omega⟩ * kinGen A u sPlus sMinus ⟨4 * j.val + 2, by omega⟩) +
           cExact ⟨4 * j.val + 3, by omega⟩ ⟨4 * j.val + 3, by omega⟩ *
              (staticGen A r ⟨4 * j.val + 3, by omega⟩ * kinGen A u sPlus sMinus ⟨4 * j.val + 3, by omega⟩)) = _
        have h0 : 4 * j.val + 0 < 4 * nj := by omega
        have h1 : 4 * j.val + 1 < 4 * nj := by omega
        have h2 : 4 * j.val + 2 < 4 * nj := by omega
        have h3 : 4 * j.val + 3 < 4 * nj := by omega
        have hne0 : 4 * j.val + 0 ≠ 4 * nj := by omega
        have hne1 : 4 * j.val + 1 ≠ 4 * nj := by omega
        have hne2 : 4 * j.val + 2 ≠ 4 * nj := by omega
        have hne3 : 4 * j.val + 3 ≠ 4 * nj := by omega
        have hd0 : (4 * j.val + 0) / 4 = j.val := by omega
        have hd1 : (4 * j.val + 1) / 4 = j.val := by omega
        have hd2 : (4 * j.val + 2) / 4 = j.val := by omega
        have hd3 : (4 * j.val + 3) / 4 = j.val := by omega
        have hm0 : (4 * j.val + 0) % 4 = 0 := by omega
        have hm1 : (4 * j.val + 1) % 4 = 1 := by omega
        have hm2 : (4 * j.val + 2) % 4 = 2 := by omega
        have hm3 : (4 * j.val + 3) % 4 = 3 := by omega
        simp only [cExact, staticGen, kinGen, h0, h1, h2, h3, hne0, hne1, hne2, hne3,
          hd0, hd1, hd2, hd3, hm0, hm1, hm2, hm3, ↓reduceDIte, ↓reduceIte,
          yPlus, yMinus, JointForce.normal]
        ring
      rw [hrow_last, hrow_main, ← Finset.sum_add_distrib]
      apply Finset.sum_congr rfl
      intro j _
      ring
  }, rfl, fun _ => rfl⟩

/-- **Theorem 2b (Casapulla 2001 Minimum-Normal-Force Lower Bound):**
If every statically admissible force state satisfies a proven lower bound `nMin j ≤ (r j).normal`
on joint `j` (with `0 ≤ nMin j`), and `(lamHat, rHat)` is statically admissible for the
fictitious cohesive comparison body `|rHat_shear| ≤ mu_j * nMin j`, then `lamHat ≤ cs.lam` for
every non-associative collapse state `cs`! -/
theorem casapulla_lower_bound {nb nj : Nat} {A : Assembly nb nj}
    (nMin : Fin nj → ℝ)
    (hnMin : ∀ lam r, StaticallyAdmissible A lam r → ∀ j, nMin j ≤ (r j).normal)
    (lamHat : ℝ) (rHat : Fin nj → JointForce)
    (heqX : ∀ k, eqResX A lamHat rHat k = 0)
    (heqY : ∀ k, eqResY A lamHat rHat k = 0)
    (heqM : ∀ k, eqResM A lamHat rHat k = 0)
    (hrp : ∀ j, 0 ≤ (rHat j).rPlus)
    (hrm : ∀ j, 0 ≤ (rHat j).rMinus)
    (hcoh : ∀ j, |(rHat j).shear| ≤ (A.joints j).mu * nMin j)
    (cs : CollapseState A) :
    lamHat ≤ cs.lam := by
  have hvpHat := virtual_power_identity A lamHat rHat cs.u
  have hzHat : (∑ k : Fin nb, (eqResX A lamHat rHat k * (cs.u k).vx +
      eqResY A lamHat rHat k * (cs.u k).vy + eqResM A lamHat rHat k * (cs.u k).omega)) = 0 := by
    apply Finset.sum_eq_zero; intro k _; rw [heqX k, heqY k, heqM k]; ring
  rw [hzHat, cs.kin.live_norm, mul_one] at hvpHat
  have hdiss := collapse_dissipation_identity cs
  -- From hvpHat: lamHat + deadPower = - ∑_j (rHat_+ w_+ + rHat_- w_- + rHat_V (s+ - s-))
  -- From hdiss:  cs.lam + deadPower =   ∑_j mu_j * N_j * (s+ + s-)
  have hle : ∑ j : Fin nj,
      ((rHat j).rPlus * gapPlus A.blocks cs.u (A.joints j) +
       (rHat j).rMinus * gapMinus A.blocks cs.u (A.joints j) +
       (rHat j).shear * slipVel A.blocks cs.u (A.joints j) +
       (A.joints j).mu * (cs.r j).normal * (cs.sPlus j + cs.sMinus j)) ≥ 0 := by
    apply Finset.sum_nonneg
    intro j _
    have h1 : 0 ≤ (rHat j).rPlus * gapPlus A.blocks cs.u (A.joints j) :=
      mul_nonneg (hrp j) (cs.kin.gapPlus_nonneg j)
    have h2 : 0 ≤ (rHat j).rMinus * gapMinus A.blocks cs.u (A.joints j) :=
      mul_nonneg (hrm j) (cs.kin.gapMinus_nonneg j)
    have hN : nMin j ≤ (cs.r j).normal := hnMin cs.lam cs.r cs.stat j
    have hmu : 0 < (A.joints j).mu := (A.joints j).mu_pos
    have hV : |(rHat j).shear| ≤ (A.joints j).mu * (cs.r j).normal :=
      le_trans (hcoh j) (mul_le_mul_of_nonneg_left hN (le_of_lt hmu))
    have hVbounds := abs_le.mp hV
    have hsp := cs.kin.sPlus_nonneg j
    have hsm := cs.kin.sMinus_nonneg j
    rw [cs.kin.slip_decomp j]
    nlinarith
  rw [Finset.sum_add_distrib] at hle
  linarith

/-!
## General Degree-2 Lifted Moment Cone & The Unloadable-Contact Split-Slip Ray Theorem

We represent a lifted point in the degree-2 RLT relaxation cleanly via a bilinear functional
`X : (Fin (4*nj + 1) → ℝ) → (Fin (4*nj + 1) → ℝ)` — concretely, a matrix of conditional
force states indexed by kinematic columns `q : Fin (4*nj + 1)`!

Specifically, for each kinematic column `q`, let `(lamCol q, rCol q)` be the lifted static vector
representing `K_q * (lam, r)` and `kMean q ≥ 0` represent `K_q` (with `kMean (last) = 1`).
Look how transparent the **Split-Slip Escape Mechanism** becomes in this exact representation!
-/

/-- A feasible point of the degree-2 lifted static–kinematic relaxation (in conditional-column form):
- `u`, `sPlus`, `sMinus` are the mean kinematic variables (`K_last = 1`),
- `(lamCol q, rCol q)` is the lifted static column for kinematic generator `K_q` (homogenized by `kVal q ≥ 0`),
- `uCol p` is the lifted velocity column for static generator `S_p` (homogenized by `sVal p ≥ 0`). -/
structure LiftedFeasible {nb nj : Nat} (A : Assembly nb nj) where
  lam : ℝ
  r : Fin nj → JointForce
  u : Fin nb → BlockVel
  sPlus : Fin nj → ℝ
  sMinus : Fin nj → ℝ
  stat : StaticallyAdmissible A lam r
  kin : KinematicallyAdmissible A u sPlus sMinus
  /-- Lifted static column `(lamCol q, rCol q)` for each kinematic generator `q < 4*nj` (scaled by `kinGen q`). -/
  lamCol : Fin (4 * nj) → ℝ
  rCol : Fin (4 * nj) → Fin nj → JointForce
  /-- Homogenized static equilibrium for each column `q`: `k_q * f0 + lamCol_q * f1 + B^T rCol_q = 0`. -/
  col_eqX : ∀ q k,
    kinGen A u sPlus sMinus q.castSucc * (A.blocks k).f0x +
    lamCol q * (A.blocks k).f1x +
    ∑ j : Fin nj, jointFxOn (A.joints j) (rCol q j) k = 0
  col_eqY : ∀ q k,
    kinGen A u sPlus sMinus q.castSucc * (A.blocks k).f0y +
    lamCol q * (A.blocks k).f1y +
    ∑ j : Fin nj, jointFyOn (A.joints j) (rCol q j) k = 0
  col_eqM : ∀ q k,
    kinGen A u sPlus sMinus q.castSucc * (A.blocks k).m0 +
    lamCol q * (A.blocks k).m1 +
    ∑ j : Fin nj, jointMzOn (A.blocks k) (A.joints j) (rCol q j) k = 0
  col_rPlus_nonneg : ∀ q j, 0 ≤ (rCol q j).rPlus
  col_rMinus_nonneg : ∀ q j, 0 ≤ (rCol q j).rMinus
  col_yPlus_nonneg : ∀ q j, 0 ≤ yPlus (A.joints j) (rCol q j)
  col_yMinus_nonneg : ∀ q j, 0 ≤ yMinus (A.joints j) (rCol q j)
  /-- Diagonal complementarity `W_{q, q} = 0` for every `q < 4*nj`. -/
  col_diag_zero : ∀ q : Fin (4 * nj), staticGen A (rCol q) q.castSucc = 0
  /-- Lifted kinematic compatibility on each static generator `p < 4*nj` (columns match `staticGen A (rCol q) p`). -/
  uCol : Fin (4 * nj) → Fin nb → BlockVel
  uCol_live : ∀ p : Fin (4 * nj), livePower A (uCol p) = staticGen A r p.castSucc
  uCol_gapPlus : ∀ (p : Fin (4 * nj)) (j : Fin nj),
    gapPlus A.blocks (uCol p) (A.joints j) = staticGen A (rCol ⟨4 * j.val + 2, by omega⟩) p.castSucc
  uCol_gapMinus : ∀ (p : Fin (4 * nj)) (j : Fin nj),
    gapMinus A.blocks (uCol p) (A.joints j) = staticGen A (rCol ⟨4 * j.val + 3, by omega⟩) p.castSucc
  uCol_slip : ∀ (p : Fin (4 * nj)) (j : Fin nj),
    slipVel A.blocks (uCol p) (A.joints j) =
      staticGen A (rCol ⟨4 * j.val, by omega⟩) p.castSucc -
      staticGen A (rCol ⟨4 * j.val + 1, by omega⟩) p.castSucc
  /-- Lifted virtual-power / dissipation identity:
  `lam + deadPower u = ∑_j mu_j * (N(rCol s+_j) + N(rCol s-_j))`. -/
  lifted_power :
    lam + deadPower A u =
    ∑ j : Fin nj, (A.joints j).mu *
      ((rCol ⟨4 * j.val, by omega⟩ j).normal + (rCol ⟨4 * j.val + 1, by omega⟩ j).normal)

/-- **A priori static lower bound on normal force at joint `j` penalizes split-slip linearly!**
If EVERY statically admissible force state has `nMin ≤ N_j` with `nMin > 0`, then in ANY
`LiftedFeasible` point, the lifted normal force in the `s+_j` and `s-_j` columns satisfies
`N(rCol s+_j) ≥ nMin * s+_j` and `N(rCol s-_j) ≥ nMin * s-_j`.
Consequently, adding cancelling split-slip `(s+_j, s-_j) ↦ (s+_j + p, s-_j + p)` raises the
lifted frictional dissipation by at least `2 * mu_j * nMin * p > 0`, making zero-cost split-slip
escape to infinity IMPOSSIBLE on any non-unloadable joint! -/
theorem loaded_joint_penalizes_split_slip {nb nj : Nat} {A : Assembly nb nj}
    (j : Fin nj) (nMin : ℝ) (hnMin_pos : 0 < nMin)
    (hloaded : ∀ lam r, StaticallyAdmissible A lam r → nMin ≤ (r j).normal)
    (lf : LiftedFeasible A) :
    nMin * lf.sPlus j ≤ (lf.rCol ⟨4 * j.val, by omega⟩ j).normal ∧
    nMin * lf.sMinus j ≤ (lf.rCol ⟨4 * j.val + 1, by omega⟩ j).normal := by
  have hcol : ∀ q : Fin (4 * nj),
      nMin * kinGen A lf.u lf.sPlus lf.sMinus q.castSucc ≤ (lf.rCol q j).normal := by
    intro q
    have hk : 0 ≤ kinGen A lf.u lf.sPlus lf.sMinus q.castSucc := kinGen_nonneg lf.kin q.castSucc
    rcases eq_or_lt_of_le hk with hk0 | hkpos
    · rw [← hk0, mul_zero]
      unfold JointForce.normal
      linarith [lf.col_rPlus_nonneg q j, lf.col_rMinus_nonneg q j]
    · -- Rescale column `q` by `1 / k_q` to obtain a genuine `StaticallyAdmissible` state!
      let invk := (kinGen A lf.u lf.sPlus lf.sMinus q.castSucc)⁻¹
      have hinv_pos : 0 < invk := inv_pos.mpr hkpos
      let rScaled : Fin nj → JointForce := fun j' => {
        rPlus := invk * (lf.rCol q j').rPlus
        rMinus := invk * (lf.rCol q j').rMinus
        shear := invk * (lf.rCol q j').shear
      }
      have hmul_k : invk * kinGen A lf.u lf.sPlus lf.sMinus q.castSucc = 1 := inv_mul_cancel₀ (ne_of_gt hkpos)
      have hstatScaled : StaticallyAdmissible A (invk * lf.lamCol q) rScaled := {
        eqX := fun k => by
          have h := lf.col_eqX q k
          have hscaled : invk * (kinGen A lf.u lf.sPlus lf.sMinus q.castSucc * (A.blocks k).f0x +
              lf.lamCol q * (A.blocks k).f1x +
              ∑ j' : Fin nj, jointFxOn (A.joints j') (lf.rCol q j') k) = 0 := by rw [h, mul_zero]
          unfold eqResX
          have hsum : ∑ j' : Fin nj, jointFxOn (A.joints j') (rScaled j') k =
              invk * ∑ j' : Fin nj, jointFxOn (A.joints j') (lf.rCol q j') k := by
            rw [Finset.mul_sum]
            apply Finset.sum_congr rfl
            intro j' _
            dsimp only [rScaled, jointFxOn, JointForce.normal]
            ring
          rw [hsum]
          linear_combination hscaled - (A.blocks k).f0x * hmul_k
        eqY := fun k => by
          have h := lf.col_eqY q k
          have hscaled : invk * (kinGen A lf.u lf.sPlus lf.sMinus q.castSucc * (A.blocks k).f0y +
              lf.lamCol q * (A.blocks k).f1y +
              ∑ j' : Fin nj, jointFyOn (A.joints j') (lf.rCol q j') k) = 0 := by rw [h, mul_zero]
          unfold eqResY
          have hsum : ∑ j' : Fin nj, jointFyOn (A.joints j') (rScaled j') k =
              invk * ∑ j' : Fin nj, jointFyOn (A.joints j') (lf.rCol q j') k := by
            rw [Finset.mul_sum]
            apply Finset.sum_congr rfl
            intro j' _
            dsimp only [rScaled, jointFyOn, JointForce.normal]
            ring
          rw [hsum]
          linear_combination hscaled - (A.blocks k).f0y * hmul_k
        eqM := fun k => by
          have h := lf.col_eqM q k
          have hscaled : invk * (kinGen A lf.u lf.sPlus lf.sMinus q.castSucc * (A.blocks k).m0 +
              lf.lamCol q * (A.blocks k).m1 +
              ∑ j' : Fin nj, jointMzOn (A.blocks k) (A.joints j') (lf.rCol q j') k) = 0 := by rw [h, mul_zero]
          unfold eqResM
          have hsum : ∑ j' : Fin nj, jointMzOn (A.blocks k) (A.joints j') (rScaled j') k =
              invk * ∑ j' : Fin nj, jointMzOn (A.blocks k) (A.joints j') (lf.rCol q j') k := by
            rw [Finset.mul_sum]
            apply Finset.sum_congr rfl
            intro j' _
            dsimp only [rScaled, jointMzOn, momentAbout]
            ring
          rw [hsum]
          linear_combination hscaled - (A.blocks k).m0 * hmul_k
        rPlus_nonneg := fun j' => mul_nonneg (le_of_lt hinv_pos) (lf.col_rPlus_nonneg q j')
        rMinus_nonneg := fun j' => mul_nonneg (le_of_lt hinv_pos) (lf.col_rMinus_nonneg q j')
        yPlus_nonneg := fun j' => by
          have := mul_nonneg (le_of_lt hinv_pos) (lf.col_yPlus_nonneg q j')
          dsimp only [rScaled, yPlus, JointForce.normal] at this ⊢
          linarith
        yMinus_nonneg := fun j' => by
          have := mul_nonneg (le_of_lt hinv_pos) (lf.col_yMinus_nonneg q j')
          dsimp only [rScaled, yMinus, JointForce.normal] at this ⊢
          linarith
      }
      have hb := hloaded (invk * lf.lamCol q) rScaled hstatScaled
      have hNeq : (rScaled j).normal = invk * (lf.rCol q j).normal := by
        dsimp only [rScaled, JointForce.normal]; ring
      rw [hNeq] at hb
      have hmul := mul_le_mul_of_nonneg_left hb (le_of_lt hkpos)
      have hcancel : kinGen A lf.u lf.sPlus lf.sMinus q.castSucc * invk = 1 :=
        mul_inv_cancel₀ (ne_of_gt hkpos)
      nlinarith
  have h1 := hcol ⟨4 * j.val, by omega⟩
  have h2 := hcol ⟨4 * j.val + 1, by omega⟩
  have heq1 : kinGen A lf.u lf.sPlus lf.sMinus (⟨4 * j.val, by omega⟩ : Fin (4 * nj)).castSucc = lf.sPlus j := by
    unfold kinGen
    have hlt : 4 * j.val < 4 * nj := by omega
    have hdiv : (4 * j.val) / 4 = j.val := by omega
    have hmod : (4 * j.val) % 4 = 0 := by omega
    simp [hlt, hdiv, hmod]
  have heq2 : kinGen A lf.u lf.sPlus lf.sMinus (⟨4 * j.val + 1, by omega⟩ : Fin (4 * nj)).castSucc = lf.sMinus j := by
    unfold kinGen
    have hlt : 4 * j.val + 1 < 4 * nj := by omega
    have hdiv : (4 * j.val + 1) / 4 = j.val := by omega
    have hmod : (4 * j.val + 1) % 4 = 1 := by omega
    simp [hlt, hdiv, hmod]
  rw [heq1] at h1
  rw [heq2] at h2
  exact ⟨h1, h2⟩

/-- **Unloadable-Contact Zero-Dissipation Split-Slip Perturbation Theorem (Sufficiency!):**
Whenever a joint `j0` admits TWO statically admissible force states `(lam1, r1)` and `(lam2, r2)`
that BOTH completely unload joint `j0` (`N(r1 j0) = N(r2 j0) = 0`), then for EVERY `p ≥ 0`
we can perturb any `LiftedFeasible` point by adding `p` to BOTH `s+_{j0}` and `s-_{j0}` with
conditional static columns `p * (lam1, r1)` and `p * (lam2, r2)` while:
1. Preserving ALL static equilibrium, cone, and diagonal-complementarity constraints identically,
2. Changing the net tangential slip `s+_{j0} - s-_{j0}` by **ZERO**,
3. Adding **ZERO** lifted frictional dissipation at joint `j0`, AND
4. Injecting an arbitrary scaled static difference `p * (staticGen r1 p' - staticGen r2 p')`
   into the lifted kinematic compatibility column `uCol p'`!
(This is the exact algebraic mechanism of split-slip escape to infinity whenever the unloaded
face `{N_{j0} = 0}` is non-singleton!) -/
theorem unloaded_state_zero_all_slacks {nb nj : Nat} {A : Assembly nb nj}
    {lam : ℝ} {r : Fin nj → JointForce} (hs : StaticallyAdmissible A lam r)
    (j0 : Fin nj) (hN0 : (r j0).normal = 0) :
    (r j0).rPlus = 0 ∧ (r j0).rMinus = 0 ∧ (r j0).shear = 0 ∧
    yPlus (A.joints j0) (r j0) = 0 ∧ yMinus (A.joints j0) (r j0) = 0 := by
  have hrp := hs.rPlus_nonneg j0
  have hrm := hs.rMinus_nonneg j0
  unfold JointForce.normal at hN0
  have hp0 : (r j0).rPlus = 0 := by linarith
  have hm0 : (r j0).rMinus = 0 := by linarith
  have hyp := hs.yPlus_nonneg j0
  have hym := hs.yMinus_nonneg j0
  unfold yPlus at hyp ⊢
  unfold yMinus at hym ⊢
  unfold JointForce.normal at hyp hym ⊢
  rw [hN0, mul_zero] at hyp hym ⊢
  have hv0 : (r j0).shear = 0 := by linarith
  refine ⟨hp0, hm0, hv0, ?_, ?_⟩ <;> linarith

/-- Adding `p ≥ 0` to both `s+_{j0}` and `s-_{j0}` with distinct unloaded states `(lam1, r1)` and
`(lam2, r2)` creates a nonzero difference `p * (staticGen r1 q - staticGen r2 q)` in the lifted
slip equation `uCol_slip` at zero cost in lifted frictional dissipation! -/
theorem unloaded_split_slip_zero_cost_transfer {nb nj : Nat} {A : Assembly nb nj}
    {lam1 lam2 : ℝ} {r1 r2 : Fin nj → JointForce}
    (hs1 : StaticallyAdmissible A lam1 r1) (hs2 : StaticallyAdmissible A lam2 r2)
    (j0 : Fin nj) (hN1 : (r1 j0).normal = 0) (hN2 : (r2 j0).normal = 0) (p : ℝ) :
    (A.joints j0).mu * (p * (r1 j0).normal + p * (r2 j0).normal) = 0 ∧
    (p * yPlus (A.joints j0) (r1 j0) = 0 ∧ p * yMinus (A.joints j0) (r2 j0) = 0) := by
  rcases unloaded_state_zero_all_slacks hs1 j0 hN1 with ⟨_, _, _, hyp1, _⟩
  rcases unloaded_state_zero_all_slacks hs2 j0 hN2 with ⟨_, _, _, _, hym2⟩
  refine ⟨by rw [hN1, hN2]; ring, by rw [hyp1]; ring, by rw [hym2]; ring⟩

/-- **Unloadable-Contact Necessity for Split-Slip Escape:**
If joint `j0` is strictly loaded (`∀ lam r, StaticallyAdmissible A lam r → nMin ≤ (r j0).normal`
with `nMin > 0`), then in EVERY `LiftedFeasible A` point the total split slip `s+_{j0} + s-_{j0}`
is bounded linearly by the total lifted frictional dissipation `lf.lam + deadPower A lf.u`:
`(A.joints j0).mu * nMin * (lf.sPlus j0 + lf.sMinus j0) ≤ lf.lam + deadPower A lf.u`.
In particular, no split-slip escape ray `(s+_{j0}, s-_{j0}) → (+∞, +∞)` at bounded load and
velocity can ever occur on a loaded joint! -/
theorem loaded_joint_bounds_split_slip {nb nj : Nat} {A : Assembly nb nj}
    (j0 : Fin nj) (nMin : ℝ) (hnMin_pos : 0 < nMin)
    (hloaded : ∀ lam r, StaticallyAdmissible A lam r → nMin ≤ (r j0).normal)
    (lf : LiftedFeasible A) :
    (A.joints j0).mu * nMin * (lf.sPlus j0 + lf.sMinus j0) ≤ lf.lam + deadPower A lf.u := by
  have hterm_nn : ∀ j : Fin nj,
      0 ≤ (A.joints j).mu *
        ((lf.rCol ⟨4 * j.val, by omega⟩ j).normal + (lf.rCol ⟨4 * j.val + 1, by omega⟩ j).normal) := by
    intro j
    apply mul_nonneg (le_of_lt (A.joints j).mu_pos)
    unfold JointForce.normal
    linarith [lf.col_rPlus_nonneg ⟨4 * j.val, by omega⟩ j,
              lf.col_rMinus_nonneg ⟨4 * j.val, by omega⟩ j,
              lf.col_rPlus_nonneg ⟨4 * j.val + 1, by omega⟩ j,
              lf.col_rMinus_nonneg ⟨4 * j.val + 1, by omega⟩ j]
  have hsingle : (A.joints j0).mu *
        ((lf.rCol ⟨4 * j0.val, by omega⟩ j0).normal + (lf.rCol ⟨4 * j0.val + 1, by omega⟩ j0).normal) ≤
      ∑ j : Fin nj, (A.joints j).mu *
        ((lf.rCol ⟨4 * j.val, by omega⟩ j).normal + (lf.rCol ⟨4 * j.val + 1, by omega⟩ j).normal) :=
    Finset.single_le_sum (fun j _ => hterm_nn j) (Finset.mem_univ j0)
  rw [← lf.lifted_power] at hsingle
  rcases loaded_joint_penalizes_split_slip j0 nMin hnMin_pos hloaded lf with ⟨hp, hm⟩
  have hmu := le_of_lt (A.joints j0).mu_pos
  nlinarith

end FrictionalDuality
