import UnifiedContinuum.MeshSpecimens2D
import Lean.Data.Json

/-!
# Standalone Zero-Trust Unstructured 2D Continuum Verifier (`certcheckmesh2d`)

Usage:
  certcheckmesh2d --self-test
  certcheckmesh2d --problem <problem.json> <certificate.json>
  certcheckmesh2d --allow-embedded-problem <certificate.json>

Format: `"format": "unified-mesh-2d.v1"`, `"mode": "limit" | "energy"`.

Zero equilibrium, traction-jump, continuity, yield, or energy tolerances: all geometry,
permutation, compatibility, constitutive witness, and integral calculations execute in exact `ℚ`
through `checkMeshLimit` (backed by `checkMeshLimit_sound` / `checkMeshLimit_capacity`) and
`checkMeshEnergy` (backed by `checkMeshEnergy_sound` / `checkMeshEnergy_le`).

Trust boundary note:
- `--self-test` runs the compiled binary over the same Gate 1 specimens that are independently
  proved inside the Lean 4 kernel (`by decide +kernel`) in `UnifiedContinuum/MeshSpecimens2D.lean`.
- External JSON runs execute the compiled Lean code (trusting the Lean compiler + runtime + JSON
  parser) against the kernel-proved soundness theorems of `checkMeshLimit` and `checkMeshEnergy`.
-/

open Lean UnifiedContinuum UnifiedContinuum.MeshSpecimens2D

/-! ## Exact-`ℚ` JSON Parsing -/

private def parseIntStr (s : String) : Except String Int :=
  match s.toInt? with
  | some i => pure i
  | none => throw s!"invalid integer: {s}"

private def parseIntJson (j : Json) : Except String Int := do
  match j with
  | .num n =>
    if n.exponent == 0 then pure n.mantissa
    else throw s!"expected integer JSON number, got: {j}"
  | .str s => parseIntStr s.trimAscii.toString
  | _ => throw s!"expected integer, got: {j}"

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
  | .arr a =>
    if a.size != 2 then throw s!"expected [num, den] rational pair, got length {a.size}"
    let n ← parseIntJson a[0]!
    let d ← parseIntJson a[1]!
    if d ≤ 0 then throw s!"non-positive denominator in pair: {j}"
    pure ((n : ℚ) / (d : ℚ))
  | .obj _ =>
    let n ← parseIntJson (← j.getObjVal? "n")
    let d ← parseIntJson (← j.getObjVal? "d")
    if d ≤ 0 then throw s!"non-positive denominator: {d}"
    pure ((n : ℚ) / (d : ℚ))
  | _ => throw s!"expected exact rational, got: {j}"

private def parseNatVal (j : Json) : Except String Nat := do
  match j with
  | .num n =>
    if n.exponent == 0 && n.mantissa ≥ 0 then pure n.mantissa.toNat
    else throw s!"expected non-negative integer, got: {j}"
  | _ => throw s!"expected integer, got: {j}"

private def parsePt (j : Json) : Except String (ℚ × ℚ) := do
  let a ← j.getArr?
  if a.size != 2 then throw s!"expected 2D point [x, y], got length {a.size}"
  pure (← parseRat a[0]!, ← parseRat a[1]!)

private def parseTri (j : Json) : Except String Tri2DRat := do
  let a ← j.getArr?
  if a.size != 3 then throw s!"expected triangle [v0, v1, v2], got length {a.size}"
  pure ⟨← parsePt a[0]!, ← parsePt a[1]!, ← parsePt a[2]!⟩

private def parseSym2 (j : Json) : Except String Sym2Rat := do
  let a ← j.getArr?
  if a.size != 3 then throw s!"expected Sym2 [xx, yy, xy], got length {a.size}"
  pure ⟨← parseRat a[0]!, ← parseRat a[1]!, ← parseRat a[2]!⟩

private def parseAffScalar (j : Json) : Except String AffScalarRat := do
  let a ← j.getArr?
  if a.size != 3 then throw s!"expected AffScalar [c0, cx, cy], got length {a.size}"
  pure ⟨← parseRat a[0]!, ← parseRat a[1]!, ← parseRat a[2]!⟩

