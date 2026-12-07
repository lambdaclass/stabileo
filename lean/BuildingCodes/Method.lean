/-!
# The independence rule of METHOD.md as a type

A value counts as checked when its independent sources weigh at least 6 and one of them is official or legal.
Two copies, titles, chapters or editions of one code are one source: they weigh as the best of them, once.

Under Curry–Howard, `Checked ss` is a proposition and a proof of it is the evidence itself: building one means
showing the weight and naming a binding source. `¬ Checked ss` is a function from any such evidence to `False`.
-/

namespace Method

inductive Kind where
  | official | legal | faithfulCopy | university | handbook | thirdParty | snippet
  deriving DecidableEq, Repr

def Kind.weight : Kind → Nat
  | .official => 3 | .legal => 2 | .faithfulCopy => 2 | .university => 2 | .handbook => 2
  | .thirdParty => 1 | .snippet => 0

def Kind.binding : Kind → Bool
  | .official | .legal => true
  | _ => false

/-- `work` names the underlying text: every copy or edition of one code shares it. -/
structure Source where
  work : Nat
  kind : Kind
  deriving DecidableEq, Repr

/-- The best weight among the sources of one work. -/
def best (w : Nat) : List Source → Nat
  | [] => 0
  | s :: ss => if s.work = w then max s.kind.weight (best w ss) else best w ss

def works : List Source → List Nat
  | [] => []
  | s :: ss => if s.work ∈ works ss then works ss else s.work :: works ss

def independentWeight (ss : List Source) : Nat :=
  (works ss).foldr (fun w acc => best w ss + acc) 0

/-- What counting every source apart gives. -/
def naiveWeight (ss : List Source) : Nat := (ss.map (·.kind.weight)).foldr (· + ·) 0

structure Checked (ss : List Source) : Prop where
  weight : independentWeight ss ≥ 6
  binding : ss.any (·.kind.binding) = true

instance (ss : List Source) : Decidable (Checked ss) :=
  decidable_of_iff (independentWeight ss ≥ 6 ∧ ss.any (·.kind.binding) = true)
    ⟨fun ⟨a, b⟩ => ⟨a, b⟩, fun ⟨a, b⟩ => ⟨a, b⟩⟩

/-! ## The rule's consequence: one code, however many editions, never checks itself -/

theorem best_le_three (w : Nat) : ∀ ss : List Source, best w ss ≤ 3
  | [] => Nat.zero_le _
  | s :: ss => by
    have ih := best_le_three w ss
    have hk : s.kind.weight ≤ 3 := by cases s.kind <;> decide
    unfold best
    split
    · exact Nat.max_le.mpr ⟨hk, ih⟩
    · exact ih

theorem works_single (w : Nat) : ∀ ss : List Source, (∀ s ∈ ss, s.work = w) → works ss ⊆ [w]
  | [] => fun _ => List.nil_subset _
  | s :: ss => fun h => by
    have ih := works_single w ss (fun t ht => h t (List.mem_cons_of_mem _ ht))
    have hs : s.work = w := h s List.mem_cons_self
    unfold works
    split
    · exact ih
    · exact List.cons_subset.mpr ⟨by simp [hs], ih⟩

theorem works_nodup : ∀ ss : List Source, (works ss).Nodup
  | [] => List.nodup_nil
  | s :: ss => by
    unfold works
    split
    · exact works_nodup ss
    · exact List.nodup_cons.mpr ⟨by assumption, works_nodup ss⟩

theorem one_work_weight (w : Nat) (ss : List Source) (h : ∀ s ∈ ss, s.work = w) :
    independentWeight ss ≤ 3 := by
  have hsub := works_single w ss h
  have hnd := works_nodup ss
  unfold independentWeight
  match hws : works ss with
  | [] => simp
  | [v] => simpa using best_le_three v ss
  | v :: u :: rest =>
    rw [hws] at hsub hnd
    have hv : v = w := by simpa using hsub List.mem_cons_self
    have hu : u = w := by simpa using hsub (List.mem_cons_of_mem _ List.mem_cons_self)
    have := (List.nodup_cons.mp hnd).1
    simp [hv, hu] at this

theorem one_work_never_checked (w : Nat) (ss : List Source) (h : ∀ s ∈ ss, s.work = w) :
    ¬ Checked ss :=
  fun c => absurd c.weight (Nat.not_le.mpr (Nat.lt_of_le_of_lt (one_work_weight w ss h) (by decide)))

/-! ## Two cases from the November 2026 audit (latam-small-2) -/

/-- Ecuador, NEC-SE-CG combinations: the MIT text, an ESPOL thesis and a UPS thesis. -/
def ecuadorCombinations : List Source := [⟨1, .official⟩, ⟨2, .university⟩, ⟨3, .university⟩]

/-- The proof is the evidence: weight 7 and the official text. -/
theorem ecuador_checked : Checked ecuadorCombinations := ⟨by decide, by decide⟩

/-- Costa Rica, μ = 6: CSCR-2010, the IISEE copy of its 2014 revision (the same code) and the CFIA supplement. -/
def costaRicaMu : List Source := [⟨10, .official⟩, ⟨10, .faithfulCopy⟩, ⟨11, .legal⟩]

theorem costaRica_naive : naiveWeight costaRicaMu = 7 := by decide
theorem costaRica_independent : independentWeight costaRicaMu = 5 := by decide

/-- What the agent's promotion missed: counted apart the sources reach 7, as independent sources only 5. -/
theorem costaRica_not_checked : ¬ Checked costaRicaMu := by decide

end Method
