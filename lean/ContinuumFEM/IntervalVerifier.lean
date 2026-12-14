import ContinuumFEM.MeshEquilibrium
import ContinuumFEM.Tet3D
import ContinuumFEM.HilbertLaxMilgram
import ContinuumFEM.RatVerifier

/-!
# Formally Verified Fixed-Scale Interval Arithmetic & Industrial-Scale 2D/3D FEM Verifiers

Eliminates rational denominator blowup in continuum FEM certification by replacing arbitrary-precision
elementwise `ℚ` accumulation with **Lean-proved outward-rounded fixed-scale binary interval arithmetic**
(`FixIv` at fixed binary shift `S`, scale `2^S`):

1. **Outward-Rounded Interval Kernel (`FixIv`, Theorems 6.1–6.5):**
   Every real quantity `x` is enclosed in `[lo / 2^S, hi / 2^S]` (`lo, hi : Int`). Addition,
   subtraction, multiplication (using exact `Int.ediv` floor/ceiling division by `2^S`), positive
   integer division, and $O(m)$ array summation never increase bit-width with mesh size `m`,
   giving strictly linear $O(m)$ verification runtime with zero rational GCD overhead.
2. **Fast Bounded-Bit 2D $P_2$ Verifier (`FEMFastCert2D`, Theorems 6.6–6.8):**
   Verifies exact $3\times 3$ $LDL^\top$ compliance, positive Jacobians, exact $P_2$ midpoints,
   $O(m)$ bucketed zero hidden interior edges (`checkNoHiddenInteriorEdgesFast2D_sound`), exact or
   certified-residual equilibrium/traction balance, and outward-rounded interval energy bounds
   (`compEnergiesFast2D_sound`, `checkFEMFast2D_sound`) scaling linearly to $10^4+$ triangles.
3. **Fast Bounded-Bit 3D Tetrahedral $P_1$ Verifier (`FEMFastCert3D`, Theorems 6.9–6.12):**
   Verifies exact $6\times 6$ $LDL^\top$ 3D compliance (`checkCompliance3DRat_sound`), positive
   tetrahedral six-volumes, exact interior face involution pairing, $O(m)$ bucketed zero hidden
   interior faces (`checkNoHiddenInteriorFacesFast3D_sound`), exact or certified-residual 3D
   equilibrium/traction balance, and outward-rounded interval energy bounds
   (`compEnergiesFast3D_sound`, `checkFEMFast3D_sound`) scaling linearly to industrial 3D meshes.
-/

namespace ContinuumFEM

open scoped BigOperators

/-! ### 1. Formally Verified Outward-Rounded Fixed-Scale Dyadic Interval Arithmetic -/

/-- Fixed-scale binary interval `[lo / 2^S, hi / 2^S]` with bounded integer endpoints. -/
structure FixIv where
  lo : Int
  hi : Int
  deriving Repr, BEq

/-- Exact integer floor division `⌊z / d⌋` for `d > 0`. -/
def divFloor (z : Int) (d : Nat) : Int := Int.ediv z (d : Int)

/-- Exact integer ceiling division `⌈z / d⌉` for `d > 0`. -/
def divCeil (z : Int) (d : Nat) : Int := Int.ediv (z + (d : Int) - 1) (d : Int)

/-- Exact real value of a fixed-scale integer `k / 2^S`. -/
noncomputable def scaleReal (S : Nat) (k : Int) : ℝ := (k : ℝ) / ((2 : ℝ) ^ S)

/-- Enclosure predicate: `x ∈ [iv.lo / 2^S, iv.hi / 2^S]`. -/
def FixIv.Contains (S : Nat) (iv : FixIv) (x : ℝ) : Prop :=
  scaleReal S iv.lo ≤ x ∧ x ≤ scaleReal S iv.hi

/-- Exact point interval for a fixed-scale integer `k / 2^S`. -/
def FixIv.exact (k : Int) : FixIv := ⟨k, k⟩

/-- Outward-rounded enclosure of an exact rational `q : ℚ` at binary shift `S`. -/
def FixIv.ofRat (S : Nat) (q : ℚ) : FixIv :=
  let num : Int := q.num * ((2 ^ S : Nat) : Int)
  ⟨divFloor num q.den, divCeil num q.den⟩

def FixIv.add (a b : FixIv) : FixIv := ⟨a.lo + b.lo, a.hi + b.hi⟩
def FixIv.sub (a b : FixIv) : FixIv := ⟨a.lo - b.hi, a.hi - b.lo⟩
def FixIv.neg (a : FixIv) : FixIv := ⟨-a.hi, -a.lo⟩

/-- Outward-rounded fixed-scale interval multiplication: stays at shift `S` with zero bit growth! -/
def FixIv.mul (S : Nat) (a b : FixIv) : FixIv :=
  let p1 := a.lo * b.lo
  let p2 := a.lo * b.hi
  let p3 := a.hi * b.lo
  let p4 := a.hi * b.hi
  let mn := min (min p1 p2) (min p3 p4)
  let mx := max (max p1 p2) (max p3 p4)
  let D : Nat := 2 ^ S
  ⟨divFloor mn D, divCeil mx D⟩

/-- Outward-rounded division of an interval by a positive integer `d > 0`. -/
def FixIv.divNat (a : FixIv) (d : Nat) : FixIv :=
  ⟨divFloor a.lo d, divCeil a.hi d⟩

/-- Outward-rounded multiplication of an interval by a plain integer `c`. -/
def FixIv.mulInt (c : Int) (a : FixIv) : FixIv :=
  if 0 ≤ c then ⟨c * a.lo, c * a.hi⟩ else ⟨c * a.hi, c * a.lo⟩

lemma divFloor_le_real (z : Int) {d : Nat} (hd : 0 < d) :
    ((divFloor z d : Int) : ℝ) ≤ (z : ℝ) / (d : ℝ) := by
  have hd_pos : (0 : ℝ) < (d : ℝ) := by exact_mod_cast hd
  have hmul : (divFloor z d) * (d : Int) ≤ z := by
    unfold divFloor
    have hdI : (d : Int) ≠ 0 := by omega
    have hrem : 0 ≤ z % (d : Int) := Int.emod_nonneg z hdI
    have hdiv : (d : Int) * Int.ediv z (d : Int) + Int.emod z (d : Int) = z :=
      Int.mul_ediv_add_emod z (d : Int)
    have hrem' : 0 ≤ Int.emod z (d : Int) := hrem
    nlinarith
  have hmulR : ((divFloor z d : Int) : ℝ) * (d : ℝ) ≤ (z : ℝ) := by exact_mod_cast hmul
  exact (le_div_iff₀ hd_pos).mpr hmulR

lemma real_le_divCeil (z : Int) {d : Nat} (hd : 0 < d) :
    (z : ℝ) / (d : ℝ) ≤ ((divCeil z d : Int) : ℝ) := by
  have hd_pos : (0 : ℝ) < (d : ℝ) := by exact_mod_cast hd
  have hmul : z ≤ (divCeil z d) * (d : Int) := by
    unfold divCeil
    have hdI : (0 : Int) < (d : Int) := by exact_mod_cast hd
    have hlt : Int.emod (z + (d : Int) - 1) (d : Int) < (d : Int) := Int.emod_lt_of_pos _ hdI
    have hdiv : (d : Int) * Int.ediv (z + (d : Int) - 1) (d : Int) +
        Int.emod (z + (d : Int) - 1) (d : Int) = z + (d : Int) - 1 :=
      Int.mul_ediv_add_emod (z + (d : Int) - 1) (d : Int)
    nlinarith
  have hmulR : (z : ℝ) ≤ ((divCeil z d : Int) : ℝ) * (d : ℝ) := by exact_mod_cast hmul
  exact (div_le_iff₀ hd_pos).mpr hmulR

private lemma min_div_pos (a b c : ℝ) (hc : 0 < c) : min a b / c = min (a / c) (b / c) := by
  rcases le_total a b with h | h
  · rw [min_eq_left h, min_eq_left (div_le_div_of_nonneg_right h (le_of_lt hc))]
  · rw [min_eq_right h, min_eq_right (div_le_div_of_nonneg_right h (le_of_lt hc))]

private lemma max_div_pos (a b c : ℝ) (hc : 0 < c) : max a b / c = max (a / c) (b / c) := by
  rcases le_total a b with h | h
  · rw [max_eq_right h, max_eq_right (div_le_div_of_nonneg_right h (le_of_lt hc))]
  · rw [max_eq_left h, max_eq_left (div_le_div_of_nonneg_right h (le_of_lt hc))]

/-- **Theorem 6.1 (`fixIv_ofRat_sound`):**
`FixIv.ofRat S q` encloses `(q : ℝ)` at binary shift `S`. -/
theorem fixIv_ofRat_sound (S : Nat) (q : ℚ) : (FixIv.ofRat S q).Contains S (q : ℝ) := by
  have hd : 0 < q.den := q.pos
  have h2pos : (0 : ℝ) < (2 : ℝ) ^ S := by positivity
  have hq : (q : ℝ) = (q.num : ℝ) / (q.den : ℝ) := Rat.cast_def q
  unfold FixIv.Contains FixIv.ofRat scaleReal
  have hlo := divFloor_le_real (q.num * ((2 ^ S : Nat) : Int)) hd
  have hhi := real_le_divCeil (q.num * ((2 ^ S : Nat) : Int)) hd
  have hnum : (((q.num * ((2 ^ S : Nat) : Int)) : Int) : ℝ) = (q.num : ℝ) * (2 : ℝ) ^ S := by
    push_cast; rfl
  rw [hnum] at hlo hhi
  constructor
  · rw [div_le_iff₀ h2pos, hq]
    have hcancel : (q.num : ℝ) * (2 : ℝ) ^ S / (q.den : ℝ) = (q.num : ℝ) / (q.den : ℝ) * (2 : ℝ) ^ S := by ring
    linarith
  · rw [le_div_iff₀ h2pos, hq]
    have hcancel : (q.num : ℝ) * (2 : ℝ) ^ S / (q.den : ℝ) = (q.num : ℝ) / (q.den : ℝ) * (2 : ℝ) ^ S := by ring
    linarith

lemma fixIv_exact_sound (S : Nat) (k : Int) : (FixIv.exact k).Contains S (scaleReal S k) :=
  ⟨le_refl _, le_refl _⟩

lemma fixIv_exact_zero_sound (S : Nat) : (FixIv.exact 0).Contains S 0 := by
  unfold FixIv.Contains FixIv.exact scaleReal; simp

/-- **Theorem 6.2 (`fixIv_add_sub_sound`):**
Soundness of fixed-scale interval addition, subtraction, and negation. -/
theorem fixIv_add_sub_sound (S : Nat) {a b : FixIv} {x y : ℝ}
    (ha : a.Contains S x) (hb : b.Contains S y) :
    (a.add b).Contains S (x + y) ∧
    (a.sub b).Contains S (x - y) ∧
    a.neg.Contains S (-x) := by
  unfold FixIv.Contains FixIv.add FixIv.sub FixIv.neg scaleReal at *
  refine ⟨⟨?_, ?_⟩, ⟨?_, ?_⟩, ⟨?_, ?_⟩⟩ <;> push_cast <;> ring_nf at ha hb ⊢ <;> linarith

/-- **Theorem 6.3 (`fixIv_mul_sound`):**
Exact outward-rounded soundness of fixed-scale interval multiplication `FixIv.mul S a b`
with strictly constant bit-width (scale stays `2^S`). -/
theorem fixIv_mul_sound (S : Nat) {a b : FixIv} {x y : ℝ}
    (ha : a.Contains S x) (hb : b.Contains S y) :
    (a.mul S b).Contains S (x * y) := by
  have h2pos : (0 : ℝ) < (2 : ℝ) ^ S := by positivity
  have hDpos : 0 < 2 ^ S := by positivity
  have hDR : ((2 ^ S : Nat) : ℝ) = (2 : ℝ) ^ S := by push_cast; rfl
  unfold FixIv.Contains FixIv.mul scaleReal at *
  set loA := (a.lo : ℝ) / (2 : ℝ) ^ S
  set hiA := (a.hi : ℝ) / (2 : ℝ) ^ S
  set loB := (b.lo : ℝ) / (2 : ℝ) ^ S
  set hiB := (b.hi : ℝ) / (2 : ℝ) ^ S
  have hbox : min (min (loA * loB) (loA * hiB)) (min (hiA * loB) (hiA * hiB)) ≤ x * y ∧
      x * y ≤ max (max (loA * loB) (loA * hiB)) (max (hiA * loB) (hiA * hiB)) := by
    have h1 : ∀ u v : ℝ, loA ≤ u → u ≤ hiA → loB ≤ v → v ≤ hiB →
        min (min (loA * loB) (loA * hiB)) (min (hiA * loB) (hiA * hiB)) ≤ u * v ∧
        u * v ≤ max (max (loA * loB) (loA * hiB)) (max (hiA * loB) (hiA * hiB)) := by
      intro u v hu1 hu2 hv1 hv2
      by_cases hv0 : 0 ≤ v
      · have hlo : loA * v ≤ u * v := mul_le_mul_of_nonneg_right hu1 hv0
        have hhi : u * v ≤ hiA * v := mul_le_mul_of_nonneg_right hu2 hv0
        constructor
        · by_cases hA : 0 ≤ loA
          · exact le_trans (le_trans (min_le_left _ _) (min_le_left _ _))
              (le_trans (mul_le_mul_of_nonneg_left hv1 hA) hlo)
          · exact le_trans (le_trans (min_le_left _ _) (min_le_right _ _))
              (le_trans (mul_le_mul_of_nonpos_left hv2 (le_of_not_ge hA)) hlo)
        · by_cases hA : 0 ≤ hiA
          · exact le_trans hhi (le_trans (mul_le_mul_of_nonneg_left hv2 hA)
              (le_trans (le_max_right _ _) (le_max_right _ _)))
          · exact le_trans hhi (le_trans (mul_le_mul_of_nonpos_left hv1 (le_of_not_ge hA))
              (le_trans (le_max_left _ _) (le_max_right _ _)))
      · have hvneg : v ≤ 0 := le_of_not_ge hv0
        have hlo : hiA * v ≤ u * v := mul_le_mul_of_nonpos_right hu2 hvneg
        have hhi : u * v ≤ loA * v := mul_le_mul_of_nonpos_right hu1 hvneg
        constructor
        · by_cases hA : 0 ≤ hiA
          · exact le_trans (le_trans (min_le_right _ _) (min_le_left _ _))
              (le_trans (mul_le_mul_of_nonneg_left hv1 hA) hlo)
          · exact le_trans (le_trans (min_le_right _ _) (min_le_right _ _))
              (le_trans (mul_le_mul_of_nonpos_left hv2 (le_of_not_ge hA)) hlo)
        · by_cases hA : 0 ≤ loA
          · exact le_trans hhi (le_trans (mul_le_mul_of_nonneg_left hv2 hA)
              (le_trans (le_max_right _ _) (le_max_left _ _)))
          · exact le_trans hhi (le_trans (mul_le_mul_of_nonpos_left hv1 (le_of_not_ge hA))
              (le_trans (le_max_left _ _) (le_max_left _ _)))
    exact h1 x y ha.1 ha.2 hb.1 hb.2
  have h2sq : (0 : ℝ) < (2 : ℝ) ^ S * (2 : ℝ) ^ S := mul_pos h2pos h2pos
  have hmn : ((min (min (a.lo * b.lo) (a.lo * b.hi)) (min (a.hi * b.lo) (a.hi * b.hi)) : Int) : ℝ) /
      ((2 : ℝ) ^ S * (2 : ℝ) ^ S) =
      min (min (loA * loB) (loA * hiB)) (min (hiA * loB) (hiA * hiB)) := by
    simp only [Int.cast_min, Int.cast_mul, min_div_pos _ _ _ h2sq, loA, hiA, loB, hiB]
    have hmul : ∀ p q : ℝ, p * q / ((2 : ℝ) ^ S * (2 : ℝ) ^ S) = (p / (2 : ℝ) ^ S) * (q / (2 : ℝ) ^ S) := by
      intro p q; ring
    simp only [hmul]
  have hmx : ((max (max (a.lo * b.lo) (a.lo * b.hi)) (max (a.hi * b.lo) (a.hi * b.hi)) : Int) : ℝ) /
      ((2 : ℝ) ^ S * (2 : ℝ) ^ S) =
      max (max (loA * loB) (loA * hiB)) (max (hiA * loB) (hiA * hiB)) := by
    simp only [Int.cast_max, Int.cast_mul, max_div_pos _ _ _ h2sq, loA, hiA, loB, hiB]
    have hmul : ∀ p q : ℝ, p * q / ((2 : ℝ) ^ S * (2 : ℝ) ^ S) = (p / (2 : ℝ) ^ S) * (q / (2 : ℝ) ^ S) := by
      intro p q; ring
    simp only [hmul]
  set mnI := min (min (a.lo * b.lo) (a.lo * b.hi)) (min (a.hi * b.lo) (a.hi * b.hi))
  set mxI := max (max (a.lo * b.lo) (a.lo * b.hi)) (max (a.hi * b.lo) (a.hi * b.hi))
  have hfl := divFloor_le_real mnI hDpos
  have hcl := real_le_divCeil mxI hDpos
  rw [hDR] at hfl hcl
  constructor
  · have hstep := div_le_div_of_nonneg_right hfl (le_of_lt h2pos)
    rw [div_div] at hstep
    exact le_trans hstep (by rw [hmn]; exact hbox.1)
  · have hstep := div_le_div_of_nonneg_right hcl (le_of_lt h2pos)
    rw [div_div] at hstep
    exact le_trans (by rw [hmx]; exact hbox.2) hstep

/-- **Theorem 6.4 (`fixIv_divNat_sound`):**
Outward-rounded soundness of dividing a fixed-scale interval by a positive natural `d > 0`. -/
theorem fixIv_divNat_sound (S : Nat) {a : FixIv} {x : ℝ} {d : Nat} (hd : 0 < d)
    (ha : a.Contains S x) :
    (a.divNat d).Contains S (x / (d : ℝ)) := by
  have h2pos : (0 : ℝ) < (2 : ℝ) ^ S := by positivity
  have hdpos : (0 : ℝ) < (d : ℝ) := by exact_mod_cast hd
  unfold FixIv.Contains FixIv.divNat scaleReal at *
  have hfl := divFloor_le_real a.lo hd
  have hcl := real_le_divCeil a.hi hd
  constructor
  · have h1 := div_le_div_of_nonneg_right hfl (le_of_lt h2pos)
    have h2 := div_le_div_of_nonneg_right ha.1 (le_of_lt hdpos)
    rw [div_div, mul_comm ((d : ℝ)) ((2 : ℝ) ^ S), ← div_div] at h1
    exact le_trans h1 h2
  · have h1 := div_le_div_of_nonneg_right hcl (le_of_lt h2pos)
    have h2 := div_le_div_of_nonneg_right ha.2 (le_of_lt hdpos)
    rw [div_div, mul_comm ((d : ℝ)) ((2 : ℝ) ^ S), ← div_div] at h1
    exact le_trans h2 h1

lemma fixIv_mulInt_sound (S : Nat) (c : Int) {a : FixIv} {x : ℝ} (ha : a.Contains S x) :
    (a.mulInt c).Contains S ((c : ℝ) * x) := by
  unfold FixIv.Contains FixIv.mulInt scaleReal at *
  by_cases hc : 0 ≤ c
  · simp only [hc, ↓reduceIte, Int.cast_mul]
    have hcR : (0 : ℝ) ≤ (c : ℝ) := by exact_mod_cast hc
    constructor
    · rw [mul_div_assoc]; exact mul_le_mul_of_nonneg_left ha.1 hcR
    · rw [mul_div_assoc]; exact mul_le_mul_of_nonneg_left ha.2 hcR
  · simp only [hc, ↓reduceIte, Int.cast_mul]
    have hcR : (c : ℝ) ≤ 0 := by
      have : c ≤ 0 := by omega
      exact_mod_cast this
    constructor
    · rw [mul_div_assoc]; exact mul_le_mul_of_nonpos_left ha.2 hcR
    · rw [mul_div_assoc]; exact mul_le_mul_of_nonpos_left ha.1 hcR

/-- Exact `O(m)` fold summing intervals over `Fin m`. -/
def sumFinIv (m : Nat) (f : Fin m → FixIv) : FixIv :=
  (List.finRange m).foldl (fun acc i => acc.add (f i)) (FixIv.exact 0)

/-- **Theorem 6.5 (`sumFinIv_sound`):**
Summing `m` fixed-scale intervals via `sumFinIv` encloses `∑ i : Fin m, g i` with zero bit-width growth. -/
theorem sumFinIv_sound (S : Nat) (m : Nat) (f : Fin m → FixIv) (g : Fin m → ℝ)
    (h : ∀ i : Fin m, (f i).Contains S (g i)) :
    (sumFinIv m f).Contains S (∑ i : Fin m, g i) := by
  have hfold : ∀ (l : List (Fin m)) (acc : FixIv) (accR : ℝ),
      acc.Contains S accR →
      (l.foldl (fun a i => a.add (f i)) acc).Contains S (accR + (l.map g).sum) := by
    intro l
    induction l with
    | nil => intro acc accR ha; simpa using ha
    | cons i is ih =>
      intro acc accR ha
      simp only [List.foldl_cons, List.map_cons, List.sum_cons]
      have hstep := (fixIv_add_sub_sound S ha (h i)).1
      have hres := ih (acc.add (f i)) (accR + g i) hstep
      simpa [add_assoc] using hres
  have hmain := hfold (List.finRange m) (FixIv.exact 0) 0 (fixIv_exact_zero_sound S)
  have hsum : (0 : ℝ) + ((List.finRange m).map g).sum = ∑ i : Fin m, g i := by
    rw [zero_add, ← Fin.sum_univ_def]
  rwa [hsum] at hmain

/-- Single-pass `O(m)` triple-interval accumulator soundness (used by `compEnergiesFast2D` and `compEnergiesFast3D`). -/
private lemma foldl_triple_iv_sound (S : Nat) (m : Nat)
    (step : Fin m → FixIv × FixIv × FixIv)
    (g1 g2 g3 : Fin m → ℝ)
    (h : ∀ i : Fin m,
      (step i).1.Contains S (g1 i) ∧
      (step i).2.1.Contains S (g2 i) ∧
      (step i).2.2.Contains S (g3 i)) :
    let res := (List.finRange m).foldl
      (fun (a1, a2, a3) i =>
        let (x1, x2, x3) := step i
        (a1.add x1, a2.add x2, a3.add x3))
      (FixIv.exact 0, FixIv.exact 0, FixIv.exact 0)
    res.1.Contains S (∑ i : Fin m, g1 i) ∧
    res.2.1.Contains S (∑ i : Fin m, g2 i) ∧
    res.2.2.Contains S (∑ i : Fin m, g3 i) := by
  have hfold : ∀ (l : List (Fin m)) (a1 a2 a3 : FixIv) (r1 r2 r3 : ℝ),
      a1.Contains S r1 → a2.Contains S r2 → a3.Contains S r3 →
      let res := l.foldl
        (fun (u, v, w) i => let (x1, x2, x3) := step i; (u.add x1, v.add x2, w.add x3))
        (a1, a2, a3)
      res.1.Contains S (r1 + (l.map g1).sum) ∧
      res.2.1.Contains S (r2 + (l.map g2).sum) ∧
      res.2.2.Contains S (r3 + (l.map g3).sum) := by
    intro l
    induction l with
    | nil => intro a1 a2 a3 r1 r2 r3 h1 h2 h3; simpa using ⟨h1, h2, h3⟩
    | cons i is ih =>
      intro a1 a2 a3 r1 r2 r3 h1 h2 h3
      simp only [List.foldl_cons, List.map_cons, List.sum_cons]
      have hi := h i
      have hres := ih (a1.add (step i).1) (a2.add (step i).2.1) (a3.add (step i).2.2)
        (r1 + g1 i) (r2 + g2 i) (r3 + g3 i)
        (fixIv_add_sub_sound S h1 hi.1).1
        (fixIv_add_sub_sound S h2 hi.2.1).1
        (fixIv_add_sub_sound S h3 hi.2.2).1
      simpa [add_assoc] using hres
  have h0 := fixIv_exact_zero_sound S
  have hmain := hfold (List.finRange m) (FixIv.exact 0) (FixIv.exact 0) (FixIv.exact 0) 0 0 0 h0 h0 h0
  simpa [← Fin.sum_univ_def] using hmain

private lemma foldl_pair_iv_sound (S : Nat) (m : Nat)
    (step : Fin m → FixIv × FixIv)
    (g1 g2 : Fin m → ℝ)
    (h : ∀ i : Fin m, (step i).1.Contains S (g1 i) ∧ (step i).2.Contains S (g2 i)) :
    let res := (List.finRange m).foldl
      (fun (a1, a2) i => let (x1, x2) := step i; (a1.add x1, a2.add x2))
      (FixIv.exact 0, FixIv.exact 0)
    res.1.Contains S (∑ i : Fin m, g1 i) ∧
    res.2.Contains S (∑ i : Fin m, g2 i) := by
  have hfold : ∀ (l : List (Fin m)) (a1 a2 : FixIv) (r1 r2 : ℝ),
      a1.Contains S r1 → a2.Contains S r2 →
      let res := l.foldl
        (fun (u, v) i => let (x1, x2) := step i; (u.add x1, v.add x2))
        (a1, a2)
      res.1.Contains S (r1 + (l.map g1).sum) ∧
      res.2.Contains S (r2 + (l.map g2).sum) := by
    intro l
    induction l with
    | nil => intro a1 a2 r1 r2 h1 h2; simpa using ⟨h1, h2⟩
    | cons i is ih =>
      intro a1 a2 r1 r2 h1 h2
      simp only [List.foldl_cons, List.map_cons, List.sum_cons]
      have hi := h i
      have hres := ih (a1.add (step i).1) (a2.add (step i).2) (r1 + g1 i) (r2 + g2 i)
        (fixIv_add_sub_sound S h1 hi.1).1 (fixIv_add_sub_sound S h2 hi.2).1
      simpa [add_assoc] using hres
  have h0 := fixIv_exact_zero_sound S
  have hmain := hfold (List.finRange m) (FixIv.exact 0) (FixIv.exact 0) 0 0 h0 h0
  simpa [← Fin.sum_univ_def] using hmain

/-- Common tolerance predicate `|x| ≤ tol`. -/
def withinTolI (x tol : Int) : Bool := decide (-tol ≤ x) && decide (x ≤ tol)

/-- Reusable bucket-array size & monotonicity lemma for $O(m)$ vertex/face hashing. -/
private lemma foldl_bucket_size_and_mem_iv {β α : Type}
    (f : Array (List α) → β → Array (List α))
    (hsize : ∀ a b, (f a b).size = a.size)
    (hmono : ∀ a b idx (h1 : idx < a.size) (h2 : idx < (f a b).size) x, x ∈ a[idx] → x ∈ (f a b)[idx]) :
    ∀ (l : List β) (a : Array (List α)),
      (l.foldl f a).size = a.size ∧
      (∀ idx (h1 : idx < a.size) (h2 : idx < (l.foldl f a).size) x,
        x ∈ a[idx] → x ∈ (l.foldl f a)[idx]) := by
  intro l
  induction l with
  | nil => intro a; exact ⟨rfl, fun _ _ _ _ hx => hx⟩
  | cons b bs ih =>
    intro a
    rcases ih (f a b) with ⟨hs, hm⟩
    refine ⟨by rw [List.foldl_cons, hs, hsize], ?_⟩
    intro idx h1 h2 x hx
    have h1' : idx < (f a b).size := by rw [hsize]; exact h1
    exact hm idx h1' h2 x (hmono a b idx h1 h1' x hx)

private lemma foldl_bucket_mem_of_ins_iv {β α : Type}
    (f : Array (List α) → β → Array (List α))
    (hs : ∀ a b, (f a b).size = a.size)
    (hm : ∀ a b idx (h1 : idx < a.size) (h2 : idx < (f a b).size) x, x ∈ a[idx] → x ∈ (f a b)[idx])
    (l : List β) (b0 : β) (hb0 : b0 ∈ l) (idx : Nat) (x : α) (a : Array (List α))
    (h1 : idx < a.size) (h2 : idx < (l.foldl f a).size)
    (hins : ∀ a' (_ha' : idx < a'.size) (_ha'' : idx < (f a' b0).size), x ∈ (f a' b0)[idx]) :
    x ∈ (l.foldl f a)[idx] := by
  induction l generalizing a with
  | nil => simp at hb0
  | cons b bs ih =>
    rcases List.mem_cons.mp hb0 with rfl | hmem
    · have h1' : idx < (f a b0).size := by rw [hs]; exact h1
      exact (foldl_bucket_size_and_mem_iv f hs hm bs (f a b0)).2 idx h1' h2 x (hins a h1 h1')
    · have h1' : idx < (f a b).size := by rw [hs]; exact h1
      exact ih hmem (f a b) h1' h2

private lemma foldl_congr_iv {α β : Type} (f g : α → β → α) (h : ∀ a b, f a b = g a b) :
    ∀ (l : List β) (init : α), l.foldl f init = l.foldl g init
  | [], _ => rfl
  | b :: bs, init => by simp only [List.foldl_cons, h init b]; exact foldl_congr_iv f g h bs _

/-! ### 2. Fast Bounded-Bit 2D $P_2$ Industrial Continuum FEM Verifier (`FEMFastCert2D`) -/

abbrev Vec3I := Int × Int × Int

structure NodeFast2D where
  x : Int
  y : Int
  fixX : Bool
  fixY : Bool
  uBarX : Int
  uBarY : Int
  uhX : Int
  uhY : Int
  deriving Repr

inductive EdgeCompBCFast2D
  | dirichlet : EdgeCompBCFast2D
  | neumann (wP wQ : Int) : EdgeCompBCFast2D
  deriving Repr, BEq

inductive HalfEdgeRoleFast2D
  | interior (mateT mateK : Nat) : HalfEdgeRoleFast2D
  | boundary (bcX bcY : EdgeCompBCFast2D) : HalfEdgeRoleFast2D
  deriving Repr, BEq

structure TriFast2D where
  v0 : Nat
  v1 : Nat
  v2 : Nat
  m0 : Nat
  m1 : Nat
  m2 : Nat
  bx : Int
  by_ : Int
  role0 : HalfEdgeRoleFast2D
  role1 : HalfEdgeRoleFast2D
  role2 : HalfEdgeRoleFast2D
  sig0 : Vec3I
  sig1 : Vec3I
  sig2 : Vec3I
  deriving Repr

/-- Bounded-bit fixed-scale 2D $P_2$ continuum FEM certificate (`continuum-fem-fast2d.v1`).
All nodal coordinates, displacements, body forces, Neumann tractions, and piecewise-affine
equilibrated stresses are exact integers representing `k / 2^shift`, while the single global
$3 \times 3$ compliance matrix uses exact `ComplianceRat` (`S = L D Lᵀ`, `C S = I₃`).
Supports both exact zero-residual equilibrium (`divTol = 0, jmpTol = 0`) and certified
bounded-residual equilibrium (`divTol, jmpTol ≥ 0`). -/
structure FEMFastCert2D where
  shift : Nat
  compliance : ComplianceRat
  nodes : Array NodeFast2D
  tris : Array TriFast2D
  divTol : Int
  jmpTol : Int
  claimedLDual : Int
  claimedUPrimal : Int
  claimedErrorSq : Int
  deriving Repr

def triVIdxF2 (t : TriFast2D) : Fin 3 → Nat
  | ⟨0, _⟩ => t.v0 | ⟨1, _⟩ => t.v1 | ⟨2, _⟩ => t.v2

def triMIdxF2 (t : TriFast2D) : Fin 3 → Nat
  | ⟨0, _⟩ => t.m0 | ⟨1, _⟩ => t.m1 | ⟨2, _⟩ => t.m2

def triRoleF2 (t : TriFast2D) : Fin 3 → HalfEdgeRoleFast2D
  | ⟨0, _⟩ => t.role0 | ⟨1, _⟩ => t.role1 | ⟨2, _⟩ => t.role2

def triSigF2 (t : TriFast2D) : Fin 3 → Vec3I
  | ⟨0, _⟩ => t.sig0 | ⟨1, _⟩ => t.sig1 | ⟨2, _⟩ => t.sig2

def vec3IGet (v : Vec3I) : Fin 3 → Int
  | ⟨0, _⟩ => v.1 | ⟨1, _⟩ => v.2.1 | ⟨2, _⟩ => v.2.2

def getNodeF2 (nodes : Array NodeFast2D) (idx : Nat) : NodeFast2D :=
  if h : idx < nodes.size then nodes[idx]
  else { x := 0, y := 0, fixX := false, fixY := false, uBarX := 0, uBarY := 0, uhX := 0, uhY := 0 }

def triDoubleAreaI (nodes : Array NodeFast2D) (t : TriFast2D) : Int :=
  let p0 := getNodeF2 nodes t.v0
  let p1 := getNodeF2 nodes t.v1
  let p2 := getNodeF2 nodes t.v2
  (p1.x - p0.x) * (p2.y - p0.y) - (p2.x - p0.x) * (p1.y - p0.y)