private def parseAffVec (j : Json) : Except String AffVecRat := do
  let a ← j.getArr?
  if a.size != 2 then throw s!"expected AffVec [vx, vy], got length {a.size}"
  pure ⟨← parseAffScalar a[0]!, ← parseAffScalar a[1]!⟩

private def parseAffSym2 (j : Json) : Except String AffSym2Rat := do
  let a ← j.getArr?
  if a.size != 3 then throw s!"expected AffSym2 [sxx, syy, sxy], got length {a.size}"
  pure ⟨← parseAffScalar a[0]!, ← parseAffScalar a[1]!, ← parseAffScalar a[2]!⟩

private def parseMat (j : Json) : Except String MeshMatSpecRat := do
  let kind ← (← j.getObjVal? "kind").getStr?
  match kind with
  | "elastic" =>
    pure (.elastic (← parseRat (← j.getObjVal? "alpha")) (← parseRat (← j.getObjVal? "beta")))
  | "plastic_box" =>
    pure (.plasticBox (← parseRat (← j.getObjVal? "bx"))
                      (← parseRat (← j.getObjVal? "by"))
                      (← parseRat (← j.getObjVal? "bxy")))
  | "no_tension_elastic" =>
    pure (.noTensionElastic (← parseRat (← j.getObjVal? "alpha")) (← parseRat (← j.getObjVal? "beta")))
  | "no_tension_rigid" =>
    pure .noTensionRigid
  | "von_mises_plane_stress" =>
    pure (.vonMisesPlaneStress (← parseRat (← j.getObjVal? "sy")))
  | "von_mises_plane_strain" =>
    pure (.vonMisesPlaneStrain (← parseRat (← j.getObjVal? "k")))
  | "mohr_coulomb" =>
    pure (.mohrCoulomb (← parseRat (← j.getObjVal? "c_cos")) (← parseRat (← j.getObjVal? "sin_phi")))
  | _ => throw s!"unknown material kind: {kind}"

private def parseCompBC (j : Json) : Except String CompBCRat := do
  let kind ← (← j.getObjVal? "kind").getStr?
  match kind with
  | "dirichlet" => pure (.dirichlet (← parseAffScalar (← j.getObjVal? "g")))
  | "neumann" =>
    pure (.neumann (← parseAffScalar (← j.getObjVal? "t0"))
                   (← parseAffScalar (← j.getObjVal? "t1")))
  | _ => throw s!"unknown CompBCRat kind: {kind}"

private def parseBdrySeg (j : Json) : Except String BdrySegSpec2D := do
  pure {
    p := ← parsePt (← j.getObjVal? "p"),
    q := ← parsePt (← j.getObjVal? "q"),
    bcX := ← parseCompBC (← j.getObjVal? "bc_x"),
    bcY := ← parseCompBC (← j.getObjVal? "bc_y")
  }

private def parseCoarseRegion (j : Json) : Except String CoarseRegion2D := do
  pure {
    tri := ← parseTri (← j.getObjVal? "tri"),
    mat := ← parseMat (← j.getObjVal? "mat"),
    bodyDead := ← parsePt (← j.getObjVal? "body_dead"),
    bodyLive := ← parsePt (← j.getObjVal? "body_live")
  }

private def parseList {α : Type} (f : Json → Except String α) (j : Json) : Except String (List α) := do
  let a ← j.getArr?
  let mut out : Array α := Array.mkEmpty a.size
  for item in a do
    out := out.push (← f item)
  pure out.toList

private def parseProblem (j : Json) : Except String MeshProblem2D := do
  pure {
    regions := ← parseList parseCoarseRegion (← j.getObjVal? "regions"),
    bdrySegs := ← parseList parseBdrySeg (← j.getObjVal? "bdry_segs")
  }

private def parseStressCell (j : Json) : Except String StressCell2D := do
  pure {
    tri := ← parseTri (← j.getObjVal? "tri"),
    σ := ← parseAffSym2 (← j.getObjVal? "s"),
    body := ← parsePt (← j.getObjVal? "body")
  }

private def parseHalfEdge (j : Json) : Except String HalfEdgeFlux := do
  pure {
    p := ← parsePt (← j.getObjVal? "p"),
    q := ← parsePt (← j.getObjVal? "q"),
    σ := ← parseAffSym2 (← j.getObjVal? "s")
  }

