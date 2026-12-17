import Lean.Data.Json
import TensegrityCables.RatCheckTensegrity

/-!
# `certchecktensegrity`: Compiled End-to-End Exact-Rational Tensegrity Superstability Verifier

Reads a `tensegrity-cert.v1` JSON file in either:
- `"mode": "free"`: raw rational 2D/3D tensegrity coordinates, cable/strut incidences, exact rational
  force densities `ω_e ∈ ℚ`, and exact rational $LDL^T$ + affine-kernel + no-conic-at-infinity
  certificate (`FreeCertRat`), verified by `TensegrityCables.checkFreeSuperstabilityRat`
  (backed by `checkFreeSuperstabilityRat_sound` over `ℝ`); OR
- `"mode": "anchored"`: raw rational Dirichlet-anchored cable-net / tensegrity and exact rational
  free-node positive-definite $LDL^T$ certificate (`AnchoredCertRat`), verified by
  `TensegrityCables.checkAnchoredTensegrityRat` (backed by `checkAnchoredTensegrityRat_sound` over `ℝ`).
-/

open Lean
open TensegrityCables

private def parseRat (j : Json) : Except String ℚ := do
  let nStr ← (← j.getObjVal? "n").getStr?
  let dStr ← (← j.getObjVal? "d").getStr?
  let some n := nStr.toInt? | throw s!"invalid rational numerator: {nStr}"
  let some d := dStr.toNat? | throw s!"invalid rational denominator: {dStr}"
  if d == 0 then throw "zero denominator in rational"
  pure (mkRat n d)

private def parseRatVec (j : Json) : Except String (Array ℚ) := do
  let arr ← j.getArr?
  arr.mapM parseRat

private def parseRatMat (j : Json) : Except String (Array (Array ℚ)) := do
  let rows ← j.getArr?
  rows.mapM parseRatVec

private def parseRatTensor3 (j : Json) : Except String (Array (Array (Array ℚ))) := do
  let slices ← j.getArr?
  slices.mapM parseRatMat

private def parseMember (j : Json) : Except String MemberRat := do
  pure {
    nodeA   := ← (← j.getObjVal? "nodeA").getNat?
    nodeB   := ← (← j.getObjVal? "nodeB").getNat?
    isCable := ← (← j.getObjVal? "isCable").getBool?
    omega   := ← parseRat (← j.getObjVal? "omega")
  }

private def parseTensegrity (j : Json) : Except String TensegrityRat := do
  let dim ← (← j.getObjVal? "dim").getNat?
  let nodes ← parseRatMat (← j.getObjVal? "nodes")
  let membersArr ← (← j.getObjVal? "members").getArr?
  let members ← membersArr.mapM parseMember
  pure { dim, nodes, members }

private def parseFreeCert (j : Json) : Except String FreeCertRat := do
  pure {
    rank    := ← (← j.getObjVal? "rank").getNat?
    pivots  := ← parseRatVec (← j.getObjVal? "pivots")
    factors := ← parseRatMat (← j.getObjVal? "factors")
    C       := ← parseRatMat (← j.getObjVal? "C")
    W       := ← parseRatMat (← j.getObjVal? "W")
    R       := ← parseRatTensor3 (← j.getObjVal? "R")
  }

private def parseAnchoredCert (j : Json) : Except String AnchoredCertRat := do
  let fixArr ← (← j.getObjVal? "isFixed").getArr?
  let isFixed ← fixArr.mapM (fun x => x.getBool?)
  pure {
    isFixed := isFixed
    rank    := ← (← j.getObjVal? "rank").getNat?
    pivots  := ← parseRatVec (← j.getObjVal? "pivots")
    factors := ← parseRatMat (← j.getObjVal? "factors")
    W       := ← parseRatMat (← j.getObjVal? "W")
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
      let header : Except String (String × String × String) := do
        let fmt ← (← root.getObjVal? "format").getStr?
        if fmt != "tensegrity-cert.v1" then
          throw s!"unsupported format: {fmt}"
        let mode ← (← root.getObjVal? "mode").getStr?
        let name ← (← root.getObjVal? "name").getStr?
        pure (fmt, mode, name)
      match header with
      | .error err =>
        IO.eprintln s!"REJECTED ({path}): schema error: {err}"
        return 1
      | .ok (_, "free", name) =>
        let parsed : Except String (TensegrityRat × FreeCertRat) := do
          let G ← parseTensegrity (← root.getObjVal? "tensegrity")
          let c ← parseFreeCert (← root.getObjVal? "cert")
          pure (G, c)
        match parsed with
        | .error err =>
          IO.eprintln s!"REJECTED ({path}): free schema error: {err}"
          return 1
        | .ok (G, c) =>
          if checkFreeSuperstabilityRat G c then
            let nCables := G.members.foldl (fun acc mb => if mb.isCable then acc + 1 else acc) 0
            let nStruts := G.members.size - nCables
            IO.println s!"VERIFIED {name}: mode=free, dim={G.dim}, nodes={G.nodes.size}, cables={nCables}, struts={nStruts}, rank={c.rank}"
            return 0
          else
            IO.eprintln s!"REJECTED {name}: exact rational free superstability check failed"
            return 1
      | .ok (_, "anchored", name) =>
        let parsed : Except String (TensegrityRat × AnchoredCertRat) := do
          let G ← parseTensegrity (← root.getObjVal? "tensegrity")
          let c ← parseAnchoredCert (← root.getObjVal? "cert")
          pure (G, c)
        match parsed with
        | .error err =>
          IO.eprintln s!"REJECTED ({path}): anchored schema error: {err}"
          return 1
        | .ok (G, c) =>
          if checkAnchoredTensegrityRat G c then
            let nCables := G.members.foldl (fun acc mb => if mb.isCable then acc + 1 else acc) 0
            let nStruts := G.members.size - nCables
            let nFixed := c.isFixed.foldl (fun acc b => if b then acc + 1 else acc) 0
            IO.println s!"VERIFIED {name}: mode=anchored, dim={G.dim}, nodes={G.nodes.size}, fixed={nFixed}, cables={nCables}, struts={nStruts}, rank={c.rank}"
            return 0
          else
            IO.eprintln s!"REJECTED {name}: exact rational anchored cable-net check failed"
            return 1
      | .ok (_, other, _) =>
        IO.eprintln s!"REJECTED ({path}): unknown mode: {other}"
        return 1
  | _ =>
    IO.eprintln "Usage: certchecktensegrity <certificate.json>"
    return 2
