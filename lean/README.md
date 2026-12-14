# StructLean

Stabileo's Lean 4 library for structural mechanics, seismic engineering, limit analysis,
building-code verification, and certified numerical checkers. MIT-licensed.

- Lean `v4.34.1`, Mathlib `v4.34.1`
- 19 libraries, 915 `theorem` + 759 `lemma` (1,674 proved declarations), 115 modules, 63,687 lines
- 0 `sorry`; every constant depends only on `propext`, `Classical.choice` and `Quot.sound`
  (checked by [`scripts/check-axioms.sh`](scripts/check-axioms.sh) in CI)
- 11 compiled certificate verifiers (`lean_exe`)

## Use it from another Lake project

```toml
[[require]]
name = "structlean"
git = "https://github.com/lambdaclass/stabileo"
rev = "main"
subDir = "lean"
```

Your project must use the same toolchain (`leanprover/lean4:v4.34.1`). Then either import
everything or one library:

```lean
import StructLean
import FrictionalDuality
import ContinuumFEM
import CodeContradictions
import BuildingCodes
```

Pin `rev` to a commit for reproducible builds.

## Build and check

```bash
cd lean
lake exe cache get        # Mathlib oleans
lake build                # 19 libraries, StructLean, 11 verifiers
./scripts/check-axioms.sh # pins, targets, source scan, axiom scan of every constant
```

With the repository's Nix toolchain, from `lean/`:

```bash
nix develop ..#verify -c lake exe cache get
nix develop ..#verify -c lake build
nix develop ..#verify -c ./scripts/check-axioms.sh
```

`check-axioms.sh` fails if:

- `lean-toolchain` is not an exact release, or Mathlib's `rev` is not pinned in `lake-manifest.json`;
- a `.lean` file belongs to no target, a library is missing from `StructLean.lean`, or a target is
  missing from `defaultTargets`;
- source outside comments and strings contains `sorry`, `admit`, `native_decide`, `decide +native`,
  `axiom`, `implemented_by`, `extern`, `csimp`, `unsafe`, `ofReduceBool`, `ofReduceNat`,
  `trustCompiler` or `skipKernelTC`;
- any constant in any library module or verifier is an `axiom`, carries `@[implemented_by]` or
  `@[extern]`, or depends on an axiom other than the standard three
  ([`scripts/AxiomScan.lean`](scripts/AxiomScan.lean)). This catches `sorryAx` and the
  auxiliary axiom `native_decide` adds.

The verifiers run compiled code, so they also trust the Lean compiler and runtime. The absence of
`implemented_by` and `extern` means the compiled code is the code the theorems are about.

## Libraries

Counts as in [`research/papers/README.md`](../research/papers/README.md).

