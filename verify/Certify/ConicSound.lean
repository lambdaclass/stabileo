/-
Soundness of the general second-order cone (Lorentz-cone) certificate checker
(`Certify.ConicCheck`).

If `check d = true` then, for every assignment of cone capacity intercepts
`β_i ∈ [betaLo_i, betaHi_i]`:
* **primal theorem (`primal_sound`)**: `zR d` satisfies every equilibrium row and every
  Lorentz-cone constraint, and attains objective value `≥ objLo`;
* **dual theorem (`dual_sound`)**: every admissible `z : ℕ → ℝ` has objective value
  `≤ objUp`, proved by exact virtual-work cancellation plus self-duality of the Lorentz cone
  (`lorentz_self_dual`, Cauchy–Schwarz);
* **sandwich theorem (`check_sound`)**: `objLo ≤ optValue d β ≤ objUp`.
-/
import Mathlib
import Certify.ConicCheck

open Finset

namespace Certify.Conic

/-! ### Real denotation -/

noncomputable def termsR (l : List (ℕ × ℚ)) (z : ℕ → ℝ) : ℝ :=
  (l.map fun p => (p.2 : ℝ) * z p.1).sum

noncomputable def affR (a : Aff) (z : ℕ → ℝ) : ℝ :=
  termsR a.terms z + (a.const : ℝ)

noncomputable def objR (d : ConicBundle) (z : ℕ → ℝ) : ℝ :=
  termsR d.obj z

noncomputable def zR (d : ConicBundle) : ℕ → ℝ :=
  fun i => ((d.z.getD i 0 : ℚ) : ℝ)

def BetaIn (d : ConicBundle) (β : ℕ → ℝ) : Prop :=
  ∀ i < d.cones.size,
    (((d.cones.getD i default).betaLo : ℚ) : ℝ) ≤ β i ∧
      β i ≤ (((d.cones.getD i default).betaHi : ℚ) : ℝ)

def ConeAdmissible (q : Cone) (βq : ℝ) (z : ℕ → ℝ) : Prop :=
  let t := termsR q.tTerms z + βq
  0 ≤ t ∧ ∑ j ∈ range q.body.size, (affR (q.body.getD j default) z) ^ 2 ≤ t ^ 2

def Admissible (d : ConicBundle) (β : ℕ → ℝ) (z : ℕ → ℝ) : Prop :=
  (∀ r < d.rows.size, termsR (d.rows.getD r default).terms z = ((d.rows.getD r default).rhs : ℝ)) ∧
  (∀ i < d.cones.size, ConeAdmissible (d.cones.getD i default) (β i) z)

noncomputable def optValue (d : ConicBundle) (β : ℕ → ℝ) : ℝ :=
  sSup {v | ∃ z, Admissible d β z ∧ objR d z = v}

/-! ### Self-duality of the Lorentz cone -/

theorem lorentz_self_dual {k : ℕ} {t s : ℝ} {v w : ℕ → ℝ}
    (ht : 0 ≤ t) (hs : 0 ≤ s)
    (hv : ∑ j ∈ range k, v j ^ 2 ≤ t ^ 2)
    (hw : ∑ j ∈ range k, w j ^ 2 ≤ s ^ 2) :
    0 ≤ s * t + ∑ j ∈ range k, w j * v j := by
  have hcs := Finset.sum_mul_sq_le_sq_mul_sq (range k) w v
  have hsq : (∑ j ∈ range k, w j * v j) ^ 2 ≤ (s * t) ^ 2 := by
    calc (∑ j ∈ range k, w j * v j) ^ 2
        ≤ (∑ j ∈ range k, w j ^ 2) * (∑ j ∈ range k, v j ^ 2) := hcs
      _ ≤ s ^ 2 * t ^ 2 :=
        mul_le_mul hw hv (Finset.sum_nonneg fun _ _ => sq_nonneg _) (sq_nonneg s)
      _ = (s * t) ^ 2 := by ring
  have habs := abs_le_of_sq_le_sq hsq (mul_nonneg hs ht)
  linarith [(abs_le.mp habs).1]

/-! ### Helpers relating `List.range`, `Array`, and `Finset.range` -/

lemma list_range_sum_real (n : ℕ) (f : ℕ → ℝ) :
    ((List.range n).map f).sum = ∑ i ∈ range n, f i := by
  induction n with
  | zero => simp
  | succ n ih =>
    rw [List.range_succ, List.map_append, List.sum_append, ih, List.map_singleton,
      List.sum_singleton, Finset.sum_range_succ]

