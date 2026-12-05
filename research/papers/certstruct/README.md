# `certstruct` v0.5.0 — Zero-Trust Structural Certificate Verifier CLI & Python SDK

**`certstruct`** is a zero-dependency pure-Python 3 CLI and SDK dispatching all **10 compiled native Lean 4 certificate verifiers** (including `certcheckfem3d_p2 --instance` for unstructured 3D $P_2$ Alfeld continuum FEM and `certchecklimit --instance` for exact-$\mathbb{Q}$ 2D/3D continuum static limit analysis) and evaluating the analytical bounds from the focused 4-pillar `research-structural-engineering` repository by **Federico Carrone, Bautista Chesta, and Diego Kingston**.

- **Zero heavy dependencies**: pure Python 3 standard library (`math`, `json`, `argparse`, `subprocess`, `pathlib`, `dataclasses`).
- **Zero-trust certificate dispatch**: `certstruct verify` (plus dedicated aliases `verify-fem`, `verify-fem-fast`, `verify-fem-3d`, `verify-fem-3d-p2`, `verify-limit`, with optional `--instance <instance.json>`) never validates mathematical certificates in Python; it reads only the JSON `format` header, locates the compiled Lean 4 binary (`certcheck`, `certcheck3d`, `certcheckgeo`, `certchecktruss`, `certchecktensegrity`, `certcheckfem`, `certcheckfem_fast`, `certcheckfem3d`, `certcheckfem3d_p2`, `certchecklimit`), executes it as an isolated subprocess, and returns Lean's exact verdict.
- **Explicit formal provenance**: every output cites its exact Lean 4 `theorem_name`, `lean_module`, `paper_ref`, and axiom footprint (`Classical.choice`, `Quot.sound`, `propext` — zero `sorry`).

---

## Supported Compiled Lean 4 Certificate Formats (10 Binaries)

| Format Header | Compiled Lean 4 Binary | Lean Soundness Theorem | Domain |
|---|---|---|---|
| `continuum-fem-cert.v1` | `certcheckfem` | `ContinuumFEM.checkFEMCertRat_sound` | Paper 8 — Exact-$\mathbb{Q}$ 2D $P_2$ Continuum FEM |
| `continuum-fem-fast2d.v1` | `certcheckfem_fast` | `ContinuumFEM.checkFEMFast2D_sound` | Paper 8 — Bounded-Bit Interval 2D $P_2$ Continuum FEM |
| `continuum-fem-3d.v1` | `certcheckfem3d` | `ContinuumFEM.checkFEMFast3D_sound` | Paper 8 — 3D Tetrahedral $P_1$ Continuum FEM |
| `continuum-fem-3d-p2.v1` | `certcheckfem3d_p2` | `ContinuumFEM.checkFEM3DP2Hybrid_sound` / `checkFEM3DP2WithInstance_sound` | Paper 8 — Unstructured 3D $P_2$ Alfeld $H(\mathrm{div})$ FEM (`--instance`) |
| `continuum-limit.v1` | `certchecklimit` | `ContinuumFEM.checkLimitCert2DRat_sound` / `checkLimitCert3DRat_sound` (`*WithInstance_sound`) | Paper 8 — Exact-$\mathbb{Q}$ 2D & 3D Continuum Static Limit Analysis (`--instance`) |
| `frictional-cert.v1` | `certcheck` | `FrictionalDuality.checkTreeRat_sound` | Paper 10 — 2D Frictional Limit Analysis |
| `frictional-cert-3d.v1` | `certcheck3d` | `FrictionalDuality3D.checkCert3DRat_sound` | Paper 10 — 3D Masonry Limit Analysis |
| `geomechanics-cert.v1` | `certcheckgeo` | `GeomechanicsLimit.checkGeoTreeRat_sound` | Paper 11 — Non-Associative Geomechanics |
| `truss-cert.v1` | `certchecktruss` | `CertifiedTrussOpt.checkTrussCertRat_sound` / `checkKirschCertRat_sound` | Paper 12 — Certified Truss Optimization |
| `tensegrity-cert.v1` | `certchecktensegrity` | `TensegrityCables.checkFreeSuperstabilityRat_sound` / `checkAnchoredTensegrityRat_sound` | Paper 13 — 3D Tensegrity Superstability |

---

## Quickstart CLI Examples

```bash
# Zero-trust compiled Lean 4 verification (auto-dispatches by JSON format)
PYTHONPATH=certstruct python3 -m certstruct verify papers/tier-a/10-frictional-limit-analysis/certificates/arch_8v_mu_0.40.json
PYTHONPATH=certstruct python3 -m certstruct verify-fem papers/tier-a/08-continuum-fem-prager-synge/certificates/cantilever_end_shear.json
PYTHONPATH=certstruct python3 -m certstruct verify-fem-fast papers/tier-a/08-continuum-fem-prager-synge/certificates_fast2d/cantilever_fast2d_256.json
PYTHONPATH=certstruct python3 -m certstruct verify-fem-3d papers/tier-a/08-continuum-fem-prager-synge/certificates_3d/patch3d_triaxial_exact.json
PYTHONPATH=certstruct python3 -m certstruct verify-fem-3d-p2 \
  --instance papers/tier-a/08-continuum-fem-prager-synge/certificates_3d_p2/cantilever_3d_p2_1296.instance.json \
  papers/tier-a/08-continuum-fem-prager-synge/certificates_3d_p2/cantilever_3d_p2_1296.json
PYTHONPATH=certstruct python3 -m certstruct verify-limit \
  --instance papers/tier-a/08-continuum-fem-prager-synge/certificates_limit/strip_footing_2d_mc_bounded_box.instance.json \
  papers/tier-a/08-continuum-fem-prager-synge/certificates_limit/strip_footing_2d_mc_bounded_box.json

# Analytical theorem evaluators (Papers 6, 7, 9, 13)
PYTHONPATH=certstruct python3 -m certstruct rocking --b 1.5 --h 6.0 --pga 0.35
PYTHONPATH=certstruct python3 -m certstruct isolator --R 2.2 --mu-f 0.06 --D 0.35
PYTHONPATH=certstruct python3 -m certstruct cable --Delta 4.0 --delta0 1.0 --zeta 0.02
PYTHONPATH=certstruct python3 -m certstruct risk --B-star 0.50 --mu-E 0.125 --N-eff 12.36 --theta-xp1 0.30
```

## Running Tests

```bash
PYTHONPATH=certstruct uv run --with pytest python3 -m pytest certstruct/tests -q
```
