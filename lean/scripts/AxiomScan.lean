/-
Axiom audit run by `scripts/check-axioms.sh`, which replaces the `import` line below with
imports of the modules to audit (discovered from the file system).

Every constant declared in a directly imported module, or in a module nested under one, must
depend on no axiom outside Lean's standard three (`propext`, `Classical.choice`,
`Quot.sound`). That rejects `sorry`/`admit` (`sorryAx`), `native_decide` (an auxiliary axiom
per use; `Lean.ofReduceBool` in older Lean) and any user `axiom`. The audited modules must also
declare no `axiom`, no `unsafe` constant and no `@[implemented_by]`/`@[extern]`, which would swap
compiled code the kernel never checked into the certificate verifiers.

When `STRUCTLEAN_LIBS` is set (space-separated library names), the compiled `StructLean`
module must import each of them directly.
-/
import StructLean

open Lean Elab Command

run_cmd do
  let env ← getEnv
  let roots := env.imports.map (·.module) |>.filter (· != `Init)
  let allowed : Array Name := #[``propext, ``Classical.choice, ``Quot.sound]
  let mut problems : Array String := #[]
  if let some libs ← (IO.getEnv "STRUCTLEAN_LIBS" : IO _) then
    let required := libs.splitOn " " |>.filter (· != "") |>.map String.toName
    match env.getModuleIdx? `StructLean with
    | none => problems := problems.push "StructLean is not among the scanned modules"
    | some idx =>
      let imported := env.header.moduleData[idx.toNat]!.imports.map (·.module)
      for lib in required do
        unless imported.contains lib do
          problems := problems.push s!"StructLean does not import {lib}"
  let mut scanned := 0
  let mut theorems := 0
  for (name, ci) in env.constants.map₁.toList do
    let some idx := env.getModuleIdxFor? name | continue
    let some mod := env.header.moduleNames[idx.toNat]? | continue
    unless roots.any (·.isPrefixOf mod) do continue
    scanned := scanned + 1
    if ci matches .thmInfo _ then theorems := theorems + 1
    if ci matches .axiomInfo _ then
      problems := problems.push s!"{mod}: axiom declaration {name}"
    if ci.isUnsafe then
      problems := problems.push s!"{mod}: unsafe declaration {name}"
    if (Compiler.implementedByAttr.getParam? env name).isSome then
      problems := problems.push s!"{mod}: @[implemented_by] on {name}"
    if isExtern env name then
      problems := problems.push s!"{mod}: @[extern] on {name}"
    for ax in ← liftCoreM <| collectAxioms name do
      unless allowed.contains ax do
        problems := problems.push s!"{mod}: {name} depends on axiom {ax}"
  if scanned == 0 then
    throwError "axiom scan: no constants found in {roots}"
  if problems.isEmpty then
    logInfo m!"axiom scan ok: {scanned} constants ({theorems} theorems) in {roots.size} modules, \
      axioms ⊆ [propext, Classical.choice, Quot.sound], no axiom/unsafe/implemented_by/extern"
  else
    throwError m!"axiom scan failed:\n{String.intercalate "\n" problems.toList}"