def triEdgeNormalI (nodes : Array NodeFast2D) (t : TriFast2D) (k : Fin 3) : Int × Int :=
  let pP := getNodeF2 nodes (triVIdxF2 t (next3 k))
  let pQ := getNodeF2 nodes (triVIdxF2 t (prev3 k))
  (pQ.y - pP.y, -(pQ.x - pP.x))

def stressTractionI2 (σ : Vec3I) (ν : Int × Int) : Int × Int :=
  (σ.1 * ν.1 + σ.2.2 * ν.2, σ.2.2 * ν.1 + σ.2.1 * ν.2)

/-- Exact integer equilibrium check on a 2D triangle:
Since `triStressDiv = -(∑_k σ_k ν_k) / J_T` and `coords, sig` are scaled by `2^S`,
`div_real = -(∑_k σ_k ν_k) / J_int` while `body_real = body_int / 2^S`.
So `|div_real + body_real| ≤ divTol / 2^S` iff
  `|2^S * (-(∑_k σ_k ν_k)) + J_int * body_int| ≤ J_int * divTol`! -/
def checkTriEquilFast2D (S : Nat) (divTol : Int) (nodes : Array NodeFast2D) (t : TriFast2D) : Bool :=
  let J := triDoubleAreaI nodes t
  let n0 := triEdgeNormalI nodes t 0
  let n1 := triEdgeNormalI nodes t 1
  let n2 := triEdgeNormalI nodes t 2
  let t0 := stressTractionI2 t.sig0 n0
  let t1 := stressTractionI2 t.sig1 n1
  let t2 := stressTractionI2 t.sig2 n2
  let scale : Int := (2 ^ S : Nat)
  let rx := scale * (-(t0.1 + t1.1 + t2.1)) + J * t.bx
  let ry := scale * (-(t0.2 + t1.2 + t2.2)) + J * t.by_
  let lim := J * divTol
  decide (0 ≤ divTol) && withinTolI rx lim && withinTolI ry lim

def checkTriValidFast2D (nodes : Array NodeFast2D) (t : TriFast2D) : Bool :=
  decide (t.v0 < nodes.size) && decide (t.v1 < nodes.size) && decide (t.v2 < nodes.size) &&
  decide (t.m0 < nodes.size) && decide (t.m1 < nodes.size) && decide (t.m2 < nodes.size) &&
  decide (0 < triDoubleAreaI nodes t) &&
  (List.finRange 3).all (fun k =>
    let mN := getNodeF2 nodes (triMIdxF2 t k)
    let pP := getNodeF2 nodes (triVIdxF2 t (next3 k))
    let pQ := getNodeF2 nodes (triVIdxF2 t (prev3 k))
    decide (2 * mN.x = pP.x + pQ.x) && decide (2 * mN.y = pP.y + pQ.y))

def checkKinAdmissibleFast2D (nodes : Array NodeFast2D) : Bool :=
  (List.finRange nodes.size).all (fun i =>
    let nd := nodes[i]
    (if nd.fixX then decide (nd.uhX = nd.uBarX) else true) &&
    (if nd.fixY then decide (nd.uhY = nd.uBarY) else true))

def checkHomogeneousDirichletFast2D (nodes : Array NodeFast2D) : Bool :=
  (List.finRange nodes.size).all (fun i =>
    let nd := nodes[i]
    (if nd.fixX then decide (nd.uBarX = 0) else true) &&
    (if nd.fixY then decide (nd.uBarY = 0) else true))

def checkHalfEdgeFast2D (cert : FEMFastCert2D) (t : Fin cert.tris.size) (k : Fin 3) : Bool :=
  let tr := cert.tris[t]
  let ν := triEdgeNormalI cert.nodes tr k
  let sP := triSigF2 tr (next3 k)
  let sQ := triSigF2 tr (prev3 k)
  let tP := stressTractionI2 sP ν
  let tQ := stressTractionI2 sQ ν
  let scale : Int := (2 ^ cert.shift : Nat)
  let tol := cert.jmpTol
  decide (0 ≤ tol) &&
  match triRoleF2 tr k with
  | .interior mt mk =>
    if hmt : mt < cert.tris.size then
      if hmk : mk < 3 then
        let t' : Fin cert.tris.size := ⟨mt, hmt⟩
        let k' : Fin 3 := ⟨mk, hmk⟩
        let tr' := cert.tris[t']
        match triRoleF2 tr' k' with
        | .interior mt2 mk2 =>
          let ν' := triEdgeNormalI cert.nodes tr' k'
          let tP' := stressTractionI2 (triSigF2 tr' (prev3 k')) ν'
          let tQ' := stressTractionI2 (triSigF2 tr' (next3 k')) ν'
          decide (mt2 = t.val) && decide (mk2 = k.val) &&
          decide (triVIdxF2 tr (next3 k) = triVIdxF2 tr' (prev3 k')) &&
          decide (triVIdxF2 tr (prev3 k) = triVIdxF2 tr' (next3 k')) &&
          decide (triMIdxF2 tr k = triMIdxF2 tr' k') &&
          withinTolI (tP.1 + tP'.1) tol && withinTolI (tP.2 + tP'.2) tol &&
          withinTolI (tQ.1 + tQ'.1) tol && withinTolI (tQ.2 + tQ'.2) tol
        | .boundary _ _ => false
      else false
    else false
  | .boundary bcX bcY =>
    let nP := getNodeF2 cert.nodes (triVIdxF2 tr (next3 k))
    let nM := getNodeF2 cert.nodes (triMIdxF2 tr k)
    let nQ := getNodeF2 cert.nodes (triVIdxF2 tr (prev3 k))
    let okX := match bcX with
      | .dirichlet => nP.fixX && nM.fixX && nQ.fixX
      | .neumann wP wQ => withinTolI (tP.1 - scale * wP) tol && withinTolI (tQ.1 - scale * wQ) tol
    let okY := match bcY with
      | .dirichlet => nP.fixY && nM.fixY && nQ.fixY
      | .neumann wP wQ => withinTolI (tP.2 - scale * wP) tol && withinTolI (tQ.2 - scale * wQ) tol
    okX && okY

