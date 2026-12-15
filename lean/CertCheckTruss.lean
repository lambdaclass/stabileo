import Lean.Data.Json
import CertifiedTrussOpt.RatCheckTruss

/-!
# `certchecktruss`: Compiled End-to-End Exact-Rational Truss Certificate Verifier

Reads a `truss-cert.v1` JSON file in either:
- `"mode": "buckling"`: raw rational truss geometry (`nodes`, `bars`) and a big-M-free
  spatial-buckling / topology-branching `TrussTreeRat` certificate, verified by
  `CertifiedTrussOpt.checkTrussCertRat` (backed by `checkTrussCertRat_sound` over `ℝ`), OR
- `"mode": "kirsch_singular"`: raw rational symmetric 3-bar Kirsch elastic truss (`kirsch`) and
  a topology-disjunction certificate (`cert`), verified by `CertifiedTrussOpt.checkKirschCertRat`
  (backed by `checkKirschCertRat_sound` over `ℝ`).
-/

open Lean
open CertifiedTrussOpt

private def parseRat (j : Json) : Except String ℚ := do
  let nStr ← (← j.getObjVal? "n").getStr?
  let dStr ← (← j.getObjVal? "d").getStr?
  let some n := nStr.toInt? | throw s!"invalid rational numerator: {nStr}"
  let some d := dStr.toNat? | throw s!"invalid rational denominator: {dStr}"
  if d == 0 then throw "zero denominator in rational"
  pure (mkRat n d)

private def parseRatArray (j : Json) (field : String) : Except String (Array ℚ) := do
  let arr ← (← j.getObjVal? field).getArr?
  arr.mapM parseRat

private def parseNode (j : Json) : Except String NodeRat := do
  pure {
    x    := ← parseRat (← j.getObjVal? "x")
    y    := ← parseRat (← j.getObjVal? "y")
    fixX := ← (← j.getObjVal? "fixX").getBool?
    fixY := ← (← j.getObjVal? "fixY").getBool?
    fx   := ← parseRat (← j.getObjVal? "fx")
    fy   := ← parseRat (← j.getObjVal? "fy")
  }

private def parseBar (j : Json) : Except String BarRat := do
  pure {
    nodeA := ← (← j.getObjVal? "nodeA").getNat?
    nodeB := ← (← j.getObjVal? "nodeB").getNat?
    rho   := ← parseRat (← j.getObjVal? "rho")
    sigT  := ← parseRat (← j.getObjVal? "sigT")
    sigC  := ← parseRat (← j.getObjVal? "sigC")
    kBuck := ← parseRat (← j.getObjVal? "kBuck")
    lenLo := ← parseRat (← j.getObjVal? "lenLo")
  }

private def parseTruss (j : Json) : Except String TrussRat := do
  let nodesArr ← (← j.getObjVal? "nodes").getArr?
  let barsArr ← (← j.getObjVal? "bars").getArr?
  let nodes ← nodesArr.mapM parseNode
  let bars ← barsArr.mapM parseBar
  pure { nodes, bars }

private def parseLeaf (j : Json) : Except String TrussLeafCertRat := do
  pure {
    bound        := ← parseRat (← j.getObjVal? "bound")
    useWeightCut := ← (← j.getObjVal? "useWeightCut").getBool?
    u            := ← parseRatArray j "u"
    tau          := ← parseRatArray j "tau"
    gamma        := ← parseRatArray j "gamma"
    beta         := ← parseRatArray j "beta"
    alphaLo      := ← parseRatArray j "alphaLo"
    alphaHi      := ← parseRatArray j "alphaHi"
  }

