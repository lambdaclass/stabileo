import CertifiedTrussOpt.TrussModel
import CertifiedTrussOpt.BranchTree
import Mathlib.Data.Rat.Cast.Defs
import Mathlib.Data.Rat.Cast.Order

/-!
# End-to-End Exact-Rational Geometry-to-Bound Verifier for Truss Optimization

Directly from raw rational nodal coordinates `(x_i, y_i) ∈ ℚ²`, fixed DOF indicators, nodal loads
`(fx_i, fy_i) ∈ ℚ²`, and bar specifications `(nodeA, nodeB, ρ, σ_T, σ_C, K_buck, lenLo)`:
1. Constructs the EXACT real `TrussProblem (2 * n) m` with Euclidean lengths
   `L_e = √((x_B - x_A)² + (y_B - y_A)²)` and exact Euler buckling constant `c_e = K_buck / L_e²`.
2. Uses the exact rational **force-density / volume transformation** (`q_e = N_e / L_e`,
   `V_e = L_e A_e`), eliminating square roots from static equilibrium and yield constraints,
   and safely bounding `L_e ≥ lenLo` via `lenLo² ≤ dx² + dy²` checked purely in `ℚ`!
3. Verifies arbitrary spatial-buckling and topology-singularity branching trees (`TrussTreeRat`),
   including optional self-consistent weight-cut upper bounds (`useWeightCut`), in `O(m)` exact `ℚ`
   operations per leaf.
4. Proves end-to-end soundness over `ℝ` (`checkTrussCertRat_sound`, zero `sorry`, core axioms only!).
5. Also provides an exact-`ℚ` verifier `checkKirschCertRat` + soundness theorem
   `checkKirschCertRat_sound` for general rational symmetric 3-bar Kirsch singular-optimum trusses!
-/

namespace CertifiedTrussOpt

open scoped BigOperators

/-! ### 1. Raw Exact-Rational Truss Geometry & Cast to Exact `TrussProblem` over `ℝ` -/

structure NodeRat where
  x : ℚ
  y : ℚ
  fixX : Bool
  fixY : Bool
  fx : ℚ
  fy : ℚ
  deriving Repr, BEq

structure BarRat where
  nodeA : Nat
  nodeB : Nat
  rho : ℚ
  sigT : ℚ
  sigC : ℚ
  /-- Euler buckling flexural rigidity `K_buck = π² E κ` (so `P_cr = (K_buck / L²) A²`). -/
  kBuck : ℚ
  /-- Certified rational lower bound on Euclidean length `L_e`: checked via `0 < lenLo ∧ lenLo² ≤ dx² + dy²`. -/
  lenLo : ℚ
  deriving Repr, BEq

structure TrussRat where
  nodes : Array NodeRat
  bars : Array BarRat
  deriving Repr, BEq

def TrussRat.dx (G : TrussRat) (b : BarRat) : ℚ :=
  let nA := G.nodes.getD b.nodeA ⟨0, 0, true, true, 0, 0⟩
  let nB := G.nodes.getD b.nodeB ⟨0, 0, true, true, 0, 0⟩
  nB.x - nA.x

def TrussRat.dy (G : TrussRat) (b : BarRat) : ℚ :=
  let nA := G.nodes.getD b.nodeA ⟨0, 0, true, true, 0, 0⟩
  let nB := G.nodes.getD b.nodeB ⟨0, 0, true, true, 0, 0⟩
  nB.y - nA.y

def TrussRat.lenSq (G : TrussRat) (b : BarRat) : ℚ :=
  let d1 := G.dx b
  let d2 := G.dy b
  d1 * d1 + d2 * d2

/-- Certified rational upper bound on `K_buck / L⁵` in volume/force-density coordinates:
`cVol = K_buck / (lenLo * (L²)²)`. Since `lenLo ≤ L`, `K_buck / L⁵ ≤ cVol`. -/
def TrussRat.cVol (G : TrussRat) (b : BarRat) : ℚ :=
  let l2 := G.lenSq b
  b.kBuck / (b.lenLo * l2 * l2)

def TrussRat.barValid (G : TrussRat) (b : BarRat) : Bool :=
  decide (b.nodeA < G.nodes.size) &&
  decide (b.nodeB < G.nodes.size) &&
  decide (b.nodeA ≠ b.nodeB) &&
  decide (0 < b.rho) &&
  decide (0 < b.sigT) &&
  decide (0 < b.sigC) &&
  decide (0 < b.kBuck) &&
  decide (0 < b.lenLo) &&
  decide (b.lenLo * b.lenLo ≤ G.lenSq b)

def TrussRat.valid (G : TrussRat) : Bool :=
  (List.finRange G.bars.size).all (fun e => G.barValid (G.bars[e]))

lemma TrussRat.bar_valid {G : TrussRat} (hG : G.valid = true) (e : Fin G.bars.size) :
    G.barValid (G.bars[e]) = true := by
  unfold TrussRat.valid at hG
  rw [List.all_eq_true] at hG
  exact hG e (List.mem_finRange e)

private lemma barValid_parts {G : TrussRat} {b : BarRat} (hb : G.barValid b = true) :
    b.nodeA < G.nodes.size ∧ b.nodeB < G.nodes.size ∧ b.nodeA ≠ b.nodeB ∧
    0 < b.rho ∧ 0 < b.sigT ∧ 0 < b.sigC ∧ 0 < b.kBuck ∧ 0 < b.lenLo ∧
    b.lenLo * b.lenLo ≤ G.lenSq b := by
  unfold TrussRat.barValid at hb
  simp only [Bool.and_eq_true, decide_eq_true_eq] at hb
  rcases hb with ⟨⟨⟨⟨⟨⟨⟨⟨h1, h2⟩, h3⟩, h4⟩, h5⟩, h6⟩, h7⟩, h8⟩, h9⟩
  exact ⟨h1, h2, h3, h4, h5, h6, h7, h8, h9⟩

lemma TrussRat.lenSq_pos {G : TrussRat} {b : BarRat} (hb : G.barValid b = true) :
    0 < G.lenSq b := by
  rcases barValid_parts hb with ⟨_, _, _, _, _, _, _, hlo, hsq⟩
  have h1 : (0 : ℚ) < b.lenLo * b.lenLo := mul_pos hlo hlo
  exact lt_of_lt_of_le h1 hsq

/-- Exact Euclidean length `L_e = √(dx² + dy²) ∈ ℝ` of bar `e`. -/
noncomputable def TrussRat.barLenReal (G : TrussRat) (e : Fin G.bars.size) : ℝ :=
  Real.sqrt ((G.lenSq (G.bars[e]) : ℚ) : ℝ)

lemma TrussRat.barLenReal_pos {G : TrussRat} (hG : G.valid = true) (e : Fin G.bars.size) :
    0 < G.barLenReal e := by
  unfold TrussRat.barLenReal
  apply Real.sqrt_pos.mpr
  have h := G.lenSq_pos (G.bar_valid hG e)
  exact_mod_cast h

lemma TrussRat.barLenReal_sq {G : TrussRat} (hG : G.valid = true) (e : Fin G.bars.size) :
    (G.barLenReal e) ^ 2 = ((G.lenSq (G.bars[e]) : ℚ) : ℝ) := by
  unfold TrussRat.barLenReal
  have h := le_of_lt (G.lenSq_pos (G.bar_valid hG e))
  exact Real.sq_sqrt (by exact_mod_cast h)

lemma TrussRat.lenLo_le_barLenReal {G : TrussRat} (hG : G.valid = true) (e : Fin G.bars.size) :
    ((G.bars[e].lenLo : ℚ) : ℝ) ≤ G.barLenReal e := by
  rcases barValid_parts (G.bar_valid hG e) with ⟨_, _, _, _, _, _, _, hlo, hsq⟩
  have hloR : (0 : ℝ) ≤ (G.bars[e].lenLo : ℝ) := by exact_mod_cast (le_of_lt hlo)
  have hsqR : (G.bars[e].lenLo : ℝ) ^ 2 ≤ ((G.lenSq (G.bars[e]) : ℚ) : ℝ) := by
    rw [sq]; exact_mod_cast hsq
  have h := Real.sqrt_le_sqrt hsqR
  rwa [Real.sqrt_sq hloR] at h

/-- Exact rational force-density incidence coefficient on DOF `k < 2 * n` (`i = k/2`, `c = k%2`).
Fixed DOFs have entry `0` (reactions absorb equilibrium); free DOFs receive `+dx` at `nodeB` and
`-dx` at `nodeA` (tension pulls `nodeA` toward `nodeB` and `nodeB` toward `nodeA`, matching
`B N = f` where positive `f` opposes bar tension on `nodeB` / adds on `nodeA` — wait: convention
`B_{k,e}` is exact as long as `B` and `B_raw` use the identical sign!). -/
def TrussRat.bRaw (G : TrussRat) (k : Nat) (e : Fin G.bars.size) : ℚ :=
  let i := k / 2
  let nd := G.nodes.getD i ⟨0, 0, true, true, 0, 0⟩
  let b := G.bars[e]
  let sgn : ℚ := (if b.nodeB = i then 1 else 0) - (if b.nodeA = i then 1 else 0)
  if k % 2 = 0 then
    if nd.fixX then 0 else sgn * G.dx b
  else
    if nd.fixY then 0 else sgn * G.dy b

