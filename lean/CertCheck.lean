import Lean.Data.Json
import FrictionalDuality.RatCheck

/-!
# `certcheck`: Compiled End-to-End Exact-Rational Certificate Verifier

Reads a `frictional-cert.v1` JSON file containing raw planar rigid-block geometry (`blocks`,
`joints`) and a big-M-free degree-2 Positivstellensatz `SignSplitTreeRat` certificate, then
invokes the formally verified `FrictionalDuality.checkTreeRat` (backed by `checkTreeRat_sound`
over `ℝ` with zero `sorry` and core axioms only).
-/

open Lean
open FrictionalDuality

private def parseRat (j : Json) : Except String ℚ := do
  let nStr ← (← j.getObjVal? "n").getStr?
  let dStr ← (← j.getObjVal? "d").getStr?
  let some n := nStr.toInt? | throw s!"invalid rational numerator: {nStr}"
  let some d := dStr.toNat? | throw s!"invalid rational denominator: {dStr}"
  if d == 0 then throw "zero denominator in rational"
  pure (mkRat n d)

private def parseBlock (j : Json) : Except String BlockRat := do
  pure {
    cx  := ← parseRat (← j.getObjVal? "cx")
    cy  := ← parseRat (← j.getObjVal? "cy")
    f0x := ← parseRat (← j.getObjVal? "f0x")
    f0y := ← parseRat (← j.getObjVal? "f0y")
    m0  := ← parseRat (← j.getObjVal? "m0")
    f1x := ← parseRat (← j.getObjVal? "f1x")
    f1y := ← parseRat (← j.getObjVal? "f1y")
    m1  := ← parseRat (← j.getObjVal? "m1")
  }

private def parseJoint (j : Json) : Except String JointRat := do
  let blkAJson ← j.getObjVal? "blkA"
  let blkA : Option Nat ←
    if blkAJson.isNull then pure none
    else pure (some (← blkAJson.getNat?))
  pure {
    blkA    := blkA
    blkB    := ← (← j.getObjVal? "blkB").getNat?
    jx      := ← parseRat (← j.getObjVal? "jx")
    jy      := ← parseRat (← j.getObjVal? "jy")
    nx      := ← parseRat (← j.getObjVal? "nx")
    ny      := ← parseRat (← j.getObjVal? "ny")
    halfLen := ← parseRat (← j.getObjVal? "halfLen")
    mu      := ← parseRat (← j.getObjVal? "mu")
  }

private def parseGeometry (j : Json) : Except String AssemblyRat := do
  let blocksArr ← (← j.getObjVal? "blocks").getArr?
  let jointsArr ← (← j.getObjVal? "joints").getArr?
  let blocks ← blocksArr.mapM parseBlock
  let joints ← jointsArr.mapM parseJoint
  pure { blocks, joints }

private def parseTriple (j : Json) : Except String (Nat × Nat × ℚ) := do
  let arr ← j.getArr?
  if h : arr.size = 3 then
    let i ← arr[0].getNat?
    let k ← arr[1].getNat?
    let c ← parseRat arr[2]
    pure (i, k, c)
  else
    throw s!"expected triple [i, j, rat], got array of length {arr.size}"

private def parseTripleList (j : Json) (field : String) : Except String (List (Nat × Nat × ℚ)) := do
  let arr ← (← j.getObjVal? field).getArr?
  let triples ← arr.mapM parseTriple
  pure triples.toList

private def parseLeaf (j : Json) : Except String LeafCertRat := do
  pure {
    bound     := ← parseRat (← j.getObjVal? "bound")
    multC     := ← parseTripleList j "multC"
    multEq    := ← parseTripleList j "multEq"
    multKinEq := ← parseTripleList j "multKinEq"
    multZeroK := ← parseTripleList j "multZeroK"
  }

private partial def parseTree (j : Json) : Except String SignSplitTreeRat := do
  let kind ← (← j.getObjVal? "kind").getStr?
  match kind with
  | "leaf" => do
    let cert ← parseLeaf j
    pure (.leaf cert)
  | "splitSlip" => do
    let jt ← (← j.getObjVal? "joint").getNat?
    let l ← parseTree (← j.getObjVal? "left")
    let r ← parseTree (← j.getObjVal? "right")
    pure (.splitSlip jt l r)
  | other => throw s!"unknown tree node kind: {other}"

private def countLeaves : SignSplitTreeRat → Nat
  | .leaf _ => 1
  | .splitSlip _ l r => countLeaves l + countLeaves r

def main (args : List String) : IO UInt32 := do
  match args with
  | [path] =>
    let raw ← IO.FS.readFile path
    match Json.parse raw with
    | .error err =>
      IO.eprintln s!"REJECTED ({path}): JSON parse error: {err}"
      return 1
    | .ok root =>
      let parsed : Except String (String × AssemblyRat × SignSplitTreeRat) := do
        let fmt ← (← root.getObjVal? "format").getStr?
        if fmt != "frictional-cert.v1" then
          throw s!"unsupported format: {fmt}"
        let name ← (← root.getObjVal? "name").getStr?
        let geom ← parseGeometry (← root.getObjVal? "geometry")
        let tree ← parseTree (← root.getObjVal? "tree")
        pure (name, geom, tree)
      match parsed with
      | .error err =>
        IO.eprintln s!"REJECTED ({path}): schema error: {err}"
        return 1
      | .ok (name, geom, tree) =>
        if checkTreeRat geom tree then
          let b := tree.bound
          IO.println s!"VERIFIED {name}: nb={geom.blocks.size}, nj={geom.joints.size}, leaves={countLeaves tree}, bound={b.num}/{b.den}"
          return 0
        else
          IO.eprintln s!"REJECTED {name}: exact rational certificate check failed"
          return 1
  | _ =>
    IO.eprintln "Usage: certcheck <certificate.json>"
    return 2
