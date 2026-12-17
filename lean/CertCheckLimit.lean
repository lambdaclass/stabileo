import ContinuumFEM.LimitVerifier
import Lean.Data.Json

/-!
# Standalone Zero-Trust 2D & 3D Continuum Static Limit Analysis Verifier (`certchecklimit`)

Usage:
  certchecklimit [--instance <instance.json>] <certificate.json>

Format:
  - Certificate: `"format": "continuum-limit.v1"`, `"dimension": 2 | 3`
  - Optional independent instance: `"format": "continuum-limit-instance.v1"`, `"dimension": 2 | 3`

Zero equilibrium, jump, or yield tolerances! Exact-`ℚ` verification throughout, backed by
`checkLimitCert2DRat_sound` / `checkLimit2DWithInstance_sound` (2D) and
`checkLimitCert3DRat_sound` / `checkLimit3DWithInstance_sound` (3D).
Emits exact rational `lambda=num/den` AND exact outward-floored `Int.ediv` 6-decimal `lambda_floor6`.
-/

open Lean ContinuumFEM

private def parseIntStr (s : String) : Except String Int :=
  match s.toInt? with
  | some i => pure i
  | none => throw s!"invalid integer: {s}"

private def parseRat (j : Json) : Except String ℚ := do
  match j with
  | .str s =>
    match s.splitOn "/" with
    | [ns] =>
      let n ← parseIntStr ns.trimAscii.toString
      pure (n : ℚ)
    | [ns, ds] =>
      let n ← parseIntStr ns.trimAscii.toString
      let d ← parseIntStr ds.trimAscii.toString
      if d ≤ 0 then throw s!"non-positive denominator: {d}"
      pure ((n : ℚ) / (d : ℚ))
    | _ => throw s!"invalid rational string: {s}"
  | .num n =>
    if n.exponent == 0 then pure (n.mantissa : ℚ)
    else throw s!"non-integer JSON number not allowed for exact rational: {j}"
  | .obj _ =>
    let n ← parseIntStr (← (← j.getObjVal? "n").getStr?)
    let d ← parseIntStr (← (← j.getObjVal? "d").getStr?)
    if d ≤ 0 then throw s!"non-positive denominator: {d}"
    pure ((n : ℚ) / (d : ℚ))
  | _ => throw s!"expected exact rational, got: {j}"

private def parseNatVal (j : Json) : Except String Nat := do
  match j with
  | .num n =>
    if n.exponent == 0 && n.mantissa ≥ 0 then pure n.mantissa.toNat
    else throw s!"expected non-negative integer, got: {j}"
  | _ => throw s!"expected integer, got: {j}"

private def parseBoolVal (j : Json) : Except String Bool := do
  match j with
  | .bool b => pure b
  | _ => throw s!"expected boolean, got: {j}"

private def parseVec3Rat (j : Json) : Except String Vec3Rat := do
  let arr ← j.getArr?
  if arr.size != 3 then throw s!"expected 3-element Voigt2D vector, got {arr.size}"
  pure (← parseRat arr[0]!, ← parseRat arr[1]!, ← parseRat arr[2]!)

private def parseVoigt6Q (j : Json) : Except String Voigt6Q := do
  let arr ← j.getArr?
  if arr.size != 6 then throw s!"expected 6-element Voigt3D vector, got {arr.size}"
  pure (← parseRat arr[0]!, ← parseRat arr[1]!, ← parseRat arr[2]!,
        ← parseRat arr[3]!, ← parseRat arr[4]!, ← parseRat arr[5]!)

private def parseYieldModel2D (j : Json) : Except String YieldModel2DRat := do
  let kind ← (← j.getObjVal? "kind").getStr?
  match kind with
  | "von_mises_2d" =>
    let kSq ← parseRat (← j.getObjVal? "k_sq")
    pure (.vonMises2D kSq)
  | "mohr_coulomb_2d" =>
    let c2 ← parseRat (← j.getObjVal? "two_c_cos_phi")
    let s ← parseRat (← j.getObjVal? "sin_phi")
    pure (.mohrCoulomb2D c2 s)
  | _ => throw s!"unknown 2D yield model: {kind}"