private def parseHalfEdgePair (j : Json) : Except String (HalfEdgeFlux × HalfEdgeFlux) := do
  let a ← j.getArr?
  if a.size != 2 then throw s!"expected half-edge pair [h1, h2], got length {a.size}"
  pure (← parseHalfEdge a[0]!, ← parseHalfEdge a[1]!)

private def parseStressBdrySub (j : Json) : Except String StressBdrySubSeg := do
  pure {
    t0 := ← parseRat (← j.getObjVal? "t0"),
    t1 := ← parseRat (← j.getObjVal? "t1"),
    edge := ← parseHalfEdge (← j.getObjVal? "edge")
  }

private def parseStressCert (j : Json) : Except String MeshStressCert2D := do
  pure {
    fineGroups := ← parseList (parseList parseStressCell) (← j.getObjVal? "fine_groups"),
    interiorPairs := ← parseList parseHalfEdgePair (← j.getObjVal? "interior_pairs"),
    bdrySubGroups := ← parseList (parseList parseStressBdrySub) (← j.getObjVal? "bdry_sub_groups")
  }

private def parseKinCell (j : Json) : Except String KinCell2D := do
  pure {
    tri := ← parseTri (← j.getObjVal? "tri"),
    vel := ← parseAffVec (← j.getObjVal? "v"),
    r := ← parseSym2 (← j.getObjVal? "r"),
    q := ← parseSym2 (← j.getObjVal? "q"),
    h := ← parseRat (← j.getObjVal? "h")
  }

private def parseKinTriVel (j : Json) : Except String KinTriVel := do
  pure {
    tri := ← parseTri (← j.getObjVal? "tri"),
    vel := ← parseAffVec (← j.getObjVal? "v")
  }

private def parseKinBdrySub (j : Json) : Except String KinBdrySubSeg := do
  pure {
    t0 := ← parseRat (← j.getObjVal? "t0"),
    t1 := ← parseRat (← j.getObjVal? "t1"),
    cellIdx := ← parseNatVal (← j.getObjVal? "cell_idx")
  }

private def parseKinCert (j : Json) : Except String MeshKinCert2D := do
  pure {
    fineGroups := ← parseList (parseList parseKinCell) (← j.getObjVal? "fine_groups"),
    sortedCells := ← parseList parseKinTriVel (← j.getObjVal? "sorted_cells"),
    bdrySubGroups := ← parseList (parseList parseKinBdrySub) (← j.getObjVal? "bdry_sub_groups")
  }

/-! ## Exact Rational & Outward-Rounded Formatting -/

private def fmtRat (q : ℚ) : String :=
  if q.den == 1 then s!"{q.num}" else s!"{q.num}/{q.den}"

private def fmtFixed6Floor (q : ℚ) : String :=
  let scale : Int := 1000000
  let v : Int := Int.fdiv (q.num * scale) (Int.ofNat q.den)
  let neg := v < 0
  let a : Nat := v.natAbs
  let ip := a / 1000000
  let fp := a % 1000000
  let pad := String.ofList (List.replicate (6 - (toString fp).length) '0') ++ toString fp
  (if neg then "-" else "") ++ s!"{ip}.{pad}"

private def fmtFixed6Ceil (q : ℚ) : String :=
  let scale : Int := 1000000
  let v : Int := -Int.fdiv (-q.num * scale) (Int.ofNat q.den)
  let neg := v < 0
  let a : Nat := v.natAbs
  let ip := a / 1000000
  let fp := a % 1000000
  let pad := String.ofList (List.replicate (6 - (toString fp).length) '0') ++ toString fp
  (if neg then "-" else "") ++ s!"{ip}.{pad}"

/-! ## Diagnostic Breakdown (Invoked ONLY after Verified Rejection) -/