/-- External load on DOF `k < 2 * n` (`0` on fixed DOFs). -/
def TrussRat.fRat (G : TrussRat) (k : Nat) : ℚ :=
  let i := k / 2
  let nd := G.nodes.getD i ⟨0, 0, true, true, 0, 0⟩
  if k % 2 = 0 then
    if nd.fixX then 0 else nd.fx
  else
    if nd.fixY then 0 else nd.fy

/-- Exact real `TrussProblem (2 * n) m` constructed directly from raw rational geometry `G`.
Notice `B k e = bRaw k e / L_e` (exact unit direction cosines!) and `cBuck e = kBuck / L_e²`! -/
noncomputable def TrussRat.toReal (G : TrussRat) (hG : G.valid = true) :
    TrussProblem (2 * G.nodes.size) G.bars.size where
  B := fun k e => ((G.bRaw k.val e : ℚ) : ℝ) / G.barLenReal e
  L := fun e => G.barLenReal e
  L_pos := fun e => G.barLenReal_pos hG e
  rho := fun e => (G.bars[e].rho : ℝ)
  rho_pos := fun e => by
    rcases barValid_parts (G.bar_valid hG e) with ⟨_, _, _, h, _⟩; exact_mod_cast h
  sigT := fun e => (G.bars[e].sigT : ℝ)
  sigT_pos := fun e => by
    rcases barValid_parts (G.bar_valid hG e) with ⟨_, _, _, _, h, _⟩; exact_mod_cast h
  sigC := fun e => (G.bars[e].sigC : ℝ)
  sigC_pos := fun e => by
    rcases barValid_parts (G.bar_valid hG e) with ⟨_, _, _, _, _, h, _⟩; exact_mod_cast h
  cBuck := fun e => (G.bars[e].kBuck : ℝ) / (G.barLenReal e) ^ 2
  cBuck_pos := fun e => by
    rcases barValid_parts (G.bar_valid hG e) with ⟨_, _, _, _, _, _, h, _⟩
    exact div_pos (by exact_mod_cast h) (sq_pos_of_pos (G.barLenReal_pos hG e))
  f := fun k => (G.fRat k.val : ℝ)

/-! ### 2. Exact-Rational Volume/Force-Density Certificate Checker & Soundness -/

def qArrGet (a : Array ℚ) (i : Nat) : ℚ :=
  if h : i < a.size then a[i] else 0

/-- Exact rational virtual work projection `(B_raw^T u)_e = ∑_k bRaw(k, e) * u_k`. -/
def TrussRat.rawElong (G : TrussRat) (u : Array ℚ) (e : Fin G.bars.size) : ℚ :=
  ((List.finRange (2 * G.nodes.size)).map (fun k => G.bRaw k.val e * qArrGet u k.val)).sum

/-- Exact rational external work `f^T u = ∑_k fRat(k) * u_k`. -/
def TrussRat.extWorkRat (G : TrussRat) (u : Array ℚ) : ℚ :=
  ((List.finRange (2 * G.nodes.size)).map (fun k => G.fRat k.val * qArrGet u k.val)).sum

/-- Exact-rational leaf certificate in volume/force-density variables `(V_e = L_e A_e, q_e = N_e / L_e)`. -/
structure TrussLeafCertRat where
  bound : ℚ
  /-- If `true`, each bar without an explicit branch upper bound automatically receives the
  valid self-consistent weight-cut upper bound `v_lo_e + (bound - W_lo) / rho_e`! -/
  useWeightCut : Bool
  u : Array ℚ
  tau : Array ℚ
  gamma : Array ℚ
  beta : Array ℚ
  alphaLo : Array ℚ
  alphaHi : Array ℚ
  deriving Repr

/-- Exact-rational big-M-free spatial-and-topology certificate tree (splitting on member volume
`V_e = L_e A_e ≤ θ ∨ θ ≤ V_e` or topology `A_e = 0 ∨ 0 < A_e`). -/
inductive TrussTreeRat where
  | leaf (cert : TrussLeafCertRat)
  | splitVol (e : Nat) (theta : ℚ) (left right : TrussTreeRat)
  | splitTopo (e : Nat) (zeroBranch posBranch : TrussTreeRat)
  deriving Repr

def TrussTreeRat.bound : TrussTreeRat → ℚ
  | .leaf cert => cert.bound
  | .splitVol _ _ l r => min l.bound r.bound
  | .splitTopo _ z p => min z.bound p.bound

def tightenHiRat (cur : Option ℚ) (theta : ℚ) : Option ℚ :=
  match cur with
  | none => some theta
  | some b => some (min b theta)

/-- Effective volume upper bound for bar `e` on a leaf: intersects branch `hi` with the
self-consistent weight-cut bound `lo_e + (bound - W_lo) / rho_e` when `useWeightCut = true`. -/
def leafEffHi (G : TrussRat) (lo : Array ℚ) (hi : Array (Option ℚ)) (cert : TrussLeafCertRat)
    (wLo : ℚ) (e : Fin G.bars.size) : Option ℚ :=
  let cur := if h : e.val < hi.size then hi[e.val] else none
  if cert.useWeightCut then
    let vCap := qArrGet lo e.val + (cert.bound - wLo) / (G.bars[e]).rho
    tightenHiRat cur vCap
  else
    cur

/-- Exact-rational leaf verifier (`O(m)` rational operations!). -/
def checkTrussLeafRat (G : TrussRat) (lo : Array ℚ) (hi : Array (Option ℚ))
    (fz : Array Bool) (cert : TrussLeafCertRat) : Bool :=
  let m := G.bars.size
  let ndof := 2 * G.nodes.size
  let sizesOk :=
    decide (cert.u.size = ndof) &&
    decide (cert.tau.size = m) &&
    decide (cert.gamma.size = m) &&
    decide (cert.beta.size = m) &&
    decide (cert.alphaLo.size = m) &&
    decide (cert.alphaHi.size = m)
  let wLo : ℚ := ((List.finRange m).map (fun e => (G.bars[e]).rho * qArrGet lo e.val)).sum
  let barsOk := (List.finRange m).all (fun e =>
    let b := G.bars[e]
    let isFz := if h : e.val < fz.size then fz[e.val] else false
    if isFz then true
    else
      let t := qArrGet cert.tau e.val
      let g := qArrGet cert.gamma e.val
      let bt := qArrGet cert.beta e.val
      let aL := qArrGet cert.alphaLo e.val
      let aH := qArrGet cert.alphaHi e.val
      let vLo := qArrGet lo e.val
      let effH := leafEffHi G lo hi cert wLo e
      let l2 := G.lenSq b
      let cv := G.cVol b
      let sRaw := G.rawElong cert.u e
      let nonnegOk := decide (0 ≤ t) && decide (0 ≤ g) && decide (0 ≤ bt) &&
                      decide (0 ≤ aL) && decide (0 ≤ aH)
      let eqOk := decide (sRaw = t * l2 - g * l2 - bt)
      let hiOk := match effH with
        | none => decide (bt = 0) && decide (aH = 0) &&
                  decide (t * b.sigT + g * b.sigC + aL ≤ b.rho)
        | some vHi =>
                  decide (t * b.sigT + g * b.sigC + bt * cv * (vLo + vHi) + aL - aH ≤ b.rho)
      nonnegOk && eqOk && hiOk)
  let bonusSum : ℚ := ((List.finRange m).map (fun e =>
    let isFz := if h : e.val < fz.size then fz[e.val] else false
    if isFz then (0 : ℚ)
    else
      let bt := qArrGet cert.beta e.val
      let aL := qArrGet cert.alphaLo e.val
      let aH := qArrGet cert.alphaHi e.val
      let vLo := qArrGet lo e.val
      let cv := G.cVol (G.bars[e])
      match leafEffHi G lo hi cert wLo e with
      | none => aL * vLo
      | some vHi => bt * cv * vLo * vHi + aL * vLo - aH * vHi)).sum
  sizesOk && barsOk && decide (cert.bound ≤ G.extWorkRat cert.u + bonusSum)

def checkTrussTreeRatAux (G : TrussRat) (lo : Array ℚ) (hi : Array (Option ℚ))
    (fz : Array Bool) : TrussTreeRat → Bool
  | .leaf cert => checkTrussLeafRat G lo hi fz cert
  | .splitVol e theta l r =>
      if h : e < G.bars.size then
        let hiL := if h1 : e < hi.size then hi.set e (tightenHiRat hi[e] theta) h1 else hi
        let loR := if h2 : e < lo.size then lo.set e (max lo[e] theta) h2 else lo
        checkTrussTreeRatAux G lo hiL fz l &&
        checkTrussTreeRatAux G loR hi fz r
      else false
  | .splitTopo e z p =>
      if h : e < G.bars.size then
        let hiZ := if h1 : e < hi.size then hi.set e (some 0) h1 else hi
        let fzZ := if h2 : e < fz.size then fz.set e true h2 else fz
        checkTrussTreeRatAux G lo hiZ fzZ z &&
        checkTrussTreeRatAux G lo hi fz p
      else false