/-- `O(m)` bucketed hidden-interior-edge verifier for `FEMFastCert2D`. -/
def buildHalfEdgeBucketsFast2D (cert : FEMFastCert2D) : Array (List (Nat × Nat × Nat)) :=
  (List.finRange cert.tris.size).foldl (fun acc t =>
    (List.finRange 3).foldl (fun acc' k =>
      let u := triVIdxF2 cert.tris[t] (next3 k)
      let v := triVIdxF2 cert.tris[t] (prev3 k)
      let lo := min u v
      let hi := max u v
      if h : lo < acc'.size then
        acc'.set lo ((hi, t.val, k.val) :: acc'[lo]) h
      else acc') acc) (Array.replicate cert.nodes.size [])

def checkNoHiddenInteriorEdgesFast2D (cert : FEMFastCert2D) : Bool :=
  let buckets := buildHalfEdgeBucketsFast2D cert
  (List.finRange cert.tris.size).all (fun t =>
    (List.finRange 3).all (fun k =>
      match triRoleF2 cert.tris[t] k with
      | .interior _ _ => true
      | .boundary _ _ =>
        let u := triVIdxF2 cert.tris[t] (next3 k)
        let v := triVIdxF2 cert.tris[t] (prev3 k)
        let lo := min u v
        let hi := max u v
        if h : lo < buckets.size then
          (buckets[lo]).all (fun entry =>
            let (hi', t', k') := entry
            if decide (t.val = t') && decide (k.val = k') then true
            else !decide (hi = hi'))
        else false))

/-- Outward-rounded $3 \times 3$ bilinear form `σᵀ M τ` in `FixIv` using `sumFinIv`. -/
def bilin3Iv (S : Nat) (M : Fin 3 → Fin 3 → FixIv) (σ τ : Fin 3 → FixIv) : FixIv :=
  sumFinIv 3 (fun i => sumFinIv 3 (fun j => ((σ i).mul S (M i j)).mul S (τ j)))

def matVec3Iv (S : Nat) (M : Fin 3 → Fin 3 → FixIv) (v : Fin 3 → FixIv) : Fin 3 → FixIv :=
  fun i => sumFinIv 3 (fun j => (M i j).mul S (v j))

private lemma matVec3Iv_sound (S : Nat) {M_iv : Fin 3 → Fin 3 → FixIv} {M : Mat3}
    {v_iv : Fin 3 → FixIv} {v : Vec3}
    (hM : ∀ i j, (M_iv i j).Contains S (M i j))
    (hv : ∀ j, (v_iv j).Contains S (v j)) (i : Fin 3) :
    (matVec3Iv S M_iv v_iv i).Contains S (matVec3 M v i) := by
  unfold matVec3Iv matVec3
  exact sumFinIv_sound S 3 _ _ (fun j => fixIv_mul_sound S (hM i j) (hv j))

private lemma bilin3Iv_sound (S : Nat) {M_iv : Fin 3 → Fin 3 → FixIv} {M : Mat3}
    {σ_iv τ_iv : Fin 3 → FixIv} {σ τ : Vec3}
    (hM : ∀ i j, (M_iv i j).Contains S (M i j))
    (hσ : ∀ i, (σ_iv i).Contains S (σ i))
    (hτ : ∀ j, (τ_iv j).Contains S (τ j)) :
    (bilin3Iv S M_iv σ_iv τ_iv).Contains S (bilin3 M σ τ) := by
  unfold bilin3Iv bilin3
  exact sumFinIv_sound S 3 _ _ (fun i =>
    sumFinIv_sound S 3 _ _ (fun j =>
      fixIv_mul_sound S (fixIv_mul_sound S (hσ i) (hM i j)) (hτ j)))

/-- Exact outward-rounded interval for `1 / J_real` where `J_real = J_int / 2^(2S)`. -/
def invDoubleAreaIv (S : Nat) (J_int : Int) : FixIv :=
  if 0 < J_int then
    let num : Int := ((2 ^ (3 * S) : Nat) : Int)
    ⟨divFloor num J_int.toNat, divCeil num J_int.toNat⟩
  else FixIv.exact 0

private lemma invDoubleAreaIv_sound (S : Nat) {J_int : Int} (hJ : 0 < J_int) :
    (invDoubleAreaIv S J_int).Contains S (1 / ((J_int : ℝ) / ((2 : ℝ) ^ S) ^ 2)) := by
  have h2pos : (0 : ℝ) < (2 : ℝ) ^ S := by positivity
  have h2ne : (2 : ℝ) ^ S ≠ 0 := ne_of_gt h2pos
  have hJnat_pos : 0 < J_int.toNat := by omega
  have hJcast : ((J_int.toNat : Nat) : ℝ) = (J_int : ℝ) := by
    have : (J_int.toNat : Int) = J_int := Int.toNat_of_nonneg (le_of_lt hJ)
    exact_mod_cast this
  have hJposR : (0 : ℝ) < (J_int : ℝ) := by exact_mod_cast hJ
  have hJne : (J_int : ℝ) ≠ 0 := ne_of_gt hJposR
  unfold invDoubleAreaIv FixIv.Contains scaleReal
  simp only [hJ, ↓reduceIte]
  have hfl := divFloor_le_real ((2 ^ (3 * S) : Nat) : Int) hJnat_pos
  have hcl := real_le_divCeil ((2 ^ (3 * S) : Nat) : Int) hJnat_pos
  rw [hJcast] at hfl hcl
  have hpow : ((((2 ^ (3 * S) : Nat) : Int) : ℝ)) = ((2 : ℝ) ^ S) ^ 3 := by
    push_cast; rw [pow_mul']
  rw [hpow] at hfl hcl
  have hgoal : (((2 : ℝ) ^ S) ^ 3 / (J_int : ℝ)) / (2 : ℝ) ^ S = 1 / ((J_int : ℝ) / ((2 : ℝ) ^ S) ^ 2) := by
    field_simp [h2ne, hJne]
  constructor
  · exact le_trans (div_le_div_of_nonneg_right hfl (le_of_lt h2pos)) (le_of_eq hgoal)
  · exact le_trans (le_of_eq hgoal.symm) (div_le_div_of_nonneg_right hcl (le_of_lt h2pos))

/-- Outward-rounded interval for triangle area factor `J_real / 24 = J_int / (24 * 2^(2S))`. -/
def triAreaDiv24Iv (S : Nat) (J_int : Int) : FixIv :=
  let den : Nat := 24 * (2 ^ S)
  ⟨divFloor J_int den, divCeil J_int den⟩

private lemma triAreaDiv24Iv_sound (S : Nat) (J_int : Int) :
    (triAreaDiv24Iv S J_int).Contains S (((J_int : ℝ) / ((2 : ℝ) ^ S) ^ 2) / 2 / 12) := by
  have h2pos : (0 : ℝ) < (2 : ℝ) ^ S := by positivity
  have h2ne : (2 : ℝ) ^ S ≠ 0 := ne_of_gt h2pos
  have hdpos : 0 < 24 * (2 ^ S) := by positivity
  unfold triAreaDiv24Iv FixIv.Contains scaleReal
  have hfl := divFloor_le_real J_int hdpos
  have hcl := real_le_divCeil J_int hdpos
  have hden : ((24 * 2 ^ S : Nat) : ℝ) = 24 * (2 : ℝ) ^ S := by push_cast; rfl
  rw [hden] at hfl hcl
  have hgoal : ((J_int : ℝ) / (24 * (2 : ℝ) ^ S)) / (2 : ℝ) ^ S =
      ((J_int : ℝ) / ((2 : ℝ) ^ S) ^ 2) / 2 / 12 := by
    field_simp [h2ne]; ring
  constructor
  · exact le_trans (div_le_div_of_nonneg_right hfl (le_of_lt h2pos)) (le_of_eq hgoal)
  · exact le_trans (le_of_eq hgoal.symm) (div_le_div_of_nonneg_right hcl (le_of_lt h2pos))

/-- Outward-rounded interval for `J_real / 6 = (J_real / 2) / 3`. -/
def triAreaDiv6Iv (S : Nat) (J_int : Int) : FixIv :=
  let den : Nat := 6 * (2 ^ S)
  ⟨divFloor J_int den, divCeil J_int den⟩

private lemma triAreaDiv6Iv_sound (S : Nat) (J_int : Int) :
    (triAreaDiv6Iv S J_int).Contains S (((J_int : ℝ) / ((2 : ℝ) ^ S) ^ 2) / 2 / 3) := by
  have h2pos : (0 : ℝ) < (2 : ℝ) ^ S := by positivity
  have h2ne : (2 : ℝ) ^ S ≠ 0 := ne_of_gt h2pos
  have hdpos : 0 < 6 * (2 ^ S) := by positivity
  unfold triAreaDiv6Iv FixIv.Contains scaleReal
  have hfl := divFloor_le_real J_int hdpos
  have hcl := real_le_divCeil J_int hdpos
  have hden : ((6 * 2 ^ S : Nat) : ℝ) = 6 * (2 : ℝ) ^ S := by push_cast; rfl
  rw [hden] at hfl hcl
  have hgoal : ((J_int : ℝ) / (6 * (2 : ℝ) ^ S)) / (2 : ℝ) ^ S =
      ((J_int : ℝ) / ((2 : ℝ) ^ S) ^ 2) / 2 / 3 := by
    field_simp [h2ne]; ring
  constructor
  · exact le_trans (div_le_div_of_nonneg_right hfl (le_of_lt h2pos)) (le_of_eq hgoal)
  · exact le_trans (le_of_eq hgoal.symm) (div_le_div_of_nonneg_right hcl (le_of_lt h2pos))

/-- Outward-rounded interval for the $P_2$ primal stress at vertex `k` of triangle `t`. -/
def primalStressIv2D (S : Nat) (C_iv : Fin 3 → Fin 3 → FixIv) (nodes : Array NodeFast2D)
    (t : TriFast2D) (k : Fin 3) : Fin 3 → FixIv :=
  let J := triDoubleAreaI nodes t
  let invJ := invDoubleAreaIv S J
  let nk := triEdgeNormalI nodes t k
  let nNext := triEdgeNormalI nodes t (next3 k)
  let nPrev := triEdgeNormalI nodes t (prev3 k)
  let uK := getNodeF2 nodes (triVIdxF2 t k)
  let uNext := getNodeF2 nodes (triVIdxF2 t (next3 k))
  let uPrev := getNodeF2 nodes (triVIdxF2 t (prev3 k))
  let uM_next := getNodeF2 nodes (triMIdxF2 t (next3 k))
  let uM_prev := getNodeF2 nodes (triMIdxF2 t (prev3 k))
  let gNumX (c : Fin 2) : Int :=
    let g := fun (nd : NodeFast2D) => match c with | ⟨0, _⟩ => nd.uhX | ⟨1, _⟩ => nd.uhY
    (-3 * g uK) * nk.1 + (g uNext - 4 * g uM_prev) * nNext.1 + (g uPrev - 4 * g uM_next) * nPrev.1
  let gNumY (c : Fin 2) : Int :=
    let g := fun (nd : NodeFast2D) => match c with | ⟨0, _⟩ => nd.uhX | ⟨1, _⟩ => nd.uhY
    (-3 * g uK) * nk.2 + (g uNext - 4 * g uM_prev) * nNext.2 + (g uPrev - 4 * g uM_next) * nPrev.2
  let D : Nat := 2 ^ S
  let duxdx := (FixIv.divNat (FixIv.exact (gNumX 0)) D).mul S invJ
  let duydy := (FixIv.divNat (FixIv.exact (gNumY 1)) D).mul S invJ
  let gamxy := ((FixIv.divNat (FixIv.exact (gNumY 0)) D).add (FixIv.divNat (FixIv.exact (gNumX 1)) D)).mul S invJ
  let eps : Fin 3 → FixIv
    | ⟨0, _⟩ => duxdx
    | ⟨1, _⟩ => duydy
    | ⟨2, _⟩ => gamxy
  matVec3Iv S C_iv eps

/-- Outward-rounded interval for `triCompInner T S σ τ` on triangle `t`. -/
def triCompInnerIv2D (S : Nat) (S_iv : Fin 3 → Fin 3 → FixIv) (J_int : Int)
    (σ τ : Fin 3 → Fin 3 → FixIv) : FixIv :=
  let area24 := triAreaDiv24Iv S J_int
  let diag := ((bilin3Iv S S_iv (σ 0) (τ 0)).add (bilin3Iv S S_iv (σ 1) (τ 1))).add
    (bilin3Iv S S_iv (σ 2) (τ 2))
  let sSig : Fin 3 → FixIv := fun c => ((σ 0 c).add (σ 1 c)).add (σ 2 c)
  let sTau : Fin 3 → FixIv := fun c => ((τ 0 c).add (τ 1 c)).add (τ 2 c)
  area24.mul S (diag.add (bilin3Iv S S_iv sSig sTau))

private def edgeWorkIv2D (wP wQ uP uM uQ : Int) (denShift : Nat) : FixIv :=
  let num : Int := wP * uP + 2 * (wP + wQ) * uM + wQ * uQ
  FixIv.divNat (FixIv.exact num) (6 * (2 ^ denShift))

private def triEnergiesStep2D (cert : FEMFastCert2D)
    (S_iv C_iv : Fin 3 → Fin 3 → FixIv) (t : Fin cert.tris.size) : FixIv × FixIv × FixIv :=
  let S := cert.shift
  let D : Nat := 2 ^ S
  let tr := cert.tris[t]
  let J := triDoubleAreaI cert.nodes tr
  let sigH : Fin 3 → Fin 3 → FixIv := fun k => primalStressIv2D S C_iv cert.nodes tr k
  let sigHat : Fin 3 → Fin 3 → FixIv := fun k c => FixIv.exact (vec3IGet (triSigF2 tr k) c)
  let sigDiff : Fin 3 → Fin 3 → FixIv := fun k c => (sigH k c).sub (sigHat k c)
  let eH := triCompInnerIv2D S S_iv J sigH sigH
  let eHat := triCompInnerIv2D S S_iv J sigHat sigHat
  let eDiff := triCompInnerIv2D S S_iv J sigDiff sigDiff
  let m0 := getNodeF2 cert.nodes tr.m0
  let m1 := getNodeF2 cert.nodes tr.m1
  let m2 := getNodeF2 cert.nodes tr.m2
  let bwNum : Int := tr.bx * (m0.uhX + m1.uhX + m2.uhX) + tr.by_ * (m0.uhY + m1.uhY + m2.uhY)
  let bWork := (triAreaDiv6Iv S J).mul S (FixIv.divNat (FixIv.exact bwNum) D)
  let (nWork, dWork) := (List.finRange 3).foldl (fun (nw, dw) k =>
    match triRoleF2 tr k with
    | .interior _ _ => (nw, dw)
    | .boundary bcX bcY =>
      let pP := getNodeF2 cert.nodes (triVIdxF2 tr (next3 k))
      let pM := getNodeF2 cert.nodes (triMIdxF2 tr k)
      let pQ := getNodeF2 cert.nodes (triVIdxF2 tr (prev3 k))
      let ν := triEdgeNormalI cert.nodes tr k
      let tP := stressTractionI2 (triSigF2 tr (next3 k)) ν
      let tQ := stressTractionI2 (triSigF2 tr (prev3 k)) ν
      let nwX := match bcX with | .dirichlet => FixIv.exact 0 | .neumann wP wQ => edgeWorkIv2D wP wQ pP.uhX pM.uhX pQ.uhX S
      let nwY := match bcY with | .dirichlet => FixIv.exact 0 | .neumann wP wQ => edgeWorkIv2D wP wQ pP.uhY pM.uhY pQ.uhY S
      let dwX := match bcX with | .neumann _ _ => FixIv.exact 0 | .dirichlet => edgeWorkIv2D tP.1 tQ.1 pP.uBarX pM.uBarX pQ.uBarX (2 * S)
      let dwY := match bcY with | .neumann _ _ => FixIv.exact 0 | .dirichlet => edgeWorkIv2D tP.2 tQ.2 pP.uBarY pM.uBarY pQ.uBarY (2 * S)
      (nw.add (nwX.add nwY), dw.add (dwX.add dwY))) (FixIv.exact 0, FixIv.exact 0)
  let uElem := (eH.divNat 2).sub (bWork.add nWork)
  let lElem := dWork.sub (eHat.divNat 2)
  (uElem, lElem, eDiff)

/-- Outward-rounded $O(m)$ energy accumulator `(U_primal_iv, L_dual_iv, errSq_iv)` for `FEMFastCert2D`. -/
def compEnergiesFast2D (cert : FEMFastCert2D) : FixIv × FixIv × FixIv :=
  let S := cert.shift
  let S_iv : Fin 3 → Fin 3 → FixIv := fun i j => FixIv.ofRat S (getRat2 cert.compliance.S i.val j.val)
  let C_iv : Fin 3 → Fin 3 → FixIv := fun i j => FixIv.ofRat S (getRat2 cert.compliance.C i.val j.val)
  (List.finRange cert.tris.size).foldl (fun (uAcc, lAcc, eAcc) t =>
    let (uElem, lElem, eDiff) := triEnergiesStep2D cert S_iv C_iv t
    (uAcc.add uElem, lAcc.add lElem, eAcc.add eDiff))
    (FixIv.exact 0, FixIv.exact 0, FixIv.exact 0)

/-- Complete `O(m)` bounded-bit 2D continuum FEM verifier. -/
def checkFEMFast2D (cert : FEMFastCert2D) : Bool :=
  checkComplianceRat cert.compliance &&
  (List.finRange cert.tris.size).all (fun t => checkTriValidFast2D cert.nodes cert.tris[t]) &&
  checkKinAdmissibleFast2D cert.nodes &&
  (List.finRange cert.tris.size).all (fun t => checkTriEquilFast2D cert.shift cert.divTol cert.nodes cert.tris[t]) &&
  (List.finRange cert.tris.size).all (fun t =>
    (List.finRange 3).all (fun k => checkHalfEdgeFast2D cert t k)) &&
  checkNoHiddenInteriorEdgesFast2D cert &&
  let (uIv, lIv, eIv) := compEnergiesFast2D cert
  decide (cert.claimedLDual ≤ lIv.lo) &&
  decide (uIv.hi ≤ cert.claimedUPrimal) &&
  decide (eIv.hi ≤ cert.claimedErrorSq)

/-! ### 3. End-to-End Real Soundness of `checkFEMFast2D` (Exact Equilibrium Case `divTol = jmpTol = 0`) -/

noncomputable def edgeCompBCFast2DToReal (S : Nat) : EdgeCompBCFast2D → EdgeCompBC
  | .dirichlet => .dirichlet
  | .neumann wP wQ => .neumann (scaleReal S wP) (scaleReal S wQ)

private lemma triVIdxF2_lt {nodes : Array NodeFast2D} {tr : TriFast2D}
    (hv : checkTriValidFast2D nodes tr = true) (k : Fin 3) :
    triVIdxF2 tr k < nodes.size := by
  unfold checkTriValidFast2D at hv
  simp only [Bool.and_eq_true, decide_eq_true_eq] at hv
  fin_cases k <;> simp only [triVIdxF2] <;> tauto

private lemma triMIdxF2_lt {nodes : Array NodeFast2D} {tr : TriFast2D}
    (hv : checkTriValidFast2D nodes tr = true) (k : Fin 3) :
    triMIdxF2 tr k < nodes.size := by
  unfold checkTriValidFast2D at hv
  simp only [Bool.and_eq_true, decide_eq_true_eq] at hv
  fin_cases k <;> simp only [triMIdxF2] <;> tauto

/-- Casting a validated `FEMFastCert2D` into an exact real 2D triangular mesh `TriMesh2D`. -/
noncomputable def FEMFastCert2D.toRealMesh (cert : FEMFastCert2D)
    (hvalid : ∀ t : Fin cert.tris.size, checkTriValidFast2D cert.nodes cert.tris[t] = true)
    (hrole : ∀ (t : Fin cert.tris.size) (k : Fin 3), checkHalfEdgeFast2D cert t k = true) :
    TriMesh2D cert.nodes.size cert.tris.size where
  coords := fun i => vec2 (scaleReal cert.shift (getNodeF2 cert.nodes i.val).x)
                          (scaleReal cert.shift (getNodeF2 cert.nodes i.val).y)
  vIdx := fun t k => ⟨triVIdxF2 cert.tris[t] k, triVIdxF2_lt (hvalid t) k⟩
  mIdx := fun t k => ⟨triMIdxF2 cert.tris[t] k, triMIdxF2_lt (hvalid t) k⟩
  area_pos := fun t => by
    have hv := hvalid t
    unfold checkTriValidFast2D at hv
    simp only [Bool.and_eq_true, decide_eq_true_eq] at hv
    have hJ : 0 < triDoubleAreaI cert.nodes cert.tris[t] := hv.1.2
    have h2pos : (0 : ℝ) < (2 : ℝ) ^ cert.shift := by positivity
    have hJR : (0 : ℝ) < (triDoubleAreaI cert.nodes cert.tris[t] : ℝ) := by exact_mod_cast hJ
    have heq : (TriGeom.mk (fun k =>
        vec2 (scaleReal cert.shift (getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] k)).x)
             (scaleReal cert.shift (getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] k)).y))).doubleArea =
        (triDoubleAreaI cert.nodes cert.tris[t] : ℝ) / ((2 : ℝ) ^ cert.shift) ^ 2 := by
      unfold TriGeom.doubleArea triDoubleAreaI scaleReal triVIdxF2 vec2
      dsimp only
      push_cast; field_simp [ne_of_gt h2pos]
    rw [heq]
    exact div_pos hJR (pow_pos h2pos 2)
  body := fun t => vec2 (scaleReal cert.shift cert.tris[t].bx) (scaleReal cert.shift cert.tris[t].by_)
  fix := fun i c => match c with
    | ⟨0, _⟩ => (getNodeF2 cert.nodes i.val).fixX
    | ⟨1, _⟩ => (getNodeF2 cert.nodes i.val).fixY
  uBar := fun i => vec2 (scaleReal cert.shift (getNodeF2 cert.nodes i.val).uBarX)
                        (scaleReal cert.shift (getNodeF2 cert.nodes i.val).uBarY)
  role := fun t k =>
    match hr : triRoleF2 cert.tris[t] k with
    | .boundary bcX bcY =>
      .boundary (edgeCompBCFast2DToReal cert.shift bcX) (edgeCompBCFast2DToReal cert.shift bcY)
    | .interior mateT mateK =>
      have hrf := hrole t k
      have hbounds : mateT < cert.tris.size ∧ mateK < 3 := by
        unfold checkHalfEdgeFast2D at hrf
        dsimp only at hrf
        rw [hr] at hrf
        simp only [Bool.and_eq_true] at hrf
        have h2 := hrf.2
        split at h2
        · rename_i hmt; split at h2
          · rename_i hmk; exact ⟨hmt, hmk⟩
          · simp at h2
        · simp at h2
      .interior ⟨mateT, hbounds.1⟩ ⟨mateK, hbounds.2⟩

noncomputable def FEMFastCert2D.toRealUh (cert : FEMFastCert2D) : Fin cert.nodes.size → Vec2 :=
  fun i => vec2 (scaleReal cert.shift (getNodeF2 cert.nodes i.val).uhX)
                (scaleReal cert.shift (getNodeF2 cert.nodes i.val).uhY)

noncomputable def FEMFastCert2D.toRealSigHat (cert : FEMFastCert2D) : MeshStress cert.tris.size :=
  fun t k c => scaleReal cert.shift (vec3IGet (triSigF2 cert.tris[t] k) c)

/-- **Theorem 6.6 (`checkNoHiddenInteriorEdgesFast2D_sound`):**
Soundness of the $O(m)$ vertex-bucketed hidden-interior-edge check for `FEMFastCert2D`. -/
theorem checkNoHiddenInteriorEdgesFast2D_sound (cert : FEMFastCert2D)
    (hvalid : ∀ t : Fin cert.tris.size, checkTriValidFast2D cert.nodes cert.tris[t] = true)
    (hrole : ∀ (t : Fin cert.tris.size) (k : Fin 3), checkHalfEdgeFast2D cert t k = true)
    (hnohid : checkNoHiddenInteriorEdgesFast2D cert = true) :
    NoHiddenInteriorEdges (cert.toRealMesh hvalid hrole) := by
  let stepK : Fin cert.tris.size → Array (List (Nat × Nat × Nat)) → Fin 3 →
      Array (List (Nat × Nat × Nat)) := fun t acc' k =>
    let u := triVIdxF2 cert.tris[t] (next3 k)
    let v := triVIdxF2 cert.tris[t] (prev3 k)
    let lo := min u v
    let hi := max u v
    if h : lo < acc'.size then acc'.set lo ((hi, t.val, k.val) :: acc'[lo]) h else acc'
  have hstepK_size : ∀ t a k, (stepK t a k).size = a.size := by
    intro t a k; dsimp only [stepK]; split <;> simp [Array.size_set]
  have hstepK_mono : ∀ t a k idx (h1 : idx < a.size) (h2 : idx < (stepK t a k).size) x,
      x ∈ a[idx] → x ∈ (stepK t a k)[idx] := by
    intro t a k idx h1 h2 x hx
    dsimp only [stepK] at h2 ⊢
    split
    · rename_i hlo; rw [Array.getElem_set]
      split
      · rename_i heq; subst heq; exact List.mem_cons_of_mem _ hx
      · exact hx
    · exact hx
  let stepT : Array (List (Nat × Nat × Nat)) → Fin cert.tris.size →
      Array (List (Nat × Nat × Nat)) := fun acc t => (List.finRange 3).foldl (stepK t) acc
  have hstepT_size : ∀ a t, (stepT a t).size = a.size :=
    fun a t => (foldl_bucket_size_and_mem_iv (stepK t) (hstepK_size t) (hstepK_mono t) (List.finRange 3) a).1
  have hstepT_mono : ∀ a t idx (h1 : idx < a.size) (h2 : idx < (stepT a t).size) x,
      x ∈ a[idx] → x ∈ (stepT a t)[idx] :=
    fun a t => (foldl_bucket_size_and_mem_iv (stepK t) (hstepK_size t) (hstepK_mono t) (List.finRange 3) a).2
  have hinit_size : (Array.replicate cert.nodes.size ([] : List (Nat × Nat × Nat))).size = cert.nodes.size :=
    Array.size_replicate
  have hfinal_size : (buildHalfEdgeBucketsFast2D cert).size = cert.nodes.size := by
    unfold buildHalfEdgeBucketsFast2D
    rw [(foldl_bucket_size_and_mem_iv stepT hstepT_size hstepT_mono (List.finRange cert.tris.size) _).1, hinit_size]
  have hbmem : ∀ (t : Fin cert.tris.size) (k : Fin 3),
      let u := triVIdxF2 cert.tris[t] (next3 k)
      let v := triVIdxF2 cert.tris[t] (prev3 k)
      ∃ hlo : min u v < (buildHalfEdgeBucketsFast2D cert).size,
        (max u v, t.val, k.val) ∈ (buildHalfEdgeBucketsFast2D cert)[min u v] := by
    intro t k
    have hlo_n : min (triVIdxF2 cert.tris[t] (next3 k)) (triVIdxF2 cert.tris[t] (prev3 k)) < cert.nodes.size :=
      lt_of_le_of_lt (Nat.min_le_left _ _) (triVIdxF2_lt (hvalid t) (next3 k))
    have hlo_lt : min (triVIdxF2 cert.tris[t] (next3 k)) (triVIdxF2 cert.tris[t] (prev3 k)) <
        (buildHalfEdgeBucketsFast2D cert).size := by rw [hfinal_size]; exact hlo_n
    refine ⟨hlo_lt, ?_⟩
    unfold buildHalfEdgeBucketsFast2D
    refine foldl_bucket_mem_of_ins_iv stepT hstepT_size hstepT_mono (List.finRange cert.tris.size) t
      (List.mem_finRange t) _ _ (Array.replicate cert.nodes.size [])
      (by rw [hinit_size]; exact hlo_n) hlo_lt ?_
    intro a' ha' ha''
    refine foldl_bucket_mem_of_ins_iv (stepK t) (hstepK_size t) (hstepK_mono t) (List.finRange 3) k
      (List.mem_finRange k) _ _ a' ha' ha'' ?_
    intro a'' ha2 ha3
    dsimp only [stepK] at ha3 ⊢
    simp only [ha2, ↓reduceDIte, Array.getElem_set_self, List.mem_cons, true_or]
  intro t t' k k' bcX bcY hbroles hne hsame
  unfold checkNoHiddenInteriorEdgesFast2D at hnohid
  simp only [List.all_eq_true] at hnohid
  have ht := hnohid t (List.mem_finRange t) k (List.mem_finRange k)
  dsimp only [FEMFastCert2D.toRealMesh] at hbroles
  split at hbroles
  · rename_i bX bY hr
    simp only [hr] at ht
    have heq_uv : (triVIdxF2 cert.tris[t] (next3 k) = triVIdxF2 cert.tris[t'] (next3 k') ∧
                   triVIdxF2 cert.tris[t] (prev3 k) = triVIdxF2 cert.tris[t'] (prev3 k')) ∨
                  (triVIdxF2 cert.tris[t] (next3 k) = triVIdxF2 cert.tris[t'] (prev3 k') ∧
                   triVIdxF2 cert.tris[t] (prev3 k) = triVIdxF2 cert.tris[t'] (next3 k')) := by
      rcases hsame with ⟨h1, h2⟩ | ⟨h1, h2⟩
      · left; exact ⟨congrArg Fin.val h1, congrArg Fin.val h2⟩
      · right; exact ⟨congrArg Fin.val h1, congrArg Fin.val h2⟩
    have hlo_eq : min (triVIdxF2 cert.tris[t] (next3 k)) (triVIdxF2 cert.tris[t] (prev3 k)) =
        min (triVIdxF2 cert.tris[t'] (next3 k')) (triVIdxF2 cert.tris[t'] (prev3 k')) := by
      rcases heq_uv with ⟨h1, h2⟩ | ⟨h1, h2⟩
      · rw [h1, h2]
      · rw [h1, h2, Nat.min_comm]
    have hhi_eq : max (triVIdxF2 cert.tris[t] (next3 k)) (triVIdxF2 cert.tris[t] (prev3 k)) =
        max (triVIdxF2 cert.tris[t'] (next3 k')) (triVIdxF2 cert.tris[t'] (prev3 k')) := by
      rcases heq_uv with ⟨h1, h2⟩ | ⟨h1, h2⟩
      · rw [h1, h2]
      · rw [h1, h2, Nat.max_comm]
    rcases hbmem t' k' with ⟨hlo', hmem'⟩
    have hlo : min (triVIdxF2 cert.tris[t] (next3 k)) (triVIdxF2 cert.tris[t] (prev3 k)) <
        (buildHalfEdgeBucketsFast2D cert).size := by rw [hlo_eq]; exact hlo'
    simp only [hlo, ↓reduceDIte, List.all_eq_true] at ht
    have hmem_in : (max (triVIdxF2 cert.tris[t'] (next3 k')) (triVIdxF2 cert.tris[t'] (prev3 k')),
        t'.val, k'.val) ∈
        (buildHalfEdgeBucketsFast2D cert)[min (triVIdxF2 cert.tris[t] (next3 k)) (triVIdxF2 cert.tris[t] (prev3 k))] := by
      convert hmem' using 2
    have hcheck := ht _ hmem_in
    have hne_val : ¬ (t.val = t'.val ∧ k.val = k'.val) := by
      rintro ⟨h1, h2⟩
      rcases hne with htne | hkne
      · exact htne (Fin.ext h1)
      · exact hkne (Fin.ext h2)
    have hcond : (decide (t.val = t'.val) && decide (k.val = k'.val)) = false := by
      cases h1 : decide (t.val = t'.val) <;> cases h2 : decide (k.val = k'.val) <;> simp_all
    simp only [hcond, Bool.false_eq_true, ↓reduceIte, Bool.not_eq_true', decide_eq_false_iff_not] at hcheck
    exact hcheck hhi_eq
  · cases hbroles

set_option maxHeartbeats 800000 in
/-- **Theorem 6.7 (`compEnergiesFast2D_sound`):**
Outward-rounded fixed-scale interval energy soundness for 2D $P_2$ meshes:
`compEnergiesFast2D cert` rigorously encloses the exact real `U_primal`, `L_dual`, and `errSq`. -/
theorem compEnergiesFast2D_sound (cert : FEMFastCert2D) (cl : ComplianceLDLT)
    (hS : ∀ i j : Fin 3, cl.S i j = (getRat2 cert.compliance.S i.val j.val : ℝ))
    (hC : ∀ i j : Fin 3, cl.C i j = (getRat2 cert.compliance.C i.val j.val : ℝ))
    (hvalid : ∀ t : Fin cert.tris.size, checkTriValidFast2D cert.nodes cert.tris[t] = true)
    (hrole : ∀ (t : Fin cert.tris.size) (k : Fin 3), checkHalfEdgeFast2D cert t k = true) :
    let M := cert.toRealMesh hvalid hrole
    let σh := M.primalStress cl.C cert.toRealUh
    let σhat := cert.toRealSigHat
    let U_primal := (1 / 2 : ℝ) * meshCompInner M cl.S σh σh - meshExternalWork M cert.toRealUh
    let L_dual := meshDirichletWork M σhat M.uBar - (1 / 2 : ℝ) * meshCompInner M cl.S σhat σhat
    let errSq := meshCompInner M cl.S (σh - σhat) (σh - σhat)
    let (uIv, lIv, eIv) := compEnergiesFast2D cert
    uIv.Contains cert.shift U_primal ∧
    lIv.Contains cert.shift L_dual ∧
    eIv.Contains cert.shift errSq := by
  let M := cert.toRealMesh hvalid hrole
  let S_iv : Fin 3 → Fin 3 → FixIv := fun i j => FixIv.ofRat cert.shift (getRat2 cert.compliance.S i.val j.val)
  let C_iv : Fin 3 → Fin 3 → FixIv := fun i j => FixIv.ofRat cert.shift (getRat2 cert.compliance.C i.val j.val)
  have h2pos : (0 : ℝ) < (2 : ℝ) ^ cert.shift := by positivity
  have h2ne : (2 : ℝ) ^ cert.shift ≠ 0 := ne_of_gt h2pos
  have hS_iv : ∀ i j : Fin 3, (S_iv i j).Contains cert.shift (cl.S i j) := by
    intro i j; rw [hS i j]; exact fixIv_ofRat_sound cert.shift _
  have hC_iv : ∀ i j : Fin 3, (C_iv i j).Contains cert.shift (cl.C i j) := by
    intro i j; rw [hC i j]; exact fixIv_ofRat_sound cert.shift _
  have hJ_eq : ∀ t : Fin cert.tris.size,
      (M.tri t).doubleArea = (triDoubleAreaI cert.nodes cert.tris[t] : ℝ) / ((2 : ℝ) ^ cert.shift) ^ 2 := by
    intro t
    unfold TriMesh2D.tri TriGeom.doubleArea triDoubleAreaI
    dsimp only [M, FEMFastCert2D.toRealMesh, triVIdxF2, vec2, scaleReal]
    push_cast; field_simp [h2ne]
  have hJ_posI : ∀ t : Fin cert.tris.size, 0 < triDoubleAreaI cert.nodes cert.tris[t] := by
    intro t; have hv := hvalid t; unfold checkTriValidFast2D at hv
    simp only [Bool.and_eq_true, decide_eq_true_eq] at hv; exact hv.1.2
  have hν_eq : ∀ (t : Fin cert.tris.size) (k : Fin 3) (c : Fin 2),
      (M.tri t).edgeNormal k c =
        ((match c with
          | ⟨0, _⟩ => (triEdgeNormalI cert.nodes cert.tris[t] k).1
          | ⟨1, _⟩ => (triEdgeNormalI cert.nodes cert.tris[t] k).2 : Int) : ℝ) / (2 : ℝ) ^ cert.shift := by
    intro t k c
    unfold TriMesh2D.tri TriGeom.edgeNormal triEdgeNormalI
    dsimp only [M, FEMFastCert2D.toRealMesh]
    fin_cases c <;> simp only [vec2, scaleReal] <;> push_cast <;> field_simp [h2ne]
  have htr_eq : ∀ (t : Fin cert.tris.size) (k j : Fin 3) (c : Fin 2),
      stressTraction (cert.toRealSigHat t j) ((M.tri t).edgeNormal k) c =
        ((match c with
          | ⟨0, _⟩ => (stressTractionI2 (triSigF2 cert.tris[t] j) (triEdgeNormalI cert.nodes cert.tris[t] k)).1
          | ⟨1, _⟩ => (stressTractionI2 (triSigF2 cert.tris[t] j) (triEdgeNormalI cert.nodes cert.tris[t] k)).2 : Int) : ℝ) /
        ((2 : ℝ) ^ cert.shift) ^ 2 := by
    intro t k j c
    unfold stressTraction stressTractionI2 FEMFastCert2D.toRealSigHat
    rw [hν_eq t k 0, hν_eq t k 1]
    fin_cases c <;> simp only [vec2, vec3IGet, scaleReal] <;> push_cast <;> field_simp [h2ne]
  have hprimal_iv : ∀ (t : Fin cert.tris.size) (k c : Fin 3),
      (primalStressIv2D cert.shift C_iv cert.nodes cert.tris[t] k c).Contains cert.shift
        (M.primalStress cl.C cert.toRealUh t k c) := by
    intro t k c
    unfold primalStressIv2D TriMesh2D.primalStress
    apply matVec3Iv_sound cert.shift hC_iv
    intro a
    have hinv := invDoubleAreaIv_sound cert.shift (hJ_posI t)
    rw [← hJ_eq t] at hinv
    have hDpos : 0 < 2 ^ cert.shift := by positivity
    have hdiv_eq : ∀ (z : Int), (FixIv.divNat (FixIv.exact z) (2 ^ cert.shift)).Contains cert.shift ((z : ℝ) / ((2 : ℝ) ^ cert.shift) ^ 2) := by
      intro z
      have h1 := fixIv_divNat_sound cert.shift hDpos (fixIv_exact_sound cert.shift z)
      have heq : scaleReal cert.shift z / ((2 ^ cert.shift : Nat) : ℝ) = (z : ℝ) / ((2 : ℝ) ^ cert.shift) ^ 2 := by
        unfold scaleReal; push_cast; field_simp [h2ne]
      rwa [heq] at h1
    have hgv : ∀ (comp : Fin 2) (ax : Fin 2),
        ((-(3 * cert.toRealUh (M.vIdx t k) comp * (M.tri t).edgeNormal k ax +
           (4 * cert.toRealUh (M.mIdx t (prev3 k)) comp - cert.toRealUh (M.vIdx t (next3 k)) comp) *
             (M.tri t).edgeNormal (next3 k) ax +
           (4 * cert.toRealUh (M.mIdx t (next3 k)) comp - cert.toRealUh (M.vIdx t (prev3 k)) comp) *
             (M.tri t).edgeNormal (prev3 k) ax)) : ℝ) =
        (((match ax with
           | ⟨0, _⟩ =>
             let g := fun (nd : NodeFast2D) => match comp with | ⟨0, _⟩ => nd.uhX | ⟨1, _⟩ => nd.uhY
             (-3 * g (getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] k))) * (triEdgeNormalI cert.nodes cert.tris[t] k).1 +
             (g (getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] (next3 k))) - 4 * g (getNodeF2 cert.nodes (triMIdxF2 cert.tris[t] (prev3 k)))) *
               (triEdgeNormalI cert.nodes cert.tris[t] (next3 k)).1 +
             (g (getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] (prev3 k))) - 4 * g (getNodeF2 cert.nodes (triMIdxF2 cert.tris[t] (next3 k)))) *
               (triEdgeNormalI cert.nodes cert.tris[t] (prev3 k)).1
           | ⟨1, _⟩ =>
             let g := fun (nd : NodeFast2D) => match comp with | ⟨0, _⟩ => nd.uhX | ⟨1, _⟩ => nd.uhY
             (-3 * g (getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] k))) * (triEdgeNormalI cert.nodes cert.tris[t] k).2 +
             (g (getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] (next3 k))) - 4 * g (getNodeF2 cert.nodes (triMIdxF2 cert.tris[t] (prev3 k)))) *
               (triEdgeNormalI cert.nodes cert.tris[t] (next3 k)).2 +
             (g (getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] (prev3 k))) - 4 * g (getNodeF2 cert.nodes (triMIdxF2 cert.tris[t] (next3 k)))) *
               (triEdgeNormalI cert.nodes cert.tris[t] (prev3 k)).2 : Int) : ℝ) / ((2 : ℝ) ^ cert.shift) ^ 2) := by
      intro comp ax
      rw [hν_eq t k ax, hν_eq t (next3 k) ax, hν_eq t (prev3 k) ax]
      unfold FEMFastCert2D.toRealUh
      dsimp only [M, FEMFastCert2D.toRealMesh]
      fin_cases comp <;> fin_cases ax <;> simp only [vec2, scaleReal] <;> push_cast <;> field_simp [h2ne] <;> ring
    unfold triP2StrainAtVertex
    fin_cases a
    · dsimp only [vec3]
      rw [hgv 0 0, ← mul_one_div]
      exact fixIv_mul_sound cert.shift (hdiv_eq _) hinv
    · dsimp only [vec3]
      rw [hgv 1 1, ← mul_one_div]
      exact fixIv_mul_sound cert.shift (hdiv_eq _) hinv
    · dsimp only [vec3]
      rw [hgv 0 1, hgv 1 0, ← add_div, ← mul_one_div]
      exact fixIv_mul_sound cert.shift (fixIv_add_sub_sound cert.shift (hdiv_eq _) (hdiv_eq _)).1 hinv
  have hinner_iv : ∀ (t : Fin cert.tris.size) (σIv τIv : Fin 3 → Fin 3 → FixIv)
      (σR τR : Fin 3 → Vec3),
      (∀ k c, (σIv k c).Contains cert.shift (σR k c)) →
      (∀ k c, (τIv k c).Contains cert.shift (τR k c)) →
      (triCompInnerIv2D cert.shift S_iv (triDoubleAreaI cert.nodes cert.tris[t]) σIv τIv).Contains cert.shift
        (triCompInner (M.tri t) cl.S σR τR) := by
    intro t σIv τIv σR τR hσ hτ
    unfold triCompInnerIv2D triCompInner TriGeom.area
    have hA := triAreaDiv24Iv_sound cert.shift (triDoubleAreaI cert.nodes cert.tris[t])
    rw [← hJ_eq t] at hA
    have hb0 := bilin3Iv_sound cert.shift hS_iv (hσ 0) (hτ 0)
    have hb1 := bilin3Iv_sound cert.shift hS_iv (hσ 1) (hτ 1)
    have hb2 := bilin3Iv_sound cert.shift hS_iv (hσ 2) (hτ 2)
    have hdiag := (fixIv_add_sub_sound cert.shift (fixIv_add_sub_sound cert.shift hb0 hb1).1 hb2).1
    have hsSig : ∀ c : Fin 3, (((σIv 0 c).add (σIv 1 c)).add (σIv 2 c)).Contains cert.shift (σR 0 c + σR 1 c + σR 2 c) :=
      fun c => (fixIv_add_sub_sound cert.shift (fixIv_add_sub_sound cert.shift (hσ 0 c) (hσ 1 c)).1 (hσ 2 c)).1
    have hsTau : ∀ c : Fin 3, (((τIv 0 c).add (τIv 1 c)).add (τIv 2 c)).Contains cert.shift (τR 0 c + τR 1 c + τR 2 c) :=
      fun c => (fixIv_add_sub_sound cert.shift (fixIv_add_sub_sound cert.shift (hτ 0 c) (hτ 1 c)).1 (hτ 2 c)).1
    have hbs := bilin3Iv_sound cert.shift hS_iv hsSig hsTau
    have htot := fixIv_mul_sound cert.shift hA (fixIv_add_sub_sound cert.shift hdiag hbs).1
    simpa [Fin.sum_univ_three, add_assoc] using htot
  have hedgeW_sound : ∀ (wP wQ uP uM uQ : Int) (p : Nat),
      (edgeWorkIv2D wP wQ uP uM uQ (p * cert.shift)).Contains cert.shift
        (edgeCompWork ((wP : ℝ) / ((2 : ℝ) ^ cert.shift) ^ p) ((wQ : ℝ) / ((2 : ℝ) ^ cert.shift) ^ p)
          (scaleReal cert.shift uP) (scaleReal cert.shift uM) (scaleReal cert.shift uQ)) := by
    intro wP wQ uP uM uQ p
    unfold edgeWorkIv2D edgeCompWork scaleReal
    have hdpos : 0 < 6 * 2 ^ (p * cert.shift) := by positivity
    have h1 := fixIv_divNat_sound cert.shift hdpos (fixIv_exact_sound cert.shift (wP * uP + 2 * (wP + wQ) * uM + wQ * uQ))
    have heq : scaleReal cert.shift (wP * uP + 2 * (wP + wQ) * uM + wQ * uQ) / ((6 * 2 ^ (p * cert.shift) : Nat) : ℝ) =
        (1 / 6 : ℝ) * (((wP : ℝ) / ((2 : ℝ) ^ cert.shift) ^ p) * ((uP : ℝ) / (2 : ℝ) ^ cert.shift)) +
        (1 / 3 : ℝ) * ((((wP : ℝ) / ((2 : ℝ) ^ cert.shift) ^ p) + ((wQ : ℝ) / ((2 : ℝ) ^ cert.shift) ^ p)) * ((uM : ℝ) / (2 : ℝ) ^ cert.shift)) +
        (1 / 6 : ℝ) * (((wQ : ℝ) / ((2 : ℝ) ^ cert.shift) ^ p) * ((uQ : ℝ) / (2 : ℝ) ^ cert.shift)) := by
      unfold scaleReal; push_cast; rw [pow_mul']; field_simp [h2ne]; ring
    rwa [heq] at h1
  have hstep : ∀ t : Fin cert.tris.size,
      (triEnergiesStep2D cert S_iv C_iv t).1.Contains cert.shift
        ((1 / 2 : ℝ) * triCompInner (M.tri t) cl.S (M.primalStress cl.C cert.toRealUh t) (M.primalStress cl.C cert.toRealUh t) -
          (triBodyWork (M.tri t) (M.body t) (fun j => cert.toRealUh (M.mIdx t j)) +
            ∑ k : Fin 3, match M.role t k with
              | .interior _ _ => 0
              | .boundary bcX bcY =>
                edgeCompNeumannWork (cert.toRealUh (M.edgeStart t k) 0) (cert.toRealUh (M.edgeMid t k) 0) (cert.toRealUh (M.edgeEnd t k) 0) bcX +
                edgeCompNeumannWork (cert.toRealUh (M.edgeStart t k) 1) (cert.toRealUh (M.edgeMid t k) 1) (cert.toRealUh (M.edgeEnd t k) 1) bcY)) ∧
      (triEnergiesStep2D cert S_iv C_iv t).2.1.Contains cert.shift
        ((∑ k : Fin 3, match M.role t k with
            | .interior _ _ => 0
            | .boundary bcX bcY =>
              edgeCompDirichletWork
                (stressTraction (cert.toRealSigHat t (next3 k)) ((M.tri t).edgeNormal k) 0)
                (stressTraction (cert.toRealSigHat t (prev3 k)) ((M.tri t).edgeNormal k) 0)
                (M.uBar (M.edgeStart t k) 0) (M.uBar (M.edgeMid t k) 0) (M.uBar (M.edgeEnd t k) 0) bcX +
              edgeCompDirichletWork
                (stressTraction (cert.toRealSigHat t (next3 k)) ((M.tri t).edgeNormal k) 1)
                (stressTraction (cert.toRealSigHat t (prev3 k)) ((M.tri t).edgeNormal k) 1)
                (M.uBar (M.edgeStart t k) 1) (M.uBar (M.edgeMid t k) 1) (M.uBar (M.edgeEnd t k) 1) bcY) -
          (1 / 2 : ℝ) * triCompInner (M.tri t) cl.S (cert.toRealSigHat t) (cert.toRealSigHat t)) ∧
      (triEnergiesStep2D cert S_iv C_iv t).2.2.Contains cert.shift
        (triCompInner (M.tri t) cl.S
          ((M.primalStress cl.C cert.toRealUh - cert.toRealSigHat) t)
          ((M.primalStress cl.C cert.toRealUh - cert.toRealSigHat) t)) := by
    intro t
    have hsigH := hprimal_iv t
    have hsigHat : ∀ k c, (FixIv.exact (vec3IGet (triSigF2 cert.tris[t] k) c)).Contains cert.shift (cert.toRealSigHat t k c) :=
      fun k c => fixIv_exact_sound cert.shift _
    have hsigDiff : ∀ k c, ((primalStressIv2D cert.shift C_iv cert.nodes cert.tris[t] k c).sub
        (FixIv.exact (vec3IGet (triSigF2 cert.tris[t] k) c))).Contains cert.shift
        ((M.primalStress cl.C cert.toRealUh - cert.toRealSigHat) t k c) :=
      fun k c => (fixIv_add_sub_sound cert.shift (hsigH k c) (hsigHat k c)).2.1
    have heH := hinner_iv t _ _ _ _ hsigH hsigH
    have heHat := hinner_iv t _ _ _ _ hsigHat hsigHat
    have heDiff := hinner_iv t _ _ _ _ hsigDiff hsigDiff
    have heH_half : ((triCompInnerIv2D cert.shift S_iv (triDoubleAreaI cert.nodes cert.tris[t])
        (fun k => primalStressIv2D cert.shift C_iv cert.nodes cert.tris[t] k)
        (fun k => primalStressIv2D cert.shift C_iv cert.nodes cert.tris[t] k)).divNat 2).Contains cert.shift
        ((1 / 2 : ℝ) * triCompInner (M.tri t) cl.S (M.primalStress cl.C cert.toRealUh t) (M.primalStress cl.C cert.toRealUh t)) := by
      have h1 := fixIv_divNat_sound cert.shift (by omega : 0 < 2) heH
      simpa [div_eq_mul_inv, mul_comm] using h1
    have heHat_half : ((triCompInnerIv2D cert.shift S_iv (triDoubleAreaI cert.nodes cert.tris[t])
        (fun k c => FixIv.exact (vec3IGet (triSigF2 cert.tris[t] k) c))
        (fun k c => FixIv.exact (vec3IGet (triSigF2 cert.tris[t] k) c))).divNat 2).Contains cert.shift
        ((1 / 2 : ℝ) * triCompInner (M.tri t) cl.S (cert.toRealSigHat t) (cert.toRealSigHat t)) := by
      have h1 := fixIv_divNat_sound cert.shift (by omega : 0 < 2) heHat
      simpa [div_eq_mul_inv, mul_comm] using h1
    -- Body work
    have hbA := triAreaDiv6Iv_sound cert.shift (triDoubleAreaI cert.nodes cert.tris[t])
    rw [← hJ_eq t] at hbA
    have hDpos : 0 < 2 ^ cert.shift := by positivity
    have hbwNum := fixIv_divNat_sound cert.shift hDpos (fixIv_exact_sound cert.shift
      (cert.tris[t].bx * ((getNodeF2 cert.nodes cert.tris[t].m0).uhX + (getNodeF2 cert.nodes cert.tris[t].m1).uhX + (getNodeF2 cert.nodes cert.tris[t].m2).uhX) +
       cert.tris[t].by_ * ((getNodeF2 cert.nodes cert.tris[t].m0).uhY + (getNodeF2 cert.nodes cert.tris[t].m1).uhY + (getNodeF2 cert.nodes cert.tris[t].m2).uhY)))
    have hbw_eq : scaleReal cert.shift (cert.tris[t].bx * ((getNodeF2 cert.nodes cert.tris[t].m0).uhX + (getNodeF2 cert.nodes cert.tris[t].m1).uhX + (getNodeF2 cert.nodes cert.tris[t].m2).uhX) +
        cert.tris[t].by_ * ((getNodeF2 cert.nodes cert.tris[t].m0).uhY + (getNodeF2 cert.nodes cert.tris[t].m1).uhY + (getNodeF2 cert.nodes cert.tris[t].m2).uhY)) / ((2 ^ cert.shift : Nat) : ℝ) =
        M.body t 0 * (cert.toRealUh (M.mIdx t 0) 0 + cert.toRealUh (M.mIdx t 1) 0 + cert.toRealUh (M.mIdx t 2) 0) +
        M.body t 1 * (cert.toRealUh (M.mIdx t 0) 1 + cert.toRealUh (M.mIdx t 1) 1 + cert.toRealUh (M.mIdx t 2) 1) := by
      unfold FEMFastCert2D.toRealUh
      dsimp only [M, FEMFastCert2D.toRealMesh, triMIdxF2, vec2, scaleReal]
      push_cast; field_simp [h2ne]
    rw [hbw_eq] at hbwNum
    have hbWork := fixIv_mul_sound cert.shift hbA hbwNum
    -- Boundary edge work pair via foldl_pair_iv_sound
    let edgeStep : Fin 3 → FixIv × FixIv := fun k =>
      match triRoleF2 cert.tris[t] k with
      | .interior _ _ => (FixIv.exact 0, FixIv.exact 0)
      | .boundary bcX bcY =>
        let pP := getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] (next3 k))
        let pM := getNodeF2 cert.nodes (triMIdxF2 cert.tris[t] k)
        let pQ := getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] (prev3 k))
        let ν := triEdgeNormalI cert.nodes cert.tris[t] k
        let tP := stressTractionI2 (triSigF2 cert.tris[t] (next3 k)) ν
        let tQ := stressTractionI2 (triSigF2 cert.tris[t] (prev3 k)) ν
        let nwX := match bcX with | .dirichlet => FixIv.exact 0 | .neumann wP wQ => edgeWorkIv2D wP wQ pP.uhX pM.uhX pQ.uhX cert.shift
        let nwY := match bcY with | .dirichlet => FixIv.exact 0 | .neumann wP wQ => edgeWorkIv2D wP wQ pP.uhY pM.uhY pQ.uhY cert.shift
        let dwX := match bcX with | .neumann _ _ => FixIv.exact 0 | .dirichlet => edgeWorkIv2D tP.1 tQ.1 pP.uBarX pM.uBarX pQ.uBarX (2 * cert.shift)
        let dwY := match bcY with | .neumann _ _ => FixIv.exact 0 | .dirichlet => edgeWorkIv2D tP.2 tQ.2 pP.uBarY pM.uBarY pQ.uBarY (2 * cert.shift)
        (nwX.add nwY, dwX.add dwY)
    have hEdgePair := foldl_pair_iv_sound cert.shift 3 edgeStep
      (fun k => match M.role t k with
        | .interior _ _ => 0
        | .boundary bcX bcY =>
          edgeCompNeumannWork (cert.toRealUh (M.edgeStart t k) 0) (cert.toRealUh (M.edgeMid t k) 0) (cert.toRealUh (M.edgeEnd t k) 0) bcX +
          edgeCompNeumannWork (cert.toRealUh (M.edgeStart t k) 1) (cert.toRealUh (M.edgeMid t k) 1) (cert.toRealUh (M.edgeEnd t k) 1) bcY)
      (fun k => match M.role t k with
        | .interior _ _ => 0
        | .boundary bcX bcY =>
          edgeCompDirichletWork
            (stressTraction (cert.toRealSigHat t (next3 k)) ((M.tri t).edgeNormal k) 0)
            (stressTraction (cert.toRealSigHat t (prev3 k)) ((M.tri t).edgeNormal k) 0)
            (M.uBar (M.edgeStart t k) 0) (M.uBar (M.edgeMid t k) 0) (M.uBar (M.edgeEnd t k) 0) bcX +
          edgeCompDirichletWork
            (stressTraction (cert.toRealSigHat t (next3 k)) ((M.tri t).edgeNormal k) 1)
            (stressTraction (cert.toRealSigHat t (prev3 k)) ((M.tri t).edgeNormal k) 1)
            (M.uBar (M.edgeStart t k) 1) (M.uBar (M.edgeMid t k) 1) (M.uBar (M.edgeEnd t k) 1) bcY)
      (fun k => by
        have hrole_bd : ∀ bcX bcY, triRoleF2 cert.tris[t] k = .boundary bcX bcY →
            M.role t k = .boundary (edgeCompBCFast2DToReal cert.shift bcX)
              (edgeCompBCFast2DToReal cert.shift bcY) := by
          intro bcX bcY h; dsimp only [M, FEMFastCert2D.toRealMesh]
          split
          · rename_i a b hr'; rw [h] at hr'; cases hr'; rfl
          · rename_i _ _ hr'; rw [h] at hr'; cases hr'
        have hrole_int : ∀ a b, triRoleF2 cert.tris[t] k = .interior a b →
            ∃ a' b', M.role t k = .interior a' b' := by
          intro a b h; dsimp only [M, FEMFastCert2D.toRealMesh]
          split
          · rename_i _ _ hr'; rw [h] at hr'; cases hr'
          · rename_i _ _ hr'; rw [h] at hr'; cases hr'; exact ⟨_, _, rfl⟩
        dsimp only [edgeStep]
        cases hr : triRoleF2 cert.tris[t] k with
        | interior mt mk =>
          rcases hrole_int mt mk hr with ⟨_, _, hM⟩
          rw [hM]; exact ⟨fixIv_exact_zero_sound cert.shift, fixIv_exact_zero_sound cert.shift⟩
        | boundary bcX bcY =>
          rw [hrole_bd bcX bcY hr]
          dsimp only
          have hnwX : (match bcX with
              | .dirichlet => FixIv.exact 0
              | .neumann wP wQ => edgeWorkIv2D wP wQ (getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] (next3 k))).uhX
                  (getNodeF2 cert.nodes (triMIdxF2 cert.tris[t] k)).uhX (getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] (prev3 k))).uhX cert.shift).Contains cert.shift
              (edgeCompNeumannWork (cert.toRealUh (M.edgeStart t k) 0) (cert.toRealUh (M.edgeMid t k) 0) (cert.toRealUh (M.edgeEnd t k) 0) (edgeCompBCFast2DToReal cert.shift bcX)) := by
            cases bcX with
            | dirichlet => exact fixIv_exact_zero_sound cert.shift
            | neumann wP wQ =>
              have h1 := hedgeW_sound wP wQ
                (getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] (next3 k))).uhX
                (getNodeF2 cert.nodes (triMIdxF2 cert.tris[t] k)).uhX
                (getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] (prev3 k))).uhX 1
              simpa [one_mul, pow_one, edgeCompBCFast2DToReal, edgeCompNeumannWork,
                TriMesh2D.edgeStart, TriMesh2D.edgeMid, TriMesh2D.edgeEnd, FEMFastCert2D.toRealUh, vec2, M,
                FEMFastCert2D.toRealMesh, scaleReal] using h1
          have hnwY : (match bcY with
              | .dirichlet => FixIv.exact 0
              | .neumann wP wQ => edgeWorkIv2D wP wQ (getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] (next3 k))).uhY
                  (getNodeF2 cert.nodes (triMIdxF2 cert.tris[t] k)).uhY (getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] (prev3 k))).uhY cert.shift).Contains cert.shift
              (edgeCompNeumannWork (cert.toRealUh (M.edgeStart t k) 1) (cert.toRealUh (M.edgeMid t k) 1) (cert.toRealUh (M.edgeEnd t k) 1) (edgeCompBCFast2DToReal cert.shift bcY)) := by
            cases bcY with
            | dirichlet => exact fixIv_exact_zero_sound cert.shift
            | neumann wP wQ =>
              have h1 := hedgeW_sound wP wQ
                (getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] (next3 k))).uhY
                (getNodeF2 cert.nodes (triMIdxF2 cert.tris[t] k)).uhY
                (getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] (prev3 k))).uhY 1
              simpa [one_mul, pow_one, edgeCompBCFast2DToReal, edgeCompNeumannWork,
                TriMesh2D.edgeStart, TriMesh2D.edgeMid, TriMesh2D.edgeEnd, FEMFastCert2D.toRealUh, vec2, M,
                FEMFastCert2D.toRealMesh, scaleReal] using h1
          have hdwX : (match bcX with
              | .neumann _ _ => FixIv.exact 0
              | .dirichlet => edgeWorkIv2D
                  (stressTractionI2 (triSigF2 cert.tris[t] (next3 k)) (triEdgeNormalI cert.nodes cert.tris[t] k)).1
                  (stressTractionI2 (triSigF2 cert.tris[t] (prev3 k)) (triEdgeNormalI cert.nodes cert.tris[t] k)).1
                  (getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] (next3 k))).uBarX
                  (getNodeF2 cert.nodes (triMIdxF2 cert.tris[t] k)).uBarX
                  (getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] (prev3 k))).uBarX (2 * cert.shift)).Contains cert.shift
              (edgeCompDirichletWork
                (stressTraction (cert.toRealSigHat t (next3 k)) ((M.tri t).edgeNormal k) 0)
                (stressTraction (cert.toRealSigHat t (prev3 k)) ((M.tri t).edgeNormal k) 0)
                (M.uBar (M.edgeStart t k) 0) (M.uBar (M.edgeMid t k) 0) (M.uBar (M.edgeEnd t k) 0) (edgeCompBCFast2DToReal cert.shift bcX)) := by
            cases bcX with
            | neumann _ _ => exact fixIv_exact_zero_sound cert.shift
            | dirichlet =>
              rw [htr_eq t k (next3 k) 0, htr_eq t k (prev3 k) 0]
              have h1 := hedgeW_sound
                (stressTractionI2 (triSigF2 cert.tris[t] (next3 k)) (triEdgeNormalI cert.nodes cert.tris[t] k)).1
                (stressTractionI2 (triSigF2 cert.tris[t] (prev3 k)) (triEdgeNormalI cert.nodes cert.tris[t] k)).1
                (getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] (next3 k))).uBarX
                (getNodeF2 cert.nodes (triMIdxF2 cert.tris[t] k)).uBarX
                (getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] (prev3 k))).uBarX 2
              simpa [edgeCompBCFast2DToReal, edgeCompDirichletWork,
                TriMesh2D.edgeStart, TriMesh2D.edgeMid, TriMesh2D.edgeEnd, vec2, M,
                FEMFastCert2D.toRealMesh] using h1
          have hdwY : (match bcY with
              | .neumann _ _ => FixIv.exact 0
              | .dirichlet => edgeWorkIv2D
                  (stressTractionI2 (triSigF2 cert.tris[t] (next3 k)) (triEdgeNormalI cert.nodes cert.tris[t] k)).2
                  (stressTractionI2 (triSigF2 cert.tris[t] (prev3 k)) (triEdgeNormalI cert.nodes cert.tris[t] k)).2
                  (getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] (next3 k))).uBarY
                  (getNodeF2 cert.nodes (triMIdxF2 cert.tris[t] k)).uBarY
                  (getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] (prev3 k))).uBarY (2 * cert.shift)).Contains cert.shift
              (edgeCompDirichletWork
                (stressTraction (cert.toRealSigHat t (next3 k)) ((M.tri t).edgeNormal k) 1)
                (stressTraction (cert.toRealSigHat t (prev3 k)) ((M.tri t).edgeNormal k) 1)
                (M.uBar (M.edgeStart t k) 1) (M.uBar (M.edgeMid t k) 1) (M.uBar (M.edgeEnd t k) 1) (edgeCompBCFast2DToReal cert.shift bcY)) := by
            cases bcY with
            | neumann _ _ => exact fixIv_exact_zero_sound cert.shift
            | dirichlet =>
              rw [htr_eq t k (next3 k) 1, htr_eq t k (prev3 k) 1]
              have h1 := hedgeW_sound
                (stressTractionI2 (triSigF2 cert.tris[t] (next3 k)) (triEdgeNormalI cert.nodes cert.tris[t] k)).2
                (stressTractionI2 (triSigF2 cert.tris[t] (prev3 k)) (triEdgeNormalI cert.nodes cert.tris[t] k)).2
                (getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] (next3 k))).uBarY
                (getNodeF2 cert.nodes (triMIdxF2 cert.tris[t] k)).uBarY
                (getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] (prev3 k))).uBarY 2
              simpa [edgeCompBCFast2DToReal, edgeCompDirichletWork,
                TriMesh2D.edgeStart, TriMesh2D.edgeMid, TriMesh2D.edgeEnd, vec2, M,
                FEMFastCert2D.toRealMesh] using h1
          exact ⟨(fixIv_add_sub_sound cert.shift hnwX hnwY).1, (fixIv_add_sub_sound cert.shift hdwX hdwY).1⟩)
    -- Show foldl matches triEnergiesStep2D's inner foldl
    have hfold_eq : (List.finRange 3).foldl (fun (nw, dw) k =>
        match triRoleF2 cert.tris[t] k with
        | .interior _ _ => (nw, dw)
        | .boundary bcX bcY =>
          let pP := getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] (next3 k))
          let pM := getNodeF2 cert.nodes (triMIdxF2 cert.tris[t] k)
          let pQ := getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] (prev3 k))
          let ν := triEdgeNormalI cert.nodes cert.tris[t] k
          let tP := stressTractionI2 (triSigF2 cert.tris[t] (next3 k)) ν
          let tQ := stressTractionI2 (triSigF2 cert.tris[t] (prev3 k)) ν
          let nwX := match bcX with | .dirichlet => FixIv.exact 0 | .neumann wP wQ => edgeWorkIv2D wP wQ pP.uhX pM.uhX pQ.uhX cert.shift
          let nwY := match bcY with | .dirichlet => FixIv.exact 0 | .neumann wP wQ => edgeWorkIv2D wP wQ pP.uhY pM.uhY pQ.uhY cert.shift
          let dwX := match bcX with | .neumann _ _ => FixIv.exact 0 | .dirichlet => edgeWorkIv2D tP.1 tQ.1 pP.uBarX pM.uBarX pQ.uBarX (2 * cert.shift)
          let dwY := match bcY with | .neumann _ _ => FixIv.exact 0 | .dirichlet => edgeWorkIv2D tP.2 tQ.2 pP.uBarY pM.uBarY pQ.uBarY (2 * cert.shift)
          (nw.add (nwX.add nwY), dw.add (dwX.add dwY))) (FixIv.exact 0, FixIv.exact 0) =
        (List.finRange 3).foldl (fun (a1, a2) k => let (x1, x2) := edgeStep k; (a1.add x1, a2.add x2))
          (FixIv.exact 0, FixIv.exact 0) := by
      have hfn : ∀ (acc : FixIv × FixIv) (k : Fin 3),
          (match triRoleF2 cert.tris[t] k with
          | .interior _ _ => acc
          | .boundary bcX bcY =>
            let pP := getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] (next3 k))
            let pM := getNodeF2 cert.nodes (triMIdxF2 cert.tris[t] k)
            let pQ := getNodeF2 cert.nodes (triVIdxF2 cert.tris[t] (prev3 k))
            let ν := triEdgeNormalI cert.nodes cert.tris[t] k
            let tP := stressTractionI2 (triSigF2 cert.tris[t] (next3 k)) ν
            let tQ := stressTractionI2 (triSigF2 cert.tris[t] (prev3 k)) ν
            let nwX := match bcX with | .dirichlet => FixIv.exact 0 | .neumann wP wQ => edgeWorkIv2D wP wQ pP.uhX pM.uhX pQ.uhX cert.shift
            let nwY := match bcY with | .dirichlet => FixIv.exact 0 | .neumann wP wQ => edgeWorkIv2D wP wQ pP.uhY pM.uhY pQ.uhY cert.shift
            let dwX := match bcX with | .neumann _ _ => FixIv.exact 0 | .dirichlet => edgeWorkIv2D tP.1 tQ.1 pP.uBarX pM.uBarX pQ.uBarX (2 * cert.shift)
            let dwY := match bcY with | .neumann _ _ => FixIv.exact 0 | .dirichlet => edgeWorkIv2D tP.2 tQ.2 pP.uBarY pM.uBarY pQ.uBarY (2 * cert.shift)
            (acc.1.add (nwX.add nwY), acc.2.add (dwX.add dwY))) =
          (acc.1.add (edgeStep k).1, acc.2.add (edgeStep k).2) := by
        intro ⟨a1, a2⟩ k
        dsimp only [edgeStep]
        cases triRoleF2 cert.tris[t] k with
        | interior _ _ => simp [FixIv.add, FixIv.exact]
        | boundary _ _ => rfl
      exact foldl_congr_iv _ _ hfn (List.finRange 3) (FixIv.exact 0, FixIv.exact 0)
    unfold triEnergiesStep2D
    dsimp only
    rw [hfold_eq]
    refine ⟨(fixIv_add_sub_sound cert.shift heH_half (fixIv_add_sub_sound cert.shift (by simpa [triBodyWork, TriGeom.area] using hbWork) hEdgePair.1).1).2.1,
            (fixIv_add_sub_sound cert.shift hEdgePair.2 heHat_half).2.1, heDiff⟩
  have htot := foldl_triple_iv_sound cert.shift cert.tris.size (triEnergiesStep2D cert S_iv C_iv) _ _ _ hstep
  have hU_eq : (∑ t : Fin cert.tris.size,
      ((1 / 2 : ℝ) * triCompInner (M.tri t) cl.S (M.primalStress cl.C cert.toRealUh t) (M.primalStress cl.C cert.toRealUh t) -
        (triBodyWork (M.tri t) (M.body t) (fun j => cert.toRealUh (M.mIdx t j)) +
          ∑ k : Fin 3, match M.role t k with
            | .interior _ _ => 0
            | .boundary bcX bcY =>
              edgeCompNeumannWork (cert.toRealUh (M.edgeStart t k) 0) (cert.toRealUh (M.edgeMid t k) 0) (cert.toRealUh (M.edgeEnd t k) 0) bcX +
              edgeCompNeumannWork (cert.toRealUh (M.edgeStart t k) 1) (cert.toRealUh (M.edgeMid t k) 1) (cert.toRealUh (M.edgeEnd t k) 1) bcY))) =
      (1 / 2 : ℝ) * meshCompInner M cl.S (M.primalStress cl.C cert.toRealUh) (M.primalStress cl.C cert.toRealUh) -
        meshExternalWork M cert.toRealUh := by
    unfold meshCompInner meshExternalWork
    rw [Finset.sum_sub_distrib, ← Finset.mul_sum, Finset.sum_add_distrib]
    congr 1; congr 1; apply Finset.sum_congr rfl; intro t _; apply Finset.sum_congr rfl; intro k _; cases M.role t k <;> rfl
  have hL_eq : (∑ t : Fin cert.tris.size,
      ((∑ k : Fin 3, match M.role t k with
          | .interior _ _ => 0
          | .boundary bcX bcY =>
            edgeCompDirichletWork
              (stressTraction (cert.toRealSigHat t (next3 k)) ((M.tri t).edgeNormal k) 0)
              (stressTraction (cert.toRealSigHat t (prev3 k)) ((M.tri t).edgeNormal k) 0)
              (M.uBar (M.edgeStart t k) 0) (M.uBar (M.edgeMid t k) 0) (M.uBar (M.edgeEnd t k) 0) bcX +
            edgeCompDirichletWork
              (stressTraction (cert.toRealSigHat t (next3 k)) ((M.tri t).edgeNormal k) 1)
              (stressTraction (cert.toRealSigHat t (prev3 k)) ((M.tri t).edgeNormal k) 1)
              (M.uBar (M.edgeStart t k) 1) (M.uBar (M.edgeMid t k) 1) (M.uBar (M.edgeEnd t k) 1) bcY) -
        (1 / 2 : ℝ) * triCompInner (M.tri t) cl.S (cert.toRealSigHat t) (cert.toRealSigHat t))) =
      meshDirichletWork M cert.toRealSigHat M.uBar -
        (1 / 2 : ℝ) * meshCompInner M cl.S cert.toRealSigHat cert.toRealSigHat := by
    unfold meshDirichletWork meshCompInner
    rw [Finset.sum_sub_distrib, ← Finset.mul_sum]
    congr 1; apply Finset.sum_congr rfl; intro t _; apply Finset.sum_congr rfl; intro k _; cases M.role t k <;> rfl
  dsimp only [compEnergiesFast2D]
  rw [hU_eq, hL_eq] at htot
  exact htot