private def parseYieldModel3D (j : Json) : Except String YieldModel3DRat := do
  let kind ← (← j.getObjVal? "kind").getStr?
  match kind with
  | "von_mises_3d" =>
    let ySq ← parseRat (← j.getObjVal? "Y_sq")
    pure (.vonMises3D ySq)
  | "drucker_prager_3d" =>
    let k ← parseRat (← j.getObjVal? "kappa")
    let a ← parseRat (← j.getObjVal? "alpha")
    pure (.druckerPrager3D k a)
  | _ => throw s!"unknown 3D yield model: {kind}"

private def parseLimitNode2D (j : Json) : Except String LimitNode2DRat := do
  let fixArr ← (← j.getObjVal? "fix").getArr?
  if fixArr.size != 2 then throw "node fix must have length 2"
  pure {
    x := ← parseRat (← j.getObjVal? "x"),
    y := ← parseRat (← j.getObjVal? "y"),
    fixX := ← parseBoolVal fixArr[0]!,
    fixY := ← parseBoolVal fixArr[1]!
  }

private def parseLimitEdgeBC (j : Json) : Except String LimitEdgeBCRat := do
  let kind ← (← j.getObjVal? "kind").getStr?
  match kind with
  | "dirichlet" => pure .dirichlet
  | "neumann" =>
    let wd ← (← j.getObjVal? "w_dead").getArr?
    let wl ← (← j.getObjVal? "w_live").getArr?
    if wd.size != 2 || wl.size != 2 then throw "2D neumann w_dead/w_live must have length 2"
    pure (.neumann (← parseRat wd[0]!) (← parseRat wd[1]!) (← parseRat wl[0]!) (← parseRat wl[1]!))
  | _ => throw s!"unknown 2D edge BC kind: {kind}"

private def parseLimitHalfEdgeRole (j : Json) : Except String LimitHalfEdgeRoleRat := do
  let kind ← (← j.getObjVal? "kind").getStr?
  match kind with
  | "interior" =>
    pure (.interior (← parseNatVal (← j.getObjVal? "mateT")) (← parseNatVal (← j.getObjVal? "mateK")))
  | "boundary" =>
    pure (.boundary (← parseLimitEdgeBC (← j.getObjVal? "bcX"))
                    (← parseLimitEdgeBC (← j.getObjVal? "bcY")))
  | _ => throw s!"unknown 2D half-edge role: {kind}"

private def parseLimitTriSpec2D (j : Json) : Except String LimitTriSpec2DRat := do
  let v ← (← j.getObjVal? "v").getArr?
  let m ← (← j.getObjVal? "m").getArr?
  let bd ← (← j.getObjVal? "body_dead").getArr?
  let bl ← (← j.getObjVal? "body_live").getArr?
  let r ← (← j.getObjVal? "roles").getArr?
  if v.size != 3 || m.size != 3 || bd.size != 2 || bl.size != 2 || r.size != 3 then
    throw "2D triangle spec has invalid array length"
  pure {
    v0 := ← parseNatVal v[0]!, v1 := ← parseNatVal v[1]!, v2 := ← parseNatVal v[2]!,
    m0 := ← parseNatVal m[0]!, m1 := ← parseNatVal m[1]!, m2 := ← parseNatVal m[2]!,
    bDeadX := ← parseRat bd[0]!, bDeadY := ← parseRat bd[1]!,
    bLiveX := ← parseRat bl[0]!, bLiveY := ← parseRat bl[1]!,
    role0 := ← parseLimitHalfEdgeRole r[0]!,
    role1 := ← parseLimitHalfEdgeRole r[1]!,
    role2 := ← parseLimitHalfEdgeRole r[2]!
  }