/-- Top-level exact-rational truss certificate verifier. -/
def checkTrussCertRat (G : TrussRat) (tree : TrussTreeRat) : Bool :=
  let m := G.bars.size
  G.valid && checkTrussTreeRatAux G (Array.replicate m 0) (Array.replicate m none)
    (Array.replicate m false) tree

/-! ### 3. End-to-End Soundness Proof over `ℝ` -/

private lemma list_sum_cast_rat {α : Type} (xs : List α) (f : α → ℚ) :
    (((xs.map f).sum : ℚ) : ℝ) = (xs.map (fun x => (f x : ℝ))).sum := by
  induction xs with
  | nil => simp
  | cons x xs ih => simp [ih]

private lemma list_sum_finRange_eq {n : Nat} (f : Fin n → ℝ) :
    ((List.finRange n).map f).sum = ∑ i : Fin n, f i := by
  rw [Fin.sum_univ_def]

private lemma rawElong_eq_real {G : TrussRat} (hG : G.valid = true)
    (u : Array ℚ) (e : Fin G.bars.size) :
    ((G.rawElong u e : ℚ) : ℝ) =
      G.barLenReal e * virtualElong (G.toReal hG) (fun k => (qArrGet u k.val : ℝ)) e := by
  unfold TrussRat.rawElong virtualElong TrussRat.toReal
  rw [list_sum_cast_rat, list_sum_finRange_eq, Finset.mul_sum]
  apply Finset.sum_congr rfl
  intro k _
  have hLne : G.barLenReal e ≠ 0 := ne_of_gt (G.barLenReal_pos hG e)
  push_cast
  field_simp

private lemma extWorkRat_eq_real {G : TrussRat} (hG : G.valid = true) (u : Array ℚ) :
    ((G.extWorkRat u : ℚ) : ℝ) =
      extWork (G.toReal hG) (fun k => (qArrGet u k.val : ℝ)) := by
  unfold TrussRat.extWorkRat extWork TrussRat.toReal
  rw [list_sum_cast_rat, list_sum_finRange_eq]
  apply Finset.sum_congr rfl
  intro k _
  push_cast; rfl

/-- Core physical inequality in volume/force-density coordinates `(V_e = L_e A_e, q_e = N_e / L_e)`:
Euler buckling `-N_e ≤ (K_e / L_e²) A_e²` implies `-q_e ≤ cVol_e * V_e²` unconditionally! -/
private lemma euler_buckling_in_vol_coords {G : TrussRat} (hG : G.valid = true)
    {A N : Fin G.bars.size → ℝ} (hfeas : BucklingFeasible (G.toReal hG) A N)
    (e : Fin G.bars.size) :
    -(N e / G.barLenReal e) ≤ ((G.cVol (G.bars[e]) : ℚ) : ℝ) * (G.barLenReal e * A e) ^ 2 := by
  set L := G.barLenReal e
  have hL : 0 < L := G.barLenReal_pos hG e
  have hL2 : L ^ 2 = ((G.lenSq (G.bars[e]) : ℚ) : ℝ) := G.barLenReal_sq hG e
  have hlo := G.lenLo_le_barLenReal hG e
  rcases barValid_parts (G.bar_valid hG e) with ⟨_, _, _, _, _, _, hkB, hlo_q, _⟩
  have hlo_pos : (0 : ℝ) < (G.bars[e].lenLo : ℝ) := by exact_mod_cast hlo_q
  have hkB_pos : (0 : ℝ) < (G.bars[e].kBuck : ℝ) := by exact_mod_cast hkB
  have hL2_pos : 0 < L ^ 2 := sq_pos_of_pos hL
  have hbuck := hfeas.euler_buckling e
  dsimp only [TrussRat.toReal] at hbuck
  -- From -N e ≤ (kBuck / L²) * A², we get -(N e / L) ≤ (kBuck / L⁵) * (L * A)².
  have h1 : -(N e / L) ≤ ((G.bars[e].kBuck : ℝ) / (L * L ^ 2 * L ^ 2)) * (L * A e) ^ 2 := by
    have hstep : -(N e / L) = (-N e) / L := by ring
    rw [hstep]
    have hdiv := div_le_div_of_nonneg_right hbuck (le_of_lt hL)
    have hrewrite : (G.bars[e].kBuck : ℝ) / L ^ 2 * (A e) ^ 2 / L =
        ((G.bars[e].kBuck : ℝ) / (L * L ^ 2 * L ^ 2)) * (L * A e) ^ 2 := by
      field_simp
    linarith
  -- Since lenLo ≤ L, kBuck / (L * L² * L²) ≤ kBuck / (lenLo * L² * L²) = cVol!
  have h2 : (G.bars[e].kBuck : ℝ) / (L * L ^ 2 * L ^ 2) ≤ ((G.cVol (G.bars[e]) : ℚ) : ℝ) := by
    unfold TrussRat.cVol
    push_cast
    rw [← hL2]
    have hd1 : 0 < (G.bars[e].lenLo : ℝ) * L ^ 2 * L ^ 2 := by positivity
    have hd2 : 0 < L * L ^ 2 * L ^ 2 := by positivity
    rw [div_le_div_iff₀ hd2 hd1]
    have : (G.bars[e].lenLo : ℝ) * L ^ 2 * L ^ 2 ≤ L * L ^ 2 * L ^ 2 := by nlinarith
    exact mul_le_mul_of_nonneg_left this (le_of_lt hkB_pos)
  exact le_trans h1 (mul_le_mul_of_nonneg_right h2 (sq_nonneg _))