private def diagnoseFailure (p : MeshProblem2D) (st : MeshStressCert2D) (kt : MeshKinCert2D)
    (lam : ℚ) (isLimit : Bool) : String :=
  let pv := p.valid
  let bdryOk := MeshProblem2D.checkProblemBdry p.coarseTris p.bdrySegs
  let allLim := if isLimit then p.allLimitLaws else true
  let zeroDir := if isLimit then p.hasZeroDirichlet else true
  let zeroLive := if !isLimit then p.hasZeroLiveLoads else true
  let stGrp := checkStressGroupsAux lam p.regions st.fineGroups
  let stMate := st.interiorPairs.all (fun pr => HalfEdgeFlux.checkMatedPair pr.1 pr.2)
  let allCells := st.fineGroups.flatten
  let bdryEdges := (st.bdrySubGroups.flatten).map StressBdrySubSeg.edge
  let stPerm := checkPerm HalfEdgeFlux.le (allStressHalfEdges allCells)
    ((st.interiorPairs.flatMap fun pr => [pr.1, pr.2]) ++ bdryEdges)
  let stBdry := checkStressBdryGroupsAux lam p.bdrySegs st.bdrySubGroups
  let ktGrp := checkKinGroupsAux p.regions kt.fineGroups
  let ktPerm := checkPerm KinTriVel.le ((kt.fineGroups.flatten).map KinCell2D.toTriVel) kt.sortedCells
  let ktCompat := checkCompatSorted kt.sortedCells
  let ktBdry := checkKinBdryGroupsAux kt.sortedCells.toArray isLimit p.bdrySegs kt.bdrySubGroups
  let l1 := meshKinTotalLiveWorkQ p kt
  s!"problem_valid={pv}(bdry={bdryOk}) all_limit_laws={allLim} zero_dir={zeroDir} zero_live={zeroLive} | " ++
  s!"stress(groups={stGrp} mate={stMate} perm={stPerm} bdry={stBdry}) | " ++
  s!"kin(groups={ktGrp} perm={ktPerm} compat={ktCompat} bdry={ktBdry} liveWork={fmtRat l1})"

/-! ## Built-in Gate 1 Self-Test -/