private def parseLimitTri2D (j : Json) : Except String LimitTri2DRat := do
  let ts ← parseLimitTriSpec2D j
  let sh ← (← j.getObjVal? "sigHat").getArr?
  if sh.size != 3 then throw "2D sigHat must have length 3"
  pure {
    v0 := ts.v0, v1 := ts.v1, v2 := ts.v2, m0 := ts.m0, m1 := ts.m1, m2 := ts.m2,
    bDeadX := ts.bDeadX, bDeadY := ts.bDeadY, bLiveX := ts.bLiveX, bLiveY := ts.bLiveY,
    role0 := ts.role0, role1 := ts.role1, role2 := ts.role2,
    sig0 := ← parseVec3Rat sh[0]!, sig1 := ← parseVec3Rat sh[1]!, sig2 := ← parseVec3Rat sh[2]!
  }

private def parseLimitNode3D (j : Json) : Except String LimitNode3DRat := do
  let fixArr ← (← j.getObjVal? "fix").getArr?
  if fixArr.size != 3 then throw "3D node fix must have length 3"
  pure {
    x := ← parseRat (← j.getObjVal? "x"),
    y := ← parseRat (← j.getObjVal? "y"),
    z := ← parseRat (← j.getObjVal? "z"),
    fixX := ← parseBoolVal fixArr[0]!,
    fixY := ← parseBoolVal fixArr[1]!,
    fixZ := ← parseBoolVal fixArr[2]!
  }

private def parseLimitFaceBC (j : Json) : Except String LimitFaceBCRat := do
  let kind ← (← j.getObjVal? "kind").getStr?
  match kind with
  | "dirichlet" => pure .dirichlet
  | "neumann" =>
    let wd ← (← j.getObjVal? "w_dead").getArr?
    let wl ← (← j.getObjVal? "w_live").getArr?
    if wd.size != 3 || wl.size != 3 then throw "3D neumann w_dead/w_live must have length 3"
    pure (.neumann (← parseRat wd[0]!) (← parseRat wd[1]!) (← parseRat wd[2]!)
                   (← parseRat wl[0]!) (← parseRat wl[1]!) (← parseRat wl[2]!))
  | _ => throw s!"unknown 3D face BC kind: {kind}"

private def parseLimitHalfFaceRole (j : Json) : Except String LimitHalfFaceRoleRat := do
  let kind ← (← j.getObjVal? "kind").getStr?
  match kind with
  | "interior" =>
    let perm ← (← j.getObjVal? "perm").getArr?
    if perm.size != 3 then throw "3D interior perm must have length 3"
    pure (.interior (← parseNatVal (← j.getObjVal? "mateT"))
                    (← parseNatVal (← j.getObjVal? "mateF"))
                    (← parseNatVal perm[0]!) (← parseNatVal perm[1]!) (← parseNatVal perm[2]!))
  | "boundary" =>
    pure (.boundary (← parseLimitFaceBC (← j.getObjVal? "bcX"))
                    (← parseLimitFaceBC (← j.getObjVal? "bcY"))
                    (← parseLimitFaceBC (← j.getObjVal? "bcZ")))
  | _ => throw s!"unknown 3D half-face role: {kind}"

private def parseLimitTetSpec3D (j : Json) : Except String LimitTetSpec3DRat := do
  let v ← (← j.getObjVal? "v").getArr?
  let bd ← (← j.getObjVal? "body_dead").getArr?
  let bl ← (← j.getObjVal? "body_live").getArr?
  let r ← (← j.getObjVal? "roles").getArr?
  if v.size != 4 || bd.size != 3 || bl.size != 3 || r.size != 4 then
    throw "3D tet spec has invalid array length"
  pure {
    v0 := ← parseNatVal v[0]!, v1 := ← parseNatVal v[1]!,
    v2 := ← parseNatVal v[2]!, v3 := ← parseNatVal v[3]!,
    bDeadX := ← parseRat bd[0]!, bDeadY := ← parseRat bd[1]!, bDeadZ := ← parseRat bd[2]!,
    bLiveX := ← parseRat bl[0]!, bLiveY := ← parseRat bl[1]!, bLiveZ := ← parseRat bl[2]!,
    role0 := ← parseLimitHalfFaceRole r[0]!, role1 := ← parseLimitHalfFaceRole r[1]!,
    role2 := ← parseLimitHalfFaceRole r[2]!, role3 := ← parseLimitHalfFaceRole r[3]!
  }

