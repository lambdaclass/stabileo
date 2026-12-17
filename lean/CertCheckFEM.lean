import Lean.Data.Json
import ContinuumFEM.RatVerifier

/-!
# `certcheckfem`: Compiled End-to-End Exact-Rational 2D Continuum FEM Prager–Synge Verifier

Reads a `continuum-fem-cert.v1` JSON file containing raw rational 2D $P_2$ triangulated mesh
coordinates, triangle connectivity, $3 \times 3$ $LDL^\top$ compliance certificate (`S`, `C`,
`L`, `d`), element body forces, componentwise boundary conditions / interior edge pairings,
primal $P_2$ displacements `u_h`, piecewise-affine equilibrated element stresses `σ̂_T`, and
claimed Prager–Synge energy bounds, then invokes the formally verified
`ContinuumFEM.checkFEMCertRat` (backed by `checkFEMCertRat_sound` over `ℝ` with zero `sorry`
and core axioms only).
-/

open Lean
open ContinuumFEM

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

private def parseVec3Rat (j : Json) : Except String Vec3Rat := do
  let arr ← j.getArr?
  if h : arr.size = 3 then
    pure (← parseRat arr[0], ← parseRat arr[1], ← parseRat arr[2])
  else
    throw s!"expected Vec3Rat array of length 3, got {arr.size}"

private def parseMat3x3 (name : String) (j : Json) : Except String (Array (Array ℚ)) := do
  let m ← parseRatMat j
  if m.size != 3 then throw s!"expected 3x3 matrix for {name}, got {m.size} rows"
  for row in m do
    if row.size != 3 then throw s!"expected 3 columns in {name}, got {row.size}"
  pure m

private def parseCompliance (j : Json) : Except String ComplianceRat := do
  let S ← parseMat3x3 "S" (← j.getObjVal? "S")
  let C ← parseMat3x3 "C" (← j.getObjVal? "C")
  let L ← parseMat3x3 "L" (← j.getObjVal? "L")
  let d ← parseRatVec (← j.getObjVal? "d")
  if d.size != 3 then throw s!"expected length-3 pivot vector d, got {d.size}"
  pure { S, C, L, d }

private def parseNode (j : Json) : Except String NodeRat := do
  pure {
    x     := ← parseRat (← j.getObjVal? "x")
    y     := ← parseRat (← j.getObjVal? "y")
    fixX  := ← (← j.getObjVal? "fixX").getBool?
    fixY  := ← (← j.getObjVal? "fixY").getBool?
    uBarX := ← parseRat (← j.getObjVal? "uBarX")
    uBarY := ← parseRat (← j.getObjVal? "uBarY")
    uhX   := ← parseRat (← j.getObjVal? "uhX")
    uhY   := ← parseRat (← j.getObjVal? "uhY")
  }

private def parseEdgeCompBC (j : Json) : Except String EdgeCompBCRat := do
  let kind ← (← j.getObjVal? "kind").getStr?
  match kind with
  | "dirichlet" => pure .dirichlet
  | "neumann" =>
    let wP ← parseRat (← j.getObjVal? "wP")
    let wQ ← parseRat (← j.getObjVal? "wQ")
    pure (.neumann wP wQ)
  | other => throw s!"unknown edge component BC kind: {other}"

private def parseHalfEdgeRole (j : Json) : Except String HalfEdgeRoleRat := do
  let kind ← (← j.getObjVal? "kind").getStr?
  match kind with
  | "interior" =>
    let mateT ← (← j.getObjVal? "mateT").getNat?
    let mateK ← (← j.getObjVal? "mateK").getNat?
    pure (.interior mateT mateK)
  | "boundary" =>
    let bcX ← parseEdgeCompBC (← j.getObjVal? "bcX")
    let bcY ← parseEdgeCompBC (← j.getObjVal? "bcY")
    pure (.boundary bcX bcY)
  | other => throw s!"unknown half-edge role kind: {other}"