private def runSelfTest : IO UInt32 := do
  IO.println "========================================================================"
  IO.println " certcheckmesh2d --self-test (Gate 1 Unstructured 2D Continuum Verifier)"
  IO.println "========================================================================"
  let mut passed : Nat := 0
  let mut failed : Nat := 0

  let checkLim (name : String) (p : MeshProblem2D) (c : MeshLimitCert2D) (exp : ℚ × ℚ) : IO Bool := do
    match checkMeshLimit p c with
    | some (lo, hi) =>
      if lo == exp.1 && hi == exp.2 then
        IO.println s!"  [PASS] {name}: capacity in [{fmtRat lo}, {fmtRat hi}]"
        pure true
      else
        IO.println s!"  [FAIL] {name}: got [{fmtRat lo}, {fmtRat hi}], expected [{fmtRat exp.1}, {fmtRat exp.2}]"
        pure false
    | none =>
      IO.println s!"  [FAIL] {name}: rejected ({diagnoseFailure p c.stress c.kin c.lamL true})"
      pure false

  let checkEn (name : String) (p : MeshProblem2D) (c : MeshEnergyCert2D) (exp : ℚ × ℚ) : IO Bool := do
    match checkMeshEnergy p c with
    | some (lo, hi) =>
      if lo == exp.1 && hi == exp.2 then
        IO.println s!"  [PASS] {name}: energy in [{fmtRat lo}, {fmtRat hi}] (gap={fmtRat (hi - lo)})"
        pure true
      else
        IO.println s!"  [FAIL] {name}: got [{fmtRat lo}, {fmtRat hi}], expected [{fmtRat exp.1}, {fmtRat exp.2}]"
        pure false
    | none =>
      IO.println s!"  [FAIL] {name}: rejected ({diagnoseFailure p c.stress c.kin 0 false})"
      pure false

  let checkRej (name : String) (res : Option (ℚ × ℚ)) : IO Bool := do
    match res with
    | none =>
      IO.println s!"  [PASS] {name}: rejected as expected"
      pure true
    | some (lo, hi) =>
      IO.println s!"  [FAIL] {name}: UNEXPECTEDLY ACCEPTED [{fmtRat lo}, {fmtRat hi}]!"
      pure false

  let checks : List (IO Bool) := [
    checkLim "M1 Plane-Strain von Mises + Rollers + Non-Matching Meshes" specimenM1Prob specimenM1Cert (2, 2),
    checkLim "M2 45-deg Diamond Pier Heyman Rigid No-Tension Masonry"   specimenM2Prob specimenM2Cert (3, 3),
    checkLim "M3 Confined Mohr-Coulomb (phi=30 deg) + Dilatancy"        specimenM3Prob specimenM3Cert (7, 7),
    checkLim "M4 Plane-Stress von Mises Equibiaxial + Rollers"          specimenM4Prob specimenM4Cert (2, 2),
    checkEn  "M5 Re-Entrant 6-Tri L-Bracket 2D Bilinear Elasticity"     specimenM5Prob specimenM5Cert (-(43 / 8), -(19 / 4)),
    checkEn  "M6 Heterogeneous Elasticity + Elastic No-Tension Masonry" specimenM6Prob specimenM6Cert (3 / 4, 3 / 4),
    checkLim "M7 Box Plasticity Regression"                             specimenM7Prob specimenM7Cert (1, 1),
    checkRej "Tamper M1  (overlapping fine triangles)"     (checkMeshLimit specimenM1Prob tamperM1Cert),
    checkRej "Tamper M2  (inverted triangle det2Q < 0)"    (checkMeshLimit specimenM7Prob tamperM2Cert),
    checkRej "Tamper M3  (missing interior mated edge)"    (checkMeshLimit specimenM1Prob tamperM3Cert),
    checkRej "Tamper M4  (interior traction jump)"         (checkMeshLimit specimenM7Prob tamperM4Cert),
    checkRej "Tamper M5  (non-incompressible VM strain)"   (checkMeshLimit specimenM1Prob tamperM5Cert),
    checkRej "Tamper M6  (tensile stress Heyman masonry)"  (checkMeshLimit specimenM2Prob tamperM6Cert),
    checkRej "Tamper M7  (MC dilatancy cone violation)"    (checkMeshLimit specimenM3Prob tamperM7Cert),
    checkRej "Tamper M8  (wrong roller BC component)"      (checkMeshLimit specimenM1Prob tamperM8Cert),
    checkRej "Tamper M9  (boundary subdivision gap)"       (checkMeshLimit specimenM1Prob tamperM9Cert),
    checkRej "Tamper M10 (discontinuous kin velocity)"     (checkMeshLimit specimenM7Prob tamperM10Cert),
    checkRej "Tamper M11 (hidden interior segment pair)"   (checkMeshLimit tamperM11Prob tamperM11Cert),
    checkRej "Tamper M12 (clockwise boundary segment)"     (checkMeshLimit tamperM12Prob specimenM7Cert),
    checkRej "Tamper M13 (nonzero Dirichlet in limit)"     (checkMeshLimit tamperM13Prob specimenM7Cert),
    checkRej "Tamper M14 (nonzero live load in energy)"    (checkMeshEnergy tamperM14Prob specimenM6Cert),
    checkRej "Tamper M15 (hanging node in stress mesh)"    (checkMeshLimit specimenM7Prob tamperM15Cert)
  ]
  for chk in checks do
    if (← chk) then passed := passed + 1 else failed := failed + 1

  IO.println "========================================================================"
  IO.println s!" Summary: {passed} passed, {failed} failed (7 Gate-1 specimens + 15 tampers)."
  IO.println "========================================================================"
  return if failed == 0 then 0 else 1

/-! ## External JSON Verification Entrypoint -/