private def parseLimitTet3D (j : Json) : Except String LimitTet3DRat := do
  let ts ← parseLimitTetSpec3D j
  let sh ← (← j.getObjVal? "sigHat").getArr?
  if sh.size != 4 then throw "3D sigHat must have length 4"
  pure {
    v0 := ts.v0, v1 := ts.v1, v2 := ts.v2, v3 := ts.v3,
    bDeadX := ts.bDeadX, bDeadY := ts.bDeadY, bDeadZ := ts.bDeadZ,
    bLiveX := ts.bLiveX, bLiveY := ts.bLiveY, bLiveZ := ts.bLiveZ,
    role0 := ts.role0, role1 := ts.role1, role2 := ts.role2, role3 := ts.role3,
    sig0 := ← parseVoigt6Q sh[0]!, sig1 := ← parseVoigt6Q sh[1]!,
    sig2 := ← parseVoigt6Q sh[2]!, sig3 := ← parseVoigt6Q sh[3]!
  }

/-- Format signed fixed-point integer `q` (`q / 10^6`) with 6 fractional digits. -/
private def fmtScaled6 (q : Int) : String :=
  let neg := q < 0
  let mag : Nat := q.natAbs
  let whole := mag / 1000000
  let frac := mag % 1000000
  let fStr := toString frac
  let pad := String.ofList (List.replicate (6 - fStr.length) '0')
  let sign := if neg then "-" else ""
  s!"{sign}{whole}.{pad}{fStr}"

/-- Exact integer floor of rational `r = num / den` to 6 decimal places (`≤ r`, never rounds UP!). -/
private def fmtRatFloor6 (r : ℚ) : String :=
  fmtScaled6 ((r.num * 1000000).ediv (r.den : Int))

private def yieldTag2D : YieldModel2DRat → String
  | .vonMises2D _ => "von_mises_2d"
  | .mohrCoulomb2D _ _ => "mohr_coulomb_2d"

private def yieldTag3D : YieldModel3DRat → String
  | .vonMises3D _ => "von_mises_3d"
  | .druckerPrager3D _ _ => "drucker_prager_3d"

