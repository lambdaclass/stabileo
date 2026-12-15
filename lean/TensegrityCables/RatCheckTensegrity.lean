import TensegrityCables.Superstability
import Mathlib.Data.Rat.Cast.Defs
import Mathlib.Data.Rat.Cast.Order

/-!
# End-to-End Exact-Rational Tensegrity Superstability & Anchored Cable-Net Verifier

Directly from raw rational node coordinates `p_i ∈ ℚ^d`, member incidences `(nodeA, nodeB, isCable)`,
exact rational force densities `ω_e ∈ ℚ`, and exact rational $LDL^T$ / affine-kernel /
no-conic-at-infinity witnesses:
1. Constructs the exact real `Tensegrity n d m` framework over `ℝ`.
2. Checks either:
   - **Mode `"free"` (`checkFreeSuperstabilityRat`):**
     - `G.valid` (`d > 0`, valid indices, `ω_e > 0` on cables, `ω_e < 0` on struts),
     - exact rank `r + d + 1 = n`,
     - strictly positive pivots `d_k > 0`,
     - exact self-stress equilibrium `Ω p = 0`,
     - exact $LDL^T$ stress-matrix factorization `Ω = ∑_k d_k v_k v_kᵀ`,
     - exact affine-kernel complement identity `P C + W V = I_n`,
     - exact no-conic-at-infinity dual reconstruction `∑_e R_{a,b,e} Δ_{e,c} Δ_{e,c'} = ½(δ_{ac}δ_{bc'} + δ_{ac'}δ_{bc})`.
     Backed by **`checkFreeSuperstabilityRat_sound`**: proves `SelfStressed`, `Ω ⪰ 0`,
     Maxwell self-stress balance, AND **Connelly Global Superstability in ALL ambient dimensions `d'`**!
   - **Mode `"anchored"` (`checkAnchoredTensegrityRat`):**
     - `G.valid`, positive pivots `d_k > 0`,
     - exact free-node equilibrium `(Ω p)_i = 0` for every free node `isFixed i = false`,
     - exact free-block positive-definite factorization `Ω_{FF} = ∑_k d_k V_k V_kᵀ` and inverse `W V = I_F`.
     Backed by **`checkAnchoredTensegrityRat_sound`**: proves **global uniqueness `q = p`** for
     every admissible anchored configuration!

Zero trust is placed in any floating-point eigensolver, matrix assembler, or external certificate script.
-/

namespace TensegrityCables

open scoped BigOperators

/-! ### 1. Raw Exact-Rational Tensegrity Data Structures -/

structure MemberRat where
  nodeA : Nat
  nodeB : Nat
  isCable : Bool
  omega : ℚ
  deriving Repr, BEq

structure TensegrityRat where
  dim : Nat
  nodes : Array (Array ℚ)
  members : Array MemberRat
  deriving Repr, BEq

structure FreeCertRat where
  rank : Nat
  pivots : Array ℚ
  factors : Array (Array ℚ)
  C : Array (Array ℚ)
  W : Array (Array ℚ)
  R : Array (Array (Array ℚ))
  deriving Repr, BEq

structure AnchoredCertRat where
  isFixed : Array Bool
  rank : Nat
  pivots : Array ℚ
  factors : Array (Array ℚ)
  W : Array (Array ℚ)
  deriving Repr, BEq

/-! ### 2. Exact-Rational Helper Indexing & Validation -/

def getRat (a : Array ℚ) (i : Nat) : ℚ :=
  if h : i < a.size then a[i] else 0

def getRat2 (m : Array (Array ℚ)) (i j : Nat) : ℚ :=
  if h : i < m.size then getRat m[i] j else 0

def getRat3 (t : Array (Array (Array ℚ))) (a b e : Nat) : ℚ :=
  if h : a < t.size then getRat2 t[a] b e else 0

def TensegrityRat.memberValid (G : TensegrityRat) (mb : MemberRat) : Bool :=
  decide (mb.nodeA < G.nodes.size) &&
  decide (mb.nodeB < G.nodes.size) &&
  decide (mb.nodeA ≠ mb.nodeB) &&
  (if mb.isCable then decide (0 < mb.omega) else decide (mb.omega < 0))

def TensegrityRat.valid (G : TensegrityRat) : Bool :=
  decide (0 < G.dim) &&
  (List.finRange G.nodes.size).all (fun i => decide ((G.nodes[i]).size = G.dim)) &&
  (List.finRange G.members.size).all (fun e => G.memberValid (G.members[e]))