lemma list_range_sum_rat (n : ℕ) (f : ℕ → ℚ) :
    ((List.range n).map f).sum = ∑ i ∈ range n, f i := by
  induction n with
  | zero => simp
  | succ n ih =>
    rw [List.range_succ, List.map_append, List.sum_append, ih, List.map_singleton,
      List.sum_singleton, Finset.sum_range_succ]

lemma termsR_cast (l : List (ℕ × ℚ)) (z : Array ℚ) :
    termsR l (fun i => ((z.getD i 0 : ℚ) : ℝ)) = ((termsEval l z : ℚ) : ℝ) := by
  rw [termsR, termsEval, Rat.cast_list_sum, List.map_map]
  refine congrArg List.sum (List.map_congr_left fun p _ => ?_)
  simp

lemma affR_cast (a : Aff) (z : Array ℚ) :
    affR a (fun i => ((z.getD i 0 : ℚ) : ℝ)) = ((affEval a z : ℚ) : ℝ) := by
  rw [affR, affEval, termsR_cast]
  push_cast
  rfl

lemma sqSum_cast (xs : List ℚ) :
    ((sqSum xs : ℚ) : ℝ) = (xs.map fun v : ℚ => (v : ℝ) ^ 2).sum := by
  rw [sqSum, Rat.cast_list_sum, List.map_map]
  refine congrArg List.sum (List.map_congr_left fun v _ => ?_)
  simp [sq]

lemma array_getD_eq_getElem {α : Type} [Inhabited α] (A : Array α) {i : ℕ} (hi : i < A.size) :
    A.getD i default = A[i] := by
  rw [Array.getD_eq_getD_getElem?, Array.getElem?_eq_getElem hi]
  rfl

/-! ### Primal theorem -/

theorem primal_sound (d : ConicBundle) (h : check d = true) (β : ℕ → ℝ) (hβ : BetaIn d β) :
    Admissible d β (zR d) ∧ (d.objLo : ℝ) ≤ objR d (zR d) := by
  have hp : primalOk d = true := by
    simp only [check, Bool.and_eq_true] at h
    exact h.1.2
  simp only [primalOk, Bool.and_eq_true, Array.all_eq_true, decide_eq_true_eq] at hp
  obtain ⟨⟨hobj, hrows⟩, hcones⟩ := hp
  refine ⟨⟨?_, ?_⟩, ?_⟩
  · intro r hr
    have hrr := hrows r hr
    rw [rowOk, decide_eq_true_eq] at hrr
    rw [array_getD_eq_getElem d.rows hr]
    unfold zR
    rw [termsR_cast]
    exact_mod_cast hrr
  · intro i hi
    have hci := hcones i hi
    simp only [primalConeOk, Bool.and_eq_true, decide_eq_true_eq] at hci
    obtain ⟨ht0, hsq⟩ := hci
    rw [array_getD_eq_getElem d.cones hi]
    have hbi : (((d.cones[i]).betaLo : ℚ) : ℝ) ≤ β i := by
      have := (hβ i hi).1
      rwa [array_getD_eq_getElem d.cones hi] at this
    set q := d.cones[i]
    set tLo : ℝ := termsR q.tTerms (zR d) + (q.betaLo : ℝ)
    set t : ℝ := termsR q.tTerms (zR d) + β i
    have htLo_cast : tLo = ((termsEval q.tTerms d.z + q.betaLo : ℚ) : ℝ) := by
      dsimp only [tLo]; unfold zR; rw [termsR_cast]; push_cast; rfl
    have htLo_nn : 0 ≤ tLo := by
      rw [htLo_cast]; exact_mod_cast ht0
    have hle_t : tLo ≤ t := by dsimp only [tLo, t]; linarith
    have ht_nn : 0 ≤ t := le_trans htLo_nn hle_t
    have hsum_eq :
        ∑ j ∈ range q.body.size, (affR (q.body.getD j default) (zR d)) ^ 2 =
          ((sqSum ((List.range q.body.size).map fun j => affEval (q.body.getD j default) d.z) : ℚ) : ℝ) := by
      rw [sqSum_cast, List.map_map, list_range_sum_real]
      refine Finset.sum_congr rfl fun j _ => ?_
      change (affR (q.body.getD j default) (zR d)) ^ 2 = ((affEval (q.body.getD j default) d.z : ℚ) : ℝ) ^ 2
      unfold zR
      rw [affR_cast]
    have hsq_r : ∑ j ∈ range q.body.size, (affR (q.body.getD j default) (zR d)) ^ 2 ≤ tLo ^ 2 := by
      rw [hsum_eq, htLo_cast, sq]
      exact_mod_cast hsq
    have ht_sq : tLo ^ 2 ≤ t ^ 2 := by nlinarith
    exact ⟨ht_nn, le_trans hsq_r ht_sq⟩
  · rw [objR]
    unfold zR
    rw [termsR_cast]
    exact_mod_cast hobj

