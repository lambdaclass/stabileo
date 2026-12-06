import Lean.Data.Json
import FrictionalDuality.RatCheck3D

/-!
# `certcheck3d`: Compiled End-to-End Exact-Rational 3D Masonry Certificate Verifier

Reads a `frictional-cert-3d.v1` JSON file containing raw 3D 6-DOF rigid-block geometry
(`nv`, `nf`, `blocks`, `joints`) and a sparse exact-rational degree-2 Positivstellensatz
certificate (`Cert3DRat`), then invokes the formally verified
`FrictionalDuality3D.checkCert3DRat` (backed directly by `checkCert3DRat_sound` and
`dual_positivstellensatz_sound_3d` over `ℝ` with zero `sorry` and core axioms only).
-/

open Lean
open FrictionalDuality3D

private def parseRat (j : Json) : Except String ℚ := do
  let nStr ← (← j.getObjVal? "n").getStr?
  let dStr ← (← j.getObjVal? "d").getStr?
  let some n := nStr.toInt? | throw s!"invalid rational numerator: {nStr}"
  let some d := dStr.toNat? | throw s!"invalid rational denominator: {dStr}"
  if d == 0 then throw "zero denominator in rational"
  pure (mkRat n d)

private def parseVec3 (j : Json) : Except String Vec3Rat := do
  let arr ← j.getArr?
  if h : arr.size = 3 then
    pure {
      x := ← parseRat arr[0]
      y := ← parseRat arr[1]
      z := ← parseRat arr[2]
    }
  else
    throw s!"expected 3D vector [x, y, z], got array of length {arr.size}"

private def parseBlock3D (j : Json) : Except String Block3DRat := do
  pure {
    c  := ← parseVec3 (← j.getObjVal? "c")
    f0 := ← parseVec3 (← j.getObjVal? "f0")
    m0 := ← parseVec3 (← j.getObjVal? "m0")
    f1 := ← parseVec3 (← j.getObjVal? "f1")
    m1 := ← parseVec3 (← j.getObjVal? "m1")
  }

private def parseOptNat (j : Json) : Except String (Option Nat) := do
  if j.isNull then pure none
  else pure (some (← j.getNat?))

private def parseJoint3D (j : Json) : Except String Joint3DRat := do
  let vertsArr ← (← j.getObjVal? "verts").getArr?
  let tangArr ← (← j.getObjVal? "tangDirs").getArr?
  pure {
    blockA   := ← parseOptNat (← j.getObjVal? "blockA")
    blockB   := ← parseOptNat (← j.getObjVal? "blockB")
    verts    := ← vertsArr.mapM parseVec3
    center   := ← parseVec3 (← j.getObjVal? "center")
    n        := ← parseVec3 (← j.getObjVal? "n")
    tangDirs := ← tangArr.mapM parseVec3
    mu       := ← parseRat (← j.getObjVal? "mu")
  }

private def parseGeometry3D (j : Json) : Except String Assembly3DRat := do
  let nv ← (← j.getObjVal? "nv").getNat?
  let nf ← (← j.getObjVal? "nf").getNat?
  let blocksArr ← (← j.getObjVal? "blocks").getArr?
  let jointsArr ← (← j.getObjVal? "joints").getArr?
  pure {
    nv     := nv
    nf     := nf
    blocks := ← blocksArr.mapM parseBlock3D
    joints := ← jointsArr.mapM parseJoint3D
  }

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

private def parseCert3D (j : Json) : Except String Cert3DRat := do
  let azArr ← (← j.getObjVal? "activeZeros").getArr?
  let az ← azArr.mapM (fun x => x.getNat?)
  pure {
    bound       := ← parseRat (← j.getObjVal? "bound")
    activeZeros := az.toList
    multC       := ← parseTripleList j "multC"
    multEq      := ← parseTripleList j "multEq"
    multKinEq   := ← parseTripleList j "multKinEq"
    multZeroK   := ← parseTripleList j "multZeroK"
  }

def main (args : List String) : IO UInt32 := do
  match args with
  | [path] =>
    let raw ← IO.FS.readFile path
    match Json.parse raw with
    | .error err =>
      IO.eprintln s!"REJECTED ({path}): JSON parse error: {err}"
      return 1
    | .ok root =>
      let parsed : Except String (String × Assembly3DRat × Cert3DRat) := do
        let fmt ← (← root.getObjVal? "format").getStr?
        if fmt != "frictional-cert-3d.v1" then
          throw s!"unsupported format: {fmt}"
        let name ← (← root.getObjVal? "name").getStr?
        let geom ← parseGeometry3D (← root.getObjVal? "geometry")
        let cert ← parseCert3D (← root.getObjVal? "certificate")
        pure (name, geom, cert)
      match parsed with
      | .error err =>
        IO.eprintln s!"REJECTED ({path}): schema error: {err}"
        return 1
      | .ok (name, geom, cert) =>
        if checkCert3DRat geom cert then
          let b := cert.bound
          IO.println s!"VERIFIED_3D {name}: nb={geom.blocks.size}, nj={geom.joints.size}, nv={geom.nv}, nf={geom.nf}, bound={b.num}/{b.den}"
          return 0
        else
          IO.eprintln s!"REJECTED_3D {name}: exact rational 3D certificate check failed"
          return 1
  | _ =>
    IO.eprintln "Usage: certcheck3d <certificate_3d.json>"
    return 2
