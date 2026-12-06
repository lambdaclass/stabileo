import Lean.Data.Json
import ContinuumFEM.HybridVerifier3D

/-!
# `certcheckfem3d_p2`: Compiled Zero-Tolerance Hybrid Exact-ℚ + `FixIv` 3D $P_2$ Verifier

Reads a `continuum-fem-3d-p2.v1` JSON certificate with exact-`ℚ` unstructured 3D geometry,
10-node $P_2$ primal displacements, exact $6\times 6$ $LDL^\top$ compliance, and exact-`ℚ`
strongly-symmetric piecewise-affine $H(\mathrm{div})$ stresses (`div = -b`, `jmp = 0`, `bc = t̄`
verified to exact `0/1` with ZERO tolerance fields!), and runs `ContinuumFEM.checkFEM3DP2Hybrid`
(backed by `checkFEM3DP2Hybrid_sound` and `checkFEM3DP2WithInstance_sound` over `ℝ` with zero
`sorry` and core axioms `{Classical.choice, Quot.sound, propext}` only).

Supports optional independent problem-instance binding via `--instance <instance.json>`:
  `certcheckfem3d_p2 <certificate.json>`
  `certcheckfem3d_p2 --instance <instance.json> <certificate.json>`
-/

open Lean
open ContinuumFEM

private def parseRat (j : Json) : Except String ℚ := do
  match j.getStr? with
  | .ok s =>
    match s.splitOn "/" with
    | [nStr] =>
      let some n := nStr.toInt? | throw s!"invalid rational string: {s}"
      pure (n : ℚ)
    | [nStr, dStr] =>
      let some n := nStr.toInt? | throw s!"invalid rational numerator: {nStr}"
      let some d := dStr.toNat? | throw s!"invalid rational denominator: {dStr}"
      if d == 0 then throw "zero denominator in rational"
      pure (mkRat n d)
    | _ => throw s!"invalid rational string format: {s}"
  | .error _ =>
    match j.getInt? with
    | .ok n => pure (n : ℚ)
    | .error _ =>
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

private def parseVoigt6Q (j : Json) : Except String Voigt6Q := do
  let arr ← j.getArr?
  if h : arr.size = 6 then
    pure (← parseRat arr[0], ← parseRat arr[1], ← parseRat arr[2],
          ← parseRat arr[3], ← parseRat arr[4], ← parseRat arr[5])
  else
    throw s!"expected Voigt6Q array of length 6, got {arr.size}"

private def parseNodeHybrid3D (j : Json) : Except String NodeHybrid3D := do
  pure {
    x     := ← parseRat (← j.getObjVal? "x")
    y     := ← parseRat (← j.getObjVal? "y")
    z     := ← parseRat (← j.getObjVal? "z")
    fixX  := ← (← j.getObjVal? "fixX").getBool?
    fixY  := ← (← j.getObjVal? "fixY").getBool?
    fixZ  := ← (← j.getObjVal? "fixZ").getBool?
    uBarX := ← parseRat (← j.getObjVal? "uBarX")
    uBarY := ← parseRat (← j.getObjVal? "uBarY")
    uBarZ := ← parseRat (← j.getObjVal? "uBarZ")
    uhX   := ← parseRat (← j.getObjVal? "uhX")
    uhY   := ← parseRat (← j.getObjVal? "uhY")
    uhZ   := ← parseRat (← j.getObjVal? "uhZ")
  }

private def parseNodeSpec3D (j : Json) : Except String NodeSpec3D := do
  pure {
    x     := ← parseRat (← j.getObjVal? "x")
    y     := ← parseRat (← j.getObjVal? "y")
    z     := ← parseRat (← j.getObjVal? "z")
    fixX  := ← (← j.getObjVal? "fixX").getBool?
    fixY  := ← (← j.getObjVal? "fixY").getBool?
    fixZ  := ← (← j.getObjVal? "fixZ").getBool?
    uBarX := ← parseRat (← j.getObjVal? "uBarX")
    uBarY := ← parseRat (← j.getObjVal? "uBarY")
    uBarZ := ← parseRat (← j.getObjVal? "uBarZ")
  }