/-! ### Accumulation of linear forms -/

lemma accum_aux {nv k : ℕ} (hk : k < nv) :
    ∀ (l : List (ℕ × ℚ)) (A : Array ℚ), A.size = nv →
      (l.foldl (fun A p => A.modify p.1 (· + p.2)) A).getD k 0 =
        A.getD k 0 + (l.map fun p => if p.1 = k then p.2 else 0).sum
  | [], A, _ => by simp
  | p :: l, A, hA => by
    rw [List.foldl_cons, accum_aux hk l _ (by simp [hA])]
    have hkA : k < A.size := hA ▸ hk
    simp only [Array.getD_eq_getD_getElem?, Array.getElem?_modify, Array.getElem?_eq_getElem hkA,
      List.map_cons, List.sum_cons]
    split_ifs <;> simp [add_assoc]

lemma accum_getD {nv k : ℕ} (hk : k < nv) (l : List (ℕ × ℚ)) :
    (accum nv l).getD k 0 = (l.map fun p => if p.1 = k then p.2 else 0).sum := by
  rw [accum, accum_aux hk l _ (by simp)]
  simp [hk]

lemma accum_size (nv : ℕ) : ∀ (l : List (ℕ × ℚ)) (A : Array ℚ),
    (l.foldl (fun A p => A.modify p.1 (· + p.2)) A).size = A.size
  | [], _ => rfl
  | p :: l, A => by rw [List.foldl_cons, accum_size nv l, Array.size_modify]

lemma termsR_eq_zero (nv : ℕ) (l : List (ℕ × ℚ)) (z : ℕ → ℝ) (hl : ∀ p ∈ l, p.1 < nv)
    (h0 : ∀ k < nv, (accum nv l).getD k 0 = 0) : termsR l z = 0 := by
  have key : ∀ l : List (ℕ × ℚ), (∀ p ∈ l, p.1 < nv) →
      termsR l z = ∑ k ∈ range nv, (((l.map fun p => if p.1 = k then p.2 else 0).sum : ℚ) : ℝ) * z k := by
    intro l
    induction l with
    | nil => intro; simp [termsR]
    | cons p l ih =>
      intro hl
      have hp := hl p (by simp)
      rw [termsR, List.map_cons, List.sum_cons, ← termsR, ih fun q hq => hl q (by simp [hq])]
      simp only [List.map_cons, List.sum_cons, Rat.cast_add, add_mul, Finset.sum_add_distrib]
      congr 1
      rw [Finset.sum_eq_single p.1]
      · simp
      · intro b _ hb; simp [Ne.symm hb]
      · intro hn; exact absurd (Finset.mem_range.mpr hp) hn
  rw [key l hl]
  refine Finset.sum_eq_zero fun k hk => ?_
  rw [← accum_getD (Finset.mem_range.mp hk), h0 k (Finset.mem_range.mp hk)]
  simp

lemma termsR_append (l₁ l₂ : List (ℕ × ℚ)) (z : ℕ → ℝ) :
    termsR (l₁ ++ l₂) z = termsR l₁ z + termsR l₂ z := by
  simp [termsR]

lemma termsR_flatMap {α : Type} (l : List α) (f : α → List (ℕ × ℚ)) (z : ℕ → ℝ) :
    termsR (l.flatMap f) z = (l.map fun a => termsR (f a) z).sum := by
  induction l with
  | nil => simp [termsR]
  | cons a l ih => simp only [List.flatMap_cons, termsR_append, ih, List.map_cons, List.sum_cons]

lemma termsR_scale (k : ℚ) (l : List (ℕ × ℚ)) (z : ℕ → ℝ) :
    termsR (scaleTerms k l) z = (k : ℝ) * termsR l z := by
  induction l with
  | nil => simp [scaleTerms, termsR]
  | cons p l ih =>
    simp only [scaleTerms, termsR, List.map_cons, List.sum_cons] at ih ⊢
    rw [ih]
    push_cast
    ring

/-! ### Dual theorem -/

