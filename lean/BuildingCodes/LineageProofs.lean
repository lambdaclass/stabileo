import BuildingCodes.Lineage

/-!
# What the lineage graph guarantees

`Lineage.lean` is data written by a script. These theorems are what the kernel checks about it:
- no code descends from itself, however long the chain (`no_cycle`), so `fillChainOf` always ends;
- every adapter Stabileo runs belongs to a code marked implemented;
- one code alone has two `derives` mothers: Kenya, which adopts both the EN load parts and EN 1992. A second
  one fails this file and asks for a look.
-/

namespace Lineage

theorem allCodes_complete (c : Code) : c ∈ allCodes := by
  cases c <;> decide

/-- The certificate: the script's ranks rise along every edge. -/
theorem acyclic : edges.all (fun e => decide (rank e.1 < rank e.2.1)) = true := by decide

theorem edge_rank {a b : Code} {r : Rel} (h : (a, b, r) ∈ edges) : rank a < rank b := by
  have := List.all_eq_true.mp acyclic _ h
  simpa using this

/-- `Reach a b`: `b` descends from `a` through one or more edges of any kind. -/
inductive Reach : Code → Code → Prop
  | step {a b : Code} {r : Rel} : (a, b, r) ∈ edges → Reach a b
  | trans {a b c : Code} : Reach a b → Reach b c → Reach a c

theorem reach_rank {a b : Code} (h : Reach a b) : rank a < rank b := by
  induction h with
  | step h => exact edge_rank h
  | trans _ _ ih₁ ih₂ => exact Nat.lt_trans ih₁ ih₂

/-- Read through Curry–Howard: a function that turns any loop back to `a` into a proof of `False`. -/
theorem no_cycle (a : Code) : ¬ Reach a a := fun h => Nat.lt_irrefl _ (reach_rank h)

theorem adapters_implemented : adapters.all (fun p => implemented p.2) = true := by decide

def derivesMothers (c : Code) : List Code :=
  (edges.filter (fun e => e.2.1 == c && e.2.2 == .derives)).map (·.1)

theorem only_kenya_has_two_mothers :
    allCodes.filter (fun c => (derivesMothers c).length > 1) = [.KSEN] := by decide

theorem kenya_mothers : derivesMothers .KSEN = [.EN, .EC2] := by decide

end Lineage