private def runCheck (certPath : String) (instPath? : Option String) : IO UInt32 := do
  let raw ← IO.FS.readFile certPath
  match Json.parse raw with
  | .error err =>
    IO.eprintln s!"REJECTED ({certPath}): JSON parse error: {err}"
    return 1
  | .ok root =>
    let hdr : Except String (String × Nat) := do
      let fmt ← (← root.getObjVal? "format").getStr?
      if fmt != "continuum-limit.v1" then throw s!"unsupported format: {fmt}"
      let name ← (← root.getObjVal? "name").getStr?
      let dim ← parseNatVal (← root.getObjVal? "dimension")
      pure (name, dim)
    match hdr with
    | .error err =>
      IO.eprintln s!"REJECTED ({certPath}): header error: {err}"
      return 1
    | .ok (name, dim) =>
      let instRoot? ← match instPath? with
        | none => pure none
        | some ip =>
          let iraw ← IO.FS.readFile ip
          match Json.parse iraw with
          | .error err =>
            IO.eprintln s!"REJECTED ({ip}): instance JSON parse error: {err}"
            return 1
          | .ok ir =>
            let ihdr : Except String Nat := do
              let ifmt ← (← ir.getObjVal? "format").getStr?
              if ifmt != "continuum-limit-instance.v1" then
                throw s!"unsupported instance format: {ifmt}"
              parseNatVal (← ir.getObjVal? "dimension")
            match ihdr with
            | .error err =>
              IO.eprintln s!"REJECTED ({ip}): instance header error: {err}"
              return 1
            | .ok idim =>
              if idim != dim then
                IO.eprintln s!"REJECTED {name}: instance dimension ({idim}) != certificate dimension ({dim})"
                return 1
              pure (some ir)
      let instTag := match instPath? with | some _ => "+inst" | none => "-self"
      if dim == 2 then
        let parsed : Except String LimitCert2DRat := do
          let ym ← parseYieldModel2D (← root.getObjVal? "yield_model")
          let nodes ← (← (← root.getObjVal? "nodes").getArr?).mapM parseLimitNode2D
          let tris ← (← (← root.getObjVal? "tris").getArr?).mapM parseLimitTri2D
          let lam ← parseRat (← root.getObjVal? "claimed_lambda")
          pure { yieldModel := ym, nodes, tris, claimedLam := lam }
        match parsed with
        | .error err =>
          IO.eprintln s!"REJECTED {name}: 2D schema error: {err}"
          return 1
        | .ok cert =>
          let ok ← match instRoot? with
            | none => pure (checkLimitCert2DRat cert)
            | some ir =>
              let iparsed : Except String LimitInstance2DRat := do
                let ym ← parseYieldModel2D (← ir.getObjVal? "yield_model")
                let nodes ← (← (← ir.getObjVal? "nodes").getArr?).mapM parseLimitNode2D
                let tris ← (← (← ir.getObjVal? "tris").getArr?).mapM parseLimitTriSpec2D
                pure { yieldModel := ym, nodes, tris }
              match iparsed with
              | .error err =>
                IO.eprintln s!"REJECTED {name}: 2D instance schema error: {err}"
                return 1
              | .ok inst => pure (checkLimit2DWithInstance inst cert)
          if ok then
            let lam := cert.claimedLam
            IO.println s!"VERIFIED {name} [limit-2d{instTag}, {yieldTag2D cert.yieldModel}, lower_bound_only]: nodes={cert.nodes.size}, tris={cert.tris.size}, lambda={lam.num}/{lam.den}, lambda_floor6={fmtRatFloor6 lam}"
            return 0
          else
            IO.eprintln s!"REJECTED {name}: zero-tolerance exact-Q 2D continuum limit check failed"
            return 1
      else if dim == 3 then
        let parsed : Except String LimitCert3DRat := do
          let ym ← parseYieldModel3D (← root.getObjVal? "yield_model")
          let nodes ← (← (← root.getObjVal? "nodes").getArr?).mapM parseLimitNode3D
          let tets ← (← (← root.getObjVal? "tets").getArr?).mapM parseLimitTet3D
          let lam ← parseRat (← root.getObjVal? "claimed_lambda")
          pure { yieldModel := ym, nodes, tets, claimedLam := lam }
        match parsed with
        | .error err =>
          IO.eprintln s!"REJECTED {name}: 3D schema error: {err}"
          return 1
        | .ok cert =>
          let ok ← match instRoot? with
            | none => pure (checkLimitCert3DRat cert)
            | some ir =>
              let iparsed : Except String LimitInstance3DRat := do
                let ym ← parseYieldModel3D (← ir.getObjVal? "yield_model")
                let nodes ← (← (← ir.getObjVal? "nodes").getArr?).mapM parseLimitNode3D
                let tets ← (← (← ir.getObjVal? "tets").getArr?).mapM parseLimitTetSpec3D
                pure { yieldModel := ym, nodes, tets }
              match iparsed with
              | .error err =>
                IO.eprintln s!"REJECTED {name}: 3D instance schema error: {err}"
                return 1
              | .ok inst => pure (checkLimit3DWithInstance inst cert)
          if ok then
            let lam := cert.claimedLam
            IO.println s!"VERIFIED {name} [limit-3d{instTag}, {yieldTag3D cert.yieldModel}, lower_bound_only]: nodes={cert.nodes.size}, tets={cert.tets.size}, lambda={lam.num}/{lam.den}, lambda_floor6={fmtRatFloor6 lam}"
            return 0
          else
            IO.eprintln s!"REJECTED {name}: zero-tolerance exact-Q 3D continuum limit check failed"
            return 1
      else
        IO.eprintln s!"REJECTED {name}: unsupported dimension {dim} (expected 2 or 3)"
        return 1

def main (args : List String) : IO UInt32 := do
  match args with
  | [certPath] => runCheck certPath none
  | ["--instance", instPath, certPath] => runCheck certPath (some instPath)
  | _ =>
    IO.eprintln "Usage: certchecklimit [--instance <instance.json>] <certificate.json>"
    return 2