lemma cone_dual_le (q : Cone) (dq : DualCone) (βq : ℝ) (z : ℕ → ℝ)
    (hβhi : βq ≤ (q.betaHi : ℝ))
    (hadm : ConeAdmissible q βq z)
    (hdq : dualConeOk q dq = true) :
    -(termsR (coneDualTerms q dq) z) ≤
      (dq.s : ℝ) * (q.betaHi : ℝ) +
        ∑ j ∈ range q.body.size, ((dq.w.getD j 0 : ℚ) : ℝ) * ((q.body.getD j default).const : ℝ) := by
  simp only [dualConeOk, Bool.and_eq_true, decide_eq_true_eq] at hdq
  obtain ⟨hs0, hws⟩ := hdq
  have hs_nn : (0 : ℝ) ≤ (dq.s : ℝ) := by exact_mod_cast hs0
  have hw_sq : ∑ j ∈ range q.body.size, ((dq.w.getD j 0 : ℚ) : ℝ) ^ 2 ≤ (dq.s : ℝ) ^ 2 := by
    have hq : ((sqSum ((List.range q.body.size).map fun j => dq.w.getD j 0) : ℚ) : ℝ) ≤
        ((dq.s * dq.s : ℚ) : ℝ) := by exact_mod_cast hws
    rw [sqSum_cast, List.map_map, list_range_sum_real] at hq
    simpa [sq] using hq
  have hsd := lorentz_self_dual hadm.1 hs_nn hadm.2 hw_sq
  have hexp :
      termsR (coneDualTerms q dq) z =
        (dq.s : ℝ) * termsR q.tTerms z +
          ∑ j ∈ range q.body.size, ((dq.w.getD j 0 : ℚ) : ℝ) * termsR (q.body.getD j default).terms z := by
    rw [coneDualTerms, termsR_append, termsR_scale, termsR_flatMap, list_range_sum_real]
    congr 1
    refine Finset.sum_congr rfl fun j _ => ?_
    rw [termsR_scale]
  have hsplit :
      (dq.s : ℝ) * (termsR q.tTerms z + βq) +
          ∑ j ∈ range q.body.size, ((dq.w.getD j 0 : ℚ) : ℝ) * affR (q.body.getD j default) z =
        termsR (coneDualTerms q dq) z + (dq.s : ℝ) * βq +
          ∑ j ∈ range q.body.size, ((dq.w.getD j 0 : ℚ) : ℝ) * ((q.body.getD j default).const : ℝ) := by
    rw [hexp]
    have hbody :
        ∑ j ∈ range q.body.size, ((dq.w.getD j 0 : ℚ) : ℝ) * affR (q.body.getD j default) z =
          (∑ j ∈ range q.body.size, ((dq.w.getD j 0 : ℚ) : ℝ) * termsR (q.body.getD j default).terms z) +
          (∑ j ∈ range q.body.size, ((dq.w.getD j 0 : ℚ) : ℝ) * ((q.body.getD j default).const : ℝ)) := by
      rw [← Finset.sum_add_distrib]
      refine Finset.sum_congr rfl fun j _ => ?_
      rw [affR, mul_add]
    rw [hbody]
    ring
  have hβmul : (dq.s : ℝ) * βq ≤ (dq.s : ℝ) * (q.betaHi : ℝ) :=
    mul_le_mul_of_nonneg_left hβhi hs_nn
  linarith