private def parseFaceCompBCHybrid3D (j : Json) : Except String FaceCompBCHybrid3D := do
  let kind ← (← j.getObjVal? "kind").getStr?
  match kind with
  | "dirichlet" => pure .dirichlet
  | "neumann" =>
    let w0 ← parseRat (← j.getObjVal? "w0")
    let w1 ← parseRat (← j.getObjVal? "w1")
    let w2 ← parseRat (← j.getObjVal? "w2")
    pure (.neumann w0 w1 w2)
  | other => throw s!"unknown face component BC kind: {other}"

private def parseHalfFaceRoleHybrid3D (j : Json) : Except String HalfFaceRoleHybrid3D := do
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
    let bcX ← parseFaceCompBCHybrid3D (← j.getObjVal? "bcX")
    let bcY ← parseFaceCompBCHybrid3D (← j.getObjVal? "bcY")
    let bcZ ← parseFaceCompBCHybrid3D (← j.getObjVal? "bcZ")
    pure (.boundary bcX bcY bcZ)
  | other => throw s!"unknown half-face role kind: {other}"

private def parseTetHybrid3D (j : Json) : Except String TetHybrid3D := do
  let vs ← (← j.getObjVal? "v").getArr?
  let ms ← (← j.getObjVal? "m").getArr?
  let roles ← (← j.getObjVal? "roles").getArr?
  let sigs ← (← j.getObjVal? "sigHat").getArr?
  let body ← (← j.getObjVal? "body").getArr?
  if hv : vs.size = 4 then
    if hm : ms.size = 6 then
      if hr : roles.size = 4 then
        if hs : sigs.size = 4 then
          if hb : body.size = 3 then
            pure {
              v0 := ← vs[0].getNat?, v1 := ← vs[1].getNat?, v2 := ← vs[2].getNat?, v3 := ← vs[3].getNat?
              m0 := ← ms[0].getNat?, m1 := ← ms[1].getNat?, m2 := ← ms[2].getNat?
              m3 := ← ms[3].getNat?, m4 := ← ms[4].getNat?, m5 := ← ms[5].getNat?
              bx := ← parseRat body[0], by_ := ← parseRat body[1], bz := ← parseRat body[2]
              role0 := ← parseHalfFaceRoleHybrid3D roles[0]
              role1 := ← parseHalfFaceRoleHybrid3D roles[1]
              role2 := ← parseHalfFaceRoleHybrid3D roles[2]
              role3 := ← parseHalfFaceRoleHybrid3D roles[3]
              sig0 := ← parseVoigt6Q sigs[0]
              sig1 := ← parseVoigt6Q sigs[1]
              sig2 := ← parseVoigt6Q sigs[2]
              sig3 := ← parseVoigt6Q sigs[3]
            }
          else throw s!"expected body length 3, got {body.size}"
        else throw s!"expected sigHat length 4, got {sigs.size}"
      else throw s!"expected roles length 4, got {roles.size}"
    else throw s!"expected m (6 edge midpoints) length 6, got {ms.size}"
  else throw s!"expected v length 4, got {vs.size}"

private def parseTetSpec3DP2 (j : Json) : Except String TetSpec3DP2 := do
  let vs ← (← j.getObjVal? "v").getArr?
  let ms ← (← j.getObjVal? "m").getArr?
  let roles ← (← j.getObjVal? "roles").getArr?
  let body ← (← j.getObjVal? "body").getArr?
  if hv : vs.size = 4 then
    if hm : ms.size = 6 then
      if hr : roles.size = 4 then
        if hb : body.size = 3 then
          pure {
            v0 := ← vs[0].getNat?, v1 := ← vs[1].getNat?, v2 := ← vs[2].getNat?, v3 := ← vs[3].getNat?
            m0 := ← ms[0].getNat?, m1 := ← ms[1].getNat?, m2 := ← ms[2].getNat?
            m3 := ← ms[3].getNat?, m4 := ← ms[4].getNat?, m5 := ← ms[5].getNat?
            bx := ← parseRat body[0], by_ := ← parseRat body[1], bz := ← parseRat body[2]
            role0 := ← parseHalfFaceRoleHybrid3D roles[0]
            role1 := ← parseHalfFaceRoleHybrid3D roles[1]
            role2 := ← parseHalfFaceRoleHybrid3D roles[2]
            role3 := ← parseHalfFaceRoleHybrid3D roles[3]
          }
        else throw s!"expected body length 3, got {body.size}"
      else throw s!"expected roles length 4, got {roles.size}"
    else throw s!"expected m length 6, got {ms.size}"
  else throw s!"expected v length 4, got {vs.size}"