set_option maxHeartbeats 800000 in
/-- **Theorem 6.8 (`checkFEMFast2D_sound`):**
Full end-to-end kernel soundness of `checkFEMFast2D` (exact equilibrium case `divTol = jmpTol = 0`):
when `checkFEMFast2D cert = true`, the fixed-scale integer certificate constructs an exact
`ComplianceLDLT` and `TriMesh2D` satisfying `KinAdmissible`, `MeshEquilibrated`,
`NoHiddenInteriorEdges`, AND rigorous outward-rounded real energy inequalities bridging directly
into `mesh_prager_synge_continuum_certification` for any ambient continuum elasticity model! -/
theorem checkFEMFast2D_sound (cert : FEMFastCert2D)
    (hok : checkFEMFast2D cert = true)
    (hdiv0 : cert.divTol = 0) (hjmp0 : cert.jmpTol = 0) :
    ∃ (cl : ComplianceLDLT) (M : TriMesh2D cert.nodes.size cert.tris.size),
      (∀ i j : Fin 3, cl.S i j = (getRat2 cert.compliance.S i.val j.val : ℝ)) ∧
      (∀ i j : Fin 3, cl.C i j = (getRat2 cert.compliance.C i.val j.val : ℝ)) ∧
      M.KinAdmissible cert.toRealUh ∧
      MeshEquilibrated M cert.toRealSigHat ∧
      NoHiddenInteriorEdges M ∧
      (scaleReal cert.shift cert.claimedLDual ≤
        meshDirichletWork M cert.toRealSigHat M.uBar - (1 / 2 : ℝ) * meshCompInner M cl.S cert.toRealSigHat cert.toRealSigHat) ∧
      ((1 / 2 : ℝ) * meshCompInner M cl.S (M.primalStress cl.C cert.toRealUh) (M.primalStress cl.C cert.toRealUh) -
        meshExternalWork M cert.toRealUh ≤ scaleReal cert.shift cert.claimedUPrimal) ∧
      (meshCompInner M cl.S (M.primalStress cl.C cert.toRealUh - cert.toRealSigHat)
        (M.primalStress cl.C cert.toRealUh - cert.toRealSigHat) ≤ scaleReal cert.shift cert.claimedErrorSq) ∧
      (∀ {E : Type*} [AddCommGroup E] [Module ℝ E]
         (mod : ContinuumElasticityModel M cl cert.toRealUh cert.toRealSigHat E),
         let Pi_star := (1 / 2 : ℝ) * mod.cs.normSq mod.σstar - mod.L_star
         scaleReal cert.shift cert.claimedLDual ≤ Pi_star ∧
         Pi_star ≤ scaleReal cert.shift cert.claimedUPrimal ∧
         mod.cs.normSq (mod.σstar - mod.ι (M.primalStress cl.C cert.toRealUh)) ≤
           scaleReal cert.shift cert.claimedErrorSq ∧
         mod.cs.normSq (mod.σstar - mod.ι cert.toRealSigHat) ≤
           scaleReal cert.shift cert.claimedErrorSq) := by
  unfold checkFEMFast2D at hok
  dsimp only at hok
  simp only [Bool.and_eq_true, List.all_eq_true, decide_eq_true_eq] at hok
  rcases hok with ⟨⟨⟨⟨⟨⟨hcomp, hvalid_l⟩, hkin⟩, hequil_l⟩, hrole_l⟩, hnohid⟩, ⟨hL_chk, hU_chk⟩, hE_chk⟩
  rcases checkComplianceRat_sound cert.compliance hcomp with ⟨cl, hS, hC⟩
  have hvalid : ∀ t : Fin cert.tris.size, checkTriValidFast2D cert.nodes cert.tris[t] = true :=
    fun t => hvalid_l t (List.mem_finRange t)
  have hrole : ∀ (t : Fin cert.tris.size) (k : Fin 3), checkHalfEdgeFast2D cert t k = true :=
    fun t k => hrole_l t (List.mem_finRange t) k (List.mem_finRange k)
  let M := cert.toRealMesh hvalid hrole
  have h2pos : (0 : ℝ) < (2 : ℝ) ^ cert.shift := by positivity
  have h2ne : (2 : ℝ) ^ cert.shift ≠ 0 := ne_of_gt h2pos
  have hν_eq : ∀ (t : Fin cert.tris.size) (k : Fin 3) (c : Fin 2),
      (M.tri t).edgeNormal k c =
        ((match c with
          | ⟨0, _⟩ => (triEdgeNormalI cert.nodes cert.tris[t] k).1
          | ⟨1, _⟩ => (triEdgeNormalI cert.nodes cert.tris[t] k).2 : Int) : ℝ) / (2 : ℝ) ^ cert.shift := by
    intro t k c
    unfold TriMesh2D.tri TriGeom.edgeNormal triEdgeNormalI
    dsimp only [M, FEMFastCert2D.toRealMesh]
    fin_cases c <;> simp only [vec2, scaleReal] <;> push_cast <;> field_simp [h2ne]
  have htr_eq : ∀ (t : Fin cert.tris.size) (k j : Fin 3) (c : Fin 2),
      stressTraction (cert.toRealSigHat t j) ((M.tri t).edgeNormal k) c =
        ((match c with
          | ⟨0, _⟩ => (stressTractionI2 (triSigF2 cert.tris[t] j) (triEdgeNormalI cert.nodes cert.tris[t] k)).1
          | ⟨1, _⟩ => (stressTractionI2 (triSigF2 cert.tris[t] j) (triEdgeNormalI cert.nodes cert.tris[t] k)).2 : Int) : ℝ) /
        ((2 : ℝ) ^ cert.shift) ^ 2 := by
    intro t k j c
    unfold stressTraction stressTractionI2 FEMFastCert2D.toRealSigHat
    rw [hν_eq t k 0, hν_eq t k 1]
    fin_cases c <;> simp only [vec2, vec3IGet, scaleReal] <;> push_cast <;> field_simp [h2ne]
  have hkinReal : M.KinAdmissible cert.toRealUh := by
    intro i c hfix
    unfold checkKinAdmissibleFast2D at hkin
    simp only [List.all_eq_true, Bool.and_eq_true] at hkin
    have hi := hkin i (List.mem_finRange i)
    dsimp only [M, FEMFastCert2D.toRealMesh, FEMFastCert2D.toRealUh] at hfix ⊢
    simp only [getNodeF2, i.isLt, ↓reduceDIte] at hfix ⊢
    fin_cases c
    · have h1 := hi.1
      change (if (cert.nodes[i.val]'i.isLt).fixX then decide ((cert.nodes[i.val]'i.isLt).uhX = (cert.nodes[i.val]'i.isLt).uBarX) else true) = true at h1
      simp only [hfix, ↓reduceIte, decide_eq_true_eq] at h1
      simp only [vec2, scaleReal, h1]
    · have h1 := hi.2
      change (if (cert.nodes[i.val]'i.isLt).fixY then decide ((cert.nodes[i.val]'i.isLt).uhY = (cert.nodes[i.val]'i.isLt).uBarY) else true) = true at h1
      simp only [hfix, ↓reduceIte, decide_eq_true_eq] at h1
      simp only [vec2, scaleReal, h1]
  have heqReal : MeshEquilibrated M cert.toRealSigHat := by
    refine ⟨?_, ?_, ?_⟩
    · intro t
      refine (triEquilibrated_iff_div (M.tri t) (ne_of_gt (M.area_pos t)) (cert.toRealSigHat t) (M.body t)).mpr ?_
      intro c
      have heqt := hequil_l t (List.mem_finRange t)
      unfold checkTriEquilFast2D withinTolI at heqt
      rw [hdiv0] at heqt
      simp only [mul_zero, neg_zero, Bool.and_eq_true, decide_eq_true_eq] at heqt
      have hrx0 : ((2 ^ cert.shift : Nat) : Int) *
          (-((stressTractionI2 cert.tris[t].sig0 (triEdgeNormalI cert.nodes cert.tris[t] 0)).1 +
             (stressTractionI2 cert.tris[t].sig1 (triEdgeNormalI cert.nodes cert.tris[t] 1)).1 +
             (stressTractionI2 cert.tris[t].sig2 (triEdgeNormalI cert.nodes cert.tris[t] 2)).1)) +
          triDoubleAreaI cert.nodes cert.tris[t] * cert.tris[t].bx = 0 := by omega
      have hry0 : ((2 ^ cert.shift : Nat) : Int) *
          (-((stressTractionI2 cert.tris[t].sig0 (triEdgeNormalI cert.nodes cert.tris[t] 0)).2 +
             (stressTractionI2 cert.tris[t].sig1 (triEdgeNormalI cert.nodes cert.tris[t] 1)).2 +
             (stressTractionI2 cert.tris[t].sig2 (triEdgeNormalI cert.nodes cert.tris[t] 2)).2)) +
          triDoubleAreaI cert.nodes cert.tris[t] * cert.tris[t].by_ = 0 := by omega
      have hJeq : (M.tri t).doubleArea = (triDoubleAreaI cert.nodes cert.tris[t] : ℝ) / ((2 : ℝ) ^ cert.shift) ^ 2 := by
        unfold TriMesh2D.tri TriGeom.doubleArea triDoubleAreaI
        dsimp only [M, FEMFastCert2D.toRealMesh, triVIdxF2, vec2, scaleReal]
        push_cast; field_simp [h2ne]
      have hJne : (triDoubleAreaI cert.nodes cert.tris[t] : ℝ) ≠ 0 := by
        have hpos : 0 < (M.tri t).doubleArea := M.area_pos t
        rw [hJeq] at hpos
        have h1 : 0 < (triDoubleAreaI cert.nodes cert.tris[t] : ℝ) := by
          have := mul_pos hpos (pow_pos h2pos 2)
          rwa [div_mul_cancel₀ _ (pow_ne_zero 2 h2ne)] at this
        exact ne_of_gt h1
      have hdiv_tr : ∀ c' : Fin 2, triStressDiv (M.tri t) (cert.toRealSigHat t) c' =
          -(∑ k : Fin 3, stressTraction (cert.toRealSigHat t k) ((M.tri t).edgeNormal k) c') / (M.tri t).doubleArea := by
        intro c'; unfold triStressDiv stressTraction
        fin_cases c' <;> simp only [vec2, Fin.sum_univ_three]
      rw [hdiv_tr c, hJeq]
      simp only [Fin.sum_univ_three]
      rw [htr_eq t 0 0 c, htr_eq t 1 1 c, htr_eq t 2 2 c]
      dsimp only [M, FEMFastCert2D.toRealMesh, triSigF2]
      fin_cases c
      · simp only [vec2, scaleReal]
        have hR : ((2 : ℝ) ^ cert.shift) *
            (-(((stressTractionI2 cert.tris[t].sig0 (triEdgeNormalI cert.nodes cert.tris[t] 0)).1 : ℝ) +
               ((stressTractionI2 cert.tris[t].sig1 (triEdgeNormalI cert.nodes cert.tris[t] 1)).1 : ℝ) +
               ((stressTractionI2 cert.tris[t].sig2 (triEdgeNormalI cert.nodes cert.tris[t] 2)).1 : ℝ))) +
            (triDoubleAreaI cert.nodes cert.tris[t] : ℝ) * (cert.tris[t].bx : ℝ) = 0 := by exact_mod_cast hrx0
        field_simp [h2ne, hJne]; linarith
      · simp only [vec2, scaleReal]
        have hR : ((2 : ℝ) ^ cert.shift) *
            (-(((stressTractionI2 cert.tris[t].sig0 (triEdgeNormalI cert.nodes cert.tris[t] 0)).2 : ℝ) +
               ((stressTractionI2 cert.tris[t].sig1 (triEdgeNormalI cert.nodes cert.tris[t] 1)).2 : ℝ) +
               ((stressTractionI2 cert.tris[t].sig2 (triEdgeNormalI cert.nodes cert.tris[t] 2)).2 : ℝ))) +
            (triDoubleAreaI cert.nodes cert.tris[t] : ℝ) * (cert.tris[t].by_ : ℝ) = 0 := by exact_mod_cast hry0
        field_simp [h2ne, hJne]; linarith
    · intro t k t' k' hrole_eq
      have hrf := hrole t k
      dsimp only [M, FEMFastCert2D.toRealMesh] at hrole_eq
      split at hrole_eq
      · cases hrole_eq
      · rename_i mt mk hr
        have ht' : mt = t'.val := by cases hrole_eq; rfl
        have hk' : mk = k'.val := by cases hrole_eq; rfl
        subst ht'; subst hk'
        unfold checkHalfEdgeFast2D at hrf
        dsimp only at hrf
        rw [hr, hjmp0] at hrf
        simp only [Bool.and_eq_true] at hrf
        have h2 := hrf.2
        simp only [t'.isLt, k'.isLt, ↓reduceDIte, Fin.eta] at h2
        split at h2
        · rename_i mt2 mk2 hr'
          change triRoleF2 cert.tris[t'] k' = HalfEdgeRoleFast2D.interior mt2 mk2 at hr'
          simp only [withinTolI, neg_zero, Bool.and_eq_true, decide_eq_true_eq] at h2
          rcases h2 with ⟨⟨⟨⟨⟨⟨⟨⟨hmt2_val, hmk2_val⟩, hvP⟩, hvQ⟩, hmE⟩, hw1⟩, hw2⟩, hw3⟩, hw4⟩
          have hrf' := hrole t' k'
          have hr_bounds : mt2 < cert.tris.size ∧ mk2 < 3 := by
            unfold checkHalfEdgeFast2D at hrf'
            dsimp only at hrf'
            rw [hr'] at hrf'
            simp only [Bool.and_eq_true] at hrf'
            have h2' := hrf'.2
            split at h2'
            · rename_i a1; split at h2'
              · rename_i a2; exact ⟨a1, a2⟩
              · simp at h2'
            · simp at h2'
          refine ⟨?_, Fin.ext hvP, Fin.ext hvQ, Fin.ext hmE, ?_, ?_⟩
          · dsimp only [M, FEMFastCert2D.toRealMesh]
            split
            · rename_i hbad; rw [hr'] at hbad; cases hbad
            · rename_i a b heq_r
              rw [hr'] at heq_r; cases heq_r
              have hmt2 : (⟨mt2, hr_bounds.1⟩ : Fin cert.tris.size) = t := Fin.ext hmt2_val
              have hmk2 : (⟨mk2, hr_bounds.2⟩ : Fin 3) = k := Fin.ext hmk2_val
              simp [hmt2, hmk2]
          · intro c; rw [htr_eq t k _ c, htr_eq t' k' _ c]; fin_cases c <;> dsimp only
            · have hi : (stressTractionI2 (triSigF2 cert.tris[t] (next3 k)) (triEdgeNormalI cert.nodes cert.tris[t] k)).1 +
                  (stressTractionI2 (triSigF2 cert.tris[t'] (prev3 k')) (triEdgeNormalI cert.nodes cert.tris[t'] k')).1 = 0 := by omega
              have hR : ((stressTractionI2 (triSigF2 cert.tris[t] (next3 k)) (triEdgeNormalI cert.nodes cert.tris[t] k)).1 : ℝ) +
                  ((stressTractionI2 (triSigF2 cert.tris[t'] (prev3 k')) (triEdgeNormalI cert.nodes cert.tris[t'] k')).1 : ℝ) = 0 := by exact_mod_cast hi
              rw [← add_div, hR, zero_div]
            · have hi : (stressTractionI2 (triSigF2 cert.tris[t] (next3 k)) (triEdgeNormalI cert.nodes cert.tris[t] k)).2 +
                  (stressTractionI2 (triSigF2 cert.tris[t'] (prev3 k')) (triEdgeNormalI cert.nodes cert.tris[t'] k')).2 = 0 := by omega
              have hR : ((stressTractionI2 (triSigF2 cert.tris[t] (next3 k)) (triEdgeNormalI cert.nodes cert.tris[t] k)).2 : ℝ) +
                  ((stressTractionI2 (triSigF2 cert.tris[t'] (prev3 k')) (triEdgeNormalI cert.nodes cert.tris[t'] k')).2 : ℝ) = 0 := by exact_mod_cast hi
              rw [← add_div, hR, zero_div]
          · intro c; rw [htr_eq t k _ c, htr_eq t' k' _ c]; fin_cases c <;> dsimp only
            · have hi : (stressTractionI2 (triSigF2 cert.tris[t] (prev3 k)) (triEdgeNormalI cert.nodes cert.tris[t] k)).1 +
                  (stressTractionI2 (triSigF2 cert.tris[t'] (next3 k')) (triEdgeNormalI cert.nodes cert.tris[t'] k')).1 = 0 := by omega
              have hR : ((stressTractionI2 (triSigF2 cert.tris[t] (prev3 k)) (triEdgeNormalI cert.nodes cert.tris[t] k)).1 : ℝ) +
                  ((stressTractionI2 (triSigF2 cert.tris[t'] (next3 k')) (triEdgeNormalI cert.nodes cert.tris[t'] k')).1 : ℝ) = 0 := by exact_mod_cast hi
              rw [← add_div, hR, zero_div]
            · have hi : (stressTractionI2 (triSigF2 cert.tris[t] (prev3 k)) (triEdgeNormalI cert.nodes cert.tris[t] k)).2 +
                  (stressTractionI2 (triSigF2 cert.tris[t'] (next3 k')) (triEdgeNormalI cert.nodes cert.tris[t'] k')).2 = 0 := by omega
              have hR : ((stressTractionI2 (triSigF2 cert.tris[t] (prev3 k)) (triEdgeNormalI cert.nodes cert.tris[t] k)).2 : ℝ) +
                  ((stressTractionI2 (triSigF2 cert.tris[t'] (next3 k')) (triEdgeNormalI cert.nodes cert.tris[t'] k')).2 : ℝ) = 0 := by exact_mod_cast hi
              rw [← add_div, hR, zero_div]
        · simp at h2
    · intro t k bcX bcY hrole_eq
      have hrf := hrole t k
      dsimp only [M, FEMFastCert2D.toRealMesh] at hrole_eq
      split at hrole_eq
      · rename_i bX bY hr
        cases hrole_eq
        unfold checkHalfEdgeFast2D at hrf
        dsimp only at hrf
        rw [hr, hjmp0] at hrf
        simp only [Bool.and_eq_true] at hrf
        have hcomp_eq : ∀ (v w : Int),
            withinTolI (v - ((2 ^ cert.shift : Nat) : Int) * w) 0 = true →
            (v : ℝ) / ((2 : ℝ) ^ cert.shift) ^ 2 = scaleReal cert.shift w := by
          intro v w htol
          unfold withinTolI at htol; simp only [neg_zero, Bool.and_eq_true, decide_eq_true_eq] at htol
          have hvi : v = ((2 ^ cert.shift : Nat) : Int) * w := by omega
          have hvR : (v : ℝ) = (2 : ℝ) ^ cert.shift * (w : ℝ) := by
            have : (v : ℝ) = (((2 ^ cert.shift : Nat) : Int) : ℝ) * (w : ℝ) := by exact_mod_cast hvi
            rw [this]; push_cast; rfl
          rw [hvR]; unfold scaleReal; field_simp [h2ne]
        constructor
        · cases bX with
          | dirichlet =>
            have hok := hrf.2.1; simp only [Bool.and_eq_true] at hok
            exact ⟨hok.1.1, hok.1.2, hok.2⟩
          | neumann wP wQ =>
            have hok := hrf.2.1; simp only [Bool.and_eq_true] at hok
            dsimp only [EdgeCompAdmissible, edgeCompBCFast2DToReal]
            rw [htr_eq t k (next3 k) 0, htr_eq t k (prev3 k) 0]
            exact ⟨hcomp_eq _ _ hok.1, hcomp_eq _ _ hok.2⟩
        · cases bY with
          | dirichlet =>
            have hok := hrf.2.2; simp only [Bool.and_eq_true] at hok
            exact ⟨hok.1.1, hok.1.2, hok.2⟩
          | neumann wP wQ =>
            have hok := hrf.2.2; simp only [Bool.and_eq_true] at hok
            dsimp only [EdgeCompAdmissible, edgeCompBCFast2DToReal]
            rw [htr_eq t k (next3 k) 1, htr_eq t k (prev3 k) 1]
            exact ⟨hcomp_eq _ _ hok.1, hcomp_eq _ _ hok.2⟩
      · cases hrole_eq
  have hnohidReal := checkNoHiddenInteriorEdgesFast2D_sound cert hvalid hrole hnohid
  have henerg := compEnergiesFast2D_sound cert cl hS hC hvalid hrole
  have hscale_mono : ∀ a b : Int, a ≤ b → scaleReal cert.shift a ≤ scaleReal cert.shift b := by
    intro a b hab; unfold scaleReal
    exact div_le_div_of_nonneg_right (by exact_mod_cast hab) (le_of_lt h2pos)
  have hL_le : scaleReal cert.shift cert.claimedLDual ≤
      meshDirichletWork M cert.toRealSigHat M.uBar - (1 / 2 : ℝ) * meshCompInner M cl.S cert.toRealSigHat cert.toRealSigHat :=
    le_trans (hscale_mono _ _ hL_chk) henerg.2.1.1
  have hU_le : (1 / 2 : ℝ) * meshCompInner M cl.S (M.primalStress cl.C cert.toRealUh) (M.primalStress cl.C cert.toRealUh) -
      meshExternalWork M cert.toRealUh ≤ scaleReal cert.shift cert.claimedUPrimal :=
    le_trans henerg.1.2 (hscale_mono _ _ hU_chk)
  have hE_le : meshCompInner M cl.S (M.primalStress cl.C cert.toRealUh - cert.toRealSigHat)
      (M.primalStress cl.C cert.toRealUh - cert.toRealSigHat) ≤ scaleReal cert.shift cert.claimedErrorSq :=
    le_trans henerg.2.2.2 (hscale_mono _ _ hE_chk)
  refine ⟨cl, M, hS, hC, hkinReal, heqReal, hnohidReal, hL_le, hU_le, hE_le, ?_⟩
  intro E _ _ mod
  have hps := mesh_prager_synge_continuum_certification M cl cert.toRealUh cert.toRealSigHat hkinReal heqReal mod
  exact ⟨le_trans hL_le hps.2.2.2.2.1, le_trans hps.2.2.2.2.2.1 hU_le,
         le_trans hps.2.2.1 hE_le, le_trans hps.2.2.2.1 hE_le⟩

/-! ### 4. Fast Bounded-Bit 3D Tetrahedral $P_1$ Continuum FEM Verifier (`FEMFastCert3D`) -/

abbrev Vec3DI := Int × Int × Int
abbrev Voigt6I := Int × Int × Int × Int × Int × Int

def voigt6IGet (v : Voigt6I) : Fin 6 → Int
  | ⟨0, _⟩ => v.1
  | ⟨1, _⟩ => v.2.1
  | ⟨2, _⟩ => v.2.2.1
  | ⟨3, _⟩ => v.2.2.2.1
  | ⟨4, _⟩ => v.2.2.2.2.1
  | ⟨5, _⟩ => v.2.2.2.2.2

/-- Exact $6 \times 6$ $LDL^\top$ rational compliance certificate for 3D linear elasticity. -/
structure Compliance3DRat where
  S : Array (Array ℚ)
  C : Array (Array ℚ)
  L : Array (Array ℚ)
  d : Array ℚ
  deriving Repr

def checkCompliance3DRat (comp : Compliance3DRat) : Bool :=
  (List.finRange 6).all (fun k => decide (0 < getRat comp.d k.val)) &&
  (List.finRange 6).all (fun k => decide (getRat2 comp.L k.val k.val = 1)) &&
  (List.finRange 6).all (fun i =>
    (List.finRange 6).all (fun j =>
      if i.val < j.val then decide (getRat2 comp.L i.val j.val = 0) else true)) &&
  (List.finRange 6).all (fun i =>
    (List.finRange 6).all (fun j =>
      decide (getRat2 comp.S i.val j.val =
        sumFinRat 6 (fun k => getRat comp.d k.val * getRat2 comp.L i.val k.val * getRat2 comp.L j.val k.val)))) &&
  (List.finRange 6).all (fun i =>
    (List.finRange 6).all (fun j =>
      decide (sumFinRat 6 (fun k => getRat2 comp.C i.val k.val * getRat2 comp.S k.val j.val) =
        if i = j then 1 else 0)))

/-- **Theorem 6.9 (`checkCompliance3DRat_sound`):**
Exact soundness of $6 \times 6$ 3D compliance certificate checking over `ℝ`. -/
theorem checkCompliance3DRat_sound (comp : Compliance3DRat)
    (hok : checkCompliance3DRat comp = true) :
    ∃ cl : ComplianceLDLT3D,
      (∀ i j : Fin 6, cl.S i j = (getRat2 comp.S i.val j.val : ℝ)) ∧
      (∀ i j : Fin 6, cl.C i j = (getRat2 comp.C i.val j.val : ℝ)) := by
  unfold checkCompliance3DRat at hok
  simp only [Bool.and_eq_true, List.all_eq_true, decide_eq_true_eq] at hok
  rcases hok with ⟨⟨⟨⟨hd, hdiag⟩, hlow⟩, hS⟩, hCS⟩
  refine ⟨{
    S := fun i j => (getRat2 comp.S i.val j.val : ℝ)
    C := fun i j => (getRat2 comp.C i.val j.val : ℝ)
    L := fun i j => (getRat2 comp.L i.val j.val : ℝ)
    d := fun k => (getRat comp.d k.val : ℝ)
    d_pos := fun k => by exact_mod_cast (hd k (List.mem_finRange k))
    L_diag := fun k => by exact_mod_cast (hdiag k (List.mem_finRange k))
    L_lower := fun i j hij => by
      have h := hlow i (List.mem_finRange i) j (List.mem_finRange j)
      simp only [hij, ↓reduceIte, decide_eq_true_eq] at h
      exact_mod_cast h
    S_eq_LDLT := fun i j => by
      have h := hS i (List.mem_finRange i) j (List.mem_finRange j)
      have hR : (getRat2 comp.S i.val j.val : ℝ) =
          ((sumFinRat 6 (fun k => getRat comp.d k.val * getRat2 comp.L i.val k.val * getRat2 comp.L j.val k.val) : ℚ) : ℝ) := by
        exact_mod_cast h
      rw [hR, sumFinRat_cast]
      apply Finset.sum_congr rfl; intro k _; push_cast; rfl
    CS_eq_I := fun i j => by
      have h := hCS i (List.mem_finRange i) j (List.mem_finRange j)
      have hR : ((sumFinRat 6 (fun k => getRat2 comp.C i.val k.val * getRat2 comp.S k.val j.val) : ℚ) : ℝ) =
          ((if i = j then (1 : ℚ) else 0 : ℚ) : ℝ) := congrArg (Rat.cast (K := ℝ)) h
      rw [sumFinRat_cast] at hR
      have hsum : (∑ k : Fin 6, (getRat2 comp.C i.val k.val : ℝ) * (getRat2 comp.S k.val j.val : ℝ)) =
          (∑ k : Fin 6, ((getRat2 comp.C i.val k.val * getRat2 comp.S k.val j.val : ℚ) : ℝ)) := by
        apply Finset.sum_congr rfl; intro k _; push_cast; rfl
      rw [hsum, hR]
      split_ifs <;> norm_num
  }, fun _ _ => rfl, fun _ _ => rfl⟩

structure NodeFast3D where
  x : Int
  y : Int
  z : Int
  fixX : Bool
  fixY : Bool
  fixZ : Bool
  uBarX : Int
  uBarY : Int
  uBarZ : Int
  uhX : Int
  uhY : Int
  uhZ : Int
  deriving Repr

inductive FaceCompBCFast3D
  | dirichlet : FaceCompBCFast3D
  | neumann (w0 w1 w2 : Int) : FaceCompBCFast3D
  deriving Repr, BEq

inductive HalfFaceRoleFast3D
  | interior (mateT mateF p0 p1 p2 : Nat) : HalfFaceRoleFast3D
  | boundary (bcX bcY bcZ : FaceCompBCFast3D) : HalfFaceRoleFast3D
  deriving Repr, BEq

structure TetFast3D where
  v0 : Nat
  v1 : Nat
  v2 : Nat
  v3 : Nat
  bx : Int
  by_ : Int
  bz : Int
  role0 : HalfFaceRoleFast3D
  role1 : HalfFaceRoleFast3D
  role2 : HalfFaceRoleFast3D
  role3 : HalfFaceRoleFast3D
  sig0 : Voigt6I
  sig1 : Voigt6I
  sig2 : Voigt6I
  sig3 : Voigt6I
  deriving Repr

/-- Bounded-bit fixed-scale 3D tetrahedral continuum FEM certificate (`continuum-fem-3d.v1`).
Supports both exact equilibrium (`divTol = 0, jmpTol = 0`) and certified bounded-residual
quantized equilibrium (`divTol, jmpTol ≥ 0`). -/
structure FEMFastCert3D where
  shift : Nat
  compliance : Compliance3DRat
  nodes : Array NodeFast3D
  tets : Array TetFast3D
  divTol : Int
  jmpTol : Int
  claimedLDual : Int
  claimedUPrimal : Int
  claimedErrorSq : Int
  deriving Repr

def tetVIdxF3 (t : TetFast3D) : Fin 4 → Nat
  | ⟨0, _⟩ => t.v0 | ⟨1, _⟩ => t.v1 | ⟨2, _⟩ => t.v2 | ⟨3, _⟩ => t.v3

def tetRoleF3 (t : TetFast3D) : Fin 4 → HalfFaceRoleFast3D
  | ⟨0, _⟩ => t.role0 | ⟨1, _⟩ => t.role1 | ⟨2, _⟩ => t.role2 | ⟨3, _⟩ => t.role3

def tetSigF3 (t : TetFast3D) : Fin 4 → Voigt6I
  | ⟨0, _⟩ => t.sig0 | ⟨1, _⟩ => t.sig1 | ⟨2, _⟩ => t.sig2 | ⟨3, _⟩ => t.sig3

def getNodeF3 (nodes : Array NodeFast3D) (idx : Nat) : NodeFast3D :=
  if h : idx < nodes.size then nodes[idx]
  else { x := 0, y := 0, z := 0, fixX := false, fixY := false, fixZ := false,
         uBarX := 0, uBarY := 0, uBarZ := 0, uhX := 0, uhY := 0, uhZ := 0 }

def sub3I (a b : Vec3DI) : Vec3DI := (a.1 - b.1, a.2.1 - b.2.1, a.2.2 - b.2.2)
def dot3I (a b : Vec3DI) : Int := a.1 * b.1 + a.2.1 * b.2.1 + a.2.2 * b.2.2
def cross3I (a b : Vec3DI) : Vec3DI :=
  (a.2.1 * b.2.2 - a.2.2 * b.2.1, a.2.2 * b.1 - a.1 * b.2.2, a.1 * b.2.1 - a.2.1 * b.1)

def nodeCoordI3 (nd : NodeFast3D) : Vec3DI := (nd.x, nd.y, nd.z)

def tetSixVolI (nodes : Array NodeFast3D) (t : TetFast3D) : Int :=
  let p0 := nodeCoordI3 (getNodeF3 nodes t.v0)
  let p1 := nodeCoordI3 (getNodeF3 nodes t.v1)
  let p2 := nodeCoordI3 (getNodeF3 nodes t.v2)
  let p3 := nodeCoordI3 (getNodeF3 nodes t.v3)
  dot3I (sub3I p1 p0) (cross3I (sub3I p2 p0) (sub3I p3 p0))

def tetFaceNormalI (nodes : Array NodeFast3D) (t : TetFast3D) (f : Fin 4) : Vec3DI :=
  let a := nodeCoordI3 (getNodeF3 nodes (tetVIdxF3 t (tetFaceVerts f 0)))
  let b := nodeCoordI3 (getNodeF3 nodes (tetVIdxF3 t (tetFaceVerts f 1)))
  let c := nodeCoordI3 (getNodeF3 nodes (tetVIdxF3 t (tetFaceVerts f 2)))
  cross3I (sub3I b a) (sub3I c a)

def stressTractionI3 (σ : Voigt6I) (ν : Vec3DI) : Vec3DI :=
  let s0 := σ.1; let s1 := σ.2.1; let s2 := σ.2.2.1
  let s3 := σ.2.2.2.1; let s4 := σ.2.2.2.2.1; let s5 := σ.2.2.2.2.2
  (s0 * ν.1 + s5 * ν.2.1 + s4 * ν.2.2,
   s5 * ν.1 + s1 * ν.2.1 + s3 * ν.2.2,
   s4 * ν.1 + s3 * ν.2.1 + s2 * ν.2.2)

def checkTetEquilFast3D (S : Nat) (divTol : Int) (nodes : Array NodeFast3D) (t : TetFast3D) : Bool :=
  let V6 := tetSixVolI nodes t
  let t0 := stressTractionI3 t.sig0 (tetFaceNormalI nodes t 0)
  let t1 := stressTractionI3 t.sig1 (tetFaceNormalI nodes t 1)
  let t2 := stressTractionI3 t.sig2 (tetFaceNormalI nodes t 2)
  let t3 := stressTractionI3 t.sig3 (tetFaceNormalI nodes t 3)
  let scale : Int := (2 ^ S : Nat)
  let rx := scale * (-(t0.1 + t1.1 + t2.1 + t3.1)) + V6 * t.bx
  let ry := scale * (-(t0.2.1 + t1.2.1 + t2.2.1 + t3.2.1)) + V6 * t.by_
  let rz := scale * (-(t0.2.2 + t1.2.2 + t2.2.2 + t3.2.2)) + V6 * t.bz
  let lim := V6 * divTol
  decide (0 ≤ divTol) && withinTolI rx lim && withinTolI ry lim && withinTolI rz lim

def checkTetValidFast3D (nodes : Array NodeFast3D) (t : TetFast3D) : Bool :=
  decide (t.v0 < nodes.size) && decide (t.v1 < nodes.size) &&
  decide (t.v2 < nodes.size) && decide (t.v3 < nodes.size) &&
  decide (0 < tetSixVolI nodes t)

def checkKinAdmissibleFast3D (nodes : Array NodeFast3D) : Bool :=
  (List.finRange nodes.size).all (fun i =>
    let nd := nodes[i]
    (if nd.fixX then decide (nd.uhX = nd.uBarX) else true) &&
    (if nd.fixY then decide (nd.uhY = nd.uBarY) else true) &&
    (if nd.fixZ then decide (nd.uhZ = nd.uBarZ) else true))

def checkHomogeneousDirichletFast3D (nodes : Array NodeFast3D) : Bool :=
  (List.finRange nodes.size).all (fun i =>
    let nd := nodes[i]
    (if nd.fixX then decide (nd.uBarX = 0) else true) &&
    (if nd.fixY then decide (nd.uBarY = 0) else true) &&
    (if nd.fixZ then decide (nd.uBarZ = 0) else true))

def checkHalfFaceFast3D (cert : FEMFastCert3D) (t : Fin cert.tets.size) (f : Fin 4) : Bool :=
  let tet := cert.tets[t]
  let ν := tetFaceNormalI cert.nodes tet f
  let tr0 := stressTractionI3 (tetSigF3 tet (tetFaceVerts f 0)) ν
  let tr1 := stressTractionI3 (tetSigF3 tet (tetFaceVerts f 1)) ν
  let tr2 := stressTractionI3 (tetSigF3 tet (tetFaceVerts f 2)) ν
  let scale2 : Int := (2 ^ (2 * cert.shift) : Nat)
  let tol := cert.jmpTol
  decide (0 ≤ tol) &&
  match tetRoleF3 tet f with
  | .interior mt mf p0 p1 p2 =>
    if hmt : mt < cert.tets.size then
      if hmf : mf < 4 then
        if hp0 : p0 < 3 then
          if hp1 : p1 < 3 then
            if hp2 : p2 < 3 then
              let t' : Fin cert.tets.size := ⟨mt, hmt⟩
              let f' : Fin 4 := ⟨mf, hmf⟩
              let q0 : Fin 3 := ⟨p0, hp0⟩
              let q1 : Fin 3 := ⟨p1, hp1⟩
              let q2 : Fin 3 := ⟨p2, hp2⟩
              let tet' := cert.tets[t']
              match tetRoleF3 tet' f' with
              | .interior mt2 mf2 _ _ _ =>
                let ν' := tetFaceNormalI cert.nodes tet' f'
                let tr0' := stressTractionI3 (tetSigF3 tet' (tetFaceVerts f' q0)) ν'
                let tr1' := stressTractionI3 (tetSigF3 tet' (tetFaceVerts f' q1)) ν'
                let tr2' := stressTractionI3 (tetSigF3 tet' (tetFaceVerts f' q2)) ν'
                decide (mt2 = t.val) && decide (mf2 = f.val) &&
                isOddPerm3Nat p0 p1 p2 &&
                decide (tetVIdxF3 tet (tetFaceVerts f 0) = tetVIdxF3 tet' (tetFaceVerts f' q0)) &&
                decide (tetVIdxF3 tet (tetFaceVerts f 1) = tetVIdxF3 tet' (tetFaceVerts f' q1)) &&
                decide (tetVIdxF3 tet (tetFaceVerts f 2) = tetVIdxF3 tet' (tetFaceVerts f' q2)) &&
                withinTolI (tr0.1 + tr0'.1) tol && withinTolI (tr0.2.1 + tr0'.2.1) tol && withinTolI (tr0.2.2 + tr0'.2.2) tol &&
                withinTolI (tr1.1 + tr1'.1) tol && withinTolI (tr1.2.1 + tr1'.2.1) tol && withinTolI (tr1.2.2 + tr1'.2.2) tol &&
                withinTolI (tr2.1 + tr2'.1) tol && withinTolI (tr2.2.1 + tr2'.2.1) tol && withinTolI (tr2.2.2 + tr2'.2.2) tol
              | .boundary _ _ _ => false
            else false
          else false
        else false
      else false
    else false
  | .boundary bcX bcY bcZ =>
    let n0 := getNodeF3 cert.nodes (tetVIdxF3 tet (tetFaceVerts f 0))
    let n1 := getNodeF3 cert.nodes (tetVIdxF3 tet (tetFaceVerts f 1))
    let n2 := getNodeF3 cert.nodes (tetVIdxF3 tet (tetFaceVerts f 2))
    let okX := match bcX with
      | .dirichlet => n0.fixX && n1.fixX && n2.fixX
      | .neumann w0 w1 w2 =>
        withinTolI (tr0.1 - scale2 * w0) tol && withinTolI (tr1.1 - scale2 * w1) tol && withinTolI (tr2.1 - scale2 * w2) tol
    let okY := match bcY with
      | .dirichlet => n0.fixY && n1.fixY && n2.fixY
      | .neumann w0 w1 w2 =>
        withinTolI (tr0.2.1 - scale2 * w0) tol && withinTolI (tr1.2.1 - scale2 * w1) tol && withinTolI (tr2.2.1 - scale2 * w2) tol
    let okZ := match bcZ with
      | .dirichlet => n0.fixZ && n1.fixZ && n2.fixZ
      | .neumann w0 w1 w2 =>
        withinTolI (tr0.2.2 - scale2 * w0) tol && withinTolI (tr1.2.2 - scale2 * w1) tol && withinTolI (tr2.2.2 - scale2 * w2) tol
    okX && okY && okZ

/-- Sort 3 vertex indices into canonical triple `(a ≤ b ≤ c)` for $O(m)$ face-bucket hashing. -/
def sort3Nat (a b c : Nat) : Nat × Nat × Nat :=
  let (x, y) := if a ≤ b then (a, b) else (b, a)
  if y ≤ c then (x, y, c)
  else if x ≤ c then (x, c, y)
  else (c, x, y)

lemma sort3Nat_fst_le (a b c : Nat) : (sort3Nat a b c).1 ≤ a := by
  unfold sort3Nat
  by_cases h : a ≤ b <;> simp only [h, ↓reduceIte] <;> split_ifs <;> omega

lemma sort3Nat_perm (a b c : Nat) :
    sort3Nat a c b = sort3Nat a b c ∧
    sort3Nat b a c = sort3Nat a b c ∧
    sort3Nat b c a = sort3Nat a b c ∧
    sort3Nat c a b = sort3Nat a b c ∧
    sort3Nat c b a = sort3Nat a b c := by
  have h : ∀ x y z : Nat, sort3Nat x y z =
      (min (min x y) z, x + y + z - min (min x y) z - max (max x y) z, max (max x y) z) := by
    intro x y z; unfold sort3Nat
    by_cases h1 : x ≤ y <;> simp only [h1, ↓reduceIte] <;> split_ifs <;> ext <;> dsimp <;> omega
  simp only [h]
  refine ⟨?_, ?_, ?_, ?_, ?_⟩ <;> ext <;> dsimp <;> omega

/-- Topological anti-tampering predicate for 3D tetrahedral meshes: no half-face labeled `.boundary`
may share its unordered 3-vertex set `{a, b, c}` with any other half-face `(t', f')`. -/
def NoHiddenInteriorFaces3D {n m : Nat} (M : TetMesh3D n m) : Prop :=
  ∀ (t t' : Fin m) (f f' : Fin 4) (bcX bcY bcZ : FaceCompBC3D),
    M.role t f = .boundary bcX bcY bcZ →
    (t ≠ t' ∨ f ≠ f') →
    sort3Nat (M.vIdx t (tetFaceVerts f 0)).val (M.vIdx t (tetFaceVerts f 1)).val (M.vIdx t (tetFaceVerts f 2)).val ≠
    sort3Nat (M.vIdx t' (tetFaceVerts f' 0)).val (M.vIdx t' (tetFaceVerts f' 1)).val (M.vIdx t' (tetFaceVerts f' 2)).val

/-- `O(m)` vertex-bucketed hidden-interior-face checker for 3D tetrahedral meshes. -/
def buildHalfFaceBucketsFast3D (cert : FEMFastCert3D) : Array (List (Nat × Nat × Nat × Nat)) :=
  (List.finRange cert.tets.size).foldl (fun acc t =>
    (List.finRange 4).foldl (fun acc' f =>
      let a := tetVIdxF3 cert.tets[t] (tetFaceVerts f 0)
      let b := tetVIdxF3 cert.tets[t] (tetFaceVerts f 1)
      let c := tetVIdxF3 cert.tets[t] (tetFaceVerts f 2)
      let (vMin, vMid, vMax) := sort3Nat a b c
      if h : vMin < acc'.size then
        acc'.set vMin ((vMid, vMax, t.val, f.val) :: acc'[vMin]) h
      else acc') acc) (Array.replicate cert.nodes.size [])

def checkNoHiddenInteriorFacesFast3D (cert : FEMFastCert3D) : Bool :=
  let buckets := buildHalfFaceBucketsFast3D cert
  (List.finRange cert.tets.size).all (fun t =>
    (List.finRange 4).all (fun f =>
      match tetRoleF3 cert.tets[t] f with
      | .interior _ _ _ _ _ => true
      | .boundary _ _ _ =>
        let a := tetVIdxF3 cert.tets[t] (tetFaceVerts f 0)
        let b := tetVIdxF3 cert.tets[t] (tetFaceVerts f 1)
        let c := tetVIdxF3 cert.tets[t] (tetFaceVerts f 2)
        let (vMin, vMid, vMax) := sort3Nat a b c
        if h : vMin < buckets.size then
          (buckets[vMin]).all (fun entry =>
            let (m', x', t', f') := entry
            if decide (t.val = t') && decide (f.val = f') then true
            else !(decide (vMid = m') && decide (vMax = x')))
        else false))

/-- Outward-rounded $6 \times 6$ bilinear form and mat-vec in `FixIv` using `sumFinIv`. -/
def bilin6Iv (S : Nat) (M : Fin 6 → Fin 6 → FixIv) (σ τ : Fin 6 → FixIv) : FixIv :=
  sumFinIv 6 (fun i => sumFinIv 6 (fun j => ((σ i).mul S (M i j)).mul S (τ j)))

def matVec6Iv (S : Nat) (M : Fin 6 → Fin 6 → FixIv) (v : Fin 6 → FixIv) : Fin 6 → FixIv :=
  fun i => sumFinIv 6 (fun j => (M i j).mul S (v j))

private lemma matVec6Iv_sound (S : Nat) {M_iv : Fin 6 → Fin 6 → FixIv} {M : Mat6}
    {v_iv : Fin 6 → FixIv} {v : Voigt6}
    (hM : ∀ i j, (M_iv i j).Contains S (M i j))
    (hv : ∀ j, (v_iv j).Contains S (v j)) (i : Fin 6) :
    (matVec6Iv S M_iv v_iv i).Contains S (matVec6 M v i) := by
  unfold matVec6Iv matVec6
  exact sumFinIv_sound S 6 _ _ (fun j => fixIv_mul_sound S (hM i j) (hv j))

private lemma bilin6Iv_sound (S : Nat) {M_iv : Fin 6 → Fin 6 → FixIv} {M : Mat6}
    {σ_iv τ_iv : Fin 6 → FixIv} {σ τ : Voigt6}
    (hM : ∀ i j, (M_iv i j).Contains S (M i j))
    (hσ : ∀ i, (σ_iv i).Contains S (σ i))
    (hτ : ∀ j, (τ_iv j).Contains S (τ j)) :
    (bilin6Iv S M_iv σ_iv τ_iv).Contains S (bilin6 M σ τ) := by
  unfold bilin6Iv bilin6
  exact sumFinIv_sound S 6 _ _ (fun i =>
    sumFinIv_sound S 6 _ _ (fun j =>
      fixIv_mul_sound S (fixIv_mul_sound S (hσ i) (hM i j)) (hτ j)))

/-- Outward-rounded interval for `1 / sixVol_real` at binary shift `S`. -/
def invSixVolIv (S : Nat) (V6_int : Int) : FixIv :=
  if 0 < V6_int then
    let num : Int := ((2 ^ (4 * S) : Nat) : Int)
    ⟨divFloor num V6_int.toNat, divCeil num V6_int.toNat⟩
  else FixIv.exact 0

private lemma invSixVolIv_sound (S : Nat) {V6_int : Int} (hV6 : 0 < V6_int) :
    (invSixVolIv S V6_int).Contains S (1 / ((V6_int : ℝ) / ((2 : ℝ) ^ S) ^ 3)) := by
  have h2pos : (0 : ℝ) < (2 : ℝ) ^ S := by positivity
  have h2ne : (2 : ℝ) ^ S ≠ 0 := ne_of_gt h2pos
  have hVnat : 0 < V6_int.toNat := by omega
  have hVcast : ((V6_int.toNat : Nat) : ℝ) = (V6_int : ℝ) := by
    have : (V6_int.toNat : Int) = V6_int := Int.toNat_of_nonneg (le_of_lt hV6)
    exact_mod_cast this
  have hVposR : (0 : ℝ) < (V6_int : ℝ) := by exact_mod_cast hV6
  have hVne : (V6_int : ℝ) ≠ 0 := ne_of_gt hVposR
  unfold invSixVolIv FixIv.Contains scaleReal
  simp only [hV6, ↓reduceIte]
  have hfl := divFloor_le_real ((2 ^ (4 * S) : Nat) : Int) hVnat
  have hcl := real_le_divCeil ((2 ^ (4 * S) : Nat) : Int) hVnat
  rw [hVcast] at hfl hcl
  have hpow : ((((2 ^ (4 * S) : Nat) : Int) : ℝ)) = ((2 : ℝ) ^ S) ^ 4 := by
    push_cast; rw [pow_mul']
  rw [hpow] at hfl hcl
  have hgoal : (((2 : ℝ) ^ S) ^ 4 / (V6_int : ℝ)) / (2 : ℝ) ^ S = 1 / ((V6_int : ℝ) / ((2 : ℝ) ^ S) ^ 3) := by
    field_simp [h2ne, hVne]
  constructor
  · exact le_trans (div_le_div_of_nonneg_right hfl (le_of_lt h2pos)) (le_of_eq hgoal)
  · exact le_trans (le_of_eq hgoal.symm) (div_le_div_of_nonneg_right hcl (le_of_lt h2pos))

/-- Outward-rounded interval for `sixVol_real / 120 = vol_real / 20`. -/
def tetVolDiv120Iv (S : Nat) (V6_int : Int) : FixIv :=
  let den : Nat := 120 * (2 ^ (2 * S))
  ⟨divFloor V6_int den, divCeil V6_int den⟩

private lemma tetVolDiv120Iv_sound (S : Nat) (V6_int : Int) :
    (tetVolDiv120Iv S V6_int).Contains S (((V6_int : ℝ) / ((2 : ℝ) ^ S) ^ 3) / 6 / 20) := by
  have h2pos : (0 : ℝ) < (2 : ℝ) ^ S := by positivity
  have h2ne : (2 : ℝ) ^ S ≠ 0 := ne_of_gt h2pos
  have hdpos : 0 < 120 * (2 ^ (2 * S)) := by positivity
  unfold tetVolDiv120Iv FixIv.Contains scaleReal
  have hfl := divFloor_le_real V6_int hdpos
  have hcl := real_le_divCeil V6_int hdpos
  have hden : ((120 * 2 ^ (2 * S) : Nat) : ℝ) = 120 * ((2 : ℝ) ^ S) ^ 2 := by
    push_cast; rw [pow_mul']
  rw [hden] at hfl hcl
  have hgoal : ((V6_int : ℝ) / (120 * ((2 : ℝ) ^ S) ^ 2)) / (2 : ℝ) ^ S =
      ((V6_int : ℝ) / ((2 : ℝ) ^ S) ^ 3) / 6 / 20 := by
    field_simp [h2ne]; ring
  constructor
  · exact le_trans (div_le_div_of_nonneg_right hfl (le_of_lt h2pos)) (le_of_eq hgoal)
  · exact le_trans (le_of_eq hgoal.symm) (div_le_div_of_nonneg_right hcl (le_of_lt h2pos))

/-- Outward-rounded interval for `sixVol_real / 24 = vol_real / 4`. -/
def tetVolDiv24Iv (S : Nat) (V6_int : Int) : FixIv :=
  let den : Nat := 24 * (2 ^ (2 * S))
  ⟨divFloor V6_int den, divCeil V6_int den⟩

private lemma tetVolDiv24Iv_sound (S : Nat) (V6_int : Int) :
    (tetVolDiv24Iv S V6_int).Contains S (((V6_int : ℝ) / ((2 : ℝ) ^ S) ^ 3) / 6 / 4) := by
  have h2pos : (0 : ℝ) < (2 : ℝ) ^ S := by positivity
  have h2ne : (2 : ℝ) ^ S ≠ 0 := ne_of_gt h2pos
  have hdpos : 0 < 24 * (2 ^ (2 * S)) := by positivity
  unfold tetVolDiv24Iv FixIv.Contains scaleReal
  have hfl := divFloor_le_real V6_int hdpos
  have hcl := real_le_divCeil V6_int hdpos
  have hden : ((24 * 2 ^ (2 * S) : Nat) : ℝ) = 24 * ((2 : ℝ) ^ S) ^ 2 := by
    push_cast; rw [pow_mul']
  rw [hden] at hfl hcl
  have hgoal : ((V6_int : ℝ) / (24 * ((2 : ℝ) ^ S) ^ 2)) / (2 : ℝ) ^ S =
      ((V6_int : ℝ) / ((2 : ℝ) ^ S) ^ 3) / 6 / 4 := by
    field_simp [h2ne]; ring
  constructor
  · exact le_trans (div_le_div_of_nonneg_right hfl (le_of_lt h2pos)) (le_of_eq hgoal)
  · exact le_trans (le_of_eq hgoal.symm) (div_le_div_of_nonneg_right hcl (le_of_lt h2pos))

/-- Constant $P_1$ primal stress `σ_h = C ε(u_h)` on tetrahedron `t` in `FixIv`. -/
def primalStressIv3D (S : Nat) (C_iv : Fin 6 → Fin 6 → FixIv) (nodes : Array NodeFast3D)
    (t : TetFast3D) : Fin 6 → FixIv :=
  let V6 := tetSixVolI nodes t
  let invV6 := invSixVolIv S V6
  let n0 := tetFaceNormalI nodes t 0
  let n1 := tetFaceNormalI nodes t 1
  let n2 := tetFaceNormalI nodes t 2
  let n3 := tetFaceNormalI nodes t 3
  let u0 := getNodeF3 nodes t.v0
  let u1 := getNodeF3 nodes t.v1
  let u2 := getNodeF3 nodes t.v2
  let u3 := getNodeF3 nodes t.v3
  let D2 : Nat := 2 ^ (2 * S)
  let sumProd (getU : NodeFast3D → Int) (getN : Vec3DI → Int) : FixIv :=
    let num := -(getU u0 * getN n0 + getU u1 * getN n1 + getU u2 * getN n2 + getU u3 * getN n3)
    (FixIv.divNat (FixIv.exact num) D2).mul S invV6
  let exx := sumProd (·.uhX) (·.1)
  let eyy := sumProd (·.uhY) (·.2.1)
  let ezz := sumProd (·.uhZ) (·.2.2)
  let gyz := (sumProd (·.uhY) (·.2.2)).add (sumProd (·.uhZ) (·.2.1))
  let gxz := (sumProd (·.uhX) (·.2.2)).add (sumProd (·.uhZ) (·.1))
  let gxy := (sumProd (·.uhX) (·.2.1)).add (sumProd (·.uhY) (·.1))
  let eps : Fin 6 → FixIv
    | ⟨0, _⟩ => exx | ⟨1, _⟩ => eyy | ⟨2, _⟩ => ezz
    | ⟨3, _⟩ => gyz | ⟨4, _⟩ => gxz | ⟨5, _⟩ => gxy
  matVec6Iv S C_iv eps

def tetCompInnerIv3D (S : Nat) (S_iv : Fin 6 → Fin 6 → FixIv) (V6_int : Int)
    (σ τ : Fin 4 → Fin 6 → FixIv) : FixIv :=
  let vol120 := tetVolDiv120Iv S V6_int
  let diag := (((bilin6Iv S S_iv (σ 0) (τ 0)).add (bilin6Iv S S_iv (σ 1) (τ 1))).add
    (bilin6Iv S S_iv (σ 2) (τ 2))).add (bilin6Iv S S_iv (σ 3) (τ 3))
  let sSig : Fin 6 → FixIv := fun c => (((σ 0 c).add (σ 1 c)).add (σ 2 c)).add (σ 3 c)
  let sTau : Fin 6 → FixIv := fun c => (((τ 0 c).add (τ 1 c)).add (τ 2 c)).add (τ 3 c)
  vol120.mul S (diag.add (bilin6Iv S S_iv sSig sTau))

private def faceWorkIv3D (w0 w1 w2 v0 v1 v2 : Int) (denShift : Nat) : FixIv :=
  let num : Int := 2 * (w0 * v0 + w1 * v1 + w2 * v2) +
    (w0 * v1 + w1 * v0 + w1 * v2 + w2 * v1 + w2 * v0 + w0 * v2)
  FixIv.divNat (FixIv.exact num) (24 * (2 ^ denShift))

private def tetEnergiesStep3D (cert : FEMFastCert3D)
    (S_iv C_iv : Fin 6 → Fin 6 → FixIv) (t : Fin cert.tets.size) : FixIv × FixIv × FixIv :=
  let S := cert.shift
  let D : Nat := 2 ^ S
  let tet := cert.tets[t]
  let V6 := tetSixVolI cert.nodes tet
  let sigH0 := primalStressIv3D S C_iv cert.nodes tet
  let sigH : Fin 4 → Fin 6 → FixIv := fun _ => sigH0
  let sigHat : Fin 4 → Fin 6 → FixIv := fun i c => FixIv.exact (voigt6IGet (tetSigF3 tet i) c)
  let sigDiff : Fin 4 → Fin 6 → FixIv := fun i c => (sigH i c).sub (sigHat i c)
  let eH := tetCompInnerIv3D S S_iv V6 sigH sigH
  let eHat := tetCompInnerIv3D S S_iv V6 sigHat sigHat
  let eDiff := tetCompInnerIv3D S S_iv V6 sigDiff sigDiff
  let u0 := getNodeF3 cert.nodes tet.v0
  let u1 := getNodeF3 cert.nodes tet.v1
  let u2 := getNodeF3 cert.nodes tet.v2
  let u3 := getNodeF3 cert.nodes tet.v3
  let bwNum : Int :=
    tet.bx * (u0.uhX + u1.uhX + u2.uhX + u3.uhX) +
    tet.by_ * (u0.uhY + u1.uhY + u2.uhY + u3.uhY) +
    tet.bz * (u0.uhZ + u1.uhZ + u2.uhZ + u3.uhZ)
  let bWork := (tetVolDiv24Iv S V6).mul S (FixIv.divNat (FixIv.exact bwNum) D)
  let (nWork, dWork) := (List.finRange 4).foldl (fun (nw, dw) f =>
    match tetRoleF3 tet f with
    | .interior _ _ _ _ _ => (nw, dw)
    | .boundary bcX bcY bcZ =>
      let n0 := getNodeF3 cert.nodes (tetVIdxF3 tet (tetFaceVerts f 0))
      let n1 := getNodeF3 cert.nodes (tetVIdxF3 tet (tetFaceVerts f 1))
      let n2 := getNodeF3 cert.nodes (tetVIdxF3 tet (tetFaceVerts f 2))
      let ν := tetFaceNormalI cert.nodes tet f
      let tr0 := stressTractionI3 (tetSigF3 tet (tetFaceVerts f 0)) ν
      let tr1 := stressTractionI3 (tetSigF3 tet (tetFaceVerts f 1)) ν
      let tr2 := stressTractionI3 (tetSigF3 tet (tetFaceVerts f 2)) ν
      let nwX := match bcX with | .dirichlet => FixIv.exact 0 | .neumann w0 w1 w2 => faceWorkIv3D w0 w1 w2 n0.uhX n1.uhX n2.uhX S
      let nwY := match bcY with | .dirichlet => FixIv.exact 0 | .neumann w0 w1 w2 => faceWorkIv3D w0 w1 w2 n0.uhY n1.uhY n2.uhY S
      let nwZ := match bcZ with | .dirichlet => FixIv.exact 0 | .neumann w0 w1 w2 => faceWorkIv3D w0 w1 w2 n0.uhZ n1.uhZ n2.uhZ S
      let dwX := match bcX with | .neumann _ _ _ => FixIv.exact 0 | .dirichlet => faceWorkIv3D tr0.1 tr1.1 tr2.1 n0.uBarX n1.uBarX n2.uBarX (3 * S)
      let dwY := match bcY with | .neumann _ _ _ => FixIv.exact 0 | .dirichlet => faceWorkIv3D tr0.2.1 tr1.2.1 tr2.2.1 n0.uBarY n1.uBarY n2.uBarY (3 * S)
      let dwZ := match bcZ with | .neumann _ _ _ => FixIv.exact 0 | .dirichlet => faceWorkIv3D tr0.2.2 tr1.2.2 tr2.2.2 n0.uBarZ n1.uBarZ n2.uBarZ (3 * S)
      (nw.add ((nwX.add nwY).add nwZ), dw.add ((dwX.add dwY).add dwZ))) (FixIv.exact 0, FixIv.exact 0)
  let uElem := (eH.divNat 2).sub (bWork.add nWork)
  let lElem := dWork.sub (eHat.divNat 2)
  (uElem, lElem, eDiff)

/-- Outward-rounded $O(m)$ energy accumulator `(U_primal_iv, L_dual_iv, errSq_iv)` for `FEMFastCert3D`. -/
def compEnergiesFast3D (cert : FEMFastCert3D) : FixIv × FixIv × FixIv :=
  let S := cert.shift
  let S_iv : Fin 6 → Fin 6 → FixIv := fun i j => FixIv.ofRat S (getRat2 cert.compliance.S i.val j.val)
  let C_iv : Fin 6 → Fin 6 → FixIv := fun i j => FixIv.ofRat S (getRat2 cert.compliance.C i.val j.val)
  (List.finRange cert.tets.size).foldl (fun (uAcc, lAcc, eAcc) t =>
    let (uElem, lElem, eDiff) := tetEnergiesStep3D cert S_iv C_iv t
    (uAcc.add uElem, lAcc.add lElem, eAcc.add eDiff))
    (FixIv.exact 0, FixIv.exact 0, FixIv.exact 0)

/-- Complete `O(m)` bounded-bit 3D tetrahedral continuum FEM verifier. -/
def checkFEMFast3D (cert : FEMFastCert3D) : Bool :=
  checkCompliance3DRat cert.compliance &&
  (List.finRange cert.tets.size).all (fun t => checkTetValidFast3D cert.nodes cert.tets[t]) &&
  checkKinAdmissibleFast3D cert.nodes &&
  (List.finRange cert.tets.size).all (fun t => checkTetEquilFast3D cert.shift cert.divTol cert.nodes cert.tets[t]) &&
  (List.finRange cert.tets.size).all (fun t =>
    (List.finRange 4).all (fun f => checkHalfFaceFast3D cert t f)) &&
  checkNoHiddenInteriorFacesFast3D cert &&
  let (uIv, lIv, eIv) := compEnergiesFast3D cert
  decide (cert.claimedLDual ≤ lIv.lo) &&
  decide (uIv.hi ≤ cert.claimedUPrimal) &&
  decide (eIv.hi ≤ cert.claimedErrorSq)

/-! ### 5. End-to-End Real Soundness of `checkFEMFast3D` (Exact Equilibrium Case `divTol = jmpTol = 0`) -/

noncomputable def faceCompBCFast3DToReal (S : Nat) : FaceCompBCFast3D → FaceCompBC3D
  | .dirichlet => .dirichlet
  | .neumann w0 w1 w2 => .neumann (scaleReal S w0) (scaleReal S w1) (scaleReal S w2)

private lemma tetVIdxF3_lt {nodes : Array NodeFast3D} {tet : TetFast3D}
    (hv : checkTetValidFast3D nodes tet = true) (k : Fin 4) :
    tetVIdxF3 tet k < nodes.size := by
  unfold checkTetValidFast3D at hv
  simp only [Bool.and_eq_true, decide_eq_true_eq] at hv
  fin_cases k <;> simp only [tetVIdxF3] <;> tauto

/-- Casting a validated `FEMFastCert3D` into an exact real 3D tetrahedral mesh `TetMesh3D`. -/
noncomputable def FEMFastCert3D.toRealMesh (cert : FEMFastCert3D)
    (hvalid : ∀ t : Fin cert.tets.size, checkTetValidFast3D cert.nodes cert.tets[t] = true)
    (hrole : ∀ (t : Fin cert.tets.size) (f : Fin 4), checkHalfFaceFast3D cert t f = true) :
    TetMesh3D cert.nodes.size cert.tets.size where
  coords := fun i => vec3d (scaleReal cert.shift (getNodeF3 cert.nodes i.val).x)
                           (scaleReal cert.shift (getNodeF3 cert.nodes i.val).y)
                           (scaleReal cert.shift (getNodeF3 cert.nodes i.val).z)
  vIdx := fun t k => ⟨tetVIdxF3 cert.tets[t] k, tetVIdxF3_lt (hvalid t) k⟩
  vol_pos := fun t => by
    have hv := hvalid t
    unfold checkTetValidFast3D at hv
    simp only [Bool.and_eq_true, decide_eq_true_eq] at hv
    have hV6 : 0 < tetSixVolI cert.nodes cert.tets[t] := hv.2
    have h2pos : (0 : ℝ) < (2 : ℝ) ^ cert.shift := by positivity
    have hV6R : (0 : ℝ) < (tetSixVolI cert.nodes cert.tets[t] : ℝ) := by exact_mod_cast hV6
    have heq : (TetGeom.mk (fun k =>
        vec3d (scaleReal cert.shift (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] k)).x)
              (scaleReal cert.shift (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] k)).y)
              (scaleReal cert.shift (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] k)).z))).sixVol =
        (tetSixVolI cert.nodes cert.tets[t] : ℝ) / ((2 : ℝ) ^ cert.shift) ^ 3 := by
      unfold TetGeom.sixVol dot3D cross3D tetSixVolI dot3I cross3I sub3I nodeCoordI3
        scaleReal tetVIdxF3 vec3d
      dsimp only [Pi.sub_apply]
      push_cast; field_simp [ne_of_gt h2pos]
    rw [heq]
    exact div_pos hV6R (pow_pos h2pos 3)
  body := fun t => vec3d (scaleReal cert.shift cert.tets[t].bx)
                         (scaleReal cert.shift cert.tets[t].by_)
                         (scaleReal cert.shift cert.tets[t].bz)
  fix := fun i c => match c with
    | ⟨0, _⟩ => (getNodeF3 cert.nodes i.val).fixX
    | ⟨1, _⟩ => (getNodeF3 cert.nodes i.val).fixY
    | ⟨2, _⟩ => (getNodeF3 cert.nodes i.val).fixZ
  uBar := fun i => vec3d (scaleReal cert.shift (getNodeF3 cert.nodes i.val).uBarX)
                         (scaleReal cert.shift (getNodeF3 cert.nodes i.val).uBarY)
                         (scaleReal cert.shift (getNodeF3 cert.nodes i.val).uBarZ)
  role := fun t f =>
    match hr : tetRoleF3 cert.tets[t] f with
    | .boundary bcX bcY bcZ =>
      .boundary (faceCompBCFast3DToReal cert.shift bcX)
                (faceCompBCFast3DToReal cert.shift bcY)
                (faceCompBCFast3DToReal cert.shift bcZ)
    | .interior mt mf p0 p1 p2 =>
      have hrf := hrole t f
      have hbounds : mt < cert.tets.size ∧ mf < 4 ∧ p0 < 3 ∧ p1 < 3 ∧ p2 < 3 := by
        unfold checkHalfFaceFast3D at hrf
        dsimp only at hrf
        rw [hr] at hrf
        simp only [Bool.and_eq_true] at hrf
        have h2 := hrf.2
        split at h2
        · rename_i hmt; split at h2
          · rename_i hmf; split at h2
            · rename_i hp0; split at h2
              · rename_i hp1; split at h2
                · rename_i hp2; exact ⟨hmt, hmf, hp0, hp1, hp2⟩
                · simp at h2
              · simp at h2
            · simp at h2
          · simp at h2
        · simp at h2
      .interior ⟨mt, hbounds.1⟩ ⟨mf, hbounds.2.1⟩ ⟨p0, hbounds.2.2.1⟩ ⟨p1, hbounds.2.2.2.1⟩ ⟨p2, hbounds.2.2.2.2⟩
  interior_symm := fun t f t' f' p0 p1 p2 hrole_eq => by
    have hrf := hrole t f
    dsimp only at hrole_eq
    split at hrole_eq
    · cases hrole_eq
    · rename_i mt mf q0 q1 q2 hr
      have ht' : mt = t'.val := by cases hrole_eq; rfl
      have hf' : mf = f'.val := by cases hrole_eq; rfl
      have hq0 : q0 = p0.val := by cases hrole_eq; rfl
      have hq1 : q1 = p1.val := by cases hrole_eq; rfl
      have hq2 : q2 = p2.val := by cases hrole_eq; rfl
      subst ht'; subst hf'; subst hq0; subst hq1; subst hq2
      unfold checkHalfFaceFast3D at hrf
      dsimp only at hrf
      rw [hr] at hrf
      simp only [Bool.and_eq_true] at hrf
      have h2 := hrf.2
      simp only [t'.isLt, f'.isLt, p0.isLt, p1.isLt, p2.isLt, ↓reduceDIte, Fin.eta] at h2
      split at h2
      · rename_i mt2 mf2 r0 r1 r2 hr'
        change tetRoleF3 cert.tets[t'] f' = HalfFaceRoleFast3D.interior mt2 mf2 r0 r1 r2 at hr'
        simp only [Bool.and_eq_true, decide_eq_true_eq] at h2
        rcases h2 with ⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨hmt2_v, hmf2_v⟩, hodd_b⟩, hv0⟩, hv1⟩, hv2⟩, _⟩, _⟩, _⟩, _⟩, _⟩, _⟩, _⟩, _⟩, _⟩
        have hodd : isOddPerm3 p0 p1 p2 := isOddPerm3_of_nat hodd_b
        have hdist := isOddPerm3_distinct hodd
        have hrf' := hrole t' f'
        have hr_bounds : mt2 < cert.tets.size ∧ mf2 < 4 ∧ r0 < 3 ∧ r1 < 3 ∧ r2 < 3 := by
          unfold checkHalfFaceFast3D at hrf'
          dsimp only at hrf'
          rw [hr'] at hrf'
          simp only [Bool.and_eq_true] at hrf'
          have h2' := hrf'.2
          split at h2'
          · rename_i a1; split at h2'
            · rename_i a2; split at h2'
              · rename_i a3; split at h2'
                · rename_i a4; split at h2'
                  · rename_i a5; exact ⟨a1, a2, a3, a4, a5⟩
                  · simp at h2'
                · simp at h2'
              · simp at h2'
            · simp at h2'
          · simp at h2'
        refine ⟨⟨r0, hr_bounds.2.2.1⟩, ⟨r1, hr_bounds.2.2.2.1⟩, ⟨r2, hr_bounds.2.2.2.2⟩, ?_, Fin.ext hv0, Fin.ext hv1, Fin.ext hv2, hdist.1, hdist.2.1, hdist.2.2, hodd⟩
        · dsimp only
          split
          · rename_i hbad; rw [hr'] at hbad; cases hbad
          · rename_i a b c d e heq_r
            rw [hr'] at heq_r; cases heq_r
            have hmt2 : (⟨mt2, hr_bounds.1⟩ : Fin cert.tets.size) = t := Fin.ext hmt2_v
            have hmf2 : (⟨mf2, hr_bounds.2.1⟩ : Fin 4) = f := Fin.ext hmf2_v
            simp [hmt2, hmf2]
      · simp at h2
  boundary_dirichlet_fixed := fun t f bcX bcY bcZ hrole_eq => by
    have hrf := hrole t f
    dsimp only at hrole_eq
    split at hrole_eq
    · rename_i bX bY bZ hr
      cases hrole_eq
      unfold checkHalfFaceFast3D at hrf
      dsimp only at hrf
      rw [hr] at hrf
      simp only [Bool.and_eq_true] at hrf
      refine ⟨?_, ?_, ?_⟩
      · intro hx; cases bX with
        | neumann _ _ _ => simp [faceCompBCFast3DToReal] at hx
        | dirichlet =>
          have hok := hrf.2.1.1; simp only [Bool.and_eq_true] at hok
          intro k; fin_cases k <;> dsimp only <;> tauto
      · intro hy; cases bY with
        | neumann _ _ _ => simp [faceCompBCFast3DToReal] at hy
        | dirichlet =>
          have hok := hrf.2.1.2; simp only [Bool.and_eq_true] at hok
          intro k; fin_cases k <;> dsimp only <;> tauto
      · intro hz; cases bZ with
        | neumann _ _ _ => simp [faceCompBCFast3DToReal] at hz
        | dirichlet =>
          have hok := hrf.2.2; simp only [Bool.and_eq_true] at hok
          intro k; fin_cases k <;> dsimp only <;> tauto
    · cases hrole_eq

noncomputable def FEMFastCert3D.toRealUh (cert : FEMFastCert3D) : Fin cert.nodes.size → Vec3D :=
  fun i => vec3d (scaleReal cert.shift (getNodeF3 cert.nodes i.val).uhX)
                 (scaleReal cert.shift (getNodeF3 cert.nodes i.val).uhY)
                 (scaleReal cert.shift (getNodeF3 cert.nodes i.val).uhZ)

noncomputable def FEMFastCert3D.toRealSigHat (cert : FEMFastCert3D) : MeshStress3D cert.tets.size :=
  fun t i c => scaleReal cert.shift (voigt6IGet (tetSigF3 cert.tets[t] i) c)

private def faceStepBucket3D (cert : FEMFastCert3D) (t : Fin cert.tets.size)
    (acc' : Array (List (Nat × Nat × Nat × Nat))) (f : Fin 4) :
    Array (List (Nat × Nat × Nat × Nat)) :=
  let a := tetVIdxF3 cert.tets[t] (tetFaceVerts f 0)
  let b := tetVIdxF3 cert.tets[t] (tetFaceVerts f 1)
  let c := tetVIdxF3 cert.tets[t] (tetFaceVerts f 2)
  let (vMin, vMid, vMax) := sort3Nat a b c
  if h : vMin < acc'.size then acc'.set vMin ((vMid, vMax, t.val, f.val) :: acc'[vMin]) h else acc'

set_option maxHeartbeats 800000 in
/-- **Theorem 6.10 (`checkNoHiddenInteriorFacesFast3D_sound`):**
Soundness of the $O(m)$ vertex-bucketed 3D hidden-interior-face check. -/
theorem checkNoHiddenInteriorFacesFast3D_sound (cert : FEMFastCert3D)
    (hvalid : ∀ t : Fin cert.tets.size, checkTetValidFast3D cert.nodes cert.tets[t] = true)
    (hrole : ∀ (t : Fin cert.tets.size) (f : Fin 4), checkHalfFaceFast3D cert t f = true)
    (hnohid : checkNoHiddenInteriorFacesFast3D cert = true) :
    NoHiddenInteriorFaces3D (cert.toRealMesh hvalid hrole) := by
  have hstepF_size : ∀ t a f, (faceStepBucket3D cert t a f).size = a.size := by
    intro t a f; unfold faceStepBucket3D; dsimp only; split <;> simp [Array.size_set]
  have hstepF_mono : ∀ t a f idx (h1 : idx < a.size) (h2 : idx < (faceStepBucket3D cert t a f).size) x,
      x ∈ a[idx] → x ∈ (faceStepBucket3D cert t a f)[idx] := by
    intro t a f idx h1 h2 x hx
    unfold faceStepBucket3D at h2 ⊢; dsimp only at h2 ⊢
    split
    · rename_i hlo; rw [Array.getElem_set]
      split
      · rename_i heq; subst heq; exact List.mem_cons_of_mem _ hx
      · exact hx
    · exact hx
  let stepT : Array (List (Nat × Nat × Nat × Nat)) → Fin cert.tets.size →
      Array (List (Nat × Nat × Nat × Nat)) := fun acc t => (List.finRange 4).foldl (faceStepBucket3D cert t) acc
  have hstepT_size : ∀ a t, (stepT a t).size = a.size :=
    fun a t => (foldl_bucket_size_and_mem_iv (faceStepBucket3D cert t) (hstepF_size t) (hstepF_mono t) (List.finRange 4) a).1
  have hstepT_mono : ∀ a t idx (h1 : idx < a.size) (h2 : idx < (stepT a t).size) x,
      x ∈ a[idx] → x ∈ (stepT a t)[idx] :=
    fun a t => (foldl_bucket_size_and_mem_iv (faceStepBucket3D cert t) (hstepF_size t) (hstepF_mono t) (List.finRange 4) a).2
  have hinit_size : (Array.replicate cert.nodes.size ([] : List (Nat × Nat × Nat × Nat))).size = cert.nodes.size :=
    Array.size_replicate
  have hbuild_eq : buildHalfFaceBucketsFast3D cert =
      (List.finRange cert.tets.size).foldl stepT (Array.replicate cert.nodes.size []) := rfl
  have hfinal_size : (buildHalfFaceBucketsFast3D cert).size = cert.nodes.size := by
    rw [hbuild_eq, (foldl_bucket_size_and_mem_iv stepT hstepT_size hstepT_mono (List.finRange cert.tets.size) _).1, hinit_size]
  have hbmem : ∀ (t : Fin cert.tets.size) (f : Fin 4),
      let s := sort3Nat (tetVIdxF3 cert.tets[t] (tetFaceVerts f 0))
                        (tetVIdxF3 cert.tets[t] (tetFaceVerts f 1))
                        (tetVIdxF3 cert.tets[t] (tetFaceVerts f 2))
      ∃ hlo : s.1 < (buildHalfFaceBucketsFast3D cert).size,
        (s.2.1, s.2.2, t.val, f.val) ∈ (buildHalfFaceBucketsFast3D cert)[s.1] := by
    intro t f
    have hlo_n : (sort3Nat (tetVIdxF3 cert.tets[t] (tetFaceVerts f 0))
                           (tetVIdxF3 cert.tets[t] (tetFaceVerts f 1))
                           (tetVIdxF3 cert.tets[t] (tetFaceVerts f 2))).1 < cert.nodes.size :=
      lt_of_le_of_lt (sort3Nat_fst_le _ _ _) (tetVIdxF3_lt (hvalid t) (tetFaceVerts f 0))
    have hlo_lt : (sort3Nat (tetVIdxF3 cert.tets[t] (tetFaceVerts f 0))
                            (tetVIdxF3 cert.tets[t] (tetFaceVerts f 1))
                            (tetVIdxF3 cert.tets[t] (tetFaceVerts f 2))).1 <
        (buildHalfFaceBucketsFast3D cert).size := by rw [hfinal_size]; exact hlo_n
    refine ⟨hlo_lt, ?_⟩
    have hlo_lt' : (sort3Nat (tetVIdxF3 cert.tets[t] (tetFaceVerts f 0))
                             (tetVIdxF3 cert.tets[t] (tetFaceVerts f 1))
                             (tetVIdxF3 cert.tets[t] (tetFaceVerts f 2))).1 <
        ((List.finRange cert.tets.size).foldl stepT (Array.replicate cert.nodes.size [])).size := hlo_lt
    change _ ∈ ((List.finRange cert.tets.size).foldl stepT (Array.replicate cert.nodes.size []))[
      (sort3Nat (tetVIdxF3 cert.tets[t] (tetFaceVerts f 0))
                (tetVIdxF3 cert.tets[t] (tetFaceVerts f 1))
                (tetVIdxF3 cert.tets[t] (tetFaceVerts f 2))).1]'hlo_lt'
    refine foldl_bucket_mem_of_ins_iv stepT hstepT_size hstepT_mono (List.finRange cert.tets.size) t
      (List.mem_finRange t) _ _ (Array.replicate cert.nodes.size [])
      (by rw [hinit_size]; exact hlo_n) hlo_lt' ?_
    intro a' ha' ha''
    refine foldl_bucket_mem_of_ins_iv (faceStepBucket3D cert t) (hstepF_size t) (hstepF_mono t) (List.finRange 4) f
      (List.mem_finRange f) _ _ a' ha' ha'' ?_
    intro a'' ha2 ha3
    unfold faceStepBucket3D at ha3 ⊢; dsimp only at ha3 ⊢
    simp only [ha2, ↓reduceDIte, Array.getElem_set_self, List.mem_cons, true_or]
  intro t t' f f' bcX bcY bcZ hbroles hne hsame
  unfold checkNoHiddenInteriorFacesFast3D at hnohid
  simp only [List.all_eq_true] at hnohid
  have ht := hnohid t (List.mem_finRange t) f (List.mem_finRange f)
  dsimp only [FEMFastCert3D.toRealMesh] at hbroles hsame
  split at hbroles
  · rename_i bX bY bZ hr
    simp only [hr] at ht
    have h1 : (sort3Nat (tetVIdxF3 cert.tets[t] (tetFaceVerts f 0))
                        (tetVIdxF3 cert.tets[t] (tetFaceVerts f 1))
                        (tetVIdxF3 cert.tets[t] (tetFaceVerts f 2))).1 =
              (sort3Nat (tetVIdxF3 cert.tets[t'] (tetFaceVerts f' 0))
                        (tetVIdxF3 cert.tets[t'] (tetFaceVerts f' 1))
                        (tetVIdxF3 cert.tets[t'] (tetFaceVerts f' 2))).1 := congrArg Prod.fst hsame
    have h2 : (sort3Nat (tetVIdxF3 cert.tets[t] (tetFaceVerts f 0))
                        (tetVIdxF3 cert.tets[t] (tetFaceVerts f 1))
                        (tetVIdxF3 cert.tets[t] (tetFaceVerts f 2))).2.1 =
              (sort3Nat (tetVIdxF3 cert.tets[t'] (tetFaceVerts f' 0))
                        (tetVIdxF3 cert.tets[t'] (tetFaceVerts f' 1))
                        (tetVIdxF3 cert.tets[t'] (tetFaceVerts f' 2))).2.1 := congrArg (fun p => p.2.1) hsame
    have h3 : (sort3Nat (tetVIdxF3 cert.tets[t] (tetFaceVerts f 0))
                        (tetVIdxF3 cert.tets[t] (tetFaceVerts f 1))
                        (tetVIdxF3 cert.tets[t] (tetFaceVerts f 2))).2.2 =
              (sort3Nat (tetVIdxF3 cert.tets[t'] (tetFaceVerts f' 0))
                        (tetVIdxF3 cert.tets[t'] (tetFaceVerts f' 1))
                        (tetVIdxF3 cert.tets[t'] (tetFaceVerts f' 2))).2.2 := congrArg (fun p => p.2.2) hsame
    rcases hbmem t' f' with ⟨hlo', hmem'⟩
    have hlo : (sort3Nat (tetVIdxF3 cert.tets[t] (tetFaceVerts f 0))
                         (tetVIdxF3 cert.tets[t] (tetFaceVerts f 1))
                         (tetVIdxF3 cert.tets[t] (tetFaceVerts f 2))).1 <
        (buildHalfFaceBucketsFast3D cert).size := by rw [h1]; exact hlo'
    simp only [hlo, ↓reduceDIte, List.all_eq_true] at ht
    have hmem_in : ((sort3Nat (tetVIdxF3 cert.tets[t'] (tetFaceVerts f' 0))
                              (tetVIdxF3 cert.tets[t'] (tetFaceVerts f' 1))
                              (tetVIdxF3 cert.tets[t'] (tetFaceVerts f' 2))).2.1,
                    (sort3Nat (tetVIdxF3 cert.tets[t'] (tetFaceVerts f' 0))
                              (tetVIdxF3 cert.tets[t'] (tetFaceVerts f' 1))
                              (tetVIdxF3 cert.tets[t'] (tetFaceVerts f' 2))).2.2,
                    t'.val, f'.val) ∈
        (buildHalfFaceBucketsFast3D cert)[(sort3Nat (tetVIdxF3 cert.tets[t] (tetFaceVerts f 0))
                                                    (tetVIdxF3 cert.tets[t] (tetFaceVerts f 1))
                                                    (tetVIdxF3 cert.tets[t] (tetFaceVerts f 2))).1] := by
      convert hmem' using 2
    have hcheck := ht _ hmem_in
    have hne_val : ¬ (t.val = t'.val ∧ f.val = f'.val) := by
      rintro ⟨ha, hb⟩
      rcases hne with htne | hfne
      · exact htne (Fin.ext ha)
      · exact hfne (Fin.ext hb)
    have hcond : (decide (t.val = t'.val) && decide (f.val = f'.val)) = false := by
      cases ha : decide (t.val = t'.val) <;> cases hb : decide (f.val = f'.val) <;> simp_all
    simp only [hcond, Bool.false_eq_true, ↓reduceIte, Bool.not_eq_true', Bool.and_eq_false_iff,
      decide_eq_false_iff_not] at hcheck
    rcases hcheck with hbad | hbad
    · exact hbad h2
    · exact hbad h3
  · cases hbroles

set_option maxHeartbeats 1200000 in
/-- **Theorem 6.11 (`compEnergiesFast3D_sound`):**
Outward-rounded fixed-scale interval energy soundness for 3D tetrahedral $P_1$ meshes:
`compEnergiesFast3D cert` rigorously encloses the exact real `U_primal`, `L_dual`, and `errSq`. -/
theorem compEnergiesFast3D_sound (cert : FEMFastCert3D) (cl : ComplianceLDLT3D)
    (hS : ∀ i j : Fin 6, cl.S i j = (getRat2 cert.compliance.S i.val j.val : ℝ))
    (hC : ∀ i j : Fin 6, cl.C i j = (getRat2 cert.compliance.C i.val j.val : ℝ))
    (hvalid : ∀ t : Fin cert.tets.size, checkTetValidFast3D cert.nodes cert.tets[t] = true)
    (hrole : ∀ (t : Fin cert.tets.size) (f : Fin 4), checkHalfFaceFast3D cert t f = true) :
    let M := cert.toRealMesh hvalid hrole
    let σh := M.primalStress cl.C cert.toRealUh
    let σhat := cert.toRealSigHat
    let U_primal := (1 / 2 : ℝ) * mesh3DCompInner M cl.S σh σh - mesh3DExternalWork M cert.toRealUh
    let L_dual := mesh3DDirichletWork M σhat M.uBar - (1 / 2 : ℝ) * mesh3DCompInner M cl.S σhat σhat
    let errSq := mesh3DCompInner M cl.S (σh - σhat) (σh - σhat)
    let (uIv, lIv, eIv) := compEnergiesFast3D cert
    uIv.Contains cert.shift U_primal ∧
    lIv.Contains cert.shift L_dual ∧
    eIv.Contains cert.shift errSq := by
  let M := cert.toRealMesh hvalid hrole
  let S_iv : Fin 6 → Fin 6 → FixIv := fun i j => FixIv.ofRat cert.shift (getRat2 cert.compliance.S i.val j.val)
  let C_iv : Fin 6 → Fin 6 → FixIv := fun i j => FixIv.ofRat cert.shift (getRat2 cert.compliance.C i.val j.val)
  have h2pos : (0 : ℝ) < (2 : ℝ) ^ cert.shift := by positivity
  have h2ne : (2 : ℝ) ^ cert.shift ≠ 0 := ne_of_gt h2pos
  have hS_iv : ∀ i j : Fin 6, (S_iv i j).Contains cert.shift (cl.S i j) := by
    intro i j; rw [hS i j]; exact fixIv_ofRat_sound cert.shift _
  have hC_iv : ∀ i j : Fin 6, (C_iv i j).Contains cert.shift (cl.C i j) := by
    intro i j; rw [hC i j]; exact fixIv_ofRat_sound cert.shift _
  have hV6_eq : ∀ t : Fin cert.tets.size,
      (M.tet t).sixVol = (tetSixVolI cert.nodes cert.tets[t] : ℝ) / ((2 : ℝ) ^ cert.shift) ^ 3 := by
    intro t
    unfold TetMesh3D.tet TetGeom.sixVol dot3D cross3D tetSixVolI dot3I cross3I sub3I nodeCoordI3
    dsimp only [M, FEMFastCert3D.toRealMesh, Pi.sub_apply, tetVIdxF3, vec3d, scaleReal]
    push_cast; field_simp [h2ne]
  have hV6_posI : ∀ t : Fin cert.tets.size, 0 < tetSixVolI cert.nodes cert.tets[t] := by
    intro t; have hv := hvalid t; unfold checkTetValidFast3D at hv
    simp only [Bool.and_eq_true, decide_eq_true_eq] at hv; exact hv.2
  have hfn_eq : ∀ (t : Fin cert.tets.size) (f : Fin 4) (c : Fin 3),
      (M.tet t).faceNormal f c =
        ((match c with
          | ⟨0, _⟩ => (tetFaceNormalI cert.nodes cert.tets[t] f).1
          | ⟨1, _⟩ => (tetFaceNormalI cert.nodes cert.tets[t] f).2.1
          | ⟨2, _⟩ => (tetFaceNormalI cert.nodes cert.tets[t] f).2.2 : Int) : ℝ) / ((2 : ℝ) ^ cert.shift) ^ 2 := by
    intro t f c
    unfold TetMesh3D.tet TetGeom.faceNormal cross3D tetFaceNormalI cross3I sub3I nodeCoordI3
    dsimp only [M, FEMFastCert3D.toRealMesh, Pi.sub_apply]
    fin_cases c <;> simp only [vec3d, scaleReal] <;> push_cast <;> field_simp [h2ne]
  have htr_eq : ∀ (t : Fin cert.tets.size) (f j : Fin 4) (c : Fin 3),
      stressTraction3D (cert.toRealSigHat t j) ((M.tet t).faceNormal f) c =
        ((match c with
          | ⟨0, _⟩ => (stressTractionI3 (tetSigF3 cert.tets[t] j) (tetFaceNormalI cert.nodes cert.tets[t] f)).1
          | ⟨1, _⟩ => (stressTractionI3 (tetSigF3 cert.tets[t] j) (tetFaceNormalI cert.nodes cert.tets[t] f)).2.1
          | ⟨2, _⟩ => (stressTractionI3 (tetSigF3 cert.tets[t] j) (tetFaceNormalI cert.nodes cert.tets[t] f)).2.2 : Int) : ℝ) /
        ((2 : ℝ) ^ cert.shift) ^ 3 := by
    intro t f j c
    unfold stressTraction3D stressTractionI3 FEMFastCert3D.toRealSigHat
    rw [hfn_eq t f 0, hfn_eq t f 1, hfn_eq t f 2]
    fin_cases c <;> simp only [vec3d, voigt6IGet, scaleReal] <;> push_cast <;> field_simp [h2ne]
  have hprimal_iv : ∀ (t : Fin cert.tets.size) (i : Fin 4) (c : Fin 6),
      (primalStressIv3D cert.shift C_iv cert.nodes cert.tets[t] c).Contains cert.shift
        (M.primalStress cl.C cert.toRealUh t i c) := by
    intro t i c
    unfold primalStressIv3D TetMesh3D.primalStress
    apply matVec6Iv_sound cert.shift hC_iv
    intro a
    have hinv := invSixVolIv_sound cert.shift (hV6_posI t)
    rw [← hV6_eq t] at hinv
    have hD2pos : 0 < 2 ^ (2 * cert.shift) := by positivity
    have hsp : ∀ (ucomp ncomp : Fin 3),
        let getU : NodeFast3D → Int := match ucomp with | ⟨0, _⟩ => (·.uhX) | ⟨1, _⟩ => (·.uhY) | ⟨2, _⟩ => (·.uhZ)
        let getN : Vec3DI → Int := match ncomp with | ⟨0, _⟩ => (·.1) | ⟨1, _⟩ => (·.2.1) | ⟨2, _⟩ => (·.2.2)
        let num := -(getU (getNodeF3 cert.nodes cert.tets[t].v0) * getN (tetFaceNormalI cert.nodes cert.tets[t] 0) +
                     getU (getNodeF3 cert.nodes cert.tets[t].v1) * getN (tetFaceNormalI cert.nodes cert.tets[t] 1) +
                     getU (getNodeF3 cert.nodes cert.tets[t].v2) * getN (tetFaceNormalI cert.nodes cert.tets[t] 2) +
                     getU (getNodeF3 cert.nodes cert.tets[t].v3) * getN (tetFaceNormalI cert.nodes cert.tets[t] 3))
        ((FixIv.divNat (FixIv.exact num) (2 ^ (2 * cert.shift))).mul cert.shift (invSixVolIv cert.shift (tetSixVolI cert.nodes cert.tets[t]))).Contains cert.shift
          (∑ k : Fin 4, M.tetDisp cert.toRealUh t k ucomp * (M.tet t).gradLambda k ncomp) := by
      intro ucomp ncomp
      let getU : NodeFast3D → Int := match ucomp with | ⟨0, _⟩ => (·.uhX) | ⟨1, _⟩ => (·.uhY) | ⟨2, _⟩ => (·.uhZ)
      let getN : Vec3DI → Int := match ncomp with | ⟨0, _⟩ => (·.1) | ⟨1, _⟩ => (·.2.1) | ⟨2, _⟩ => (·.2.2)
      let num : Int := -(getU (getNodeF3 cert.nodes cert.tets[t].v0) * getN (tetFaceNormalI cert.nodes cert.tets[t] 0) +
                         getU (getNodeF3 cert.nodes cert.tets[t].v1) * getN (tetFaceNormalI cert.nodes cert.tets[t] 1) +
                         getU (getNodeF3 cert.nodes cert.tets[t].v2) * getN (tetFaceNormalI cert.nodes cert.tets[t] 2) +
                         getU (getNodeF3 cert.nodes cert.tets[t].v3) * getN (tetFaceNormalI cert.nodes cert.tets[t] 3))
      have hsum_eq : (∑ k : Fin 4, M.tetDisp cert.toRealUh t k ucomp * (M.tet t).gradLambda k ncomp) =
          (scaleReal cert.shift num / ((2 ^ (2 * cert.shift) : Nat) : ℝ)) * (1 / (M.tet t).sixVol) := by
        simp only [Fin.sum_univ_four, TetGeom.gradLambda]
        rw [hfn_eq t 0 ncomp, hfn_eq t 1 ncomp, hfn_eq t 2 ncomp, hfn_eq t 3 ncomp]
        unfold TetMesh3D.tetDisp FEMFastCert3D.toRealUh
        dsimp only [M, FEMFastCert3D.toRealMesh, tetVIdxF3, num, getU, getN]
        have hVne : (M.tet t).sixVol ≠ 0 := ne_of_gt (M.vol_pos t)
        fin_cases ucomp <;> fin_cases ncomp <;> simp only [vec3d, scaleReal] <;> push_cast <;>
          rw [pow_mul'] <;> field_simp [h2ne, hVne] <;> ring
      dsimp only
      rw [hsum_eq]
      exact fixIv_mul_sound cert.shift (fixIv_divNat_sound cert.shift hD2pos (fixIv_exact_sound cert.shift num)) hinv
    unfold TetGeom.p1Strain
    fin_cases a
    · exact hsp 0 0
    · exact hsp 1 1
    · exact hsp 2 2
    · dsimp only [voigt6]; rw [Finset.sum_add_distrib]; exact (fixIv_add_sub_sound cert.shift (hsp 1 2) (hsp 2 1)).1
    · dsimp only [voigt6]; rw [Finset.sum_add_distrib]; exact (fixIv_add_sub_sound cert.shift (hsp 0 2) (hsp 2 0)).1
    · dsimp only [voigt6]; rw [Finset.sum_add_distrib]; exact (fixIv_add_sub_sound cert.shift (hsp 0 1) (hsp 1 0)).1
  have hinner_iv : ∀ (t : Fin cert.tets.size) (σIv τIv : Fin 4 → Fin 6 → FixIv)
      (σR τR : Fin 4 → Voigt6),
      (∀ i c, (σIv i c).Contains cert.shift (σR i c)) →
      (∀ i c, (τIv i c).Contains cert.shift (τR i c)) →
      (tetCompInnerIv3D cert.shift S_iv (tetSixVolI cert.nodes cert.tets[t]) σIv τIv).Contains cert.shift
        (tetCompInner (M.tet t) cl.S σR τR) := by
    intro t σIv τIv σR τR hσ hτ
    unfold tetCompInnerIv3D tetCompInner
    have hV := tetVolDiv120Iv_sound cert.shift (tetSixVolI cert.nodes cert.tets[t])
    rw [← hV6_eq t] at hV
    have hV' : (tetVolDiv120Iv cert.shift (tetSixVolI cert.nodes cert.tets[t])).Contains cert.shift ((M.tet t).sixVol / 120) := by
      have heq : (M.tet t).sixVol / 6 / 20 = (M.tet t).sixVol / 120 := by ring
      rwa [heq] at hV
    have hb0 := bilin6Iv_sound cert.shift hS_iv (hσ 0) (hτ 0)
    have hb1 := bilin6Iv_sound cert.shift hS_iv (hσ 1) (hτ 1)
    have hb2 := bilin6Iv_sound cert.shift hS_iv (hσ 2) (hτ 2)
    have hb3 := bilin6Iv_sound cert.shift hS_iv (hσ 3) (hτ 3)
    have hdiag := (fixIv_add_sub_sound cert.shift (fixIv_add_sub_sound cert.shift (fixIv_add_sub_sound cert.shift hb0 hb1).1 hb2).1 hb3).1
    have hsSig : ∀ c : Fin 6, ((((σIv 0 c).add (σIv 1 c)).add (σIv 2 c)).add (σIv 3 c)).Contains cert.shift (∑ i : Fin 4, σR i c) := by
      intro c
      have h1 := (fixIv_add_sub_sound cert.shift (fixIv_add_sub_sound cert.shift (fixIv_add_sub_sound cert.shift (hσ 0 c) (hσ 1 c)).1 (hσ 2 c)).1 (hσ 3 c)).1
      simpa [Fin.sum_univ_four, add_assoc] using h1
    have hsTau : ∀ c : Fin 6, ((((τIv 0 c).add (τIv 1 c)).add (τIv 2 c)).add (τIv 3 c)).Contains cert.shift (∑ i : Fin 4, τR i c) := by
      intro c
      have h1 := (fixIv_add_sub_sound cert.shift (fixIv_add_sub_sound cert.shift (fixIv_add_sub_sound cert.shift (hτ 0 c) (hτ 1 c)).1 (hτ 2 c)).1 (hτ 3 c)).1
      simpa [Fin.sum_univ_four, add_assoc] using h1
    have hbs := bilin6Iv_sound cert.shift hS_iv hsSig hsTau
    have htot := fixIv_mul_sound cert.shift hV' (fixIv_add_sub_sound cert.shift hdiag hbs).1
    simpa [Fin.sum_univ_four, add_assoc] using htot
  have hfaceW_sound : ∀ (w0 w1 w2 v0 v1 v2 : Int) (p : Nat),
      (faceWorkIv3D w0 w1 w2 v0 v1 v2 (p * cert.shift)).Contains cert.shift
        (faceCompWork3D ((w0 : ℝ) / ((2 : ℝ) ^ cert.shift) ^ p) ((w1 : ℝ) / ((2 : ℝ) ^ cert.shift) ^ p) ((w2 : ℝ) / ((2 : ℝ) ^ cert.shift) ^ p)
          (scaleReal cert.shift v0) (scaleReal cert.shift v1) (scaleReal cert.shift v2)) := by
    intro w0 w1 w2 v0 v1 v2 p
    unfold faceWorkIv3D faceCompWork3D scaleReal
    have hdpos : 0 < 24 * 2 ^ (p * cert.shift) := by positivity
    have h1 := fixIv_divNat_sound cert.shift hdpos (fixIv_exact_sound cert.shift
      (2 * (w0 * v0 + w1 * v1 + w2 * v2) + (w0 * v1 + w1 * v0 + w1 * v2 + w2 * v1 + w2 * v0 + w0 * v2)))
    have heq : scaleReal cert.shift (2 * (w0 * v0 + w1 * v1 + w2 * v2) +
          (w0 * v1 + w1 * v0 + w1 * v2 + w2 * v1 + w2 * v0 + w0 * v2)) / ((24 * 2 ^ (p * cert.shift) : Nat) : ℝ) =
        (1 / 24 : ℝ) * (2 * (((w0 : ℝ) / ((2 : ℝ) ^ cert.shift) ^ p) * ((v0 : ℝ) / (2 : ℝ) ^ cert.shift) +
          ((w1 : ℝ) / ((2 : ℝ) ^ cert.shift) ^ p) * ((v1 : ℝ) / (2 : ℝ) ^ cert.shift) +
          ((w2 : ℝ) / ((2 : ℝ) ^ cert.shift) ^ p) * ((v2 : ℝ) / (2 : ℝ) ^ cert.shift)) +
          (((w0 : ℝ) / ((2 : ℝ) ^ cert.shift) ^ p) * ((v1 : ℝ) / (2 : ℝ) ^ cert.shift) +
           ((w1 : ℝ) / ((2 : ℝ) ^ cert.shift) ^ p) * ((v0 : ℝ) / (2 : ℝ) ^ cert.shift) +
           ((w1 : ℝ) / ((2 : ℝ) ^ cert.shift) ^ p) * ((v2 : ℝ) / (2 : ℝ) ^ cert.shift) +
           ((w2 : ℝ) / ((2 : ℝ) ^ cert.shift) ^ p) * ((v1 : ℝ) / (2 : ℝ) ^ cert.shift) +
           ((w2 : ℝ) / ((2 : ℝ) ^ cert.shift) ^ p) * ((v0 : ℝ) / (2 : ℝ) ^ cert.shift) +
           ((w0 : ℝ) / ((2 : ℝ) ^ cert.shift) ^ p) * ((v2 : ℝ) / (2 : ℝ) ^ cert.shift))) := by
      unfold scaleReal; push_cast; rw [pow_mul']; field_simp [h2ne]
    rwa [heq] at h1
  have hstep : ∀ t : Fin cert.tets.size,
      (tetEnergiesStep3D cert S_iv C_iv t).1.Contains cert.shift
        ((1 / 2 : ℝ) * tetCompInner (M.tet t) cl.S (M.primalStress cl.C cert.toRealUh t) (M.primalStress cl.C cert.toRealUh t) -
          ((M.tet t).p1VolumeWork (M.body t) (M.tetDisp cert.toRealUh t) +
            ∑ f : Fin 4, match M.role t f with
              | .interior _ _ _ _ _ => 0
              | .boundary bcX bcY bcZ =>
                let u0 := cert.toRealUh (M.vIdx t (tetFaceVerts f 0))
                let u1 := cert.toRealUh (M.vIdx t (tetFaceVerts f 1))
                let u2 := cert.toRealUh (M.vIdx t (tetFaceVerts f 2))
                faceNeumannCompWork3D bcX (u0 0) (u1 0) (u2 0) +
                faceNeumannCompWork3D bcY (u0 1) (u1 1) (u2 1) +
                faceNeumannCompWork3D bcZ (u0 2) (u1 2) (u2 2))) ∧
      (tetEnergiesStep3D cert S_iv C_iv t).2.1.Contains cert.shift
        ((∑ f : Fin 4, match M.role t f with
            | .interior _ _ _ _ _ => 0
            | .boundary bcX bcY bcZ =>
              let ν := (M.tet t).faceNormal f
              let t0 := stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 0)) ν
              let t1 := stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 1)) ν
              let t2 := stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 2)) ν
              let u0 := M.uBar (M.vIdx t (tetFaceVerts f 0))
              let u1 := M.uBar (M.vIdx t (tetFaceVerts f 1))
              let u2 := M.uBar (M.vIdx t (tetFaceVerts f 2))
              faceDirichletCompWork3D bcX (t0 0) (t1 0) (t2 0) (u0 0) (u1 0) (u2 0) +
              faceDirichletCompWork3D bcY (t0 1) (t1 1) (t2 1) (u0 1) (u1 1) (u2 1) +
              faceDirichletCompWork3D bcZ (t0 2) (t1 2) (t2 2) (u0 2) (u1 2) (u2 2)) -
          (1 / 2 : ℝ) * tetCompInner (M.tet t) cl.S (cert.toRealSigHat t) (cert.toRealSigHat t)) ∧
      (tetEnergiesStep3D cert S_iv C_iv t).2.2.Contains cert.shift
        (tetCompInner (M.tet t) cl.S
          ((M.primalStress cl.C cert.toRealUh - cert.toRealSigHat) t)
          ((M.primalStress cl.C cert.toRealUh - cert.toRealSigHat) t)) := by
    intro t
    have hsigH := hprimal_iv t
    have hsigHat : ∀ i c, (FixIv.exact (voigt6IGet (tetSigF3 cert.tets[t] i) c)).Contains cert.shift (cert.toRealSigHat t i c) :=
      fun i c => fixIv_exact_sound cert.shift _
    have hsigDiff : ∀ i c, ((primalStressIv3D cert.shift C_iv cert.nodes cert.tets[t] c).sub
        (FixIv.exact (voigt6IGet (tetSigF3 cert.tets[t] i) c))).Contains cert.shift
        ((M.primalStress cl.C cert.toRealUh - cert.toRealSigHat) t i c) :=
      fun i c => (fixIv_add_sub_sound cert.shift (hsigH i c) (hsigHat i c)).2.1
    have heH := hinner_iv t _ _ _ _ hsigH hsigH
    have heHat := hinner_iv t _ _ _ _ hsigHat hsigHat
    have heDiff := hinner_iv t _ _ _ _ hsigDiff hsigDiff
    have heH_half : ((tetCompInnerIv3D cert.shift S_iv (tetSixVolI cert.nodes cert.tets[t])
        (fun _ => primalStressIv3D cert.shift C_iv cert.nodes cert.tets[t])
        (fun _ => primalStressIv3D cert.shift C_iv cert.nodes cert.tets[t])).divNat 2).Contains cert.shift
        ((1 / 2 : ℝ) * tetCompInner (M.tet t) cl.S (M.primalStress cl.C cert.toRealUh t) (M.primalStress cl.C cert.toRealUh t)) := by
      have h1 := fixIv_divNat_sound cert.shift (by omega : 0 < 2) heH
      simpa [div_eq_mul_inv, mul_comm] using h1
    have heHat_half : ((tetCompInnerIv3D cert.shift S_iv (tetSixVolI cert.nodes cert.tets[t])
        (fun i c => FixIv.exact (voigt6IGet (tetSigF3 cert.tets[t] i) c))
        (fun i c => FixIv.exact (voigt6IGet (tetSigF3 cert.tets[t] i) c))).divNat 2).Contains cert.shift
        ((1 / 2 : ℝ) * tetCompInner (M.tet t) cl.S (cert.toRealSigHat t) (cert.toRealSigHat t)) := by
      have h1 := fixIv_divNat_sound cert.shift (by omega : 0 < 2) heHat
      simpa [div_eq_mul_inv, mul_comm] using h1
    -- Body work
    have hbV := tetVolDiv24Iv_sound cert.shift (tetSixVolI cert.nodes cert.tets[t])
    rw [← hV6_eq t] at hbV
    have hDpos : 0 < 2 ^ cert.shift := by positivity
    have hbwNum := fixIv_divNat_sound cert.shift hDpos (fixIv_exact_sound cert.shift
      (cert.tets[t].bx * ((getNodeF3 cert.nodes cert.tets[t].v0).uhX + (getNodeF3 cert.nodes cert.tets[t].v1).uhX +
          (getNodeF3 cert.nodes cert.tets[t].v2).uhX + (getNodeF3 cert.nodes cert.tets[t].v3).uhX) +
       cert.tets[t].by_ * ((getNodeF3 cert.nodes cert.tets[t].v0).uhY + (getNodeF3 cert.nodes cert.tets[t].v1).uhY +
          (getNodeF3 cert.nodes cert.tets[t].v2).uhY + (getNodeF3 cert.nodes cert.tets[t].v3).uhY) +
       cert.tets[t].bz * ((getNodeF3 cert.nodes cert.tets[t].v0).uhZ + (getNodeF3 cert.nodes cert.tets[t].v1).uhZ +
          (getNodeF3 cert.nodes cert.tets[t].v2).uhZ + (getNodeF3 cert.nodes cert.tets[t].v3).uhZ)))
    have hbw_eq : scaleReal cert.shift
      (cert.tets[t].bx * ((getNodeF3 cert.nodes cert.tets[t].v0).uhX + (getNodeF3 cert.nodes cert.tets[t].v1).uhX +
          (getNodeF3 cert.nodes cert.tets[t].v2).uhX + (getNodeF3 cert.nodes cert.tets[t].v3).uhX) +
       cert.tets[t].by_ * ((getNodeF3 cert.nodes cert.tets[t].v0).uhY + (getNodeF3 cert.nodes cert.tets[t].v1).uhY +
          (getNodeF3 cert.nodes cert.tets[t].v2).uhY + (getNodeF3 cert.nodes cert.tets[t].v3).uhY) +
       cert.tets[t].bz * ((getNodeF3 cert.nodes cert.tets[t].v0).uhZ + (getNodeF3 cert.nodes cert.tets[t].v1).uhZ +
          (getNodeF3 cert.nodes cert.tets[t].v2).uhZ + (getNodeF3 cert.nodes cert.tets[t].v3).uhZ)) / ((2 ^ cert.shift : Nat) : ℝ) =
      dot3D (M.body t) (fun c => ∑ i : Fin 4, M.tetDisp cert.toRealUh t i c) := by
      unfold dot3D TetMesh3D.tetDisp FEMFastCert3D.toRealUh
      dsimp only [M, FEMFastCert3D.toRealMesh]
      simp only [Fin.sum_univ_four, tetVIdxF3, vec3d, scaleReal]
      push_cast; field_simp [h2ne]
    rw [hbw_eq] at hbwNum
    have hbWork := fixIv_mul_sound cert.shift hbV hbwNum
    -- Boundary face work pair via foldl_pair_iv_sound
    let faceStep : Fin 4 → FixIv × FixIv := fun f =>
      match tetRoleF3 cert.tets[t] f with
      | .interior _ _ _ _ _ => (FixIv.exact 0, FixIv.exact 0)
      | .boundary bcX bcY bcZ =>
        let n0 := getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 0))
        let n1 := getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 1))
        let n2 := getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 2))
        let ν := tetFaceNormalI cert.nodes cert.tets[t] f
        let tr0 := stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 0)) ν
        let tr1 := stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 1)) ν
        let tr2 := stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 2)) ν
        let nwX := match bcX with | .dirichlet => FixIv.exact 0 | .neumann w0 w1 w2 => faceWorkIv3D w0 w1 w2 n0.uhX n1.uhX n2.uhX cert.shift
        let nwY := match bcY with | .dirichlet => FixIv.exact 0 | .neumann w0 w1 w2 => faceWorkIv3D w0 w1 w2 n0.uhY n1.uhY n2.uhY cert.shift
        let nwZ := match bcZ with | .dirichlet => FixIv.exact 0 | .neumann w0 w1 w2 => faceWorkIv3D w0 w1 w2 n0.uhZ n1.uhZ n2.uhZ cert.shift
        let dwX := match bcX with | .neumann _ _ _ => FixIv.exact 0 | .dirichlet => faceWorkIv3D tr0.1 tr1.1 tr2.1 n0.uBarX n1.uBarX n2.uBarX (3 * cert.shift)
        let dwY := match bcY with | .neumann _ _ _ => FixIv.exact 0 | .dirichlet => faceWorkIv3D tr0.2.1 tr1.2.1 tr2.2.1 n0.uBarY n1.uBarY n2.uBarY (3 * cert.shift)
        let dwZ := match bcZ with | .neumann _ _ _ => FixIv.exact 0 | .dirichlet => faceWorkIv3D tr0.2.2 tr1.2.2 tr2.2.2 n0.uBarZ n1.uBarZ n2.uBarZ (3 * cert.shift)
        ((nwX.add nwY).add nwZ, (dwX.add dwY).add dwZ)
    have hFacePair := foldl_pair_iv_sound cert.shift 4 faceStep
      (fun f => match M.role t f with
        | .interior _ _ _ _ _ => 0
        | .boundary bcX bcY bcZ =>
          let u0 := cert.toRealUh (M.vIdx t (tetFaceVerts f 0))
          let u1 := cert.toRealUh (M.vIdx t (tetFaceVerts f 1))
          let u2 := cert.toRealUh (M.vIdx t (tetFaceVerts f 2))
          faceNeumannCompWork3D bcX (u0 0) (u1 0) (u2 0) +
          faceNeumannCompWork3D bcY (u0 1) (u1 1) (u2 1) +
          faceNeumannCompWork3D bcZ (u0 2) (u1 2) (u2 2))
      (fun f => match M.role t f with
        | .interior _ _ _ _ _ => 0
        | .boundary bcX bcY bcZ =>
          let ν := (M.tet t).faceNormal f
          let t0 := stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 0)) ν
          let t1 := stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 1)) ν
          let t2 := stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 2)) ν
          let u0 := M.uBar (M.vIdx t (tetFaceVerts f 0))
          let u1 := M.uBar (M.vIdx t (tetFaceVerts f 1))
          let u2 := M.uBar (M.vIdx t (tetFaceVerts f 2))
          faceDirichletCompWork3D bcX (t0 0) (t1 0) (t2 0) (u0 0) (u1 0) (u2 0) +
          faceDirichletCompWork3D bcY (t0 1) (t1 1) (t2 1) (u0 1) (u1 1) (u2 1) +
          faceDirichletCompWork3D bcZ (t0 2) (t1 2) (t2 2) (u0 2) (u1 2) (u2 2))
      (fun f => by
        have hrole_bd : ∀ bcX bcY bcZ, tetRoleF3 cert.tets[t] f = .boundary bcX bcY bcZ →
            M.role t f = .boundary (faceCompBCFast3DToReal cert.shift bcX)
              (faceCompBCFast3DToReal cert.shift bcY) (faceCompBCFast3DToReal cert.shift bcZ) := by
          intro bcX bcY bcZ h; dsimp only [M, FEMFastCert3D.toRealMesh]
          split
          · rename_i _ _ _ hr'; rw [h] at hr'; cases hr'; rfl
          · rename_i _ _ _ _ _ hr'; rw [h] at hr'; cases hr'
        have hrole_int : ∀ a b c d e, tetRoleF3 cert.tets[t] f = .interior a b c d e →
            ∃ a' b' c' d' e', M.role t f = .interior a' b' c' d' e' := by
          intro a b c d e h; dsimp only [M, FEMFastCert3D.toRealMesh]
          split
          · rename_i _ _ _ hr'; rw [h] at hr'; cases hr'
          · rename_i _ _ _ _ _ hr'; rw [h] at hr'; cases hr'; exact ⟨_, _, _, _, _, rfl⟩
        dsimp only [faceStep]
        cases hr : tetRoleF3 cert.tets[t] f with
        | interior a b c d e =>
          rcases hrole_int a b c d e hr with ⟨_, _, _, _, _, hM⟩
          rw [hM]; exact ⟨fixIv_exact_zero_sound cert.shift, fixIv_exact_zero_sound cert.shift⟩
        | boundary bcX bcY bcZ =>
          rw [hrole_bd bcX bcY bcZ hr]
          dsimp only
          have hnwX : (match bcX with
              | .dirichlet => FixIv.exact 0
              | .neumann w0 w1 w2 => faceWorkIv3D w0 w1 w2
                  (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 0))).uhX
                  (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 1))).uhX
                  (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 2))).uhX cert.shift).Contains cert.shift
              (faceNeumannCompWork3D (faceCompBCFast3DToReal cert.shift bcX)
                (cert.toRealUh (M.vIdx t (tetFaceVerts f 0)) 0)
                (cert.toRealUh (M.vIdx t (tetFaceVerts f 1)) 0)
                (cert.toRealUh (M.vIdx t (tetFaceVerts f 2)) 0)) := by
            cases bcX with
            | dirichlet => exact fixIv_exact_zero_sound cert.shift
            | neumann w0 w1 w2 =>
              have h1 := hfaceW_sound w0 w1 w2
                (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 0))).uhX
                (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 1))).uhX
                (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 2))).uhX 1
              simpa [one_mul, pow_one, faceCompBCFast3DToReal,
                faceNeumannCompWork3D, FEMFastCert3D.toRealUh, vec3d, M, FEMFastCert3D.toRealMesh, scaleReal] using h1
          have hnwY : (match bcY with
              | .dirichlet => FixIv.exact 0
              | .neumann w0 w1 w2 => faceWorkIv3D w0 w1 w2
                  (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 0))).uhY
                  (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 1))).uhY
                  (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 2))).uhY cert.shift).Contains cert.shift
              (faceNeumannCompWork3D (faceCompBCFast3DToReal cert.shift bcY)
                (cert.toRealUh (M.vIdx t (tetFaceVerts f 0)) 1)
                (cert.toRealUh (M.vIdx t (tetFaceVerts f 1)) 1)
                (cert.toRealUh (M.vIdx t (tetFaceVerts f 2)) 1)) := by
            cases bcY with
            | dirichlet => exact fixIv_exact_zero_sound cert.shift
            | neumann w0 w1 w2 =>
              have h1 := hfaceW_sound w0 w1 w2
                (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 0))).uhY
                (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 1))).uhY
                (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 2))).uhY 1
              simpa [one_mul, pow_one, faceCompBCFast3DToReal,
                faceNeumannCompWork3D, FEMFastCert3D.toRealUh, vec3d, M, FEMFastCert3D.toRealMesh, scaleReal] using h1
          have hnwZ : (match bcZ with
              | .dirichlet => FixIv.exact 0
              | .neumann w0 w1 w2 => faceWorkIv3D w0 w1 w2
                  (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 0))).uhZ
                  (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 1))).uhZ
                  (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 2))).uhZ cert.shift).Contains cert.shift
              (faceNeumannCompWork3D (faceCompBCFast3DToReal cert.shift bcZ)
                (cert.toRealUh (M.vIdx t (tetFaceVerts f 0)) 2)
                (cert.toRealUh (M.vIdx t (tetFaceVerts f 1)) 2)
                (cert.toRealUh (M.vIdx t (tetFaceVerts f 2)) 2)) := by
            cases bcZ with
            | dirichlet => exact fixIv_exact_zero_sound cert.shift
            | neumann w0 w1 w2 =>
              have h1 := hfaceW_sound w0 w1 w2
                (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 0))).uhZ
                (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 1))).uhZ
                (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 2))).uhZ 1
              simpa [one_mul, pow_one, faceCompBCFast3DToReal,
                faceNeumannCompWork3D, FEMFastCert3D.toRealUh, vec3d, M, FEMFastCert3D.toRealMesh, scaleReal] using h1
          have hdwX : (match bcX with
              | .neumann _ _ _ => FixIv.exact 0
              | .dirichlet => faceWorkIv3D
                  (stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 0)) (tetFaceNormalI cert.nodes cert.tets[t] f)).1
                  (stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 1)) (tetFaceNormalI cert.nodes cert.tets[t] f)).1
                  (stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 2)) (tetFaceNormalI cert.nodes cert.tets[t] f)).1
                  (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 0))).uBarX
                  (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 1))).uBarX
                  (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 2))).uBarX (3 * cert.shift)).Contains cert.shift
              (faceDirichletCompWork3D (faceCompBCFast3DToReal cert.shift bcX)
                (stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 0)) ((M.tet t).faceNormal f) 0)
                (stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 1)) ((M.tet t).faceNormal f) 0)
                (stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 2)) ((M.tet t).faceNormal f) 0)
                (M.uBar (M.vIdx t (tetFaceVerts f 0)) 0)
                (M.uBar (M.vIdx t (tetFaceVerts f 1)) 0)
                (M.uBar (M.vIdx t (tetFaceVerts f 2)) 0)) := by
            cases bcX with
            | neumann _ _ _ => exact fixIv_exact_zero_sound cert.shift
            | dirichlet =>
              rw [htr_eq t f (tetFaceVerts f 0) 0, htr_eq t f (tetFaceVerts f 1) 0, htr_eq t f (tetFaceVerts f 2) 0]
              have h1 := hfaceW_sound
                (stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 0)) (tetFaceNormalI cert.nodes cert.tets[t] f)).1
                (stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 1)) (tetFaceNormalI cert.nodes cert.tets[t] f)).1
                (stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 2)) (tetFaceNormalI cert.nodes cert.tets[t] f)).1
                (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 0))).uBarX
                (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 1))).uBarX
                (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 2))).uBarX 3
              simpa [faceCompBCFast3DToReal, faceDirichletCompWork3D,
                vec3d, M, FEMFastCert3D.toRealMesh] using h1
          have hdwY : (match bcY with
              | .neumann _ _ _ => FixIv.exact 0
              | .dirichlet => faceWorkIv3D
                  (stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 0)) (tetFaceNormalI cert.nodes cert.tets[t] f)).2.1
                  (stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 1)) (tetFaceNormalI cert.nodes cert.tets[t] f)).2.1
                  (stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 2)) (tetFaceNormalI cert.nodes cert.tets[t] f)).2.1
                  (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 0))).uBarY
                  (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 1))).uBarY
                  (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 2))).uBarY (3 * cert.shift)).Contains cert.shift
              (faceDirichletCompWork3D (faceCompBCFast3DToReal cert.shift bcY)
                (stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 0)) ((M.tet t).faceNormal f) 1)
                (stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 1)) ((M.tet t).faceNormal f) 1)
                (stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 2)) ((M.tet t).faceNormal f) 1)
                (M.uBar (M.vIdx t (tetFaceVerts f 0)) 1)
                (M.uBar (M.vIdx t (tetFaceVerts f 1)) 1)
                (M.uBar (M.vIdx t (tetFaceVerts f 2)) 1)) := by
            cases bcY with
            | neumann _ _ _ => exact fixIv_exact_zero_sound cert.shift
            | dirichlet =>
              rw [htr_eq t f (tetFaceVerts f 0) 1, htr_eq t f (tetFaceVerts f 1) 1, htr_eq t f (tetFaceVerts f 2) 1]
              have h1 := hfaceW_sound
                (stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 0)) (tetFaceNormalI cert.nodes cert.tets[t] f)).2.1
                (stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 1)) (tetFaceNormalI cert.nodes cert.tets[t] f)).2.1
                (stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 2)) (tetFaceNormalI cert.nodes cert.tets[t] f)).2.1
                (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 0))).uBarY
                (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 1))).uBarY
                (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 2))).uBarY 3
              simpa [faceCompBCFast3DToReal, faceDirichletCompWork3D,
                vec3d, M, FEMFastCert3D.toRealMesh] using h1
          have hdwZ : (match bcZ with
              | .neumann _ _ _ => FixIv.exact 0
              | .dirichlet => faceWorkIv3D
                  (stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 0)) (tetFaceNormalI cert.nodes cert.tets[t] f)).2.2
                  (stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 1)) (tetFaceNormalI cert.nodes cert.tets[t] f)).2.2
                  (stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 2)) (tetFaceNormalI cert.nodes cert.tets[t] f)).2.2
                  (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 0))).uBarZ
                  (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 1))).uBarZ
                  (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 2))).uBarZ (3 * cert.shift)).Contains cert.shift
              (faceDirichletCompWork3D (faceCompBCFast3DToReal cert.shift bcZ)
                (stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 0)) ((M.tet t).faceNormal f) 2)
                (stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 1)) ((M.tet t).faceNormal f) 2)
                (stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 2)) ((M.tet t).faceNormal f) 2)
                (M.uBar (M.vIdx t (tetFaceVerts f 0)) 2)
                (M.uBar (M.vIdx t (tetFaceVerts f 1)) 2)
                (M.uBar (M.vIdx t (tetFaceVerts f 2)) 2)) := by
            cases bcZ with
            | neumann _ _ _ => exact fixIv_exact_zero_sound cert.shift
            | dirichlet =>
              rw [htr_eq t f (tetFaceVerts f 0) 2, htr_eq t f (tetFaceVerts f 1) 2, htr_eq t f (tetFaceVerts f 2) 2]
              have h1 := hfaceW_sound
                (stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 0)) (tetFaceNormalI cert.nodes cert.tets[t] f)).2.2
                (stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 1)) (tetFaceNormalI cert.nodes cert.tets[t] f)).2.2
                (stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 2)) (tetFaceNormalI cert.nodes cert.tets[t] f)).2.2
                (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 0))).uBarZ
                (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 1))).uBarZ
                (getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 2))).uBarZ 3
              simpa [faceCompBCFast3DToReal, faceDirichletCompWork3D,
                vec3d, M, FEMFastCert3D.toRealMesh] using h1
          exact ⟨(fixIv_add_sub_sound cert.shift (fixIv_add_sub_sound cert.shift hnwX hnwY).1 hnwZ).1,
                 (fixIv_add_sub_sound cert.shift (fixIv_add_sub_sound cert.shift hdwX hdwY).1 hdwZ).1⟩)
    have hfold_eq : (List.finRange 4).foldl (fun (nw, dw) f =>
        match tetRoleF3 cert.tets[t] f with
        | .interior _ _ _ _ _ => (nw, dw)
        | .boundary bcX bcY bcZ =>
          let n0 := getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 0))
          let n1 := getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 1))
          let n2 := getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 2))
          let ν := tetFaceNormalI cert.nodes cert.tets[t] f
          let tr0 := stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 0)) ν
          let tr1 := stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 1)) ν
          let tr2 := stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 2)) ν
          let nwX := match bcX with | .dirichlet => FixIv.exact 0 | .neumann w0 w1 w2 => faceWorkIv3D w0 w1 w2 n0.uhX n1.uhX n2.uhX cert.shift
          let nwY := match bcY with | .dirichlet => FixIv.exact 0 | .neumann w0 w1 w2 => faceWorkIv3D w0 w1 w2 n0.uhY n1.uhY n2.uhY cert.shift
          let nwZ := match bcZ with | .dirichlet => FixIv.exact 0 | .neumann w0 w1 w2 => faceWorkIv3D w0 w1 w2 n0.uhZ n1.uhZ n2.uhZ cert.shift
          let dwX := match bcX with | .neumann _ _ _ => FixIv.exact 0 | .dirichlet => faceWorkIv3D tr0.1 tr1.1 tr2.1 n0.uBarX n1.uBarX n2.uBarX (3 * cert.shift)
          let dwY := match bcY with | .neumann _ _ _ => FixIv.exact 0 | .dirichlet => faceWorkIv3D tr0.2.1 tr1.2.1 tr2.2.1 n0.uBarY n1.uBarY n2.uBarY (3 * cert.shift)
          let dwZ := match bcZ with | .neumann _ _ _ => FixIv.exact 0 | .dirichlet => faceWorkIv3D tr0.2.2 tr1.2.2 tr2.2.2 n0.uBarZ n1.uBarZ n2.uBarZ (3 * cert.shift)
          (nw.add ((nwX.add nwY).add nwZ), dw.add ((dwX.add dwY).add dwZ))) (FixIv.exact 0, FixIv.exact 0) =
        (List.finRange 4).foldl (fun (a1, a2) f => let (x1, x2) := faceStep f; (a1.add x1, a2.add x2))
          (FixIv.exact 0, FixIv.exact 0) := by
      have hfn : ∀ (acc : FixIv × FixIv) (f : Fin 4),
          (match tetRoleF3 cert.tets[t] f with
          | .interior _ _ _ _ _ => acc
          | .boundary bcX bcY bcZ =>
            let n0 := getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 0))
            let n1 := getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 1))
            let n2 := getNodeF3 cert.nodes (tetVIdxF3 cert.tets[t] (tetFaceVerts f 2))
            let ν := tetFaceNormalI cert.nodes cert.tets[t] f
            let tr0 := stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 0)) ν
            let tr1 := stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 1)) ν
            let tr2 := stressTractionI3 (tetSigF3 cert.tets[t] (tetFaceVerts f 2)) ν
            let nwX := match bcX with | .dirichlet => FixIv.exact 0 | .neumann w0 w1 w2 => faceWorkIv3D w0 w1 w2 n0.uhX n1.uhX n2.uhX cert.shift
            let nwY := match bcY with | .dirichlet => FixIv.exact 0 | .neumann w0 w1 w2 => faceWorkIv3D w0 w1 w2 n0.uhY n1.uhY n2.uhY cert.shift
            let nwZ := match bcZ with | .dirichlet => FixIv.exact 0 | .neumann w0 w1 w2 => faceWorkIv3D w0 w1 w2 n0.uhZ n1.uhZ n2.uhZ cert.shift
            let dwX := match bcX with | .neumann _ _ _ => FixIv.exact 0 | .dirichlet => faceWorkIv3D tr0.1 tr1.1 tr2.1 n0.uBarX n1.uBarX n2.uBarX (3 * cert.shift)
            let dwY := match bcY with | .neumann _ _ _ => FixIv.exact 0 | .dirichlet => faceWorkIv3D tr0.2.1 tr1.2.1 tr2.2.1 n0.uBarY n1.uBarY n2.uBarY (3 * cert.shift)
            let dwZ := match bcZ with | .neumann _ _ _ => FixIv.exact 0 | .dirichlet => faceWorkIv3D tr0.2.2 tr1.2.2 tr2.2.2 n0.uBarZ n1.uBarZ n2.uBarZ (3 * cert.shift)
            (acc.1.add ((nwX.add nwY).add nwZ), acc.2.add ((dwX.add dwY).add dwZ))) =
          (acc.1.add (faceStep f).1, acc.2.add (faceStep f).2) := by
        intro ⟨a1, a2⟩ f
        dsimp only [faceStep]
        cases tetRoleF3 cert.tets[t] f with
        | interior _ _ _ _ _ => simp [FixIv.add, FixIv.exact]
        | boundary _ _ _ => rfl
      exact foldl_congr_iv _ _ hfn (List.finRange 4) (FixIv.exact 0, FixIv.exact 0)
    unfold tetEnergiesStep3D
    dsimp only
    rw [hfold_eq]
    refine ⟨(fixIv_add_sub_sound cert.shift heH_half (fixIv_add_sub_sound cert.shift (by simpa [TetGeom.p1VolumeWork, TetGeom.vol] using hbWork) hFacePair.1).1).2.1,
            (fixIv_add_sub_sound cert.shift hFacePair.2 heHat_half).2.1, heDiff⟩
  have htot := foldl_triple_iv_sound cert.shift cert.tets.size (tetEnergiesStep3D cert S_iv C_iv) _ _ _ hstep
  have hU_eq : (∑ t : Fin cert.tets.size,
      ((1 / 2 : ℝ) * tetCompInner (M.tet t) cl.S (M.primalStress cl.C cert.toRealUh t) (M.primalStress cl.C cert.toRealUh t) -
        ((M.tet t).p1VolumeWork (M.body t) (M.tetDisp cert.toRealUh t) +
          ∑ f : Fin 4, match M.role t f with
            | .interior _ _ _ _ _ => 0
            | .boundary bcX bcY bcZ =>
              let u0 := cert.toRealUh (M.vIdx t (tetFaceVerts f 0))
              let u1 := cert.toRealUh (M.vIdx t (tetFaceVerts f 1))
              let u2 := cert.toRealUh (M.vIdx t (tetFaceVerts f 2))
              faceNeumannCompWork3D bcX (u0 0) (u1 0) (u2 0) +
              faceNeumannCompWork3D bcY (u0 1) (u1 1) (u2 1) +
              faceNeumannCompWork3D bcZ (u0 2) (u1 2) (u2 2)))) =
      (1 / 2 : ℝ) * mesh3DCompInner M cl.S (M.primalStress cl.C cert.toRealUh) (M.primalStress cl.C cert.toRealUh) -
        mesh3DExternalWork M cert.toRealUh := by
    unfold mesh3DCompInner mesh3DExternalWork
    rw [Finset.sum_sub_distrib, ← Finset.mul_sum]
    congr 1; apply Finset.sum_congr rfl; intro t _; congr 1; apply Finset.sum_congr rfl; intro f _; cases M.role t f <;> rfl
  have hL_eq : (∑ t : Fin cert.tets.size,
      ((∑ f : Fin 4, match M.role t f with
          | .interior _ _ _ _ _ => 0
          | .boundary bcX bcY bcZ =>
            let ν := (M.tet t).faceNormal f
            let t0 := stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 0)) ν
            let t1 := stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 1)) ν
            let t2 := stressTraction3D (cert.toRealSigHat t (tetFaceVerts f 2)) ν
            let u0 := M.uBar (M.vIdx t (tetFaceVerts f 0))
            let u1 := M.uBar (M.vIdx t (tetFaceVerts f 1))
            let u2 := M.uBar (M.vIdx t (tetFaceVerts f 2))
            faceDirichletCompWork3D bcX (t0 0) (t1 0) (t2 0) (u0 0) (u1 0) (u2 0) +
            faceDirichletCompWork3D bcY (t0 1) (t1 1) (t2 1) (u0 1) (u1 1) (u2 1) +
            faceDirichletCompWork3D bcZ (t0 2) (t1 2) (t2 2) (u0 2) (u1 2) (u2 2)) -
        (1 / 2 : ℝ) * tetCompInner (M.tet t) cl.S (cert.toRealSigHat t) (cert.toRealSigHat t))) =
      mesh3DDirichletWork M cert.toRealSigHat M.uBar -
        (1 / 2 : ℝ) * mesh3DCompInner M cl.S cert.toRealSigHat cert.toRealSigHat := by
    unfold mesh3DDirichletWork mesh3DCompInner
    rw [Finset.sum_sub_distrib, ← Finset.mul_sum]
    congr 1; apply Finset.sum_congr rfl; intro t _; apply Finset.sum_congr rfl; intro f _; cases M.role t f <;> rfl
  dsimp only [compEnergiesFast3D]
  rw [hU_eq, hL_eq] at htot
  exact htot

