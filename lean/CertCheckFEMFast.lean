import Lean.Data.Json
import ContinuumFEM.IntervalVerifier

/-!
# `certcheckfem_fast`: Compiled Bounded-Bit Outward-Rounded Interval 2D Continuum FEM Verifier

Reads a `continuum-fem-fast2d.v1` JSON certificate with fixed-scale dyadic integers (`k / 2^shift`)
and exact $3 \times 3$ $LDL^\top$ compliance matrix, and executes the formally verified $O(m)$
verifier `ContinuumFEM.checkFEMFast2D` (backed by `checkFEMFast2D_sound` over `ℝ` with zero `sorry`
and core axioms only).
-/

open Lean
open ContinuumFEM

private def parseInt (j : Json) : Except String Int :=
  match j.getInt? with
  | .ok n => pure n
  | .error _ =>
    match j.getStr? with
    | .ok s =>
      match s.toInt? with
      | some n => pure n
      | none => throw s!"invalid integer string: {s}"
    | .error e => throw s!"expected integer or integer string: {e}"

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

private def parseMat3x3 (name : String) (j : Json) : Except String (Array (Array ℚ)) := do
  let rows ← j.getArr?
  let m ← rows.mapM parseRatVec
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

private def parseVec3I (j : Json) : Except String Vec3I := do
  let arr ← j.getArr?
  if h : arr.size = 3 then
    pure (← parseInt arr[0], ← parseInt arr[1], ← parseInt arr[2])
  else
    throw s!"expected Vec3I array of length 3, got {arr.size}"

private def parseNodeFast2D (j : Json) : Except String NodeFast2D := do
  pure {
    x     := ← parseInt (← j.getObjVal? "x")
    y     := ← parseInt (← j.getObjVal? "y")
    fixX  := ← (← j.getObjVal? "fixX").getBool?
    fixY  := ← (← j.getObjVal? "fixY").getBool?
    uBarX := ← parseInt (← j.getObjVal? "uBarX")
    uBarY := ← parseInt (← j.getObjVal? "uBarY")
    uhX   := ← parseInt (← j.getObjVal? "uhX")
    uhY   := ← parseInt (← j.getObjVal? "uhY")
  }

private def parseEdgeCompBCFast2D (j : Json) : Except String EdgeCompBCFast2D := do
  let kind ← (← j.getObjVal? "kind").getStr?
  match kind with
  | "dirichlet" => pure .dirichlet
  | "neumann" =>
    let wP ← parseInt (← j.getObjVal? "wP")
    let wQ ← parseInt (← j.getObjVal? "wQ")
    pure (.neumann wP wQ)
  | other => throw s!"unknown edge component BC kind: {other}"

private def parseHalfEdgeRoleFast2D (j : Json) : Except String HalfEdgeRoleFast2D := do
  let kind ← (← j.getObjVal? "kind").getStr?
  match kind with
  | "interior" =>
    let mateT ← (← j.getObjVal? "mateT").getNat?
    let mateK ← (← j.getObjVal? "mateK").getNat?
    pure (.interior mateT mateK)
  | "boundary" =>
    let bcX ← parseEdgeCompBCFast2D (← j.getObjVal? "bcX")
    let bcY ← parseEdgeCompBCFast2D (← j.getObjVal? "bcY")
    pure (.boundary bcX bcY)
  | other => throw s!"unknown half-edge role kind: {other}"

private def parseTriFast2D (j : Json) : Except String TriFast2D := do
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
              bx    := ← parseInt body[0]
              by_   := ← parseInt body[1]
              role0 := ← parseHalfEdgeRoleFast2D roles[0]
              role1 := ← parseHalfEdgeRoleFast2D roles[1]
              role2 := ← parseHalfEdgeRoleFast2D roles[2]
              sig0  := ← parseVec3I sigs[0]
              sig1  := ← parseVec3I sigs[1]
              sig2  := ← parseVec3I sigs[2]
            }
          else throw s!"expected body length 2, got {body.size}"
        else throw s!"expected sigHat length 3, got {sigs.size}"
      else throw s!"expected roles length 3, got {roles.size}"
    else throw s!"expected m length 3, got {ms.size}"
  else throw s!"expected v length 3, got {vs.size}"