private def parseFEMHybridCert3D (j : Json) : Except String FEMHybridCert3D := do
  let energyShift ← (← j.getObjVal? "energyShift").getNat?
  let comp ← parseCompliance3D (← j.getObjVal? "compliance")
  let nodesArr ← (← j.getObjVal? "nodes").getArr?
  let tetsArr ← (← j.getObjVal? "tets").getArr?
  let nodes ← nodesArr.mapM parseNodeHybrid3D
  let tets ← tetsArr.mapM parseTetHybrid3D
  let bounds ← j.getObjVal? "bounds"
  let claimedUPrimal ← parseRat (← bounds.getObjVal? "U_primal")
  let claimedLDual ← parseRat (← bounds.getObjVal? "L_dual")
  let claimedErrorSq ← parseRat (← bounds.getObjVal? "error_sq")
  pure { energyShift, compliance := comp, nodes, tets, claimedLDual, claimedUPrimal, claimedErrorSq }

private def parseFEMInstance3DP2 (j : Json) : Except String FEMInstance3DP2 := do
  let comp ← parseCompliance3D (← j.getObjVal? "compliance")
  let nodesArr ← (← j.getObjVal? "nodes").getArr?
  let tetsArr ← (← j.getObjVal? "tets").getArr?
  let nodes ← nodesArr.mapM parseNodeSpec3D
  let tets ← tetsArr.mapM parseTetSpec3DP2
  pure { compliance := comp, nodes, tets }

private def scaleIntToFloat (S : Nat) (k : Int) : Float :=
  let den : Int := (2 ^ S : Nat)
  let scale : Int := 1000000000000000
  let scaled : Int := (k * scale).ediv den
  Float.ofInt scaled / 1000000000000000.0

/-- Format a signed fixed-point integer `q` representing `q / 10^6` with exact 6 fractional digits. -/
private def fmtScaled6 (q : Int) : String :=
  let neg := q < 0
  let mag : Nat := q.natAbs
  let whole := mag / 1000000
  let frac := mag % 1000000
  let fStr := toString frac
  let pad := String.ofList (List.replicate (6 - fStr.length) '0')
  let sign := if neg then "-" else ""
  s!"{sign}{whole}.{pad}{fStr}"

/-- Exact integer floor of `k / 2^S` to 6 decimal places (`≤ k / 2^S`, never rounds inward!). -/
private def fmtDyadicFloor6 (S : Nat) (k : Int) : String :=
  let den : Int := (2 ^ S : Nat)
  fmtScaled6 ((k * 1000000).ediv den)

/-- Exact integer ceiling of `k / 2^S` to 6 decimal places (`≥ k / 2^S`, never rounds inward!). -/
private def fmtDyadicCeil6 (S : Nat) (k : Int) : String :=
  let den : Int := (2 ^ S : Nat)
  fmtScaled6 (-(((-k) * 1000000).ediv den))