/-- Exact soundness of a single exact-`ℚ` leaf certificate over `ℝ`. -/
theorem checkTrussLeafRat_sound {G : TrussRat} (hG : G.valid = true)
    (lo : Array ℚ) (hi : Array (Option ℚ)) (fz : Array Bool) (cert : TrussLeafCertRat)
    (hcheck : checkTrussLeafRat G lo hi fz cert = true)
    {A N : Fin G.bars.size → ℝ} (hfeas : BucklingFeasible (G.toReal hG) A N)
    (hlo : ∀ e : Fin G.bars.size, (qArrGet lo e.val : ℝ) ≤ G.barLenReal e * A e)
    (hhi : ∀ (e : Fin G.bars.size) (b : ℚ),
      (if h : e.val < hi.size then hi[e.val] else none) = some b → G.barLenReal e * A e ≤ (b : ℝ))
    (hfz : ∀ e : Fin G.bars.size,
      (if h : e.val < fz.size then fz[e.val] else false) = true → A e = 0) :
    (cert.bound : ℝ) ≤ totalWeight (G.toReal hG) A := by
  by_contra hlt
  push Not at hlt
  -- Now we know totalWeight (G.toReal hG) A < cert.bound (useful for useWeightCut!).
  unfold checkTrussLeafRat at hcheck
  simp only [Bool.and_eq_true, decide_eq_true_eq] at hcheck
  rcases hcheck with ⟨⟨_, hbarsOk⟩, hboundOk⟩
  set wLo : ℚ := ((List.finRange G.bars.size).map (fun e => (G.bars[e]).rho * qArrGet lo e.val)).sum
  -- Prove that effective upper bound `leafEffHi` is valid for every bar e when W(A) < cert.bound!
  have heffHi_valid : ∀ (e : Fin G.bars.size) (b : ℚ),
      leafEffHi G lo hi cert wLo e = some b → G.barLenReal e * A e ≤ (b : ℝ) := by
    intro e b hb
    unfold leafEffHi at hb
    dsimp only at hb
    by_cases hwc : cert.useWeightCut = true
    · simp only [hwc, ↓reduceIte, tightenHiRat] at hb
      -- Prove V_e ≤ vLo_e + (bound - wLo) / rho_e from W(A) < cert.bound and ∀ e', vLo_e' ≤ V_e'!
      have hcap_e : G.barLenReal e * A e ≤
          ((qArrGet lo e.val + (cert.bound - wLo) / (G.bars[e]).rho : ℚ) : ℝ) := by
        rcases barValid_parts (G.bar_valid hG e) with ⟨_, _, _, hrho_q, _⟩
        have hrho_pos : (0 : ℝ) < (G.bars[e].rho : ℝ) := by exact_mod_cast hrho_q
        have hsum_lo : (wLo : ℝ) + (G.bars[e].rho : ℝ) * (G.barLenReal e * A e - (qArrGet lo e.val : ℝ))
            ≤ totalWeight (G.toReal hG) A := by
          have hwLoR : (wLo : ℝ) = ∑ i : Fin G.bars.size, (G.bars[i].rho : ℝ) * (qArrGet lo i.val : ℝ) := by
            dsimp only [wLo]
            rw [list_sum_cast_rat, list_sum_finRange_eq]
            apply Finset.sum_congr rfl; intro i _; push_cast; rfl
          rw [hwLoR]
          have hW : totalWeight (G.toReal hG) A =
              ∑ i : Fin G.bars.size, (G.bars[i].rho : ℝ) * (G.barLenReal i * A i) := by
            unfold totalWeight barWeight TrussRat.toReal
            apply Finset.sum_congr rfl; intro i _; ring
          rw [hW]
          have hdiff : (∑ i : Fin G.bars.size, (G.bars[i].rho : ℝ) * (G.barLenReal i * A i)) -
              (∑ i : Fin G.bars.size, (G.bars[i].rho : ℝ) * (qArrGet lo i.val : ℝ)) =
              ∑ i : Fin G.bars.size, (G.bars[i].rho : ℝ) * (G.barLenReal i * A i - (qArrGet lo i.val : ℝ)) := by
            rw [← Finset.sum_sub_distrib]
            apply Finset.sum_congr rfl; intro i _; ring
          have hsingle : (G.bars[e].rho : ℝ) * (G.barLenReal e * A e - (qArrGet lo e.val : ℝ)) ≤
              ∑ i : Fin G.bars.size, (G.bars[i].rho : ℝ) * (G.barLenReal i * A i - (qArrGet lo i.val : ℝ)) := by
            apply Finset.single_le_sum (f := fun i : Fin G.bars.size =>
              (G.bars[i].rho : ℝ) * (G.barLenReal i * A i - (qArrGet lo i.val : ℝ)))
            · intro i _
              rcases barValid_parts (G.bar_valid hG i) with ⟨_, _, _, hr_i, _⟩
              have hri : (0 : ℝ) < (G.bars[i].rho : ℝ) := by exact_mod_cast hr_i
              exact mul_nonneg (le_of_lt hri) (by linarith [hlo i])
            · exact Finset.mem_univ e
          linarith
        push_cast
        have h1 : (G.bars[e].rho : ℝ) * (G.barLenReal e * A e - (qArrGet lo e.val : ℝ)) ≤
            (cert.bound : ℝ) - (wLo : ℝ) := by linarith
        have h2 : G.barLenReal e * A e - (qArrGet lo e.val : ℝ) ≤
            ((cert.bound : ℝ) - (wLo : ℝ)) / (G.bars[e].rho : ℝ) :=
          (le_div_iff₀ hrho_pos).mpr (by linarith)
        linarith
      cases hcur : (if h : e.val < hi.size then hi[e.val] else none) with
      | none =>
        rw [hcur] at hb; simp at hb; rw [← hb]; exact hcap_e
      | some b0 =>
        rw [hcur] at hb; simp at hb; rw [← hb, Rat.cast_min]
        exact le_min (hhi e b0 hcur) hcap_e
    · simp only [hwc] at hb
      exact hhi e b hb
  -- Now prove the per-bar inequality and sum over all bars!
  let barBonusR : Fin G.bars.size → ℝ := fun e =>
    if (if h : e.val < fz.size then fz[e.val] else false) then (0 : ℝ)
    else
      match leafEffHi G lo hi cert wLo e with
      | none => (qArrGet cert.alphaLo e.val : ℝ) * (qArrGet lo e.val : ℝ)
      | some vHi =>
          (qArrGet cert.beta e.val : ℝ) * ((G.cVol (G.bars[e]) : ℚ) : ℝ) *
            (qArrGet lo e.val : ℝ) * (vHi : ℝ) +
          (qArrGet cert.alphaLo e.val : ℝ) * (qArrGet lo e.val : ℝ) -
          (qArrGet cert.alphaHi e.val : ℝ) * (vHi : ℝ)
  let barBonusQ : Fin G.bars.size → ℚ := fun e =>
    if (if h : e.val < fz.size then fz[e.val] else false) then (0 : ℚ)
    else
      match leafEffHi G lo hi cert wLo e with
      | none => qArrGet cert.alphaLo e.val * qArrGet lo e.val
      | some vHi =>
          qArrGet cert.beta e.val * G.cVol (G.bars[e]) * qArrGet lo e.val * vHi +
          qArrGet cert.alphaLo e.val * qArrGet lo e.val -
          qArrGet cert.alphaHi e.val * vHi
  have hboundR : (cert.bound : ℝ) ≤
      extWork (G.toReal hG) (fun k => (qArrGet cert.u k.val : ℝ)) +
      ∑ e : Fin G.bars.size, barBonusR e := by
    have h1 : (cert.bound : ℝ) ≤
        ((G.extWorkRat cert.u : ℚ) : ℝ) + ((((List.finRange G.bars.size).map barBonusQ).sum : ℚ) : ℝ) := by
      exact_mod_cast hboundOk
    rw [extWorkRat_eq_real hG cert.u, list_sum_cast_rat, list_sum_finRange_eq] at h1
    refine le_trans h1 (le_of_eq ?_)
    congr 1
    apply Finset.sum_congr rfl
    intro e _
    dsimp only [barBonusQ, barBonusR]
    by_cases hfz_e : (if h : e.val < fz.size then fz[e.val] else false) = true
    · simp [hfz_e]
    · simp only [hfz_e]
      cases leafEffHi G lo hi cert wLo e <;> simp
  -- Rewrite extWork as ∑_e virtualElong * N e and compare bar-by-bar with totalWeight!
  rw [equilibrium_virtual_work (G.toReal hG) hfeas.eq (fun k => (qArrGet cert.u k.val : ℝ)),
      ← Finset.sum_add_distrib] at hboundR
  have hsum_le : (∑ e : Fin G.bars.size,
      (virtualElong (G.toReal hG) (fun k => (qArrGet cert.u k.val : ℝ)) e * N e + barBonusR e)) ≤
      totalWeight (G.toReal hG) A := by
    unfold totalWeight
    apply Finset.sum_le_sum
    intro e _
    have hbar := (List.all_eq_true.mp hbarsOk) e (List.mem_finRange e)
    dsimp only [barBonusR]
    by_cases hfz_e : (if h : e.val < fz.size then fz[e.val] else false) = true
    · simp only [hfz_e, ↓reduceIte, add_zero]
      have hA0 := hfz e hfz_e
      have hN0 := zero_area_zero_force hfeas.toMichellFeasible hA0
      simp [hA0, hN0]
    · have hfz_f : (if h : e.val < fz.size then fz[e.val] else false) = false := by
        cases h : (if h : e.val < fz.size then fz[e.val] else false) <;> simp_all
      simp only [hfz_f, Bool.false_eq_true, ↓reduceIte] at hbar ⊢
      simp only [Bool.and_eq_true, decide_eq_true_eq] at hbar
      rcases hbar with ⟨⟨⟨⟨⟨⟨ht_q, hg_q⟩, hbt_q⟩, haL_q⟩, haH_q⟩, heq_q⟩, hhi_ok⟩
      set L := G.barLenReal e
      have hL_pos : 0 < L := G.barLenReal_pos hG e
      have hL2 : L ^ 2 = ((G.lenSq (G.bars[e]) : ℚ) : ℝ) := G.barLenReal_sq hG e
      set V := L * A e
      set q := N e / L
      have hV_nn : 0 ≤ V := mul_nonneg (le_of_lt hL_pos) (hfeas.area_nonneg e)
      have htR : (0 : ℝ) ≤ (qArrGet cert.tau e.val : ℝ) := by exact_mod_cast ht_q
      have hgR : (0 : ℝ) ≤ (qArrGet cert.gamma e.val : ℝ) := by exact_mod_cast hg_q
      have hbtR : (0 : ℝ) ≤ (qArrGet cert.beta e.val : ℝ) := by exact_mod_cast hbt_q
      have haLR : (0 : ℝ) ≤ (qArrGet cert.alphaLo e.val : ℝ) := by exact_mod_cast haL_q
      have haHR : (0 : ℝ) ≤ (qArrGet cert.alphaHi e.val : ℝ) := by exact_mod_cast haH_q
      -- Rewrite virtualElong * N e = rawElong * q
      have hvw_bar : virtualElong (G.toReal hG) (fun k => (qArrGet cert.u k.val : ℝ)) e * N e =
          ((G.rawElong cert.u e : ℚ) : ℝ) * q := by
        rw [rawElong_eq_real hG cert.u e]
        have hLne : G.barLenReal e ≠ 0 := ne_of_gt hL_pos
        dsimp only [q, L]; field_simp
      rw [hvw_bar]
      have hrawR : ((G.rawElong cert.u e : ℚ) : ℝ) =
          (qArrGet cert.tau e.val : ℝ) * L ^ 2 - (qArrGet cert.gamma e.val : ℝ) * L ^ 2 -
          (qArrGet cert.beta e.val : ℝ) := by
        have : ((G.rawElong cert.u e : ℚ) : ℝ) =
            ((qArrGet cert.tau e.val * G.lenSq (G.bars[e]) -
              qArrGet cert.gamma e.val * G.lenSq (G.bars[e]) -
              qArrGet cert.beta e.val : ℚ) : ℝ) := by exact_mod_cast heq_q
        rw [this]; push_cast; rw [hL2]
      rw [hrawR]
      -- Yield inequalities in (V, q) coordinates: L² q ≤ σ_T V and -L² q ≤ σ_C V
      have hyT : L ^ 2 * q ≤ (G.bars[e].sigT : ℝ) * V := by
        have h := hfeas.tension_yield e
        dsimp only [TrussRat.toReal] at h
        have h1 : L * N e ≤ L * ((G.bars[e].sigT : ℝ) * A e) :=
          mul_le_mul_of_nonneg_left h (le_of_lt hL_pos)
        have h2 : L ^ 2 * q = L * N e := by dsimp only [q]; field_simp
        dsimp only [V]; linarith
      have hyC : -(L ^ 2 * q) ≤ (G.bars[e].sigC : ℝ) * V := by
        have h := hfeas.comp_yield e
        dsimp only [TrussRat.toReal] at h
        have h1 : L * (-N e) ≤ L * ((G.bars[e].sigC : ℝ) * A e) :=
          mul_le_mul_of_nonneg_left h (le_of_lt hL_pos)
        have h2 : -(L ^ 2 * q) = L * (-N e) := by dsimp only [q]; field_simp
        dsimp only [V]; linarith
      have hbuckV : -q ≤ ((G.cVol (G.bars[e]) : ℚ) : ℝ) * V ^ 2 :=
        euler_buckling_in_vol_coords hG hfeas e
      have hbw : barWeight (G.toReal hG) e * A e = (G.bars[e].rho : ℝ) * V := by
        unfold barWeight TrussRat.toReal; dsimp only [V, L]; ring
      rw [hbw]
      have hlo_e : (qArrGet lo e.val : ℝ) ≤ V := hlo e
      have htermT : 0 ≤ (qArrGet cert.tau e.val : ℝ) * ((G.bars[e].sigT : ℝ) * V - L ^ 2 * q) :=
        mul_nonneg htR (by linarith)
      have htermC : 0 ≤ (qArrGet cert.gamma e.val : ℝ) * ((G.bars[e].sigC : ℝ) * V + L ^ 2 * q) :=
        mul_nonneg hgR (by linarith)
      have htermLo : 0 ≤ (qArrGet cert.alphaLo e.val : ℝ) * (V - (qArrGet lo e.val : ℝ)) :=
        mul_nonneg haLR (by linarith)
      cases heff : leafEffHi G lo hi cert wLo e with
      | none =>
        rw [heff] at hhi_ok
        simp only [Bool.and_eq_true, decide_eq_true_eq] at hhi_ok
        rcases hhi_ok with ⟨⟨hbt0, haH0⟩, hcost_q⟩
        have hbtR0 : (qArrGet cert.beta e.val : ℝ) = 0 := by exact_mod_cast hbt0
        have hcostR : (qArrGet cert.tau e.val : ℝ) * (G.bars[e].sigT : ℝ) +
            (qArrGet cert.gamma e.val : ℝ) * (G.bars[e].sigC : ℝ) +
            (qArrGet cert.alphaLo e.val : ℝ) ≤ (G.bars[e].rho : ℝ) := by
          exact_mod_cast hcost_q
        have hslack := mul_nonneg (sub_nonneg.mpr hcostR) hV_nn
        rw [hbtR0]
        linarith
      | some vHi =>
        rw [heff] at hhi_ok
        simp only [decide_eq_true_eq] at hhi_ok
        have hV_hi : V ≤ (vHi : ℝ) := heffHi_valid e vHi heff
        have hcv_pos : 0 < ((G.cVol (G.bars[e]) : ℚ) : ℝ) := by
          unfold TrussRat.cVol
          rcases barValid_parts (G.bar_valid hG e) with ⟨_, _, _, _, _, _, hkB, hlo_q, _⟩
          have hl2p := G.lenSq_pos (G.bar_valid hG e)
          have hqpos : 0 < G.bars[e].kBuck / (G.bars[e].lenLo * G.lenSq (G.bars[e]) * G.lenSq (G.bars[e])) :=
            div_pos hkB (mul_pos (mul_pos hlo_q hl2p) hl2p)
          exact_mod_cast hqpos
        have hsec := buckling_secant_psatz hcv_pos hlo_e hV_hi hbuckV
        have htermB := mul_nonneg hbtR hsec
        have htermHi := mul_nonneg haHR (sub_nonneg.mpr hV_hi)
        have hcostR : (qArrGet cert.tau e.val : ℝ) * (G.bars[e].sigT : ℝ) +
            (qArrGet cert.gamma e.val : ℝ) * (G.bars[e].sigC : ℝ) +
            (qArrGet cert.beta e.val : ℝ) * ((G.cVol (G.bars[e]) : ℚ) : ℝ) *
              ((qArrGet lo e.val : ℝ) + (vHi : ℝ)) +
            (qArrGet cert.alphaLo e.val : ℝ) - (qArrGet cert.alphaHi e.val : ℝ)
            ≤ (G.bars[e].rho : ℝ) := by exact_mod_cast hhi_ok
        have hslack := mul_nonneg (sub_nonneg.mpr hcostR) hV_nn
        linarith
  linarith