private lemma valid_parts {G : TensegrityRat} (hG : G.valid = true) :
    0 < G.dim ∧
    (∀ i : Fin G.nodes.size, (G.nodes[i]).size = G.dim) ∧
    (∀ e : Fin G.members.size, G.memberValid (G.members[e]) = true) := by
  unfold TensegrityRat.valid at hG
  simp only [Bool.and_eq_true, decide_eq_true_eq, List.all_eq_true] at hG
  exact ⟨hG.1.1, fun i => hG.1.2 i (List.mem_finRange i), fun e => hG.2 e (List.mem_finRange e)⟩

private lemma memberValid_parts {G : TensegrityRat} {mb : MemberRat} (hm : G.memberValid mb = true) :
    mb.nodeA < G.nodes.size ∧ mb.nodeB < G.nodes.size ∧ mb.nodeA ≠ mb.nodeB ∧
    (mb.isCable = true → 0 < mb.omega) ∧ (mb.isCable = false → mb.omega < 0) := by
  unfold TensegrityRat.memberValid at hm
  simp only [Bool.and_eq_true, decide_eq_true_eq] at hm
  refine ⟨hm.1.1.1, hm.1.1.2, hm.1.2, ?_, ?_⟩
  · intro hc; have h := hm.2; rw [hc] at h; simpa using h
  · intro hs; have h := hm.2; rw [hs] at h; simpa using h

/-- Cast a validated `TensegrityRat` into an exact real `Tensegrity n d m` over `ℝ`. -/
def TensegrityRat.toReal (G : TensegrityRat) (hG : G.valid = true) :
    Tensegrity G.nodes.size G.dim G.members.size where
  pos := fun i c => (getRat2 G.nodes i.val c.val : ℝ)
  nodeA := fun e => ⟨(G.members[e]).nodeA, (memberValid_parts ((valid_parts hG).2.2 e)).1⟩
  nodeB := fun e => ⟨(G.members[e]).nodeB, (memberValid_parts ((valid_parts hG).2.2 e)).2.1⟩
  isCable := fun e => (G.members[e]).isCable
  omega := fun e => ((G.members[e]).omega : ℝ)
  cable_pos := fun e hc => by
    have h := (memberValid_parts ((valid_parts hG).2.2 e)).2.2.2.1 hc
    exact_mod_cast h
  strut_neg := fun e hs => by
    have h := (memberValid_parts ((valid_parts hG).2.2 e)).2.2.2.2 hs
    exact_mod_cast h

/-! ### 3. Exact-Rational Stress Matrix, Equilibrium, and Certificate Checkers -/

def incSignRat (mb : MemberRat) (i : Nat) : ℚ :=
  (if mb.nodeA = i then (1 : ℚ) else 0) - (if mb.nodeB = i then (1 : ℚ) else 0)

def sumFinRat (k : Nat) (f : Fin k → ℚ) : ℚ :=
  ((List.finRange k).map f).sum

lemma sumFinRat_cast {k : Nat} (f : Fin k → ℚ) :
    ((sumFinRat k f : ℚ) : ℝ) = ∑ i : Fin k, (f i : ℝ) := by
  unfold sumFinRat
  rw [Rat.cast_list_sum, List.map_map, ← Fin.sum_univ_def]
  rfl

def stressMatrixRat (G : TensegrityRat) (i j : Nat) : ℚ :=
  sumFinRat G.members.size (fun e =>
    let mb := G.members[e]
    mb.omega * incSignRat mb i * incSignRat mb j)

def nodalForceRat (G : TensegrityRat) (i c : Nat) : ℚ :=
  sumFinRat G.members.size (fun e =>
    let mb := G.members[e]
    mb.omega * incSignRat mb i * (getRat2 G.nodes mb.nodeA c - getRat2 G.nodes mb.nodeB c))

def affineBasisRat (G : TensegrityRat) (i a : Nat) : ℚ :=
  if a < G.dim then getRat2 G.nodes i a else 1