private def parseFEMFastCert2D (j : Json) : Except String FEMFastCert2D := do
  let shift ← (← j.getObjVal? "shift").getNat?
  let comp ← parseCompliance (← j.getObjVal? "compliance")
  let nodesArr ← (← j.getObjVal? "nodes").getArr?
  let trisArr ← (← j.getObjVal? "tris").getArr?
  let nodes ← nodesArr.mapM parseNodeFast2D
  let tris ← trisArr.mapM parseTriFast2D
  let divTol := match j.getObjVal? "divTol" with
    | .ok v => (parseInt v).toOption.getD 0
    | .error _ => 0
  let jmpTol := match j.getObjVal? "jmpTol" with
    | .ok v => (parseInt v).toOption.getD 0
    | .error _ => 0
  let bounds ← j.getObjVal? "bounds"
  let claimedUPrimal ← parseInt (← bounds.getObjVal? "U_primal")
  let claimedLDual ← parseInt (← bounds.getObjVal? "L_dual")
  let claimedErrorSq ← parseInt (← bounds.getObjVal? "error_sq")
  pure { shift, compliance := comp, nodes, tris, divTol, jmpTol, claimedLDual, claimedUPrimal, claimedErrorSq }

private def scaleIntToFloat (S : Nat) (k : Int) : Float :=
  let den : Int := (2 ^ S : Nat)
  let scale : Int := 1000000000000000
  let scaled : Int := (k * scale) / den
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
      let parsed : Except String (String × FEMFastCert2D) := do
        let fmt ← (← root.getObjVal? "format").getStr?
        if fmt != "continuum-fem-fast2d.v1" then
          throw s!"unsupported format: {fmt}"
        let name ← (← root.getObjVal? "name").getStr?
        let cert ← parseFEMFastCert2D root
        pure (name, cert)
      match parsed with
      | .error err =>
        IO.eprintln s!"REJECTED ({path}): schema error: {err}"
        return 1
      | .ok (name, cert) =>
        if cert.tris.size == 0 then
          IO.eprintln s!"REJECTED {name}: empty mesh (0 triangles)"
          return 1
        if cert.divTol != 0 || cert.jmpTol != 0 then
          IO.eprintln s!"REJECTED {name}: nonzero divTol/jmpTol not permitted (checkFEMFast2D_sound requires exact divTol=0 and jmpTol=0)"
          return 1
        if checkFEMFast2D cert then
          let (uIv, lIv, eIv) := compEnergiesFast2D cert
          let modeStr := "exact"
          let uHi := scaleIntToFloat cert.shift uIv.hi
          let lLo := scaleIntToFloat cert.shift lIv.lo
          let eHi := scaleIntToFloat cert.shift eIv.hi
          let eta := Float.sqrt (if eHi < 0.0 then 0.0 else eHi)
          let hom := checkHomogeneousDirichletFast2D cert.nodes
          if hom then
            let eLow := -uHi
            let eHigh := -lLo
            if eLow > 0.0 then
              let relPct := 100.0 * eta / Float.sqrt (2.0 * eLow)
              IO.println s!"VERIFIED {name} [{modeStr}, shift={cert.shift}]: nodes={cert.nodes.size}, tris={cert.tris.size}, E_low={eLow}, E_high={eHigh}, eta={eta}, rel_err_pct={relPct}"
            else
              IO.println s!"VERIFIED {name} [{modeStr}, shift={cert.shift}]: nodes={cert.nodes.size}, tris={cert.tris.size}, E_low={eLow}, E_high={eHigh}, eta={eta}"
          else
            IO.println s!"VERIFIED {name} [{modeStr}, shift={cert.shift}]: nodes={cert.nodes.size}, tris={cert.tris.size}, L_dual={lLo}, U_primal={uHi}, eta={eta}"
          return 0
        else
          IO.eprintln s!"REJECTED {name}: bounded-bit interval 2D continuum FEM Prager-Synge check failed"
          return 1
  | _ =>
    IO.eprintln "Usage: certcheckfem_fast <certificate.json>"
    return 2