private theorem checkTrussTreeRatAux_sound {G : TrussRat} (hG : G.valid = true)
    (tree : TrussTreeRat) (lo : Array ℚ) (hi : Array (Option ℚ)) (fz : Array Bool)
    (hlo_sz : lo.size = G.bars.size) (hhi_sz : hi.size = G.bars.size) (hfz_sz : fz.size = G.bars.size)
    (hcheck : checkTrussTreeRatAux G lo hi fz tree = true)
    {A N : Fin G.bars.size → ℝ} (hfeas : BucklingFeasible (G.toReal hG) A N)
    (hlo : ∀ e : Fin G.bars.size, (qArrGet lo e.val : ℝ) ≤ G.barLenReal e * A e)
    (hhi : ∀ (e : Fin G.bars.size) (b : ℚ),
      (if h : e.val < hi.size then hi[e.val] else none) = some b → G.barLenReal e * A e ≤ (b : ℝ))
    (hfz : ∀ e : Fin G.bars.size,
      (if h : e.val < fz.size then fz[e.val] else false) = true → A e = 0) :
    (tree.bound : ℝ) ≤ totalWeight (G.toReal hG) A := by
  induction tree generalizing lo hi fz with
  | leaf cert =>
    exact checkTrussLeafRat_sound hG lo hi fz cert hcheck hfeas hlo hhi hfz
  | splitVol e theta l r ihl ihr =>
    unfold checkTrussTreeRatAux at hcheck
    by_cases he : e < G.bars.size
    · have h1 : e < hi.size := by omega
      have h2 : e < lo.size := by omega
      simp only [he, h1, h2, ↓reduceDIte, Bool.and_eq_true] at hcheck
      rcases hcheck with ⟨hl, hr⟩
      dsimp [TrussTreeRat.bound]
      rw [Rat.cast_min]
      rcases le_total (G.barLenReal ⟨e, he⟩ * A ⟨e, he⟩) (theta : ℝ) with hle | hge
      · refine le_trans (min_le_left _ _) ?_
        apply ihl lo (hi.set e (tightenHiRat hi[e] theta) h1) fz hlo_sz (by simp [hhi_sz]) hfz_sz hl
        · exact hlo
        · intro i b hb
          have hi_lt : i.val < hi.size := by omega
          have hi_lt' : i.val < (hi.set e (tightenHiRat hi[e] theta) h1).size := by simpa using hi_lt
          simp only [hi_lt', ↓reduceDIte] at hb
          by_cases hie : i.val = e
          · subst hie
            rw [Array.getElem_set_self] at hb
            unfold tightenHiRat at hb
            cases hcur : hi[i.val] with
            | none =>
              rw [hcur] at hb; simp at hb; rw [← hb]; exact hle
            | some b0 =>
              rw [hcur] at hb; simp at hb; rw [← hb, Rat.cast_min]
              exact le_min (hhi i b0 (by simp [hi_lt, hcur])) hle
          · rw [Array.getElem_set_ne (h := Ne.symm hie) (pj := hi_lt)] at hb
            exact hhi i b (by simp [hi_lt, hb])
        · exact hfz
      · refine le_trans (min_le_right _ _) ?_
        apply ihr (lo.set e (max lo[e] theta) h2) hi fz (by simp [hlo_sz]) hhi_sz hfz_sz hr
        · intro i
          have hi_lt : i.val < lo.size := by omega
          have hi_lt' : i.val < (lo.set e (max lo[e] theta) h2).size := by simpa using hi_lt
          unfold qArrGet
          simp only [hi_lt', ↓reduceDIte]
          by_cases hie : i.val = e
          · subst hie
            rw [Array.getElem_set_self, Rat.cast_max]
            have hprev := hlo i
            unfold qArrGet at hprev
            simp only [hi_lt, ↓reduceDIte] at hprev
            exact max_le hprev hge
          · rw [Array.getElem_set_ne (h := Ne.symm hie) (pj := hi_lt)]
            have hprev := hlo i
            unfold qArrGet at hprev
            simpa [hi_lt] using hprev
        · exact hhi
        · exact hfz
    · simp only [he, ↓reduceDIte, Bool.false_eq_true] at hcheck
  | splitTopo e z p ihz ihp =>
    unfold checkTrussTreeRatAux at hcheck
    by_cases he : e < G.bars.size
    · have h1 : e < hi.size := by omega
      have h2 : e < fz.size := by omega
      simp only [he, h1, h2, ↓reduceDIte, Bool.and_eq_true] at hcheck
      rcases hcheck with ⟨hz, hp⟩
      dsimp [TrussTreeRat.bound]
      rw [Rat.cast_min]
      rcases eq_or_lt_of_le (hfeas.area_nonneg ⟨e, he⟩) with h0 | _hpos
      · refine le_trans (min_le_left _ _) ?_
        apply ihz lo (hi.set e (some 0) h1) (fz.set e true h2) hlo_sz (by simp [hhi_sz]) (by simp [hfz_sz]) hz
        · exact hlo
        · intro i b hb
          have hi_lt : i.val < hi.size := by omega
          have hi_lt' : i.val < (hi.set e (some 0) h1).size := by simpa using hi_lt
          simp only [hi_lt', ↓reduceDIte] at hb
          by_cases hie : i.val = e
          · subst hie
            rw [Array.getElem_set_self] at hb; simp at hb
            have hAi : A i = 0 := h0.symm
            rw [← hb, hAi]; simp
          · rw [Array.getElem_set_ne (h := Ne.symm hie) (pj := hi_lt)] at hb
            exact hhi i b (by simp [hi_lt, hb])
        · intro i hfi
          have hi_lt : i.val < fz.size := by omega
          have hi_lt' : i.val < (fz.set e true h2).size := by simpa using hi_lt
          simp only [hi_lt', ↓reduceDIte] at hfi
          by_cases hie : i.val = e
          · subst hie; exact h0.symm
          · rw [Array.getElem_set_ne (h := Ne.symm hie) (pj := hi_lt)] at hfi
            exact hfz i (by simp [hi_lt, hfi])
      · refine le_trans (min_le_right _ _) ?_
        exact ihp lo hi fz hlo_sz hhi_sz hfz_sz hp hlo hhi hfz
    · simp only [he, ↓reduceDIte, Bool.false_eq_true] at hcheck

/-- **Master End-to-End Theorem (`checkTrussCertRat_sound`):**
If `checkTrussCertRat G tree = true`, then `G` is valid raw planar truss geometry AND EVERY
nonlinear Euler-buckling feasible truss `(A, N)` over `ℝ` satisfies
`(tree.bound : ℝ) ≤ totalWeight (G.toReal hG) A`! -/
theorem checkTrussCertRat_sound {G : TrussRat} {tree : TrussTreeRat}
    (hcheck : checkTrussCertRat G tree = true) :
    ∃ hG : G.valid = true,
      ∀ A N, BucklingFeasible (G.toReal hG) A N →
        (tree.bound : ℝ) ≤ totalWeight (G.toReal hG) A := by
  unfold checkTrussCertRat at hcheck
  simp only [Bool.and_eq_true] at hcheck
  rcases hcheck with ⟨hG, htree⟩
  refine ⟨hG, fun A N hfeas => ?_⟩
  apply checkTrussTreeRatAux_sound hG tree
    (Array.replicate G.bars.size 0)
    (Array.replicate G.bars.size none)
    (Array.replicate G.bars.size false)
    Array.size_replicate Array.size_replicate Array.size_replicate htree hfeas
  · intro e
    unfold qArrGet
    simp only [Array.size_replicate, e.isLt, ↓reduceDIte, Array.getElem_replicate, Rat.cast_zero]
    exact mul_nonneg (le_of_lt (G.barLenReal_pos hG e)) (hfeas.area_nonneg e)
  · intro e b hb
    simp only [Array.size_replicate, e.isLt, ↓reduceDIte, Array.getElem_replicate] at hb
    cases hb
  · intro e hf
    simp only [Array.size_replicate, e.isLt, ↓reduceDIte, Array.getElem_replicate] at hf
    cases hf

/-! ### 4. Exact-Rational Verifier for General Symmetric 3-Bar Kirsch Singular-Optimum Trusses -/

/-- Rational symmetric 3-bar elastic Kirsch truss:
- Outer symmetric bars 1 & 2 from `(0, 0)` to `(-dx, dy)` and `(dx, dy)` with exact rational
  length `L1` (`L1² = dx² + dy²`), shared area `x > 0`, allowable stress `sig1 > 0`.
- Middle vertical bar 3 from `(0, 0)` to `(0, L3)` with area `A3 ≥ 0`, allowable stress `sig3 > 0`
  conditioned on `A3 > 0`.
- Load `(Fx, -Fy)` (`Fx > 0, Fy > 0`). -/
structure KirschRat where
  dx : ℚ
  dy : ℚ
  L1 : ℚ
  L3 : ℚ
  Fx : ℚ
  Fy : ℚ
  sig1 : ℚ
  sig3 : ℚ
  deriving Repr, BEq

def KirschRat.valid (K : KirschRat) : Bool :=
  decide (0 < K.dx) && decide (0 < K.dy) && decide (0 < K.L1) &&
  decide (K.L1 * K.L1 = K.dx * K.dx + K.dy * K.dy) &&
  decide (0 < K.L3) && decide (0 < K.Fx) && decide (0 < K.Fy) &&
  decide (0 < K.sig1) && decide (0 < K.sig3)

/-- Physical feasibility of a rational-parameter symmetric 3-bar Kirsch elastic truss over `ℝ`. -/
structure KirschRatFeasible (K : KirschRat) (x A3 ux uy : ℝ) : Prop where
  x_pos : 0 < x
  A3_nonneg : 0 ≤ A3
  eqX : 2 * (x / (K.L1 : ℝ)) * ((K.dx : ℝ) / (K.L1 : ℝ)) ^ 2 * ux = (K.Fx : ℝ)
  eqY : (2 * (x / (K.L1 : ℝ)) * ((K.dy : ℝ) / (K.L1 : ℝ)) ^ 2 + A3 / (K.L3 : ℝ)) * uy = -(K.Fy : ℝ)
  sig1_le : (((K.dx : ℝ) * ux - (K.dy : ℝ) * uy) / ((K.L1 : ℝ) ^ 2)) ≤ (K.sig1 : ℝ)
  sig3_comp : 0 < A3 → (-uy / (K.L3 : ℝ)) ≤ (K.sig3 : ℝ)

def KirschRat.weightReal (K : KirschRat) (x A3 : ℝ) : ℝ :=
  2 * (K.L1 : ℝ) * x + (K.L3 : ℝ) * A3

/-- Exact-rational certificate for a symmetric 3-bar Kirsch singular-optimum truss, proving:
- `wGlob ≤ W(x, A3)` on the singular whisker `A3 = 0`,
- `wInt ≤ W(x, A3)` on the entire interior `A3 > 0` (via tangent/convex-hull check at `zMin = Fy / sig3`),
- strict gap `wGlob < wInt`, certifying `wGlob ≤ W(x, A3)` globally via single disjunction `A3 = 0 ∨ A3 > 0`! -/
structure KirschCertRat where
  wGlob : ℚ
  wInt : ℚ
  deriving Repr

/-- Exact-rational verifier for symmetric 3-bar Kirsch singular-optimum certificates.
Note: on `A3 > 0`, let `Z = 2 * (dy² * L3 / L1³) * x + A3`.
- `sig3 = Fy / Z ≤ sig3_max` gives `Z ≥ Z₀ := Fy / sig3_max`.
- `sig1 = Fx * L1 / (2 * dx * x) + (dy * L3 / L1²) * Fy / Z ≤ sig1_max`.
- Weight `W = 2 * (L1 - dy² * L3² / L1³) * x + L3 * Z`.
Let `α := L1 - dy² * L3² / L1³`, `c_x := Fx * L1 / (2 * dx)`, `c_z := dy * L3 * Fy / L1²`.
For `Z ≥ Z₀`, since `α ≥ 0` and `sig1_max * Z - c_z > 0`:
`W ≥ 2 * α * c_x * Z / (sig1_max * Z - c_z) + L3 * Z := h(Z)`.
And `h(Z)` is convex on `Z > c_z / sig1_max`, so for any rational pivot `Z_p ≥ Z₀` with
`h'(Z_p) = L3 - 2 * α * c_x * c_z / (sig1_max * Z_p - c_z)² ≥ 0` (in particular at `Z_p = Z₀`!),
`h(Z) ≥ h(Z₀)` for ALL `Z ≥ Z₀`! -/
def KirschRat.z0Rat (K : KirschRat) : ℚ := K.Fy / K.sig3
def KirschRat.alphaRat (K : KirschRat) : ℚ := K.L1 - (K.dy * K.dy * K.L3 * K.L3) / (K.L1 * K.L1 * K.L1)
def KirschRat.cxRat (K : KirschRat) : ℚ := K.Fx * K.L1 / (2 * K.dx)
def KirschRat.czRat (K : KirschRat) : ℚ := K.dy * K.L3 * K.Fy / (K.L1 * K.L1)
def KirschRat.denom0Rat (K : KirschRat) : ℚ := K.sig1 * K.z0Rat - K.czRat
def KirschRat.wSingRat (K : KirschRat) : ℚ :=
  2 * K.L1 * ((K.Fx * K.L1 / (2 * K.dx) + K.Fy * K.L1 / (2 * K.dy)) / K.sig1)
def KirschRat.wIntLBRat (K : KirschRat) : ℚ :=
  2 * K.alphaRat * K.cxRat * K.z0Rat / K.denom0Rat + K.L3 * K.z0Rat

def checkKirschCertRat (K : KirschRat) (cert : KirschCertRat) : Bool :=
  if !K.valid then false
  else
    decide (cert.wGlob ≤ K.wSingRat) &&
    decide (0 ≤ K.alphaRat) &&
    decide (0 < K.denom0Rat) &&
    decide (2 * K.alphaRat * K.cxRat * K.czRat ≤ K.L3 * K.denom0Rat * K.denom0Rat) &&
    decide (cert.wInt ≤ K.wIntLBRat) &&
    decide (cert.wGlob < cert.wInt)

/-- **End-to-End Soundness of Exact-Rational Kirsch Singular-Optimum Certificates (`checkKirschCertRat_sound`):**
If `checkKirschCertRat K cert = true`, then EVERY feasible design `(x, A3, ux, uy)` of `K` satisfies:
1. `(cert.wGlob : ℝ) ≤ K.weightReal x A3` globally (via binary topology disjunction `A3 = 0 ∨ A3 > 0`),
2. `0 < A3 → (cert.wInt : ℝ) ≤ K.weightReal x A3` on the entire interior, AND
3. `(cert.wGlob : ℝ) < (cert.wInt : ℝ)` (strict singularity weight gap!). -/
theorem checkKirschCertRat_sound {K : KirschRat} {cert : KirschCertRat}
    (hcheck : checkKirschCertRat K cert = true) :
    (cert.wGlob : ℝ) < (cert.wInt : ℝ) ∧
    ∀ x A3 ux uy, KirschRatFeasible K x A3 ux uy →
      (cert.wGlob : ℝ) ≤ K.weightReal x A3 ∧
      (0 < A3 → (cert.wInt : ℝ) ≤ K.weightReal x A3) := by
  unfold checkKirschCertRat at hcheck
  cases hKv : K.valid with
  | false => simp [hKv] at hcheck
  | true =>
    simp only [hKv, Bool.not_true, Bool.false_eq_true, ↓reduceIte, Bool.and_eq_true,
      decide_eq_true_eq] at hcheck
    rcases hcheck with ⟨⟨⟨⟨⟨hwGlob_q, halpha_q⟩, hden0_q⟩, hderiv_q⟩, hwInt_q⟩, hgap_q⟩
    unfold KirschRat.valid at hKv
    simp only [Bool.and_eq_true, decide_eq_true_eq] at hKv
    rcases hKv with ⟨⟨⟨⟨⟨⟨⟨⟨hdx_q, hdy_q⟩, hL1_q⟩, _⟩, hL3_q⟩, hFx_q⟩, hFy_q⟩, hs1_q⟩, hs3_q⟩
    have hdx : (0 : ℝ) < K.dx := by exact_mod_cast hdx_q
    have hdy : (0 : ℝ) < K.dy := by exact_mod_cast hdy_q
    have hL1 : (0 : ℝ) < K.L1 := by exact_mod_cast hL1_q
    have hL3 : (0 : ℝ) < K.L3 := by exact_mod_cast hL3_q
    have hFx : (0 : ℝ) < K.Fx := by exact_mod_cast hFx_q
    have hFy : (0 : ℝ) < K.Fy := by exact_mod_cast hFy_q
    have hs1 : (0 : ℝ) < K.sig1 := by exact_mod_cast hs1_q
    have hs3 : (0 : ℝ) < K.sig3 := by exact_mod_cast hs3_q
    have hgapR : (cert.wGlob : ℝ) < (cert.wInt : ℝ) := by exact_mod_cast hgap_q
    -- Cast lemmas for the named rational helpers (instant elaboration, zero whnf blowup!):
    have hz0C : (K.z0Rat : ℝ) = (K.Fy : ℝ) / (K.sig3 : ℝ) := by unfold KirschRat.z0Rat; push_cast; rfl
    have halphaC : (K.alphaRat : ℝ) = (K.L1 : ℝ) - ((K.dy : ℝ) ^ 2 * (K.L3 : ℝ) ^ 2) / (K.L1 : ℝ) ^ 3 := by
      unfold KirschRat.alphaRat; push_cast; ring
    have hcxC : (K.cxRat : ℝ) = (K.Fx : ℝ) * (K.L1 : ℝ) / (2 * (K.dx : ℝ)) := by
      unfold KirschRat.cxRat; push_cast; ring
    have hczC : (K.czRat : ℝ) = (K.dy : ℝ) * (K.L3 : ℝ) * (K.Fy : ℝ) / (K.L1 : ℝ) ^ 2 := by
      unfold KirschRat.czRat; push_cast; ring
    have hden0C : (K.denom0Rat : ℝ) = (K.sig1 : ℝ) * (K.z0Rat : ℝ) - (K.czRat : ℝ) := by
      unfold KirschRat.denom0Rat; push_cast; rfl
    refine ⟨hgapR, fun x A3 ux uy h => ?_⟩
    have hux : ux = (K.Fx : ℝ) * (K.L1 : ℝ) ^ 3 / (2 * x * (K.dx : ℝ) ^ 2) := by
      have heq := h.eqX
      have hxne : x ≠ 0 := ne_of_gt h.x_pos
      have hL1ne : (K.L1 : ℝ) ≠ 0 := ne_of_gt hL1
      have hdxne : (K.dx : ℝ) ≠ 0 := ne_of_gt hdx
      field_simp at heq ⊢; linarith
    set Z := 2 * ((K.dy : ℝ) ^ 2 * (K.L3 : ℝ) / (K.L1 : ℝ) ^ 3) * x + A3 with hZ_def
    have hZ_pos : 0 < Z := by
      have : 0 < 2 * ((K.dy : ℝ) ^ 2 * (K.L3 : ℝ) / (K.L1 : ℝ) ^ 3) * x := by
        have hx := h.x_pos; positivity
      linarith [h.A3_nonneg]
    have huy : uy = -(K.Fy : ℝ) * (K.L3 : ℝ) / Z := by
      have heq := h.eqY
      have hL1ne : (K.L1 : ℝ) ≠ 0 := ne_of_gt hL1
      have hL3ne : (K.L3 : ℝ) ≠ 0 := ne_of_gt hL3
      have hZne : Z ≠ 0 := ne_of_gt hZ_pos
      have hcoef : 2 * (x / (K.L1 : ℝ)) * ((K.dy : ℝ) / (K.L1 : ℝ)) ^ 2 + A3 / (K.L3 : ℝ) =
          Z / (K.L3 : ℝ) := by
        rw [hZ_def]; field_simp
      rw [hcoef] at heq
      field_simp at heq ⊢; linarith
    have hint_bound : 0 < A3 → (cert.wInt : ℝ) ≤ K.weightReal x A3 := by
      intro hA3_pos
      have hsig3 := h.sig3_comp hA3_pos
      rw [huy] at hsig3
      have hsig3_simp : -(-(K.Fy : ℝ) * (K.L3 : ℝ) / Z) / (K.L3 : ℝ) = (K.Fy : ℝ) / Z := by
        have hL3ne : (K.L3 : ℝ) ≠ 0 := ne_of_gt hL3
        have hZne : Z ≠ 0 := ne_of_gt hZ_pos
        field_simp
      rw [hsig3_simp] at hsig3
      set z0R : ℝ := (K.z0Rat : ℝ)
      set alphaR : ℝ := (K.alphaRat : ℝ)
      set cxR : ℝ := (K.cxRat : ℝ)
      set czR : ℝ := (K.czRat : ℝ)
      set d0R : ℝ := (K.denom0Rat : ℝ)
      have hZ_ge : z0R ≤ Z := by
        rw [show z0R = (K.Fy : ℝ) / (K.sig3 : ℝ) from hz0C]
        have h1 := (div_le_iff₀ hZ_pos).mp hsig3
        exact (div_le_iff₀ hs3).mpr (by linarith)
      have halphaR : 0 ≤ alphaR := by dsimp only [alphaR]; exact_mod_cast halpha_q
      have hd0_pos : 0 < d0R := by dsimp only [d0R]; exact_mod_cast hden0_q
      have hd0_eq : d0R = (K.sig1 : ℝ) * z0R - czR := hden0C
      set dZR : ℝ := (K.sig1 : ℝ) * Z - czR
      have hdZ_ge_d0 : d0R ≤ dZR := by
        rw [hd0_eq]; dsimp only [dZR]; nlinarith
      have hdZ_pos : 0 < dZR := lt_of_lt_of_le hd0_pos hdZ_ge_d0
      have hsig1 := h.sig1_le
      rw [hux, huy] at hsig1
      have hsig1_eq : ((K.dx : ℝ) * ((K.Fx : ℝ) * (K.L1 : ℝ) ^ 3 / (2 * x * (K.dx : ℝ) ^ 2)) -
          (K.dy : ℝ) * (-(K.Fy : ℝ) * (K.L3 : ℝ) / Z)) / (K.L1 : ℝ) ^ 2 =
          cxR / x + czR / Z := by
        rw [show cxR = (K.Fx : ℝ) * (K.L1 : ℝ) / (2 * (K.dx : ℝ)) from hcxC,
            show czR = (K.dy : ℝ) * (K.L3 : ℝ) * (K.Fy : ℝ) / (K.L1 : ℝ) ^ 2 from hczC]
        have hxne : x ≠ 0 := ne_of_gt h.x_pos
        have hdxne : (K.dx : ℝ) ≠ 0 := ne_of_gt hdx
        have hL1ne : (K.L1 : ℝ) ≠ 0 := ne_of_gt hL1
        have hZne : Z ≠ 0 := ne_of_gt hZ_pos
        field_simp; ring
      rw [hsig1_eq] at hsig1
      have hx_lb : cxR * Z / dZR ≤ x := by
        have h1 : cxR / x ≤ dZR / Z := by
          have hZne : Z ≠ 0 := ne_of_gt hZ_pos
          have : (K.sig1 : ℝ) - czR / Z = dZR / Z := by dsimp only [dZR]; field_simp
          linarith
        have h2 := (div_le_div_iff₀ h.x_pos hZ_pos).mp h1
        exact (div_le_iff₀ hdZ_pos).mpr (by linarith)
      have hW_eq : K.weightReal x A3 = 2 * alphaR * x + (K.L3 : ℝ) * Z := by
        unfold KirschRat.weightReal
        rw [hZ_def, show alphaR = (K.L1 : ℝ) - ((K.dy : ℝ) ^ 2 * (K.L3 : ℝ) ^ 2) / (K.L1 : ℝ) ^ 3 from halphaC]
        have hL1ne : (K.L1 : ℝ) ≠ 0 := ne_of_gt hL1
        field_simp; ring
      have hW_ge_hZ : 2 * alphaR * cxR * Z / dZR + (K.L3 : ℝ) * Z ≤ K.weightReal x A3 := by
        rw [hW_eq]
        have hmul := mul_le_mul_of_nonneg_left hx_lb (by linarith : 0 ≤ 2 * alphaR)
        have hsimp : 2 * alphaR * (cxR * Z / dZR) = 2 * alphaR * cxR * Z / dZR := by ring
        linarith
      have hderivR : 2 * alphaR * cxR * czR ≤ (K.L3 : ℝ) * d0R * d0R := by
        dsimp only [alphaR, cxR, czR, d0R]; exact_mod_cast hderiv_q
      have hprod_ge : d0R * d0R ≤ dZR * d0R :=
        mul_le_mul_of_nonneg_right hdZ_ge_d0 (le_of_lt hd0_pos)
      have hnum_nn : 0 ≤ (Z - z0R) * ((K.L3 : ℝ) * (dZR * d0R) - 2 * alphaR * cxR * czR) :=
        mul_nonneg (by linarith) (by nlinarith)
      have hdiff_id : (2 * alphaR * cxR * Z / dZR + (K.L3 : ℝ) * Z) -
          (2 * alphaR * cxR * z0R / d0R + (K.L3 : ℝ) * z0R) =
          (Z - z0R) * ((K.L3 : ℝ) * (dZR * d0R) - 2 * alphaR * cxR * czR) / (dZR * d0R) := by
        have hdZne : dZR ≠ 0 := ne_of_gt hdZ_pos
        have hd0ne : d0R ≠ 0 := ne_of_gt hd0_pos
        rw [eq_div_iff (mul_ne_zero hdZne hd0ne)]
        have hterm1 : (2 * alphaR * cxR * Z / dZR) * (dZR * d0R) = 2 * alphaR * cxR * Z * d0R := by
          have := div_mul_cancel₀ (2 * alphaR * cxR * Z) hdZne; linear_combination d0R * this
        have hterm2 : (2 * alphaR * cxR * z0R / d0R) * (dZR * d0R) = 2 * alphaR * cxR * z0R * dZR := by
          have := div_mul_cancel₀ (2 * alphaR * cxR * z0R) hd0ne; linear_combination dZR * this
        calc ((2 * alphaR * cxR * Z / dZR + (K.L3 : ℝ) * Z) -
                (2 * alphaR * cxR * z0R / d0R + (K.L3 : ℝ) * z0R)) * (dZR * d0R)
            = (2 * alphaR * cxR * Z / dZR) * (dZR * d0R) -
              (2 * alphaR * cxR * z0R / d0R) * (dZR * d0R) +
              (K.L3 : ℝ) * (Z - z0R) * (dZR * d0R) := by ring
          _ = 2 * alphaR * cxR * Z * d0R - 2 * alphaR * cxR * z0R * dZR +
              (K.L3 : ℝ) * (Z - z0R) * (dZR * d0R) := by rw [hterm1, hterm2]
          _ = (Z - z0R) * ((K.L3 : ℝ) * (dZR * d0R) - 2 * alphaR * cxR * czR) := by
              rw [hd0_eq]; dsimp only [dZR]; ring
      have hhz_ge : 2 * alphaR * cxR * z0R / d0R + (K.L3 : ℝ) * z0R ≤
          2 * alphaR * cxR * Z / dZR + (K.L3 : ℝ) * Z := by
        have hquot := div_nonneg hnum_nn (le_of_lt (mul_pos hdZ_pos hd0_pos))
        linarith
      have hwIntR : (cert.wInt : ℝ) ≤ 2 * alphaR * cxR * z0R / d0R + (K.L3 : ℝ) * z0R := by
        have hcast : (cert.wInt : ℝ) ≤ (K.wIntLBRat : ℝ) := by exact_mod_cast hwInt_q
        have hwC : (K.wIntLBRat : ℝ) = 2 * alphaR * cxR * z0R / d0R + (K.L3 : ℝ) * z0R := by
          unfold KirschRat.wIntLBRat; push_cast; rfl
        linarith
      linarith
    refine ⟨?_, hint_bound⟩
    rcases eq_or_lt_of_le h.A3_nonneg with h0 | hpos
    · have hsig1 := h.sig1_le
      rw [hux, huy, hZ_def, ← h0, add_zero] at hsig1
      have hsig1_eq : ((K.dx : ℝ) * ((K.Fx : ℝ) * (K.L1 : ℝ) ^ 3 / (2 * x * (K.dx : ℝ) ^ 2)) -
          (K.dy : ℝ) * (-(K.Fy : ℝ) * (K.L3 : ℝ) /
            (2 * ((K.dy : ℝ) ^ 2 * (K.L3 : ℝ) / (K.L1 : ℝ) ^ 3) * x))) / (K.L1 : ℝ) ^ 2 =
          ((K.Fx : ℝ) * (K.L1 : ℝ) / (2 * (K.dx : ℝ)) +
           (K.Fy : ℝ) * (K.L1 : ℝ) / (2 * (K.dy : ℝ))) / x := by
        have hxne : x ≠ 0 := ne_of_gt h.x_pos
        have hdxne : (K.dx : ℝ) ≠ 0 := ne_of_gt hdx
        have hdyne : (K.dy : ℝ) ≠ 0 := ne_of_gt hdy
        have hL1ne : (K.L1 : ℝ) ≠ 0 := ne_of_gt hL1
        have hL3ne : (K.L3 : ℝ) ≠ 0 := ne_of_gt hL3
        field_simp; ring
      rw [hsig1_eq] at hsig1
      have hx_ge : ((K.Fx : ℝ) * (K.L1 : ℝ) / (2 * (K.dx : ℝ)) +
          (K.Fy : ℝ) * (K.L1 : ℝ) / (2 * (K.dy : ℝ))) / (K.sig1 : ℝ) ≤ x := by
        have h1 := (div_le_iff₀ h.x_pos).mp hsig1
        exact (div_le_iff₀ hs1).mpr (by linarith)
      have hwGlobR : (cert.wGlob : ℝ) ≤
          2 * (K.L1 : ℝ) * (((K.Fx : ℝ) * (K.L1 : ℝ) / (2 * (K.dx : ℝ)) +
            (K.Fy : ℝ) * (K.L1 : ℝ) / (2 * (K.dy : ℝ))) / (K.sig1 : ℝ)) := by
        have hcast : (cert.wGlob : ℝ) ≤ (K.wSingRat : ℝ) := by exact_mod_cast hwGlob_q
        have hwC : (K.wSingRat : ℝ) =
            2 * (K.L1 : ℝ) * (((K.Fx : ℝ) * (K.L1 : ℝ) / (2 * (K.dx : ℝ)) +
              (K.Fy : ℝ) * (K.L1 : ℝ) / (2 * (K.dy : ℝ))) / (K.sig1 : ℝ)) := by
          unfold KirschRat.wSingRat; push_cast; rfl
        linarith
      unfold KirschRat.weightReal
      rw [← h0, mul_zero, add_zero]
      exact le_trans hwGlobR (mul_le_mul_of_nonneg_left hx_ge (by linarith))
    · exact le_trans (le_of_lt hgapR) (hint_bound hpos)

end CertifiedTrussOpt