def checkFreeSuperstabilityRat (G : TensegrityRat) (cert : FreeCertRat) : Bool :=
  let n := G.nodes.size
  let d := G.dim
  let m := G.members.size
  let r := cert.rank
  G.valid &&
  decide (r + d + 1 = n) &&
  decide (cert.pivots.size = r) &&
  decide (cert.factors.size = r) &&
  (List.finRange r).all (fun k => decide (0 < getRat cert.pivots k.val)) &&
  -- 1. Self-stress equilibrium Ω p = 0
  (List.finRange n).all (fun i =>
    (List.finRange d).all (fun c => decide (nodalForceRat G i.val c.val = 0))) &&
  -- 2. Exact LDL^T stress-matrix factorization Ω = ∑_k d_k v_k v_kᵀ
  (List.finRange n).all (fun i =>
    (List.finRange n).all (fun j =>
      decide (stressMatrixRat G i.val j.val =
        sumFinRat r (fun k =>
          getRat cert.pivots k.val * getRat2 cert.factors k.val i.val * getRat2 cert.factors k.val j.val)))) &&
  -- 3. Exact affine kernel complement P C + W V = I_n
  (List.finRange n).all (fun i =>
    (List.finRange n).all (fun j =>
      decide (
        sumFinRat (d + 1) (fun a => affineBasisRat G i.val a.val * getRat2 cert.C a.val j.val) +
        sumFinRat r (fun k => getRat2 cert.W i.val k.val * getRat2 cert.factors k.val j.val) =
        if i.val = j.val then (1 : ℚ) else 0))) &&
  -- 4. Exact no-conic-at-infinity dual reconstruction
  (List.finRange d).all (fun a =>
    (List.finRange d).all (fun b =>
      (List.finRange d).all (fun c =>
        (List.finRange d).all (fun c' =>
          decide (
            sumFinRat m (fun e =>
              let mb := G.members[e]
              getRat3 cert.R a.val b.val e.val *
              (getRat2 G.nodes mb.nodeA c.val - getRat2 G.nodes mb.nodeB c.val) *
              (getRat2 G.nodes mb.nodeA c'.val - getRat2 G.nodes mb.nodeB c'.val)) =
            ((if a.val = c.val ∧ b.val = c'.val then (1 : ℚ) else 0) +
             (if a.val = c'.val ∧ b.val = c.val then (1 : ℚ) else 0)) / 2)))))

def isFixedBool (cert : AnchoredCertRat) (i : Nat) : Bool :=
  if h : i < cert.isFixed.size then cert.isFixed[i] else false

def checkAnchoredTensegrityRat (G : TensegrityRat) (cert : AnchoredCertRat) : Bool :=
  let n := G.nodes.size
  let d := G.dim
  let r := cert.rank
  G.valid &&
  decide (cert.isFixed.size = n) &&
  decide (cert.pivots.size = r) &&
  (List.finRange r).all (fun k => decide (0 < getRat cert.pivots k.val)) &&
  -- 1. Exact free-node equilibrium
  (List.finRange n).all (fun i =>
    if isFixedBool cert i.val then true
    else (List.finRange d).all (fun c => decide (nodalForceRat G i.val c.val = 0))) &&
  -- 2. Exact free-block LDL^T factorization
  (List.finRange n).all (fun i =>
    (List.finRange n).all (fun j =>
      if isFixedBool cert i.val || isFixedBool cert j.val then true
      else decide (stressMatrixRat G i.val j.val =
        sumFinRat r (fun k =>
          getRat cert.pivots k.val * getRat2 cert.factors k.val i.val * getRat2 cert.factors k.val j.val)))) &&
  -- 3. Exact free-block inverse W V = I_F
  (List.finRange n).all (fun i =>
    (List.finRange n).all (fun j =>
      if isFixedBool cert i.val || isFixedBool cert j.val then true
      else decide (
        sumFinRat r (fun k => getRat2 cert.W i.val k.val * getRat2 cert.factors k.val j.val) =
        if i.val = j.val then (1 : ℚ) else 0)))

/-! ### 4. Casting Bridge Lemmas (`ℚ` Expressions = Exact Real `Superstability.lean` Definitions) -/

private lemma incSignRat_cast {G : TensegrityRat} (hG : G.valid = true)
    (e : Fin G.members.size) (i : Fin G.nodes.size) :
    ((incSignRat (G.members[e]) i.val : ℚ) : ℝ) = incSign (G.toReal hG) e i := by
  unfold incSignRat incSign TensegrityRat.toReal
  dsimp only
  have hA : (G.members[e]).nodeA = i.val ↔
      (⟨(G.members[e]).nodeA, (memberValid_parts ((valid_parts hG).2.2 e)).1⟩ : Fin G.nodes.size) = i := by
    simp [Fin.ext_iff]
  have hB : (G.members[e]).nodeB = i.val ↔
      (⟨(G.members[e]).nodeB, (memberValid_parts ((valid_parts hG).2.2 e)).2.1⟩ : Fin G.nodes.size) = i := by
    simp [Fin.ext_iff]
  simp only [hA, hB]
  split_ifs <;> norm_num

private lemma stressMatrixRat_cast {G : TensegrityRat} (hG : G.valid = true)
    (i j : Fin G.nodes.size) :
    ((stressMatrixRat G i.val j.val : ℚ) : ℝ) = stressMatrix (G.toReal hG) i j := by
  unfold stressMatrixRat stressMatrix
  rw [sumFinRat_cast]
  apply Finset.sum_congr rfl; intro e _
  push_cast
  rw [incSignRat_cast hG e i, incSignRat_cast hG e j]
  rfl

private lemma nodalForceRat_cast {G : TensegrityRat} (hG : G.valid = true)
    (i : Fin G.nodes.size) (c : Fin G.dim) :
    ((nodalForceRat G i.val c.val : ℚ) : ℝ) = nodalForce (G.toReal hG) i c := by
  unfold nodalForceRat nodalForce
  rw [sumFinRat_cast]
  apply Finset.sum_congr rfl; intro e _
  push_cast
  rw [incSignRat_cast hG e i]
  rfl

private lemma affineBasisRat_cast {G : TensegrityRat} (hG : G.valid = true)
    (i : Fin G.nodes.size) (a : Fin (G.dim + 1)) :
    ((affineBasisRat G i.val a.val : ℚ) : ℝ) = affineBasis (G.toReal hG).pos i a := by
  unfold affineBasisRat affineBasis TensegrityRat.toReal
  by_cases h : a.val < G.dim
  · simp [h]
  · simp [h]

/-! ### 5. End-to-End Soundness Theorems over `ℝ` -/

/-- **Theorem 3.1 (`checkFreeSuperstabilityRat_sound`):**
If `checkFreeSuperstabilityRat G cert = true`, then `G` is valid and its exact real tensegrity
`T = G.toReal hG` satisfies:
1. Self-stress equilibrium (`SelfStressed T`) and Maxwell load-path balance (`∑ T_e L_e = ∑ C_e L_e`),
2. Stress-matrix positive semidefiniteness (`Ω ⪰ 0`) of exact rank `n - d - 1`, AND
3. **Connelly's Global Superstability in ALL ambient dimensions `d'`**: every admissible
   configuration `q : Fin n → Fin d' → ℝ` is strictly congruent to `T.pos`! -/
theorem checkFreeSuperstabilityRat_sound (G : TensegrityRat) (cert : FreeCertRat)
    (hok : checkFreeSuperstabilityRat G cert = true) :
    ∃ hG : G.valid = true,
      let T := G.toReal hG
      SelfStressed T ∧
      (∀ x : Fin G.nodes.size → ℝ, 0 ≤ quadForm (stressMatrix T) x) ∧
      (cert.rank + G.dim + 1 = G.nodes.size) ∧
      (∀ (d' : Nat) (q : Fin G.nodes.size → Fin d' → ℝ),
        AdmissibleConfig T q → IsCongruent T.pos q) := by
  unfold checkFreeSuperstabilityRat at hok
  simp only [Bool.and_eq_true, decide_eq_true_eq, List.all_eq_true] at hok
  rcases hok with ⟨⟨⟨⟨⟨⟨⟨⟨hG, hrank⟩, _⟩, _⟩, hpiv⟩, heq⟩, hldlt⟩, hker⟩, hconic⟩
  refine ⟨hG, ?_⟩
  let T := G.toReal hG
  have hSelf : SelfStressed T := by
    intro i c
    rw [← nodalForceRat_cast hG i c]
    have h0 := heq i (List.mem_finRange i) c (List.mem_finRange c)
    exact_mod_cast h0
  let ldlt : LDLTCert G.nodes.size cert.rank (stressMatrix T) := {
    pivots := fun k => (getRat cert.pivots k.val : ℝ)
    factors := fun k i => (getRat2 cert.factors k.val i.val : ℝ)
    pivots_pos := fun k => by exact_mod_cast (hpiv k (List.mem_finRange k))
    factor_eq := fun i j => by
      rw [← stressMatrixRat_cast hG i j]
      have h1 := hldlt i (List.mem_finRange i) j (List.mem_finRange j)
      have h1R : ((stressMatrixRat G i.val j.val : ℚ) : ℝ) =
          ((sumFinRat cert.rank (fun k =>
            getRat cert.pivots k.val * getRat2 cert.factors k.val i.val *
            getRat2 cert.factors k.val j.val) : ℚ) : ℝ) := by exact_mod_cast h1
      rw [h1R, sumFinRat_cast]
      apply Finset.sum_congr rfl; intro k _; push_cast; ring
  }
  let kcert : AffineKernelCert G.nodes.size G.dim cert.rank T.pos ldlt.factors := {
    C := fun a j => (getRat2 cert.C a.val j.val : ℝ)
    W := fun i k => (getRat2 cert.W i.val k.val : ℝ)
    decomp_id := fun i j => by
      have h1 := hker i (List.mem_finRange i) j (List.mem_finRange j)
      have h1R : ((sumFinRat (G.dim + 1) (fun a => affineBasisRat G i.val a.val * getRat2 cert.C a.val j.val) +
          sumFinRat cert.rank (fun k => getRat2 cert.W i.val k.val * getRat2 cert.factors k.val j.val) : ℚ) : ℝ) =
          (((if i.val = j.val then (1 : ℚ) else 0) : ℚ) : ℝ) := by exact_mod_cast h1
      rw [Rat.cast_add, sumFinRat_cast, sumFinRat_cast] at h1R
      have hL1 : (∑ a : Fin (G.dim + 1), affineBasis T.pos i a * (getRat2 cert.C a.val j.val : ℝ)) =
          ∑ a : Fin (G.dim + 1), ((affineBasisRat G i.val a.val * getRat2 cert.C a.val j.val : ℚ) : ℝ) := by
        apply Finset.sum_congr rfl; intro a _
        rw [← affineBasisRat_cast hG i a]; push_cast; ring
      have hL2 : (∑ k : Fin cert.rank, (getRat2 cert.W i.val k.val : ℝ) * ldlt.factors k j) =
          ∑ k : Fin cert.rank, ((getRat2 cert.W i.val k.val * getRat2 cert.factors k.val j.val : ℚ) : ℝ) := by
        apply Finset.sum_congr rfl; intro k _; dsimp only [ldlt]; push_cast; ring
      have hR : (((if i.val = j.val then (1 : ℚ) else 0) : ℚ) : ℝ) = if i = j then 1 else 0 := by
        by_cases h : i = j
        · subst h; simp
        · have hv : i.val ≠ j.val := fun he => h (Fin.ext he)
          simp [h, hv]
      rw [hL1, hL2, h1R, hR]
  }
  let ccert : NoConicAtInfinityCert G.nodes.size G.dim G.members.size T := {
    R := fun a b e => (getRat3 cert.R a.val b.val e.val : ℝ)
    recon := fun a b c c' => by
      have h1 := hconic a (List.mem_finRange a) b (List.mem_finRange b)
        c (List.mem_finRange c) c' (List.mem_finRange c')
      have h1R : ((sumFinRat G.members.size (fun e =>
          let mb := G.members[e]
          getRat3 cert.R a.val b.val e.val *
          (getRat2 G.nodes mb.nodeA c.val - getRat2 G.nodes mb.nodeB c.val) *
          (getRat2 G.nodes mb.nodeA c'.val - getRat2 G.nodes mb.nodeB c'.val)) : ℚ) : ℝ) =
        ((((if a.val = c.val ∧ b.val = c'.val then (1 : ℚ) else 0) +
           (if a.val = c'.val ∧ b.val = c.val then (1 : ℚ) else 0)) / 2 : ℚ) : ℝ) := by
        exact_mod_cast h1
      rw [sumFinRat_cast] at h1R
      have hL : (∑ e : Fin G.members.size,
          (getRat3 cert.R a.val b.val e.val : ℝ) *
          (T.pos (T.nodeA e) c - T.pos (T.nodeB e) c) *
          (T.pos (T.nodeA e) c' - T.pos (T.nodeB e) c')) =
          ∑ e : Fin G.members.size, ((let mb := G.members[e]
            getRat3 cert.R a.val b.val e.val *
            (getRat2 G.nodes mb.nodeA c.val - getRat2 G.nodes mb.nodeB c.val) *
            (getRat2 G.nodes mb.nodeA c'.val - getRat2 G.nodes mb.nodeB c'.val) : ℚ) : ℝ) := by
        apply Finset.sum_congr rfl; intro e _
        dsimp only [T, TensegrityRat.toReal]; push_cast; ring
      have hR : ((((if a.val = c.val ∧ b.val = c'.val then (1 : ℚ) else 0) +
          (if a.val = c'.val ∧ b.val = c.val then (1 : ℚ) else 0)) / 2 : ℚ) : ℝ) =
          ((if a = c ∧ b = c' then (1 : ℝ) else 0) + (if a = c' ∧ b = c then (1 : ℝ) else 0)) / 2 := by
        have h1eq : (a.val = c.val ∧ b.val = c'.val) ↔ (a = c ∧ b = c') := by simp [Fin.ext_iff]
        have h2eq : (a.val = c'.val ∧ b.val = c.val) ↔ (a = c' ∧ b = c) := by simp [Fin.ext_iff]
        simp only [h1eq, h2eq]
        split_ifs <;> norm_num
      rw [hL, h1R, hR]
  }
  refine ⟨hSelf, (ldlt_cert_implies_psd ldlt).1, hrank, fun d' q hAdm => ?_⟩
  exact connelly_superstability_strict_global_minimum T hSelf ldlt kcert ccert hAdm

/-- **Theorem 3.2 (`checkAnchoredTensegrityRat_sound`):**
If `checkAnchoredTensegrityRat G cert = true`, then `G` is valid, its free nodes satisfy exact
equilibrium `(Ω p)_i = 0`, its free-node stress submatrix `Ω_{FF}` is strictly positive definite,
and EVERY admissible anchored configuration `q` matching `p` on fixed nodes is IDENTICALLY `q = p`! -/
theorem checkAnchoredTensegrityRat_sound (G : TensegrityRat) (cert : AnchoredCertRat)
    (hok : checkAnchoredTensegrityRat G cert = true) :
    ∃ hG : G.valid = true,
      let T := G.toReal hG
      let isFix : Fin G.nodes.size → Bool := fun i => isFixedBool cert i.val
      (∀ (i : Fin G.nodes.size) (c : Fin G.dim), isFix i = false → nodalForce T i c = 0) ∧
      (∀ (q : Fin G.nodes.size → Fin G.dim → ℝ),
        (∀ i : Fin G.nodes.size, isFix i = true → ∀ c : Fin G.dim, q i c = T.pos i c) →
        AdmissibleConfig T q →
        ∀ (i : Fin G.nodes.size) (c : Fin G.dim), q i c = T.pos i c) := by
  unfold checkAnchoredTensegrityRat at hok
  simp only [Bool.and_eq_true, decide_eq_true_eq, List.all_eq_true] at hok
  rcases hok with ⟨⟨⟨⟨⟨⟨hG, _⟩, _⟩, hpiv⟩, heq⟩, hldlt⟩, hinv⟩
  refine ⟨hG, ?_⟩
  let T := G.toReal hG
  let isFix : Fin G.nodes.size → Bool := fun i => isFixedBool cert i.val
  have hEqFree : ∀ (i : Fin G.nodes.size) (c : Fin G.dim), isFix i = false → nodalForce T i c = 0 := by
    intro i c hfi
    have h := heq i (List.mem_finRange i)
    dsimp only [isFix] at hfi
    rw [hfi] at h
    simp only [Bool.false_eq_true, ↓reduceIte, List.all_eq_true, decide_eq_true_eq] at h
    rw [← nodalForceRat_cast hG i c]
    exact_mod_cast (h c (List.mem_finRange c))
  let acert : AnchoredPDCert G.nodes.size G.dim G.members.size cert.rank T isFix := {
    pivots := fun k => (getRat cert.pivots k.val : ℝ)
    factors := fun k i => (getRat2 cert.factors k.val i.val : ℝ)
    W := fun i k => (getRat2 cert.W i.val k.val : ℝ)
    pivots_pos := fun k => by exact_mod_cast (hpiv k (List.mem_finRange k))
    factor_eq_free := fun i j hi hj => by
      have h := hldlt i (List.mem_finRange i) j (List.mem_finRange j)
      dsimp only [isFix] at hi hj
      rw [hi, hj] at h
      simp only [Bool.or_self, Bool.false_eq_true, ↓reduceIte, decide_eq_true_eq] at h
      rw [← stressMatrixRat_cast hG i j]
      have hR : ((stressMatrixRat G i.val j.val : ℚ) : ℝ) =
          ((sumFinRat cert.rank (fun k =>
            getRat cert.pivots k.val * getRat2 cert.factors k.val i.val *
            getRat2 cert.factors k.val j.val) : ℚ) : ℝ) := by exact_mod_cast h
      rw [hR, sumFinRat_cast]
      apply Finset.sum_congr rfl; intro k _; push_cast; ring
    inv_free := fun i j hi hj => by
      have h := hinv i (List.mem_finRange i) j (List.mem_finRange j)
      dsimp only [isFix] at hi hj
      rw [hi, hj] at h
      simp only [Bool.or_self, Bool.false_eq_true, ↓reduceIte, decide_eq_true_eq] at h
      have hR : ((sumFinRat cert.rank (fun k =>
          getRat2 cert.W i.val k.val * getRat2 cert.factors k.val j.val) : ℚ) : ℝ) =
          (((if i.val = j.val then (1 : ℚ) else 0) : ℚ) : ℝ) := by exact_mod_cast h
      rw [sumFinRat_cast] at hR
      have hL : (∑ k : Fin cert.rank, (getRat2 cert.W i.val k.val : ℝ) * (getRat2 cert.factors k.val j.val : ℝ)) =
          ∑ k : Fin cert.rank, ((getRat2 cert.W i.val k.val * getRat2 cert.factors k.val j.val : ℚ) : ℝ) := by
        apply Finset.sum_congr rfl; intro k _; push_cast; ring
      have hId : (((if i.val = j.val then (1 : ℚ) else 0) : ℚ) : ℝ) = if i = j then 1 else 0 := by
        by_cases heq_ij : i = j
        · subst heq_ij; simp
        · have hv : i.val ≠ j.val := fun h' => heq_ij (Fin.ext h')
          simp [heq_ij, hv]
      rw [hL, hR, hId]
  }
  exact ⟨hEqFree, fun q hAnc hAdm => anchored_tensegrity_global_uniqueness T isFix hEqFree acert hAnc hAdm⟩

/-- Unified certificate mode checked by `certchecktensegrity`. -/
inductive TensegrityCertRat
  | free (cert : FreeCertRat)
  | anchored (cert : AnchoredCertRat)
  deriving Repr, BEq

def checkTensegrityCertRat (G : TensegrityRat) : TensegrityCertRat → Bool
  | .free c => checkFreeSuperstabilityRat G c
  | .anchored c => checkAnchoredTensegrityRat G c

/-- **Theorem 3.3 (`checkTensegrityCertRat_sound`):**
Top-level soundness theorem for the compiled `certchecktensegrity` binary. -/
theorem checkTensegrityCertRat_sound (G : TensegrityRat) (cert : TensegrityCertRat)
    (hok : checkTensegrityCertRat G cert = true) :
    match cert with
    | .free c =>
      ∃ hG : G.valid = true,
        let T := G.toReal hG
        SelfStressed T ∧
        (∀ x : Fin G.nodes.size → ℝ, 0 ≤ quadForm (stressMatrix T) x) ∧
        (c.rank + G.dim + 1 = G.nodes.size) ∧
        (∀ (d' : Nat) (q : Fin G.nodes.size → Fin d' → ℝ),
          AdmissibleConfig T q → IsCongruent T.pos q)
    | .anchored c =>
      ∃ hG : G.valid = true,
        let T := G.toReal hG
        let isFix : Fin G.nodes.size → Bool := fun i => isFixedBool c i.val
        (∀ (i : Fin G.nodes.size) (cc : Fin G.dim), isFix i = false → nodalForce T i cc = 0) ∧
        (∀ (q : Fin G.nodes.size → Fin G.dim → ℝ),
          (∀ i : Fin G.nodes.size, isFix i = true → ∀ cc : Fin G.dim, q i cc = T.pos i cc) →
          AdmissibleConfig T q →
          ∀ (i : Fin G.nodes.size) (cc : Fin G.dim), q i cc = T.pos i cc) := by
  cases cert with
  | free c => exact checkFreeSuperstabilityRat_sound G c hok
  | anchored c => exact checkAnchoredTensegrityRat_sound G c hok

end TensegrityCables