private def runCheck (certPath : String) (instPath? : Option String) : IO UInt32 := do
  let raw ← IO.FS.readFile certPath
  match Json.parse raw with
  | .error err =>
    IO.eprintln s!"REJECTED ({certPath}): JSON parse error: {err}"
    return 1
  | .ok root =>
    let parsed : Except String (String × FEMHybridCert3D) := do
      let fmt ← (← root.getObjVal? "format").getStr?
      if fmt != "continuum-fem-3d-p2.v1" then
        throw s!"unsupported format: {fmt}"
      let name ← (← root.getObjVal? "name").getStr?
      let cert ← parseFEMHybridCert3D root
      pure (name, cert)
    match parsed with
    | .error err =>
      IO.eprintln s!"REJECTED ({certPath}): schema error: {err}"
      return 1
    | .ok (name, cert) =>
      if cert.tets.size == 0 then
        IO.eprintln s!"REJECTED {name}: empty mesh (0 tetrahedra)"
        return 1
      let res? ← match instPath? with
        | none => pure (checkFEM3DP2HybridResult cert)
        | some ip =>
          let iraw ← IO.FS.readFile ip
          match Json.parse iraw with
          | .error err =>
            IO.eprintln s!"REJECTED ({ip}): instance JSON parse error: {err}"
            return 1
          | .ok iroot =>
            let iparsed : Except String FEMInstance3DP2 := do
              let ifmt ← (← iroot.getObjVal? "format").getStr?
              if ifmt != "continuum-fem-3d-p2-instance.v1" then
                throw s!"unsupported instance format: {ifmt}"
              parseFEMInstance3DP2 iroot
            match iparsed with
            | .error err =>
              IO.eprintln s!"REJECTED ({ip}): instance schema error: {err}"
              return 1
            | .ok inst =>
              pure (checkFEM3DP2WithInstanceResult inst cert)
      match res? with
      | some (uIv, lIv, eIv) =>
        let S := cert.energyShift
        let eLowStr := fmtDyadicFloor6 S (-uIv.hi)
        let eHighStr := fmtDyadicCeil6 S (-lIv.lo)
        let lLoStr := fmtDyadicFloor6 S lIv.lo
        let uHiStr := fmtDyadicCeil6 S uIv.hi
        let eLoStr := fmtDyadicFloor6 S eIv.lo
        let eHiStr := fmtDyadicCeil6 S eIv.hi
        let eHiF := scaleIntToFloat S eIv.hi
        let eta := Float.sqrt (if eHiF < 0.0 then 0.0 else eHiF)
        let instTag := match instPath? with | some _ => "+inst" | none => ""
        let exactIv := s!"uIv=[{uIv.lo},{uIv.hi}], lIv=[{lIv.lo},{lIv.hi}], eIv=[{eIv.lo},{eIv.hi}]"
        let hom := checkHomogeneousDirichletHybrid3D cert.nodes
        if hom then
          let eLowF := -(scaleIntToFloat S uIv.hi)
          if eLowF > 0.0 then
            let relPct := 100.0 * eta / Float.sqrt (2.0 * eLowF)
            IO.println s!"VERIFIED {name} [exact-Q+FixIv{instTag}, S={S}]: nodes={cert.nodes.size}, tets={cert.tets.size}, {exactIv}, E_low={eLowStr}, E_high={eHighStr}, errSq=[{eLoStr},{eHiStr}], approx_eta={eta}, approx_rel_err_pct={relPct}"
          else
            IO.println s!"VERIFIED {name} [exact-Q+FixIv{instTag}, S={S}]: nodes={cert.nodes.size}, tets={cert.tets.size}, {exactIv}, E_low={eLowStr}, E_high={eHighStr}, errSq=[{eLoStr},{eHiStr}], approx_eta={eta}"
        else
          IO.println s!"VERIFIED {name} [exact-Q+FixIv{instTag}, S={S}]: nodes={cert.nodes.size}, tets={cert.tets.size}, {exactIv}, L_dual={lLoStr}, U_primal={uHiStr}, errSq=[{eLoStr},{eHiStr}], approx_eta={eta}"
        return 0
      | none =>
        IO.eprintln s!"REJECTED {name}: zero-tolerance hybrid exact-Q + FixIv 3D P2 Prager-Synge check failed"
        return 1

def main (args : List String) : IO UInt32 := do
  match args with
  | [certPath] => runCheck certPath none
  | ["--instance", instPath, certPath] => runCheck certPath (some instPath)
  | _ =>
    IO.eprintln "Usage: certcheckfem3d_p2 [--instance <instance.json>] <certificate.json>"
    return 2