private def parseTri (j : Json) : Except String TriRat := do
  let vs ← (← j.getObjVal? "v").getArr?
  let ms ← (← j.getObjVal? "m").getArr?
  let roles ← (← j.getObjVal? "roles").getArr?
  let sigs ← (← j.getObjVal? "sigHat").getArr?
  let body ← (← j.getObjVal? "body").getArr?
  if hv : vs.size = 3 then
    if hm : ms.size = 3 then
      if hr : roles.size = 3 then
        if hs : sigs.size = 3 then
          if hb : body.size = 2 then
            pure {
              v0    := ← vs[0].getNat?
              v1    := ← vs[1].getNat?
              v2    := ← vs[2].getNat?
              m0    := ← ms[0].getNat?
              m1    := ← ms[1].getNat?
              m2    := ← ms[2].getNat?
              bx    := ← parseRat body[0]
              by_   := ← parseRat body[1]
              role0 := ← parseHalfEdgeRole roles[0]
              role1 := ← parseHalfEdgeRole roles[1]
              role2 := ← parseHalfEdgeRole roles[2]
              sig0  := ← parseVec3Rat sigs[0]
              sig1  := ← parseVec3Rat sigs[1]
              sig2  := ← parseVec3Rat sigs[2]
            }
          else throw s!"expected body length 2, got {body.size}"
        else throw s!"expected sigHat length 3, got {sigs.size}"
      else throw s!"expected roles length 3, got {roles.size}"
    else throw s!"expected m length 3, got {ms.size}"
  else throw s!"expected v length 3, got {vs.size}"

private def parseFEMCert (j : Json) : Except String FEMCertRat := do
  let comp ← parseCompliance (← j.getObjVal? "compliance")
  let nodesArr ← (← j.getObjVal? "nodes").getArr?
  let trisArr ← (← j.getObjVal? "tris").getArr?
  let nodes ← nodesArr.mapM parseNode
  let tris ← trisArr.mapM parseTri
  let bounds ← j.getObjVal? "bounds"
  let claimedUPrimal ← parseRat (← bounds.getObjVal? "U_primal")
  let claimedLDual ← parseRat (← bounds.getObjVal? "L_dual")
  let claimedErrorSq ← parseRat (← bounds.getObjVal? "error_sq")
  pure { compliance := comp, nodes, tris, claimedUPrimal, claimedLDual, claimedErrorSq }

private def ratToFloat (q : ℚ) : Float :=
  if q == 0 then 0.0
  else
    let numF := Float.ofInt q.num
    let denF := Float.ofNat q.den
    if numF.isFinite && denF.isFinite && denF != 0.0 then
      numF / denF
    else
      let scale : Int := 1000000000000000
      let scaled : Int := (q.num * scale) / Int.ofNat q.den
      Float.ofInt scaled / 1000000000000000.0

def main (args : List String) : IO UInt32 := do
  match args with
  | [path] =>
    let raw ← IO.FS.readFile path
    match Json.parse raw with
    | .error err =>
      IO.eprintln s!"REJECTED ({path}): JSON parse error: {err}"
      return 1
    | .ok root =>
      let parsed : Except String (String × FEMCertRat) := do
        let fmt ← (← root.getObjVal? "format").getStr?
        if fmt != "continuum-fem-cert.v1" then
          throw s!"unsupported format: {fmt}"
        let name ← (← root.getObjVal? "name").getStr?
        let cert ← parseFEMCert root
        pure (name, cert)
      match parsed with
      | .error err =>
        IO.eprintln s!"REJECTED ({path}): schema error: {err}"
        return 1
      | .ok (name, cert) =>
        if checkFEMCertRat cert then
          let errSq := compErrorSqRat cert
          let uP := compUPrimalRat cert
          let lD := compLDualRat cert
          let eta := Float.sqrt (ratToFloat errSq)
          let hom := checkHomogeneousDirichletRat cert.nodes
          if hom then
            let eLow := ratToFloat (-uP)
            let eHigh := ratToFloat (-lD)
            if eLow > 0.0 then
              let relPct := 100.0 * eta / Float.sqrt (2.0 * eLow)
              IO.println s!"VERIFIED {name}: nodes={cert.nodes.size}, tris={cert.tris.size}, E_low={eLow}, E_high={eHigh}, eta={eta}, rel_err_pct={relPct}"
            else if errSq == 0 then
              IO.println s!"VERIFIED {name}: nodes={cert.nodes.size}, tris={cert.tris.size}, E_low={eLow}, E_high={eHigh}, eta=0.0, rel_err_pct=0.0"
            else
              IO.println s!"VERIFIED {name}: nodes={cert.nodes.size}, tris={cert.tris.size}, E_low={eLow}, E_high={eHigh}, eta={eta}, rel_err_pct=inf"
          else
            IO.println s!"VERIFIED {name}: nodes={cert.nodes.size}, tris={cert.tris.size}, L_dual={ratToFloat lD}, U_primal={ratToFloat uP}, eta={eta}"
          return 0
        else
          IO.eprintln s!"REJECTED {name}: exact rational continuum FEM Prager-Synge check failed"
          return 1
  | _ =>
    IO.eprintln "Usage: certcheckfem <certificate.json>"
    return 2
