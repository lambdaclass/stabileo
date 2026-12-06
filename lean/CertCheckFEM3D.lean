import Lean.Data.Json
import ContinuumFEM.IntervalVerifier

/-!
# `certcheckfem3d`: Compiled Bounded-Bit Outward-Rounded Interval 3D Tetrahedral FEM Verifier

Reads a `continuum-fem-3d.v1` JSON certificate with fixed-scale dyadic integers (`k / 2^shift`)
and exact $6 \times 6$ $LDL^\top$ 3D compliance matrix, and executes the formally verified $O(m)$
verifier `ContinuumFEM.checkFEMFast3D` (backed by `checkFEMFast3D_sound` over `ℝ` with zero `sorry`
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

private def parseMat6x6 (name : String) (j : Json) : Except String (Array (Array ℚ)) := do
  let rows ← j.getArr?
  let m ← rows.mapM parseRatVec
  if m.size != 6 then throw s!"expected 6x6 matrix for {name}, got {m.size} rows"
  for row in m do
    if row.size != 6 then throw s!"expected 6 columns in {name}, got {row.size}"
  pure m

private def parseCompliance3D (j : Json) : Except String Compliance3DRat := do
  let S ← parseMat6x6 "S" (← j.getObjVal? "S")
  let C ← parseMat6x6 "C" (← j.getObjVal? "C")
  let L ← parseMat6x6 "L" (← j.getObjVal? "L")
  let d ← parseRatVec (← j.getObjVal? "d")
  if d.size != 6 then throw s!"expected length-6 pivot vector d, got {d.size}"
  pure { S, C, L, d }

private def parseVoigt6I (j : Json) : Except String Voigt6I := do
  let arr ← j.getArr?
  if h : arr.size = 6 then
    pure (← parseInt arr[0], ← parseInt arr[1], ← parseInt arr[2],
          ← parseInt arr[3], ← parseInt arr[4], ← parseInt arr[5])
  else
    throw s!"expected Voigt6I array of length 6, got {arr.size}"

private def parseNodeFast3D (j : Json) : Except String NodeFast3D := do
  pure {
    x     := ← parseInt (← j.getObjVal? "x")
    y     := ← parseInt (← j.getObjVal? "y")
    z     := ← parseInt (← j.getObjVal? "z")
    fixX  := ← (← j.getObjVal? "fixX").getBool?
    fixY  := ← (← j.getObjVal? "fixY").getBool?
    fixZ  := ← (← j.getObjVal? "fixZ").getBool?
    uBarX := ← parseInt (← j.getObjVal? "uBarX")
    uBarY := ← parseInt (← j.getObjVal? "uBarY")
    uBarZ := ← parseInt (← j.getObjVal? "uBarZ")
    uhX   := ← parseInt (← j.getObjVal? "uhX")
    uhY   := ← parseInt (← j.getObjVal? "uhY")
    uhZ   := ← parseInt (← j.getObjVal? "uhZ")
  }

private def parseFaceCompBCFast3D (j : Json) : Except String FaceCompBCFast3D := do
  let kind ← (← j.getObjVal? "kind").getStr?
  match kind with
  | "dirichlet" => pure .dirichlet
  | "neumann" =>
    let w0 ← parseInt (← j.getObjVal? "w0")
    let w1 ← parseInt (← j.getObjVal? "w1")
    let w2 ← parseInt (← j.getObjVal? "w2")
    pure (.neumann w0 w1 w2)
  | other => throw s!"unknown face component BC kind: {other}"

private def parseHalfFaceRoleFast3D (j : Json) : Except String HalfFaceRoleFast3D := do
  let kind ← (← j.getObjVal? "kind").getStr?
  match kind with
  | "interior" =>
    let mateT ← (← j.getObjVal? "mateT").getNat?
    let mateF ← (← j.getObjVal? "mateF").getNat?
    let perm ← (← j.getObjVal? "perm").getArr?
    if hp : perm.size = 3 then
      pure (.interior mateT mateF (← perm[0].getNat?) (← perm[1].getNat?) (← perm[2].getNat?))
    else
      throw s!"expected perm length 3, got {perm.size}"
  | "boundary" =>
    let bcX ← parseFaceCompBCFast3D (← j.getObjVal? "bcX")
    let bcY ← parseFaceCompBCFast3D (← j.getObjVal? "bcY")
    let bcZ ← parseFaceCompBCFast3D (← j.getObjVal? "bcZ")
    pure (.boundary bcX bcY bcZ)
  | other => throw s!"unknown half-face role kind: {other}"

private def parseTetFast3D (j : Json) : Except String TetFast3D := do
  let vs ← (← j.getObjVal? "v").getArr?
  let roles ← (← j.getObjVal? "roles").getArr?
  let sigs ← (← j.getObjVal? "sigHat").getArr?
  let body ← (← j.getObjVal? "body").getArr?
  if hv : vs.size = 4 then
    if hr : roles.size = 4 then
      if hs : sigs.size = 4 then
        if hb : body.size = 3 then
          pure {
            v0    := ← vs[0].getNat?
            v1    := ← vs[1].getNat?
            v2    := ← vs[2].getNat?
            v3    := ← vs[3].getNat?
            bx    := ← parseInt body[0]
            by_   := ← parseInt body[1]
            bz    := ← parseInt body[2]
            role0 := ← parseHalfFaceRoleFast3D roles[0]
            role1 := ← parseHalfFaceRoleFast3D roles[1]
            role2 := ← parseHalfFaceRoleFast3D roles[2]
            role3 := ← parseHalfFaceRoleFast3D roles[3]
            sig0  := ← parseVoigt6I sigs[0]
            sig1  := ← parseVoigt6I sigs[1]
            sig2  := ← parseVoigt6I sigs[2]
            sig3  := ← parseVoigt6I sigs[3]
          }
        else throw s!"expected body length 3, got {body.size}"
      else throw s!"expected sigHat length 4, got {sigs.size}"
    else throw s!"expected roles length 4, got {roles.size}"
  else throw s!"expected v length 4, got {vs.size}"

private def parseFEMFastCert3D (j : Json) : Except String FEMFastCert3D := do
  let shift ← (← j.getObjVal? "shift").getNat?
  let comp ← parseCompliance3D (← j.getObjVal? "compliance")
  let nodesArr ← (← j.getObjVal? "nodes").getArr?
  let tetsArr ← (← j.getObjVal? "tets").getArr?
  let nodes ← nodesArr.mapM parseNodeFast3D
  let tets ← tetsArr.mapM parseTetFast3D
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
  pure { shift, compliance := comp, nodes, tets, divTol, jmpTol, claimedLDual, claimedUPrimal, claimedErrorSq }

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
      let parsed : Except String (String × FEMFastCert3D) := do
        let fmt ← (← root.getObjVal? "format").getStr?
        if fmt != "continuum-fem-3d.v1" then
          throw s!"unsupported format: {fmt}"
        let name ← (← root.getObjVal? "name").getStr?
        let cert ← parseFEMFastCert3D root
        pure (name, cert)
      match parsed with
      | .error err =>
        IO.eprintln s!"REJECTED ({path}): schema error: {err}"
        return 1
      | .ok (name, cert) =>
        if cert.tets.size == 0 then
          IO.eprintln s!"REJECTED {name}: empty mesh (0 tetrahedra)"
          return 1
        if cert.divTol != 0 || cert.jmpTol != 0 then
          IO.eprintln s!"REJECTED {name}: nonzero divTol/jmpTol not permitted (checkFEMFast3D_sound requires exact divTol=0 and jmpTol=0)"
          return 1
        if checkFEMFast3D cert then
          let (uIv, lIv, eIv) := compEnergiesFast3D cert
          let modeStr := "exact"
          let uHi := scaleIntToFloat cert.shift uIv.hi
          let lLo := scaleIntToFloat cert.shift lIv.lo
          let eHi := scaleIntToFloat cert.shift eIv.hi
          let eta := Float.sqrt (if eHi < 0.0 then 0.0 else eHi)
          let hom := checkHomogeneousDirichletFast3D cert.nodes
          if hom then
            let eLow := -uHi
            let eHigh := -lLo
            if eLow > 0.0 then
              let relPct := 100.0 * eta / Float.sqrt (2.0 * eLow)
              IO.println s!"VERIFIED {name} [{modeStr}, shift={cert.shift}]: nodes={cert.nodes.size}, tets={cert.tets.size}, E_low={eLow}, E_high={eHigh}, eta={eta}, rel_err_pct={relPct}"
            else
              IO.println s!"VERIFIED {name} [{modeStr}, shift={cert.shift}]: nodes={cert.nodes.size}, tets={cert.tets.size}, E_low={eLow}, E_high={eHigh}, eta={eta}"
          else
            IO.println s!"VERIFIED {name} [{modeStr}, shift={cert.shift}]: nodes={cert.nodes.size}, tets={cert.tets.size}, L_dual={lLo}, U_primal={uHi}, eta={eta}"
          return 0
        else
          IO.eprintln s!"REJECTED {name}: bounded-bit interval 3D tetrahedral FEM Prager-Synge check failed"
          return 1
  | _ =>
    IO.eprintln "Usage: certcheckfem3d <certificate.json>"
    return 2