private partial def parseTree (j : Json) : Except String TrussTreeRat := do
  let kind ← (← j.getObjVal? "kind").getStr?
  match kind with
  | "leaf" => do
    let cert ← parseLeaf j
    pure (.leaf cert)
  | "splitVol" => do
    let e ← (← j.getObjVal? "bar").getNat?
    let theta ← parseRat (← j.getObjVal? "theta")
    let l ← parseTree (← j.getObjVal? "left")
    let r ← parseTree (← j.getObjVal? "right")
    pure (.splitVol e theta l r)
  | "splitTopo" => do
    let e ← (← j.getObjVal? "bar").getNat?
    let z ← parseTree (← j.getObjVal? "zeroBranch")
    let p ← parseTree (← j.getObjVal? "posBranch")
    pure (.splitTopo e z p)
  | other => throw s!"unknown tree node kind: {other}"

private def countLeaves : TrussTreeRat → Nat
  | .leaf _ => 1
  | .splitVol _ _ l r => countLeaves l + countLeaves r
  | .splitTopo _ z p => countLeaves z + countLeaves p

private def parseKirsch (j : Json) : Except String KirschRat := do
  pure {
    dx   := ← parseRat (← j.getObjVal? "dx")
    dy   := ← parseRat (← j.getObjVal? "dy")
    L1   := ← parseRat (← j.getObjVal? "L1")
    L3   := ← parseRat (← j.getObjVal? "L3")
    Fx   := ← parseRat (← j.getObjVal? "Fx")
    Fy   := ← parseRat (← j.getObjVal? "Fy")
    sig1 := ← parseRat (← j.getObjVal? "sig1")
    sig3 := ← parseRat (← j.getObjVal? "sig3")
  }

private def parseKirschCert (j : Json) : Except String KirschCertRat := do
  pure {
    wGlob := ← parseRat (← j.getObjVal? "wGlob")
    wInt  := ← parseRat (← j.getObjVal? "wInt")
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
        if fmt != "truss-cert.v1" then
          throw s!"unsupported format: {fmt}"
        let mode ← (← root.getObjVal? "mode").getStr?
        let name ← (← root.getObjVal? "name").getStr?
        pure (fmt, mode, name)
      match header with
      | .error err =>
        IO.eprintln s!"REJECTED ({path}): schema error: {err}"
        return 1
      | .ok (_, "buckling", name) =>
        let parsed : Except String (TrussRat × TrussTreeRat) := do
          let truss ← parseTruss (← root.getObjVal? "truss")
          let tree ← parseTree (← root.getObjVal? "tree")
          pure (truss, tree)
        match parsed with
        | .error err =>
          IO.eprintln s!"REJECTED ({path}): buckling schema error: {err}"
          return 1
        | .ok (truss, tree) =>
          if checkTrussCertRat truss tree then
            let b := tree.bound
            IO.println s!"VERIFIED {name}: mode=buckling, nodes={truss.nodes.size}, bars={truss.bars.size}, leaves={countLeaves tree}, bound={b.num}/{b.den}"
            return 0
          else
            IO.eprintln s!"REJECTED {name}: exact rational truss buckling certificate check failed"
            return 1
      | .ok (_, "kirsch_singular", name) =>
        let parsed : Except String (KirschRat × KirschCertRat) := do
          let k ← parseKirsch (← root.getObjVal? "kirsch")
          let c ← parseKirschCert (← root.getObjVal? "cert")
          pure (k, c)
        match parsed with
        | .error err =>
          IO.eprintln s!"REJECTED ({path}): kirsch schema error: {err}"
          return 1
        | .ok (k, c) =>
          if checkKirschCertRat k c then
            IO.println s!"VERIFIED {name}: mode=kirsch_singular, wGlob={c.wGlob.num}/{c.wGlob.den}, wInt={c.wInt.num}/{c.wInt.den}"
            return 0
          else
            IO.eprintln s!"REJECTED {name}: exact rational Kirsch singular-optimum certificate check failed"
            return 1
      | .ok (_, other, _) =>
        IO.eprintln s!"REJECTED ({path}): unknown mode: {other}"
        return 1
  | _ =>
    IO.eprintln "Usage: certchecktruss <certificate.json>"
    return 2
