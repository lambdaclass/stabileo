import Lean.Data.Json
import GeomechanicsLimit.RatCheckGeo

/-!
# `certcheckgeo`: Compiled End-to-End Exact-Rational Verifier for Cohesive-Frictional Geomechanics

Reads a `geomechanics-cert.v1` JSON file containing raw planar cohesive-frictional dilatant
wedge/block geometry (`blocks`, `joints` with `cohesion`, `mu`, `eta`) and a big-M-free
degree-2 Positivstellensatz `GeoSignSplitTreeRat` certificate, then invokes the formally
verified `GeomechanicsLimit.checkGeoTreeRat` (backed by `checkGeoTreeRat_sound` over `ℝ`
with zero `sorry` and core axioms only).
-/

open Lean
open GeomechanicsLimit

private def parseRatGeo (j : Json) : Except String ℚ := do
  let nStr ← (← j.getObjVal? "n").getStr?
  let dStr ← (← j.getObjVal? "d").getStr?
  let some n := nStr.toInt? | throw s!"invalid rational numerator: {nStr}"
  let some d := dStr.toNat? | throw s!"invalid rational denominator: {dStr}"
  if d == 0 then throw "zero denominator in rational"
  pure (mkRat n d)

private def parseBlockGeo (j : Json) : Except String GeoBlockRat := do
  pure {
    cx  := ← parseRatGeo (← j.getObjVal? "cx")
    cy  := ← parseRatGeo (← j.getObjVal? "cy")
    f0x := ← parseRatGeo (← j.getObjVal? "f0x")
    f0y := ← parseRatGeo (← j.getObjVal? "f0y")
    m0  := ← parseRatGeo (← j.getObjVal? "m0")
    f1x := ← parseRatGeo (← j.getObjVal? "f1x")
    f1y := ← parseRatGeo (← j.getObjVal? "f1y")
    m1  := ← parseRatGeo (← j.getObjVal? "m1")
  }

private def parseJointGeo (j : Json) : Except String GeoJointRat := do
  let blkAJson ← j.getObjVal? "blkA"
  let blkA : Option Nat ←
    if blkAJson.isNull then pure none
    else pure (some (← blkAJson.getNat?))
  pure {
    blkA     := blkA
    blkB     := ← (← j.getObjVal? "blkB").getNat?
    jx       := ← parseRatGeo (← j.getObjVal? "jx")
    jy       := ← parseRatGeo (← j.getObjVal? "jy")
    nx       := ← parseRatGeo (← j.getObjVal? "nx")
    ny       := ← parseRatGeo (← j.getObjVal? "ny")
    halfLen  := ← parseRatGeo (← j.getObjVal? "halfLen")
    cohesion := ← parseRatGeo (← j.getObjVal? "cohesion")
    mu       := ← parseRatGeo (← j.getObjVal? "mu")
    eta      := ← parseRatGeo (← j.getObjVal? "eta")
  }

private def parseGeometryGeo (j : Json) : Except String GeoAssemblyRat := do
  let blocksArr ← (← j.getObjVal? "blocks").getArr?
  let jointsArr ← (← j.getObjVal? "joints").getArr?
  let blocks ← blocksArr.mapM parseBlockGeo
  let joints ← jointsArr.mapM parseJointGeo
  pure { blocks, joints }

private def parseTripleGeo (j : Json) : Except String (Nat × Nat × ℚ) := do
  let arr ← j.getArr?
  if h : arr.size = 3 then
    let i ← arr[0].getNat?
    let k ← arr[1].getNat?
    let c ← parseRatGeo arr[2]
    pure (i, k, c)
  else
    throw s!"expected triple [i, j, rat], got array of length {arr.size}"

private def parseTripleListGeo (j : Json) (field : String) :
    Except String (List (Nat × Nat × ℚ)) := do
  let arr ← (← j.getObjVal? field).getArr?
  let triples ← arr.mapM parseTripleGeo
  pure triples.toList

private def parseLeafGeo (j : Json) : Except String GeoLeafCertRat := do
  pure {
    bound     := ← parseRatGeo (← j.getObjVal? "bound")
    multC     := ← parseTripleListGeo j "multC"
    multEq    := ← parseTripleListGeo j "multEq"
    multKinEq := ← parseTripleListGeo j "multKinEq"
    multZeroK := ← parseTripleListGeo j "multZeroK"
  }

private partial def parseTreeGeo (j : Json) : Except String GeoSignSplitTreeRat := do
  let kind ← (← j.getObjVal? "kind").getStr?
  match kind with
  | "leaf" => do
    let cert ← parseLeafGeo j
    pure (.leaf cert)
  | "splitSlip" => do
    let jt ← (← j.getObjVal? "joint").getNat?
    let l ← parseTreeGeo (← j.getObjVal? "left")
    let r ← parseTreeGeo (← j.getObjVal? "right")
    pure (.splitSlip jt l r)
  | other => throw s!"unknown tree node kind: {other}"

private def countLeavesGeo : GeoSignSplitTreeRat → Nat
  | .leaf _ => 1
  | .splitSlip _ l r => countLeavesGeo l + countLeavesGeo r

def main (args : List String) : IO UInt32 := do
  match args with
  | [path] =>
    let raw ← IO.FS.readFile path
    match Json.parse raw with
    | .error err =>
      IO.eprintln s!"REJECTED ({path}): JSON parse error: {err}"
      return 1
    | .ok root =>
      let parsed : Except String (String × GeoAssemblyRat × GeoSignSplitTreeRat) := do
        let fmt ← (← root.getObjVal? "format").getStr?
        if fmt != "geomechanics-cert.v1" then
          throw s!"unsupported format: {fmt}"
        let name ← (← root.getObjVal? "name").getStr?
        let geom ← parseGeometryGeo (← root.getObjVal? "geometry")
        let tree ← parseTreeGeo (← root.getObjVal? "tree")
        pure (name, geom, tree)
      match parsed with
      | .error err =>
        IO.eprintln s!"REJECTED ({path}): schema error: {err}"
        return 1
      | .ok (name, geom, tree) =>
        if checkGeoTreeRat geom tree then
          let b := tree.bound
          IO.println s!"VERIFIED {name}: nb={geom.blocks.size}, nj={geom.joints.size}, leaves={countLeavesGeo tree}, bound={b.num}/{b.den}"
          return 0
        else
          IO.eprintln s!"REJECTED {name}: exact rational geomechanics certificate check failed"
          return 1
  | _ =>
    IO.eprintln "Usage: certcheckgeo <certificate.json>"
    return 2
