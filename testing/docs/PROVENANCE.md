# Re-check prompt, provenance and reproducibility

Roadmap: "Trust and verification backlog", items 11 and 12 ([testing/ROADMAP.md](../ROADMAP.md#trust-and-verification-backlog)).

## Registry of result-affecting changes

`web/src/lib/provenance/result-changes/` lists every change that makes the same saved model
give different numbers. Each entry has:

| field | meaning |
|---|---|
| `id` | stable identifier |
| `resultsVersion` | the results version that introduced it (an integer, not the app version) |
| `date`, `prs` | when it reached main, and the pull requests |
| `area` | `analysis`, `design` or `loads` |
| `when` | which models it concerns, in feature ids (`any`: one of; `all`: each of; `allOf`: groups that must all hold) |
| `scope`, `examples` | optional: `scope: "examples"` with the ids of the bundled examples it changed, and no `when` or `quantities`, when only example inputs changed and a saved model gives the same numbers. It is never shown on opening a project; the snapshot gate accepts it only for snapshots of the listed examples, only when each listed example's fixture changed its model inputs (names and descriptions aside), and only when both engines agree on both fixtures: this build, solving each explained example from its fixture at the base, gives the base snapshot's numbers, and the base's engine, solving it from its new fixture, gives the committed numbers (`examples-equivalence.test.ts`, run by `gate.mjs` in this checkout and in a checkout of the base, both with this build's comparison harness). Where an entry with `when` added by the same pull request holds for the fixture solved and declares a value, that value may differ in the proof: saved models are told of it by that entry. Otherwise the engine moved them too, and the change needs an entry with `when` |
| `quantities` | optional: the solve results it can move, `*` (every result value), `solve.ok`, `errorCodes`, `unstableCombinations`, a collection (`reactions`) or one field (`quadStresses.sigmaXx`). `*` does not cover a refusal (`solve.ok`), a new error (`errorCodes`) or a newly unstable combination (`unstableCombinations`): each must be named. The legacy-projects test (#718) accepts a difference in an old project file (a value changed, no longer produced, or newly produced) only in values an applicable entry declares; without it, the entry explains none. That test alone also takes two values of a reaction force component as the same zero when both are within 1e-12 of that node's reaction force, because round-off in a component statics makes zero moves between releases (v0.2.0's truss reactions); every other quantity is compared by the gate's rule (`web/src/lib/legacy-projects/vector-floor.ts`); the snapshot gate does not |
| `title`, `explanation` | what to tell the engineer, in each of the app's six languages: `en`, `es`, `pt`, `de`, `fr` and `tr` |
| `changelog` | a file and one of its headings (checked by `registry.test.ts`) |

A numerical quantity may instead be an object with `quantity`, `before` and `after`.
The two fingerprints are SHA-256 hashes of the complete gated legacy response:
JSON-encoded `[key, value]` entries sorted by key, including model counts and derived
error codes, excluding report-only diagnostics and refusal wording. Such an object
explains its named collection or field only when both complete responses match
exactly. Missing comparison context or a non-finite numerical response matches no scoped quantity. Wildcard and solve
outcome objects are rejected. This permits a measured numerical correction without
excusing a fabricated value, even in that same project. The snapshot gate has no
legacy response fingerprint context and accepts no such numerical object. Record
the source files, fingerprints and measured quantities in the change's evidence.
No comparison tolerance or historical corpus value is changed by this mechanism.

Feature ids are defined in `web/src/lib/provenance/model-features.ts`, read from the saved
snapshot. Nonempty `designData.site.phases` produces both `stagedConstruction`
and `pathAnalysis` through one shared check; absent or empty phases produce neither.
Manually entered advanced-panel stages and their results are transient and do not replace saved base results. Staged-only numerical
entries name `stages` and `finalResults`, so they cannot excuse changes to base
linear forces or displacements. When in doubt a feature counts as present: a false "present" shows one notice too many,
a false "absent" hides a change that moved the engineer's numbers. In particular, a steel code
not bound to another code counts as CIRSOC 301, an unbound concrete code as CIRSOC 201, and
analyses a project's stamp does not record count as run. A stamp lists the analyses it knows
the runs of (`recorded`): since #1658 the PRO advanced panel's time history, nonlinear, harmonic
and SSI runs report themselves, and a project begun since lists every analysis. A stamp without
`recorded` was written before, and for it those four always count as run. A solve in another
build adds the analysis it ran and drops from `recorded` those the previous stamp listed as run,
so an analysis that ran under an earlier stamp never reads as not run. An advanced-panel run whose
result is refused is not recorded.

**Adding a change**: add one file, `result-changes/<id>.json`, with no `resultsVersion`
([its README](../../web/src/lib/provenance/result-changes/README.md)). The versions numbered by hand are
frozen in `result-changes/numbered.json`. Each later merge to main that adds entry files takes
the next version, in main's merge order: `web/scripts/result-changes/registry.mjs` reads it from
the first-parent history of the commit being built. Changes merged together share a version.
A version on main is deployed and stamps what it solves, so an entry can never join a version
already on main. Under this rule it can't: a version is given when its merge lands. Two pull
requests that each add a file don't conflict, and the merge queue can land them in one run. A
build without the history fails rather than guess (CI checks out the whole history; Docker
reads `web/.result-change-order.json` from `make result-changes.order`). `registry.test.ts`
fails on unknown features, missing translations or a heading that doesn't exist.
`results-version.test.ts` pins the frozen versions' entries.

The results snapshot gate also compares the registry with its base commit, even when no
snapshot changes. It fails a pull request that adds to `numbered.json`, gives a new entry a
version, or removes, renames or changes an entry already on main. Only its wording (`title`,
`explanation`, `changelog`) may change. Before this (until November 2026), each pull request
picked `currentResultsVersion + 1` by hand. It renumbered whenever another one landed first,
and every results-changing pull request conflicted with every other.

The registry is seeded with every behaviour change of the October 2026 safety wave
(`docs/MERGE_PLAN_SAFETY_WAVE.md` section 3) and the earlier BREAKING entries of `CHANGELOG.md`,
all at results version 1 (#328, 2026-10-21). Version 2 holds the fixes merged with 0.3.0 after
that (SA-2026-013 to 017 and 019) and the first entries taken under the rule above (the free-roof
wind minimum and the earth-pressure dead load, #581 and #593); version 3, the column moment sign
(SA-2026-023) and design on unfactored results (SA-2026-024), merged together (#590, #588);
version 4, the design chain (`docs/results-changes/2026-10-design-chain.md`): #460 and #461
reached main without entries and their builds stamped 3, so their changes are told at 4 with
those of #462–#475, which entered with the design switch (#624) in one merge.

## Known wrong-result advisories (#1622)

`web/src/lib/provenance/advisories.ts` lists the bugs known to have given wrong results, each with
its issue or advisory, the affected feature (`when`, any one of its conditions) and the affected
results versions: from the version of the result change that introduced the bug
(`introducedBy`, or every earlier version when null) up to, not including, the version of the
change that fixed it (`fixedBy`). The range is read from the registry, never written as numbers,
and `advisories.test.ts` fails on an id it does not hold. A project opened with a stamp in that
range, whose model uses the feature, lists the advisory in the re-check notice, and the
stale strip names it until the model is solved again in this build. An advisory
about one analysis (`analysis`) stays up until that analysis is run again, not on a static solve
alone; when the stamp does not record that analysis, it says the results may be affected if the
analysis was used (`ifUsed`).

| Advisory | Feature | Introduced by | Fixed by | Source |
|---|---|---|---|---|
| SA-2026-046 (#1587) | harmonic analysis | `harmonic-modal-residual-checked` (#1423) | `harmonic-modal-or-direct-per-frequency` (#1587) | `docs/advisories/SA-2026-046-harmonic-modal-or-direct-per-load.md` |
| #1569 | frame members with shear areas, or a thermal load on a frame member with a release | every earlier version | `span-check-shear-thermal` (#1593) | `testing/docs/CONTAINMENT.md`, row #1569 |

## CIRSOC 301 Qa ≤ 0 refused (PR #1246, issue #467)

Results version 12, after #1237's 11, registers `cirsoc301-q-nonpositive-refused`: a CIRSOC 301 compression member whose §E.7
reduction gave Qa ≤ 0, or whose Fcr exceeded Fy, is held instead of passed above its squash load
(SA-2026-030). The same entry covers the CHS Q of E.7.2(c), now capped at 1: round tubes with
D/t just above 0.11·E/Fy, consistent ones included, lose up to 1.2 % of compression capacity.
Other consistent sections give the same numbers.

## Dynamics: time history from a consistent start, modal refuses mechanisms (PR #1247, issues #760, #338)

Results version 13, after #1246's 12, registers `time-history-massless-start`: a time-history force already on at t = 0 on a
massless direction now enters the initial state, so the response near such a node changes
(SA-2026-031); and `modal-mechanism-refused`: a modal analysis whose zero or negative ω² modes move mass refuses
instead of dropping them, and reports those that move none (SA-2026-032). A time history whose
massless directions carry no load at t = 0 keeps its displacements when undamped, but its
massless accelerations now start consistent instead of zero (with damping that also changes the
displacements that follow); and it can now refuse: a
massless part with no stiffness, or a singular mass whose null direction mixes several DOFs (it
used to divide by the diagonal of M). Those refusals can hit any time history, ground motion
included, and so can #1239's Rayleigh fix, which turns runs that were not finite into numbers; the
registry entry therefore flags every saved model with a time history (`timeHistorySpec`).

## Generated area loads under low roof structure (PR #1253, after #1076)

Results version 20 (the next free version when this was marked ready: 15 is #1372's, 16–19 are
held by #1326, #1328, #1319 and #1321) registers
`generated-area-loads-headroom`: the load generator no longer leaves out a panel's area loads when
low roof structure stands over only part of it, and counts trusses as roof structure
(SA-2026-033). It concerns models whose loads came from the generator (`generatedLoads`); saved
loads change only when generated again.
## Shell figures paint the screen's field (PR #1255, review of #1077)

Results version 21 (the next free version when this was marked ready) registers `shell-figures-paint-the-screen-field`: exported shell result figures paint
the contour field the screen shows (nodal averages within the chosen domain, face, typed range and
bands) instead of one centre value per element over its own range, so their colours, scale and
peak label change. Solver results are unchanged.

## Solid-shell local stress axes (PR #814, issue #757)

Results version 5 registers `solid-shell-local-stress-axes`. The frame definition,
justification and affected quantities are in
[the results change note](../../docs/results-changes/2026-10-solid-shell-stress-axes.md).
The review follow-up changes tests, release gates and documentation only; it introduces no further
numerical change. Analytical membrane patches cover local e1 along global Z
(σ11 = N/A = 500 kN/m²) and compound X/Y rotation with
(σ11, σ22, τ12) = (700, −200, 150) kN/m². Their affine displacement fields
come from isotropic compliance, independently of the recovery projection.
The aligned X–Y regression compares all four values with `to_bits()` against
the original global-component formula. Bit identity applies when the local axes
align with global X/Y; skewed or in-plane-rotated elements use local components.

Verification on 2026-10-29: the `shells` target passes all 132 tests and release
`validation` passes all 4,763 tests. In an isolated copy, replacing only
`let sigma_xx = project(e1, e1)` with `let sigma_xx = stress[0]` fails both
new analytical tests while the five original frame regressions still pass.
The unmodified implementation passes all seven. The WASM results suite passes
all 41 tests and the snapshot gate reports no committed result changes. The web
unit suite passes 15,706 tests (14 skipped), including regressions for colliding
results versions and missing or renumbered released entries; the web typecheck and guarded Svelte
checks pass against their existing baselines. The changelog check passes.

## Column design axes (PR #1233, issue #532)

Results version 7 registers `cirsoc201-column-design-axes` (SA-2026-029): the CIRSOC 201 column
check bends each moment over its own depth. Version 6 is #817's buckling certificate, which lands
first.

## Governing value and 2D envelope at the true peak (issue #1389)

`governing-envelope-true-peak` (results version 26, the next free version when this was marked
ready): `governingMagnitude2D` reads each diagram's true peak (`peakAlong`), and the engine's
2D envelope adds each combination's peak stations to its grid
(`diagram_peak_stations_2d`), so `governing-envelope.test.ts` still finds the governing value of
every member equal to its envelope peak. What moves is in
[the results change note](../../docs/results-changes/2026-11-governing-true-peak.md).
## Basic course units return (PRs #1304–#1306)

The course stack registers again, one results version per pull request, the three changes that
version 15 withdrew: `basic-influence-line-moment-sign-returns` (#1304),
`basic-second-order-split-members-returns` (#1305) and
`basic-plastic-closes-unloading-hinges-returns` (#1306). What moves is in
[the results change note](../../docs/results-changes/2026-11-basic-course-returns.md).
`provenance/__tests__/basic-course-returns.test.ts` checks which a Basic frame stamped before each is
told. They are results versions 27, 28 and 29, the next free numbers when the stack was marked ready.

## Results snapshot gate

A pull request that changes any result must say so (#716; #461 changed steel verdicts and no
check noticed). A reference corpus (`web/src/lib/results-snapshot/corpus.ts`) is solved
on every pull request and in the merge queue, and compared with its committed snapshots in
`web/results-snapshots/` (one file per case).

**What a case runs.** The project is opened as the app opens it (`modelStore.loadExample`, or a
`.ded` through `deserializeProject`) in its workspace (Basic 2D, Basic 3D or PRO) and solved by
`solveNow` (`actions/solve.ts`), the entry point Calcular, Enter and the ribbon land on, so the
numbers are those after the TypeScript finishing path (`solve-finish.ts`, `solver-service.ts`,
self-weight and combination rules, the results-store publish), not the engine's raw output. With
PRO's design on it then runs the CIRSOC 201 code check (`designRunStore.runCodeCheck`), the
CIRSOC 301 steel check (`runSteelCheck`) and the footing run, and records each member's verdict as
the design table reads it (`verificationStore.memberVerdict`, `getDisplayRatio`); with advanced
analyses, P-Δ, modal, spectral and buckling with the Advanced tab's inputs. Recorded: displacements,
reactions, member forces, shell stresses, per case and per combination; the combinations'
envelope (each diagram's maximum and minimum at every station, the max-abs results) and the
combination that governs each member's every component anywhere along it, recorded with every combination that ties
with it and the one the app named (1.2D + L + E and 0.9D + E give exactly the same lateral moment,
and the app names whichever it met first); equilibrium flags and the
warning/error diagnostic codes; design verdicts, holds, ratios, required steel, steel limit
states, footing checks; and every refusal with its reason (in English).

**Corpus.** Basic 2D: beams, frames, trusses, hinges, an arch, springs, thermal load, settlement,
CIRSOC load cases and combinations, a seismic case, and a mechanism that must be refused. Basic
3D: frame, space truss, torsion, grillage, braced tower, hinged arch, a building with combinations,
a 2D example in 3D. PRO: membrane shells, slab and wall shells, a mat, P-Δ/modal/spectral/buckling
on two frames. Design: CIRSOC 201 on five RC models (shear row 2, a seismic case, 12
combinations), CIRSOC 301 on three steel models, and an isolated footing on a soil profile. Left
out: the large showcase models (stadiums, towers, bridges, CAD imports, the 408-member flagship),
which run the same paths at a size that would make the snapshot megabytes and the job minutes; the
Basic 2D advanced toolbar; moving loads, time history and the nonlinear analyses; auto-design (a
search with a wall-clock cap, whose answer depends on the machine). The whole corpus runs in about
10 s.

**Tolerance.** Two numbers of one quantity are the same result when
`|a − b| ≤ 1e-6·max(|a|, |b|) + 1e-7·peak`, `peak` being the largest magnitude of that quantity
in the case. One part per million is a thousand times tighter than any engineering difference
(a code's rounding, a 0.1 % load factor); 1e-7 of the peak absorbs values that should be zero and
come out as round-off. The WASM build is bit-for-bit deterministic, so the same build reproduces
the snapshot exactly; what the tolerance absorbs is a refactor that reorders floating-point
operations, whose error is about κ·ε ≈ 1e-8 of the peak on these models (κ up to ~1e8). Strings
and booleans (verdicts, refusals) compare exactly. Not recorded: timings, the build that ran,
residual magnitudes (their pass/fail flags are), the id at which an extreme occurs (a tie on a
symmetric model), mode shapes, and the worked
explanation text of the checks (their numbers are recorded as numbers). The rule is in
`web/scripts/results-snapshot/compare.mjs`, shared by the test and the gate. A spectral mode's
participation factor and modal force carry the arbitrary sign of their eigenvector: they are
stored and compared as magnitudes (`SIGN_FREE`), so a flipped eigenvector is not a change and a
changed magnitude is.

**The gate.** Two steps of the `Results Snapshot` job, required through CI OK:

1. `make test.web.results`: the corpus must give the committed snapshots; a difference fails
   with each moved value, before → after, and the percentage.
2. `make check.results-snapshot-gate BASE=<base>` (pull requests and the merge queue): if the
   pull request changes or deletes a committed snapshot (beyond the tolerance), it must also add
   an entry file to `result-changes/` (a change id the base does not have) and a `changelog.d/`
   fragment under `### BREAKING (results)`. A value that moved, disappeared, or is newly produced
   in an existing snapshot (another combination, mode, member result or limit state) is a change;
   so is a deleted snapshot. Only a new snapshot file, a new corpus case, is coverage. When the
   harness itself starts recording more, the snapshot `FORMAT` (`compare.mjs`) is bumped in the
   same pull request, and the values it adds are not changes; values that moved or disappeared
   still are.

The corpus, the snapshot files and the group entry points (`__tests__/snapshot-<group>.test.ts`)
match one to one (`results-snapshot/coverage.ts`, `coverage.test.ts`): removing a case fails until
its snapshot is deleted, and the gate counts the deletion; a snapshot no case owns, a case without
a snapshot, or a group without its entry point fails too.

**A deliberate change**: `make snapshots-update` (or `cd web && npm run snapshots:update`)
rewrites the snapshots, keeping every value still within the tolerance as committed so the diff
is only what moved; then add the registry entry ("Adding a change" above) and the fragment.
Adding a case: add it to `corpus.ts` and run the same command.

The negative case (#451) is `results-snapshot/__tests__/negative.test.ts`: a 1 % change to a
corpus case is reported value by value, and the gate fails it without a registry entry, with only
a fragment, or with a fragment in another section, and passes it with both; a change to one
envelope value alone fails it too. `web/scripts/__tests__/results-snapshot.test.ts` covers the
tolerance, a newly produced value, the eigenvector sign, the format bump and the decision;
`coverage.test.ts` a removed case and an orphaned snapshot.

In Node the worker pool is not available and the combinations are solved by the sequential
fallback (`solveCombinations3DParallel`), on the same WASM bytes as the workers.

## Solve stamps and the re-check prompt

Every project snapshot carries `solvedWith` (`provenance/solve-stamp.ts`): results version,
results schema version, app version, web commit, engine version, WASM hash, solve time and the
analyses run. It rides on the snapshot, so `.ded`, session files, autosave and tabs all carry it.
It is adopted on open (never by undo) and replaced by every solve. A new project gets the current
version. A project without a stamp (saved before stamps existed) reads as version 0.

On opening a project (`.ded`, tab, autosave, share link: `onProjectOpened` in `store/file.ts`),
`store/recheck.svelte.ts` lists the registered changes after its version that concern its features.
If there are any:

- a strip over the model says so, and nothing covers the project. "What changed" opens the list
  (title, explanation in the reader's language, link to the write-up), which closes with its
  button, Escape or a click outside. The strip can be closed for that project and session. After
  a solve in this build it stays, as a note of what the project came through, until it is read or
  closed;
- the results are **stale** until the model is solved again in this build: the strip says so, and
  every report, workbook and CSV prints a STALE warning in its provenance;
- "Re-run analysis and design" runs the manual solve, then (PRO) the RC code check over the
  provided reinforcement. It does not auto-design, which would overwrite reinforcement the
  engineer chose.

Closing the list, or the strip once solved again, acknowledges it: per stamp and set of changes,
remembered in that browser. A stale project shows its strip again each time it is opened.
A project solved with a newer version than the build opening it is flagged as `newer`.

A change whose condition names `generatedLoads` concerns a project until its loads are generated
again, not until it is solved again: solving does not change saved loads. Applying a load plan
records the results version in `designData.loadBasis.resultsVersion`. A project whose load basis
lacks it counts as generated with version 0, and a load basis alone makes a model `generatedLoads`,
so a plan that wrote no loads is still covered. Loads tagged by the load plan with no load basis also
count as generated with version 0. Loads from the stair and architecture generators (`stair:`, `arch:`)
are not `generatedLoads`.

## Provenance of results and reports

`provenance/result-provenance.ts` (pure) and `store/result-provenance.ts` (gathered from the live
stores) build the record printed by the calc report, the PRO report, the workbook cover and the
CSV export:

| field | |
|---|---|
| `appVersion`, `commit` | web build (`vite.config.ts`) |
| `engineVersion`, `engineCommit` | the engine's `engine_build_info()` |
| `wasmHash` | SHA-256 of the WASM bytes the app initialised (the worker pool runs the same bytes) |
| `resultsVersion`, `resultsSchemaVersion` | registry version |
| `modelHash` | SHA-256 of the exact canonical JSON of the model, without what cannot move a number (name, title block, notes, views, grid, export record, stamps, revision counters, detailing drawings) |
| `settings`, `settingsHash` | workspace, self-weight and its case, axis convention, drawing plane |
| `scope`, `resultsHash`, `baseResultsHash` | the result shown and the base solve, timings excluded |
| `baseSolveMethod` | `direct` for an all-loads solve, `case-superposition` for a base result assembled from case solves; reproduction preserves this arithmetic |
| `analysisInputHash` | independent analysis inputs, where present; a moving-load sweep includes its unloaded solver model, paths, trains and position step |
| `engineInputSha256`, `engineResultsSha256` | the engine's own hashes of the base linear solve (`engine/src/reproduce.rs`), computed as a worker job once per base solve and cached (`ensureEngineHashes`); building a record never solves, exports await the job. With combinations, live calc puts the base result together from the case solves; the engine hashes are then of a direct single solve of the same model (`linearSolveInput3D`), which is what the CLI reproduces |
| `certificates` | status and hash of the certificate of the result the record names (base solve, case, combination or envelope: `certificateStore.forScope`), where certified |
| `stale`, `solvedWith` | see above |

Hashes are SHA-256 of canonical JSON that keeps every bit (`provenance/exact-hash.ts`): keys sorted,
numbers in their shortest round-trip form, `-0`, `NaN` and infinities spelled out.

An async export (calc report, PRO report, workbook, CSV zip) captures what it is taken from
when it starts (model version and content hash, results on screen, base solve, scope, solve
stamp) and checks it again after the engine hashes are awaited (`provenanceForExport`). If the
project moved meanwhile (an edit, another project, another solve or view), nothing is exported
and the reader is told to export again: a report never carries one state's numbers under
another state's provenance.

The moving-load panel captures its model and settings before the sweep, then hashes the resulting
envelope. Its CSV uses that record, with `scopeRef: { kind: "other", label: "moving-load envelope" }`,
no static base-result hash, engine hashes, certificates or solve stamp. A project or settings edit
marks the export STALE while preserving the model and settings actually used. Static reproduction
cannot replay a sweep and reports an incomplete comparison.

The HTML reports embed the record as `<script type="application/json" id="stabileo-provenance">`.

## Reproducing a report

- **App**: Project → "Reproduce from provenance…" (Básico project panel, PRO Project tab). Paste
  the report's block or load the saved report. The open project is solved again and its model,
  settings and results hashes are compared; a differing build is named, since a difference may be
  a registered change rather than a defect. The record names the result the report showed
  (`scopeRef`: base solve, case, combination, envelope, or `other` for an advanced analysis on
  screen), and the re-run recomputes exactly that result, whatever the screen now shows. The
  verdict is `reproduced` only when every hash the report claims was recomputed and matches;
  `differs` when one does not; `incomplete` when one could not be recomputed (a named envelope not
  on screen, an advanced analysis, a combination or case that does not exist, a record written
  before scopes were recorded). Incomplete is never shown as success.
  Every hash the record claims is compared, not a fixed list: model, settings, base and shown
  results, the engine's input and result hashes, each certificate (one still being computed
  counts as missing), and any other `…Hash` / `…Sha256` field, so a field added later cannot be
  silently ignored. Only `wasmHash` names the build rather than the answer: a different build is
  reported beside the verdict, not counted as a difference.
  For records carrying `baseSolveMethod`, the re-run uses the original direct or case-summed
  computation. This matters even for linear models: the two paths can differ in their last bits
  and result diagnostics. Older records without that field retain the global solve's default.

Every export opens its provenance with a status line (`provenanceTextLines`): STALE when the
project's results predate registered changes, else current. The calc and PRO reports (HTML, and
so their print/PDF view), the CSV and the workbook cover all print it. "Download solver input" saves the base solve's engine
  input.
- **CLI**: `cargo run --release --example reproduce -- solver-input-3d.json --expect-input <engineInputSha256> --expect-results <engineResultsSha256>`
  solves twice natively, checks the run is deterministic and that both hashes match; exit 1 otherwise.

## Determinism

The same model solved twice, and on the worker vs the main thread, must give bit-identical
results. Tests: `engine/tests/determinism.rs` (random 2D/3D models, with constraints, and modal,
buckling and P-Delta: each JSON parsed six times and solved, results compared as text),
`web/src/lib/store/__tests__/result-provenance.test.ts` (two solves in the app, engine hashes),
`web/e2e/recheck-provenance.spec.ts` (worker vs main thread, reproduce dialog).

Findings (all fixed on this branch; before the fix two solves of the same model in one app session
could differ):

- **Solver inputs iterated in random order.** Inputs keep nodes, elements, supports, plates, …
  in `HashMap<String, _>`, and every `HashMap` gets its own random hash keys, so the same JSON
  parsed twice iterates in two orders. The 3D dense/sparse assemblers already sorted elements by id,
  but the 2D assemblers, the load and support loops and most other analyses did not: 2D
  displacements differed in the last bits from one solve to the next, and 3D plate stresses came
  out in a different order. Every loop over an input map now goes through
  `crate::ordered::values` (key order), 587 sites engine-wide.
- **Equilibrium sums** (`equilibrium.appliedForceSum`, `reactionForceSum`) iterated
  `DofNumbering::map`, a `HashMap`; they now use `DofNumbering::entries_by_dof()`.
- **Inclined-support triplets** were emitted from `HashMap`s of cross terms; the sparse CSC
  conversion sums duplicate triplets in emission order, so models with inclined supports solved
  differently in the last bits. Now emitted in key order (`crate::ordered::entries`).
- **Diagnostic order**: truss-only node warnings, conflicting-constraint warnings and the
  rigid-body-mode warnings came out in hash order; now in id order.

Rule: a loop over a `HashMap`/`HashSet` whose order reaches a floating-point sum, a triplet list
or an output list must iterate `crate::ordered::{values, entries, members}`.
`tests/determinism.rs` catches a regression on random models.

- Parallel assembly (`rayon`, the `parallel` feature) is not compiled into the WASM build, so the
  app has no parallel reductions; the worker and the main thread run the same single-threaded
  binary.
- Native vs WASM: on the braced 3D frame of `result-provenance.test.ts`, the native CLI reproduced
  the browser's engine input and result hashes bit for bit. Transcendental functions come from the
  platform's math library natively and from Rust's own in WASM, so a model whose assembly uses them
  in a way the two libraries round differently could still differ in the last bit between the CLI
  and the browser; the in-app reproduce compares WASM against WASM.