| Library | Topic | `theorem` | `lemma` | Total | Paper | DOI |
|---|---|---:|---:|---:|---|---|
| [`UnifiedContinuum`](UnifiedContinuum/) | 2D continuum energy and limit-load duality on unstructured meshes | 116 | 154 | 270 | portfolio | [10.5281/zenodo.24876554](https://doi.org/10.5281/zenodo.24876554) |
| [`ContinuumFEM`](ContinuumFEM/) | Prager–Synge error bounds, 2D/3D P2 Alfeld FEM, continuum limit analysis | 96 | 117 | 213 | 08 | [10.5281/zenodo.24876344](https://doi.org/10.5281/zenodo.24876344) |
| [`FrictionalDuality`](FrictionalDuality/) | Non-associative frictional limit analysis of rigid-block masonry | 41 | 106 | 147 | 10 | [10.5281/zenodo.24876353](https://doi.org/10.5281/zenodo.24876353) |
| [`FrictionIsolator`](FrictionIsolator/) | Minimum Arias intensity for friction-pendulum isolators | 41 | 94 | 135 | 07 | [10.5281/zenodo.24876341](https://doi.org/10.5281/zenodo.24876341) |
| [`SeismicJointSeparation`](SeismicJointSeparation/) | Sharp seismic separation bounds under a common response spectrum | 50 | 78 | 128 | 17 | [10.5281/zenodo.24876375](https://doi.org/10.5281/zenodo.24876375) |
| [`RockingOverturning`](RockingOverturning/) | Minimum Arias intensity for rocking-block overturning | 35 | 81 | 116 | 06 | [10.5281/zenodo.24876337](https://doi.org/10.5281/zenodo.24876337) |
| [`GeomechanicsLimit`](GeomechanicsLimit/) | Cohesive-frictional geomechanics limit analysis, Davis equivalence | 35 | 47 | 82 | 11 | [10.5281/zenodo.24876355](https://doi.org/10.5281/zenodo.24876355) |
| [`NoPreviewIsolation`](NoPreviewIsolation/) | Price of no preview in stroke-limited seismic isolation | 76 | 3 | 79 | 16 | [10.5281/zenodo.24876369](https://doi.org/10.5281/zenodo.24876369) |
| [`BuildingCodes`](BuildingCodes/) | Lineage of 69 building codes, engineering axioms (ASCE 7, ACI 318, AISC 360, EN 1992, TBDY, CIRSOC), implied reliability, unit conversions ([audit](../research/papers/building-codes/README.md)) | 71 | 0 | 71 | portfolio | [10.5281/zenodo.24876554](https://doi.org/10.5281/zenodo.24876554) |
| [`NonlinearPounding`](NonlinearPounding/) | Inelastic seismic pounding, play-operator difference bounds | 43 | 19 | 62 | 19 | [10.5281/zenodo.24876385](https://doi.org/10.5281/zenodo.24876385) |
| [`CodeContradictions`](CodeContradictions/) | Contradictions in 7 building codes (CIRSOC, AISC 360, ACI 318, Eurocodes 3 and 8) | 61 | 0 | 61 | portfolio | [10.5281/zenodo.24876554](https://doi.org/10.5281/zenodo.24876554) |
| [`RareGapBuckling`](RareGapBuckling/) | Rare-gap buckling of intermittently supported members | 52 | 6 | 58 | 14 | [10.5281/zenodo.24876362](https://doi.org/10.5281/zenodo.24876362) |
| [`TensegrityCables`](TensegrityCables/) | Tensegrity superstability and cable snap-back bounds | 33 | 20 | 53 | 13 | [10.5281/zenodo.24876360](https://doi.org/10.5281/zenodo.24876360) |
| [`BiaxialTorsion`](BiaxialTorsion/) | Biaxial yielding and diaphragm torsion energy bounds | 36 | 13 | 49 | 18 | [10.5281/zenodo.24876377](https://doi.org/10.5281/zenodo.24876377) |
| [`SpectralLoadCapacity`](SpectralLoadCapacity/) | What a vibration spectrum certifies about static load capacity | 38 | 3 | 41 | 15 | [10.5281/zenodo.24876365](https://doi.org/10.5281/zenodo.24876365) |
| [`CertifiedTrussOpt`](CertifiedTrussOpt/) | Minimum-weight truss optimization with Euler buckling | 28 | 13 | 41 | 12 | [10.5281/zenodo.24876358](https://doi.org/10.5281/zenodo.24876358) |
| [`StochasticFragility`](StochasticFragility/) | Non-asymptotic fragility and collapse-risk bounds | 35 | 4 | 39 | 09 | [10.5281/zenodo.24876348](https://doi.org/10.5281/zenodo.24876348) |
| [`FirstYieldCollapseClock`](FirstYieldCollapseClock/) | First-yield collapse exponent in elastoplastic P-Δ oscillators | 21 | 0 | 21 | 01 | [10.5281/zenodo.24876304](https://doi.org/10.5281/zenodo.24876304) |
| [`BiaxialCollapse`](BiaxialCollapse/) | Sharp Lp yield law for biaxial collapse | 7 | 1 | 8 | portfolio | [10.5281/zenodo.24876554](https://doi.org/10.5281/zenodo.24876554) |
| **Total** | | **915** | **759** | **1,674** | | |

"portfolio" is the full v8.3.0 archive; every paper also has its own record in
[`ZENODO_DOIS.json`](../research/papers/ZENODO_DOIS.json).

## Certificate verifiers

Each reads a JSON certificate and runs a checker proved sound in the library it imports:
`lake exe <name> [args]` or `.lake/build/bin/<name>`.

| Executable | Source | Checks |
|---|---|---|
| `certcheck` | [`CertCheck.lean`](CertCheck.lean) | planar rigid-block masonry (`FrictionalDuality`) |
| `certcheck3d` | [`CertCheck3D.lean`](CertCheck3D.lean) | 3D rigid-block masonry (`FrictionalDuality`) |
| `certcheckgeo` | [`CertCheckGeo.lean`](CertCheckGeo.lean) | cohesive-frictional geomechanics (`GeomechanicsLimit`) |
| `certchecktruss` | [`CertCheckTruss.lean`](CertCheckTruss.lean) | truss buckling and topology (`CertifiedTrussOpt`) |
| `certchecktensegrity` | [`CertCheckTensegrity.lean`](CertCheckTensegrity.lean) | tensegrity superstability (`TensegrityCables`) |
| `certcheckfem` | [`CertCheckFEM.lean`](CertCheckFEM.lean) | 2D P2 Prager–Synge bounds, exact rationals (`ContinuumFEM`) |
| `certcheckfem_fast` | [`CertCheckFEMFast.lean`](CertCheckFEMFast.lean) | 2D FEM, outward-rounded intervals (`ContinuumFEM`) |
| `certcheckfem3d` | [`CertCheckFEM3D.lean`](CertCheckFEM3D.lean) | 3D tetrahedral FEM, outward-rounded intervals (`ContinuumFEM`) |
| `certcheckfem3d_p2` | [`CertCheckFEM3DP2.lean`](CertCheckFEM3DP2.lean) | 3D P2 Alfeld FEM, exact rationals and intervals (`ContinuumFEM`) |
| `certchecklimit` | [`CertCheckLimit.lean`](CertCheckLimit.lean) | 2D/3D continuum static limit analysis (`ContinuumFEM`) |
| `certcheckmesh2d` | [`CertCheckMesh2D.lean`](CertCheckMesh2D.lean) | unstructured 2D continuum meshes (`UnifiedContinuum`) |

Each verifier defines its own `main`, so import at most one `CertCheck*` module per file.

## Related

- [`../verify/`](../verify/): soundness proofs (`Certify`) of the certificates Stabileo's Rust
  solver emits. A separate Lake package with its own CI.
- [`../research/papers/`](../research/papers/): manuscripts (PDF, Typst, LaTeX), Zenodo DOIs,
  OpenTimestamps proofs, and the non-Lean simulation and verification scripts.
- [`structlean/`](structlean/): the StructLean theorem benchmark. For contributors:
  [`THEOREM_CATALOG.md`](structlean/THEOREM_CATALOG.md) and
  [`OPEN_PROBLEMS.md`](structlean/OPEN_PROBLEMS.md).

## License

[MIT](LICENSE).