private def verifyJsonFile (probPath? : Option System.FilePath) (certPath : System.FilePath) : IO UInt32 := do
  let certRaw ← IO.FS.readFile certPath
  let certJson ← match Json.parse certRaw with
    | .ok j => pure j
    | .error e =>
      IO.eprintln s!"ERROR: JSON parse failed for {certPath}: {e}"
      return 2
  let probJson ← match probPath? with
    | some pp =>
      let raw ← IO.FS.readFile pp
      match Json.parse raw with
      | .ok j => pure j
      | .error e =>
        IO.eprintln s!"ERROR: JSON parse failed for {pp}: {e}"
        return 2
    | none =>
      match certJson.getObjVal? "problem" with
      | .ok j => pure j
      | .error e =>
        IO.eprintln s!"ERROR: missing 'problem' field in {certPath} (or pass --problem): {e}"
        return 2
  let fmt ← match certJson.getObjVal? "format" >>= Json.getStr? with
    | .ok s => pure s
    | .error e => IO.eprintln s!"ERROR: missing 'format': {e}"; return 2
  if fmt != "unified-mesh-2d.v1" then
    IO.eprintln s!"ERROR: unsupported format '{fmt}', expected 'unified-mesh-2d.v1'"
    return 2
  let mode ← match certJson.getObjVal? "mode" >>= Json.getStr? with
    | .ok s => pure s
    | .error e => IO.eprintln s!"ERROR: missing 'mode' ('limit' or 'energy'): {e}"; return 2
  let prob ← match parseProblem probJson with
    | .ok p => pure p
    | .error e => IO.eprintln s!"ERROR: problem parse failed: {e}"; return 2
  let st ← match certJson.getObjVal? "stress" >>= parseStressCert with
    | .ok s => pure s
    | .error e => IO.eprintln s!"ERROR: stress certificate parse failed: {e}"; return 2
  let kt ← match certJson.getObjVal? "kin" >>= parseKinCert with
    | .ok k => pure k
    | .error e => IO.eprintln s!"ERROR: kinematic certificate parse failed: {e}"; return 2
  let nCoarse := prob.regions.length
  let nStTris := st.fineGroups.flatten.length
  let nKtTris := kt.fineGroups.flatten.length
  match mode with
  | "limit" =>
    let lamL ← match certJson.getObjVal? "lam_l" >>= parseRat with
      | .ok q => pure q
      | .error e => IO.eprintln s!"ERROR: missing/invalid 'lam_l': {e}"; return 2
    let cert : MeshLimitCert2D := ⟨lamL, st, kt⟩
    match checkMeshLimit prob cert with
    | some (lo, hi) =>
      let gap := hi - lo
      IO.println s!"VERIFIED_LIMIT coarse_regions={nCoarse} stress_tris={nStTris} kin_tris={nKtTris}"
      IO.println s!"  lo={fmtRat lo} lo_floor6={fmtFixed6Floor lo}"
      IO.println s!"  hi={fmtRat hi} hi_ceil6={fmtFixed6Ceil hi}"
      IO.println s!"  gap={fmtRat gap} gap_ceil6={fmtFixed6Ceil gap}"
      return 0
    | none =>
      IO.eprintln s!"REJECTED_LIMIT: {diagnoseFailure prob st kt lamL true}"
      return 1
  | "energy" =>
    let cert : MeshEnergyCert2D := ⟨st, kt⟩
    match checkMeshEnergy prob cert with
    | some (lo, hi) =>
      let gap := hi - lo
      IO.println s!"VERIFIED_ENERGY coarse_regions={nCoarse} stress_tris={nStTris} kin_tris={nKtTris}"
      IO.println s!"  lo={fmtRat lo} lo_floor6={fmtFixed6Floor lo}"
      IO.println s!"  hi={fmtRat hi} hi_ceil6={fmtFixed6Ceil hi}"
      IO.println s!"  gap={fmtRat gap} gap_ceil6={fmtFixed6Ceil gap}"
      return 0
    | none =>
      IO.eprintln s!"REJECTED_ENERGY: {diagnoseFailure prob st kt 0 false}"
      return 1
  | _ =>
    IO.eprintln s!"ERROR: unknown mode '{mode}', expected 'limit' or 'energy'"
    return 2

def main (args : List String) : IO UInt32 := do
  match args with
  | ["--self-test"] => runSelfTest
  | ["--problem", probPath, certPath] => verifyJsonFile (some probPath) certPath
  | ["--allow-embedded-problem", certPath] => verifyJsonFile none certPath
  | _ =>
    IO.eprintln "Usage:"
    IO.eprintln "  certcheckmesh2d --self-test"
    IO.eprintln "  certcheckmesh2d --problem <problem.json> <certificate.json>"
    IO.eprintln "  certcheckmesh2d --allow-embedded-problem <certificate.json>"
    return 2