theorem dual_sound (d : ConicBundle) (h : check d = true) (β : ℕ → ℝ) (hβ : BetaIn d β)
    (z : ℕ → ℝ) (hadm : Admissible d β z) : objR d z ≤ (d.objUp : ℝ) := by
  have hd : dualOk d = true := by
    simp only [check, Bool.and_eq_true] at h
    exact h.2
  simp only [dualOk, Bool.and_eq_true, List.all_eq_true, Array.all_eq_true,
    decide_eq_true_eq] at hd
  obtain ⟨⟨⟨hidx, hzero⟩, hdcones⟩, hup⟩ := hd
  have hsz : (accum d.nv (allDualTerms d)).size = d.nv := by
    rw [accum, accum_size d.nv]; simp
  have h0 : termsR (allDualTerms d) z = 0 :=
    termsR_eq_zero d.nv _ z hidx fun k hk => by
      have hk' : k < (accum d.nv (allDualTerms d)).size := by rw [hsz]; exact hk
      rw [Array.getD_eq_getD_getElem?, Array.getElem?_eq_getElem hk']
      exact hzero k hk'
  rw [allDualTerms, termsR_append, termsR_append, rowDualTerms, termsR_flatMap, termsR_flatMap,
    list_range_sum_real, list_range_sum_real] at h0
  have hrows :
      ∑ r ∈ range d.rows.size, termsR (scaleTerms (d.mult.getD r 0) (d.rows.getD r default).terms) z =
        ∑ r ∈ range d.rows.size, ((d.mult.getD r 0 : ℚ) : ℝ) * ((d.rows.getD r default).rhs : ℝ) := by
    refine Finset.sum_congr rfl fun r hr => ?_
    rw [termsR_scale, hadm.1 r (Finset.mem_range.mp hr)]
  rw [hrows] at h0
  have hcones_le :
      -(∑ i ∈ range d.cones.size,
          termsR (coneDualTerms (d.cones.getD i default) (d.dualCones.getD i default)) z) ≤
        ∑ i ∈ range d.cones.size,
          (((d.dualCones.getD i default).s : ℝ) * ((d.cones.getD i default).betaHi : ℝ) +
            ∑ j ∈ range (d.cones.getD i default).body.size,
              (((d.dualCones.getD i default).w.getD j 0 : ℚ) : ℝ) *
                (((d.cones.getD i default).body.getD j default).const : ℝ)) := by
    rw [← Finset.sum_neg_distrib]
    refine Finset.sum_le_sum fun i hi => ?_
    have hi' : i < d.cones.size := Finset.mem_range.mp hi
    exact cone_dual_le _ _ (β i) z (hβ i hi').2 (hadm.2 i hi')
      (hdcones i (List.mem_range.mpr hi'))
  have hbound_cast :
      ((dualBound d : ℚ) : ℝ) =
        -(∑ r ∈ range d.rows.size, ((d.mult.getD r 0 : ℚ) : ℝ) * ((d.rows.getD r default).rhs : ℝ)) +
          ∑ i ∈ range d.cones.size,
            (((d.dualCones.getD i default).s : ℝ) * ((d.cones.getD i default).betaHi : ℝ) +
              ∑ j ∈ range (d.cones.getD i default).body.size,
                (((d.dualCones.getD i default).w.getD j 0 : ℚ) : ℝ) *
                  (((d.cones.getD i default).body.getD j default).const : ℝ)) := by
    rw [dualBound, Rat.cast_add, Rat.cast_neg, list_range_sum_rat, list_range_sum_rat,
      Rat.cast_sum, Rat.cast_sum]
    congr 1
    · congr 1; refine Finset.sum_congr rfl fun r _ => by push_cast; rfl
    · refine Finset.sum_congr rfl fun i _ => ?_
      rw [Rat.cast_add, Rat.cast_mul, list_range_sum_rat, Rat.cast_sum]
      congr 1
      refine Finset.sum_congr rfl fun j _ => by push_cast; rfl
  have hup_r : ((dualBound d : ℚ) : ℝ) ≤ (d.objUp : ℝ) := by exact_mod_cast hup
  rw [objR]
  linarith

/-- **Verified conic limit-analysis / shakedown / optimal-design checker.**
If `check d = true` then, for every choice of material capacity parameters `β_i ∈ [betaLo_i, betaHi_i]`,
the primal point `zR d` is admissible with objective `≥ objLo`, every admissible `z` has objective
`≤ objUp`, and so `objLo ≤ optValue d β ≤ objUp`. -/
theorem check_sound (d : ConicBundle) (h : check d = true) (β : ℕ → ℝ) (hβ : BetaIn d β) :
    Admissible d β (zR d) ∧ (∀ z, Admissible d β z → objR d z ≤ d.objUp) ∧
      (d.objLo : ℝ) ≤ optValue d β ∧ optValue d β ≤ d.objUp := by
  obtain ⟨hpr, hlo⟩ := primal_sound d h β hβ
  have hdu := dual_sound d h β hβ
  have hbdd : BddAbove {v | ∃ z, Admissible d β z ∧ objR d z = v} :=
    ⟨d.objUp, fun v ⟨z, hz, hv⟩ => hv ▸ hdu z hz⟩
  have hne : {v | ∃ z, Admissible d β z ∧ objR d z = v}.Nonempty :=
    ⟨objR d (zR d), zR d, hpr, rfl⟩
  refine ⟨hpr, hdu, le_trans hlo (le_csSup hbdd ⟨zR d, hpr, rfl⟩),
    csSup_le hne fun v ⟨z, hz, hv⟩ => hv ▸ hdu z hz⟩

end Certify.Conic