set_option maxHeartbeats 1200000 in
/-- **Theorem 6.12 (`checkFEMFast3D_sound`):**
Full end-to-end kernel soundness of `checkFEMFast3D` (exact equilibrium case `divTol = jmpTol = 0`):
when `checkFEMFast3D cert = true`, the fixed-scale 3D integer certificate constructs an exact
`ComplianceLDLT3D` and positively oriented 3D `TetMesh3D` satisfying `KinAdmissible`,
`Mesh3DEquilibrated`, `NoHiddenInteriorFaces3D`, AND rigorous outward-rounded real energy bounds
bridging directly into `mesh3d_prager_synge_continuum_certification` for any ambient 3D model! -/
theorem checkFEMFast3D_sound (cert : FEMFastCert3D)
    (hok : checkFEMFast3D cert = true)
    (hdiv0 : cert.divTol = 0) (hjmp0 : cert.jmpTol = 0) :
    ∃ (cl : ComplianceLDLT3D) (M : TetMesh3D cert.nodes.size cert.tets.size),
      (∀ i j : Fin 6, cl.S i j = (getRat2 cert.compliance.S i.val j.val : ℝ)) ∧
      (∀ i j : Fin 6, cl.C i j = (getRat2 cert.compliance.C i.val j.val : ℝ)) ∧
      M.KinAdmissible cert.toRealUh ∧
      Mesh3DEquilibrated M cert.toRealSigHat ∧
      NoHiddenInteriorFaces3D M ∧
      (scaleReal cert.shift cert.claimedLDual ≤
        mesh3DDirichletWork M cert.toRealSigHat M.uBar - (1 / 2 : ℝ) * mesh3DCompInner M cl.S cert.toRealSigHat cert.toRealSigHat) ∧
      ((1 / 2 : ℝ) * mesh3DCompInner M cl.S (M.primalStress cl.C cert.toRealUh) (M.primalStress cl.C cert.toRealUh) -
        mesh3DExternalWork M cert.toRealUh ≤ scaleReal cert.shift cert.claimedUPrimal) ∧
      (mesh3DCompInner M cl.S (M.primalStress cl.C cert.toRealUh - cert.toRealSigHat)
        (M.primalStress cl.C cert.toRealUh - cert.toRealSigHat) ≤ scaleReal cert.shift cert.claimedErrorSq) ∧
      (∀ {E : Type*} [AddCommGroup E] [Module ℝ E]
         (mod : ContinuumElasticityModel3D M cl cert.toRealUh cert.toRealSigHat E),
         let Pi_star := (1 / 2 : ℝ) * mod.cs.normSq mod.σstar - mod.L_star
         scaleReal cert.shift cert.claimedLDual ≤ Pi_star ∧
         Pi_star ≤ scaleReal cert.shift cert.claimedUPrimal ∧
         mod.cs.normSq (mod.σstar - mod.ι (M.primalStress cl.C cert.toRealUh)) ≤
           scaleReal cert.shift cert.claimedErrorSq ∧
         mod.cs.normSq (mod.σstar - mod.ι cert.toRealSigHat) ≤
           scaleReal cert.shift cert.claimedErrorSq) := by
  unfold checkFEMFast3D at hok
  dsimp only at hok
  simp only [Bool.and_eq_true, List.all_eq_true, decide_eq_true_eq] at hok
  rcases hok with ⟨⟨⟨⟨⟨⟨hcomp, hvalid_l⟩, hkin⟩, hequil_l⟩, hrole_l⟩, hnohid⟩, ⟨hL_chk, hU_chk⟩, hE_chk⟩
  rcases checkCompliance3DRat_sound cert.compliance hcomp with ⟨cl, hS, hC⟩
  have hvalid : ∀ t : Fin cert.tets.size, checkTetValidFast3D cert.nodes cert.tets[t] = true :=
    fun t => hvalid_l t (List.mem_finRange t)
  have hrole : ∀ (t : Fin cert.tets.size) (f : Fin 4), checkHalfFaceFast3D cert t f = true :=
    fun t f => hrole_l t (List.mem_finRange t) f (List.mem_finRange f)
  let M := cert.toRealMesh hvalid hrole
  have h2pos : (0 : ℝ) < (2 : ℝ) ^ cert.shift := by positivity
  have h2ne : (2 : ℝ) ^ cert.shift ≠ 0 := ne_of_gt h2pos
  have hlt_v : ∀ (t : Fin cert.tets.size) (j : Fin 4), tetVIdxF3 cert.tets[t] j < cert.nodes.size :=
    fun t j => tetVIdxF3_lt (hvalid t) j
  have hfn_eq : ∀ (t : Fin cert.tets.size) (f : Fin 4) (c : Fin 3),
      (M.tet t).faceNormal f c =
        ((match c with
          | ⟨0, _⟩ => (tetFaceNormalI cert.nodes cert.tets[t] f).1
          | ⟨1, _⟩ => (tetFaceNormalI cert.nodes cert.tets[t] f).2.1
          | ⟨2, _⟩ => (tetFaceNormalI cert.nodes cert.tets[t] f).2.2 : Int) : ℝ) / ((2 : ℝ) ^ cert.shift) ^ 2 := by
    intro t f c
    unfold TetMesh3D.tet TetGeom.faceNormal cross3D tetFaceNormalI cross3I sub3I nodeCoordI3
    dsimp only [M, FEMFastCert3D.toRealMesh, Pi.sub_apply]
    fin_cases c <;> simp only [vec3d, scaleReal] <;> push_cast <;> field_simp [h2ne]
  have htr_eq : ∀ (t : Fin cert.tets.size) (f : Fin 4) (j : Fin 4) (c : Fin 3),
      stressTraction3D (cert.toRealSigHat t j) ((M.tet t).faceNormal f) c =
        ((match c with
          | ⟨0, _⟩ => (stressTractionI3 (tetSigF3 cert.tets[t] j) (tetFaceNormalI cert.nodes cert.tets[t] f)).1
          | ⟨1, _⟩ => (stressTractionI3 (tetSigF3 cert.tets[t] j) (tetFaceNormalI cert.nodes cert.tets[t] f)).2.1
          | ⟨2, _⟩ => (stressTractionI3 (tetSigF3 cert.tets[t] j) (tetFaceNormalI cert.nodes cert.tets[t] f)).2.2 : Int) : ℝ) /
        ((2 : ℝ) ^ cert.shift) ^ 3 := by
    intro t f j c
    unfold stressTraction3D stressTractionI3 FEMFastCert3D.toRealSigHat
    rw [hfn_eq t f 0, hfn_eq t f 1, hfn_eq t f 2]
    fin_cases c <;> simp only [vec3d, voigt6IGet, scaleReal] <;> push_cast <;> field_simp [h2ne]
  have hkinReal : M.KinAdmissible cert.toRealUh := by
    intro i c hfix
    unfold checkKinAdmissibleFast3D at hkin
    simp only [List.all_eq_true, Bool.and_eq_true] at hkin
    have hi := hkin i (List.mem_finRange i)
    dsimp only [M, FEMFastCert3D.toRealMesh, FEMFastCert3D.toRealUh] at hfix ⊢
    simp only [getNodeF3, i.isLt, ↓reduceDIte] at hfix ⊢
    fin_cases c
    · have h1 := hi.1.1
      change (if (cert.nodes[i.val]'i.isLt).fixX then decide ((cert.nodes[i.val]'i.isLt).uhX = (cert.nodes[i.val]'i.isLt).uBarX) else true) = true at h1
      simp only [hfix, ↓reduceIte, decide_eq_true_eq] at h1
      simp only [vec3d, scaleReal, h1]
    · have h1 := hi.1.2
      change (if (cert.nodes[i.val]'i.isLt).fixY then decide ((cert.nodes[i.val]'i.isLt).uhY = (cert.nodes[i.val]'i.isLt).uBarY) else true) = true at h1
      simp only [hfix, ↓reduceIte, decide_eq_true_eq] at h1
      simp only [vec3d, scaleReal, h1]
    · have h1 := hi.2
      change (if (cert.nodes[i.val]'i.isLt).fixZ then decide ((cert.nodes[i.val]'i.isLt).uhZ = (cert.nodes[i.val]'i.isLt).uBarZ) else true) = true at h1
      simp only [hfix, ↓reduceIte, decide_eq_true_eq] at h1
      simp only [vec3d, scaleReal, h1]
  have heqReal : Mesh3DEquilibrated M cert.toRealSigHat := by
    refine ⟨?_, ?_, ?_⟩
    · intro t c
      have heqt := hequil_l t (List.mem_finRange t)
      unfold checkTetEquilFast3D withinTolI at heqt
      rw [hdiv0] at heqt
      simp only [mul_zero, neg_zero, Bool.and_eq_true, decide_eq_true_eq] at heqt
      have hrx0 : ((2 ^ cert.shift : Nat) : Int) *
          (-((stressTractionI3 cert.tets[t].sig0 (tetFaceNormalI cert.nodes cert.tets[t] 0)).1 +
             (stressTractionI3 cert.tets[t].sig1 (tetFaceNormalI cert.nodes cert.tets[t] 1)).1 +
             (stressTractionI3 cert.tets[t].sig2 (tetFaceNormalI cert.nodes cert.tets[t] 2)).1 +
             (stressTractionI3 cert.tets[t].sig3 (tetFaceNormalI cert.nodes cert.tets[t] 3)).1)) +
          tetSixVolI cert.nodes cert.tets[t] * cert.tets[t].bx = 0 := by omega
      have hry0 : ((2 ^ cert.shift : Nat) : Int) *
          (-((stressTractionI3 cert.tets[t].sig0 (tetFaceNormalI cert.nodes cert.tets[t] 0)).2.1 +
             (stressTractionI3 cert.tets[t].sig1 (tetFaceNormalI cert.nodes cert.tets[t] 1)).2.1 +
             (stressTractionI3 cert.tets[t].sig2 (tetFaceNormalI cert.nodes cert.tets[t] 2)).2.1 +
             (stressTractionI3 cert.tets[t].sig3 (tetFaceNormalI cert.nodes cert.tets[t] 3)).2.1)) +
          tetSixVolI cert.nodes cert.tets[t] * cert.tets[t].by_ = 0 := by omega
      have hrz0 : ((2 ^ cert.shift : Nat) : Int) *
          (-((stressTractionI3 cert.tets[t].sig0 (tetFaceNormalI cert.nodes cert.tets[t] 0)).2.2 +
             (stressTractionI3 cert.tets[t].sig1 (tetFaceNormalI cert.nodes cert.tets[t] 1)).2.2 +
             (stressTractionI3 cert.tets[t].sig2 (tetFaceNormalI cert.nodes cert.tets[t] 2)).2.2 +
             (stressTractionI3 cert.tets[t].sig3 (tetFaceNormalI cert.nodes cert.tets[t] 3)).2.2)) +
          tetSixVolI cert.nodes cert.tets[t] * cert.tets[t].bz = 0 := by omega
      have hV6eq : (M.tet t).sixVol = (tetSixVolI cert.nodes cert.tets[t] : ℝ) / ((2 : ℝ) ^ cert.shift) ^ 3 := by
        unfold TetMesh3D.tet TetGeom.sixVol dot3D cross3D tetSixVolI dot3I cross3I sub3I nodeCoordI3
        dsimp only [M, FEMFastCert3D.toRealMesh, Pi.sub_apply, tetVIdxF3, vec3d, scaleReal]
        push_cast; field_simp [h2ne]
      have hV6ne : (tetSixVolI cert.nodes cert.tets[t] : ℝ) ≠ 0 := by
        have hpos : 0 < (M.tet t).sixVol := M.vol_pos t
        rw [hV6eq] at hpos
        have h1 : 0 < (tetSixVolI cert.nodes cert.tets[t] : ℝ) := by
          have := mul_pos hpos (pow_pos h2pos 3)
          rwa [div_mul_cancel₀ _ (pow_ne_zero 3 h2ne)] at this
        exact ne_of_gt h1
      have hdiv_alg : ∀ (a0 a1 a2 a3 b V6 : Int), (V6 : ℝ) ≠ 0 →
          ((2 ^ cert.shift : Nat) : Int) * (-(a0 + a1 + a2 + a3)) + V6 * b = 0 →
          -((a0 : ℝ) / ((2 : ℝ) ^ cert.shift) ^ 3 + (a1 : ℝ) / ((2 : ℝ) ^ cert.shift) ^ 3 +
            (a2 : ℝ) / ((2 : ℝ) ^ cert.shift) ^ 3 + (a3 : ℝ) / ((2 : ℝ) ^ cert.shift) ^ 3) /
            ((V6 : ℝ) / ((2 : ℝ) ^ cert.shift) ^ 3) +
          (b : ℝ) / (2 : ℝ) ^ cert.shift = 0 := by
        intro a0 a1 a2 a3 b V6 hVne hI
        have hR : ((2 : ℝ) ^ cert.shift) * (-((a0 : ℝ) + (a1 : ℝ) + (a2 : ℝ) + (a3 : ℝ))) +
            (V6 : ℝ) * (b : ℝ) = 0 := by exact_mod_cast hI
        field_simp [h2ne, hVne]; linarith
      have hdiv_tr : ∀ c' : Fin 3, (M.tet t).affineDiv (cert.toRealSigHat t) c' =
          -(∑ i : Fin 4, stressTraction3D (cert.toRealSigHat t i) ((M.tet t).faceNormal i) c') / (M.tet t).sixVol := by
        intro c'; unfold TetGeom.affineDiv TetGeom.gradLambda stressTraction3D
        fin_cases c' <;> simp only [vec3d, Fin.sum_univ_four] <;> ring
      rw [hdiv_tr c, hV6eq]
      simp only [Fin.sum_univ_four]
      rw [htr_eq t 0 0 c, htr_eq t 1 1 c, htr_eq t 2 2 c, htr_eq t 3 3 c]
      dsimp only [M, FEMFastCert3D.toRealMesh, tetSigF3]
      fin_cases c
      · simp only [vec3d, scaleReal]; exact hdiv_alg _ _ _ _ _ _ hV6ne hrx0
      · simp only [vec3d, scaleReal]; exact hdiv_alg _ _ _ _ _ _ hV6ne hry0
      · simp only [vec3d, scaleReal]; exact hdiv_alg _ _ _ _ _ _ hV6ne hrz0
    · intro t f t' f' p0 p1 p2 hrole_eq
      have hrf := hrole t f
      dsimp only [M, FEMFastCert3D.toRealMesh] at hrole_eq
      split at hrole_eq
      · cases hrole_eq
      · rename_i mt mf q0 q1 q2 hr
        have ht' : mt = t'.val := by cases hrole_eq; rfl
        have hf' : mf = f'.val := by cases hrole_eq; rfl
        have hq0 : q0 = p0.val := by cases hrole_eq; rfl
        have hq1 : q1 = p1.val := by cases hrole_eq; rfl
        have hq2 : q2 = p2.val := by cases hrole_eq; rfl
        subst ht'; subst hf'; subst hq0; subst hq1; subst hq2
        unfold checkHalfFaceFast3D at hrf
        dsimp only at hrf
        rw [hr, hjmp0] at hrf
        simp only [Bool.and_eq_true] at hrf
        have h2 := hrf.2
        simp only [t'.isLt, f'.isLt, p0.isLt, p1.isLt, p2.isLt, ↓reduceDIte, Fin.eta] at h2
        split at h2
        · rename_i mt2 mf2 r0 r1 r2 hr'
          simp only [withinTolI, neg_zero, Bool.and_eq_true, decide_eq_true_eq] at h2
          rcases h2 with ⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨⟨_, _⟩, _⟩, _⟩, _⟩, _⟩, hw0x⟩, hw0y⟩, hw0z⟩, hw1x⟩, hw1y⟩, hw1z⟩, hw2x⟩, hw2y⟩, hw2z⟩
          have hpair0 : ∀ (a b : Int), 0 ≤ a + b ∧ a + b ≤ 0 →
              (a : ℝ) / ((2 : ℝ) ^ cert.shift) ^ 3 + (b : ℝ) / ((2 : ℝ) ^ cert.shift) ^ 3 = 0 := by
            intro a b hab
            have hi : a + b = 0 := by omega
            have hR : (a : ℝ) + (b : ℝ) = 0 := by exact_mod_cast hi
            rw [← add_div, hR, zero_div]
          refine ⟨?_, ?_, ?_⟩
          · intro c; rw [htr_eq t f _ c, htr_eq t' f' _ c]; fin_cases c <;> dsimp only
            · exact hpair0 _ _ hw0x
            · exact hpair0 _ _ hw0y
            · exact hpair0 _ _ hw0z
          · intro c; rw [htr_eq t f _ c, htr_eq t' f' _ c]; fin_cases c <;> dsimp only
            · exact hpair0 _ _ hw1x
            · exact hpair0 _ _ hw1y
            · exact hpair0 _ _ hw1z
          · intro c; rw [htr_eq t f _ c, htr_eq t' f' _ c]; fin_cases c <;> dsimp only
            · exact hpair0 _ _ hw2x
            · exact hpair0 _ _ hw2y
            · exact hpair0 _ _ hw2z
        · simp at h2
    · intro t f bcX bcY bcZ hrole_eq
      have hrf := hrole t f
      dsimp only [M, FEMFastCert3D.toRealMesh] at hrole_eq
      split at hrole_eq
      · rename_i bX bY bZ hr
        cases hrole_eq
        unfold checkHalfFaceFast3D at hrf
        dsimp only at hrf
        rw [hr, hjmp0] at hrf
        simp only [Bool.and_eq_true] at hrf
        have hcomp_eq : ∀ (v w : Int),
            (withinTolI (v - ((2 ^ (2 * cert.shift) : Nat) : Int) * w) 0 = true) →
            (v : ℝ) / ((2 : ℝ) ^ cert.shift) ^ 3 = scaleReal cert.shift w := by
          intro v w htol
          unfold withinTolI at htol; simp only [neg_zero, Bool.and_eq_true, decide_eq_true_eq] at htol
          have hvi : v = ((2 ^ (2 * cert.shift) : Nat) : Int) * w := by omega
          have hvR : (v : ℝ) = ((2 : ℝ) ^ cert.shift) ^ 2 * (w : ℝ) := by
            have : (v : ℝ) = (((2 ^ (2 * cert.shift) : Nat) : Int) : ℝ) * (w : ℝ) := by exact_mod_cast hvi
            rw [this]; push_cast; rw [pow_mul']
          rw [hvR]; unfold scaleReal; field_simp [h2ne]
        refine ⟨?_, ?_, ?_⟩
        · intro w0 w1 w2 hx; cases bX with
          | dirichlet => simp [faceCompBCFast3DToReal] at hx
          | neumann u0 u1 u2 =>
            simp only [faceCompBCFast3DToReal, FaceCompBC3D.neumann.injEq] at hx
            rcases hx with ⟨rfl, rfl, rfl⟩
            have hok := hrf.2.1.1; simp only [Bool.and_eq_true] at hok
            rw [htr_eq t f _ 0, htr_eq t f _ 0, htr_eq t f _ 0]
            exact ⟨hcomp_eq _ _ hok.1.1, hcomp_eq _ _ hok.1.2, hcomp_eq _ _ hok.2⟩
        · intro w0 w1 w2 hy; cases bY with
          | dirichlet => simp [faceCompBCFast3DToReal] at hy
          | neumann u0 u1 u2 =>
            simp only [faceCompBCFast3DToReal, FaceCompBC3D.neumann.injEq] at hy
            rcases hy with ⟨rfl, rfl, rfl⟩
            have hok := hrf.2.1.2; simp only [Bool.and_eq_true] at hok
            rw [htr_eq t f _ 1, htr_eq t f _ 1, htr_eq t f _ 1]
            exact ⟨hcomp_eq _ _ hok.1.1, hcomp_eq _ _ hok.1.2, hcomp_eq _ _ hok.2⟩
        · intro w0 w1 w2 hz; cases bZ with
          | dirichlet => simp [faceCompBCFast3DToReal] at hz
          | neumann u0 u1 u2 =>
            simp only [faceCompBCFast3DToReal, FaceCompBC3D.neumann.injEq] at hz
            rcases hz with ⟨rfl, rfl, rfl⟩
            have hok := hrf.2.2; simp only [Bool.and_eq_true] at hok
            rw [htr_eq t f _ 2, htr_eq t f _ 2, htr_eq t f _ 2]
            exact ⟨hcomp_eq _ _ hok.1.1, hcomp_eq _ _ hok.1.2, hcomp_eq _ _ hok.2⟩
      · cases hrole_eq
  have hnohidReal := checkNoHiddenInteriorFacesFast3D_sound cert hvalid hrole hnohid
  have henerg := compEnergiesFast3D_sound cert cl hS hC hvalid hrole
  have hscale_mono : ∀ a b : Int, a ≤ b → scaleReal cert.shift a ≤ scaleReal cert.shift b := by
    intro a b hab; unfold scaleReal
    exact div_le_div_of_nonneg_right (by exact_mod_cast hab) (le_of_lt h2pos)
  have hL_le : scaleReal cert.shift cert.claimedLDual ≤
      mesh3DDirichletWork M cert.toRealSigHat M.uBar - (1 / 2 : ℝ) * mesh3DCompInner M cl.S cert.toRealSigHat cert.toRealSigHat :=
    le_trans (hscale_mono _ _ hL_chk) henerg.2.1.1
  have hU_le : (1 / 2 : ℝ) * mesh3DCompInner M cl.S (M.primalStress cl.C cert.toRealUh) (M.primalStress cl.C cert.toRealUh) -
      mesh3DExternalWork M cert.toRealUh ≤ scaleReal cert.shift cert.claimedUPrimal :=
    le_trans henerg.1.2 (hscale_mono _ _ hU_chk)
  have hE_le : mesh3DCompInner M cl.S (M.primalStress cl.C cert.toRealUh - cert.toRealSigHat)
      (M.primalStress cl.C cert.toRealUh - cert.toRealSigHat) ≤ scaleReal cert.shift cert.claimedErrorSq :=
    le_trans henerg.2.2.2 (hscale_mono _ _ hE_chk)
  refine ⟨cl, M, hS, hC, hkinReal, heqReal, hnohidReal, hL_le, hU_le, hE_le, ?_⟩
  intro E _ _ mod
  have hps := mesh3d_prager_synge_continuum_certification M cl cert.toRealUh cert.toRealSigHat hkinReal heqReal mod
  exact ⟨le_trans hL_le hps.2.2.2.2.1, le_trans hps.2.2.2.2.2.1 hU_le,
         le_trans hps.2.2.1 hE_le, le_trans hps.2.2.2.1 hE_le⟩

end ContinuumFEM
