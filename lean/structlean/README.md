# StructLean & StructLean-Hard: Lean 4 Structural Mechanics Theorem Benchmarks

**Authors:** Federico Carrone, Bautista Chesta, and Diego Kingston  
**Lean Toolchain:** `leanprover/lean4:v4.34.1` (`Mathlib v4.34.1`)  
**Soundness Guarantee:** **Zero `sorry` · Zero `admit` · Zero custom axioms** (`{Classical.choice, Quot.sound, propext}` only)

---

## Overview

**`StructLean` (v4.1.0)** is an open, kernel-audited **Lean 4 Structural & Civil Engineering Theorem Benchmark and Library Catalog** extracted dynamically from the 8 retained core libraries of `research-structural-engineering` (`321` audited core theorems, `61` source files, `40,376` LOC).

Because general theorem catalogs inevitably include elementary algebraic helpers alongside deep results, we also curate **`StructLean-Hard`** (`hard_benchmark.json`, `HARD_CATALOG.md`)—filtering strictly to **79 genuinely multi-step theorems** (`difficulty ∈ {advanced, landmark}` and `proof_lines ≥ 30`, median **80** lines, mean **108.35** lines, max **515** lines)—and report real reproducible prover baselines below.

### Live Benchmark Snapshot (v4.1.0)

| Metric | Full `StructLean` | Curated `StructLean-Hard` |
|---|---:|---:|
| Audited Lean 4 Libraries | **8** | **8** |
| Kernel-Audited Core Theorems (`#print axioms`) | **321** (0 missing) | **79** (24.6% retention) |
| Total Lean 4 Codebase (8 core libs + 10 CLI wrappers) | **61 files · 40,376 LOC** | — |
| Proof Length (min / median / mean / max lines) | 1 / 22 / 41.48 / 515 | **30 / 80 / 108.35 / 515** |
| Difficulty Breakdown (`elem` / `interm` / `adv` / `landm`) | 117 / 118 / 53 / 33 | 0 / 0 / **46** / **33** |
| Static Audit (`sorry` / `admit` / custom `axiom` / `@[extern]`) | **0 / 0 / 0 / 0 (`PASS`)** | **0 / 0 / 0 / 0 (`PASS`)** |

---

## Measured Prover Baselines on `StructLean-Hard`

All runs use strict leak-free `prefix` isolation (`eval_harness.py`), multi-line `#print axioms` kernel verification, hardened anti-cheat guards, and a **79 / 79 (100.0%) full ground-truth replay positive control** (`127.8 s`) routed through the identical extractor and harness (`structlean/scripts/run_baselines.py`):

| Baseline System | Scope | Evaluation Protocol | Solved | `pass@1` | Total Time | Artifact |
|---|---|---|---:|---:|---:|---|
| **Ground-Truth Positive Control** *(Human Reference Proofs)* | All 79 `StructLean-Hard` theorems | Full replay through `extract_lean_proof_body` + `eval_harness.py`, 120 s timeout | **79 / 79** | **100.0%** | 127.8 s | [`tactic_baseline_hard79.json`](baselines/tactic_baseline_hard79.json) |
| **Lean 4 Automated Tactic Suite** (`(...; done)`-guarded: `rfl`, `assumption`, `simp_all`, `ring`, `norm_num`, `omega`, `positivity`, `linarith`, `nlinarith`, `field_simp`, `aesop`) | All 79 `StructLean-Hard` theorems | Single-pass `all_goals first \| (...; done)` combo, 120 s/thm timeout (**0 timeouts**) | **0 / 79** | **0.0%** | 118.8 s | [`tactic_baseline_hard79.json`](baselines/tactic_baseline_hard79.json) |
| **Isolated Frontier LLM (`claude -p`)** *(zero-tool, single-shot)* | 16 stratified `StructLean-Hard` theorems (2 per library) | Leak-free `prefix` (up to 600 L), `--tools ""`, `cwd=/tmp`, 180 s LLM timeout, kernel check | **7 / 16** *(7 / 10 completed, 3 compile errors, 6 timeouts; 0 / 4 landmark)* | **43.75%** *(70.0% completed)* | 428.0 s | [`llm_claude_pass1_slice16.json`](baselines/llm_claude_pass1_slice16.json) |

> **Baseline Disclosure:** The LLM baseline measures **single-shot, zero-tool `pass@1`** (no interactive Lean compiler feedback loop or multi-sample search). Notably, Claude solves 7 of the 12 `advanced` theorems (30–53 lines) across 5 libraries (`CertifiedTrussOpt`, `ContinuumFEM`, `FrictionalDuality`, `RockingOverturning`, `TensegrityCables`), while all 4 sampled `landmark` theorems (65–162 lines) remain unsolved (`0 / 4`) under single-shot zero-tool generation—leaving substantial headroom for interactive agentic provers and proof-search methods.

---

## Directory Contents

| Path | Role |
|---|---|
| [`benchmark.json`](benchmark.json) | Full `StructLean` v4.1.0 dataset (`321` audited core theorems across 8 libraries). |
| [`hard_benchmark.json`](hard_benchmark.json) | Curated `StructLean-Hard` v4.1.0 dataset (`79` multi-step theorems, `proof_lines ≥ 30`). |
| [`THEOREM_CATALOG.md`](THEOREM_CATALOG.md) / [`HARD_CATALOG.md`](HARD_CATALOG.md) | Auto-generated clickable catalogs for all 321 and 79 hard theorems. |
| [`OPEN_PROBLEMS.md`](OPEN_PROBLEMS.md) | 12 Lean-stated **Open Problems in Formally Verified Structural Mechanics** (all 12 open, including infinite-dimensional continuous-time stochastic collapse `OP-10`). |
| [`baselines/`](baselines/) | Verified JSON logs for the 79/79 ground-truth replay, automated tactic baseline (`0/79`), and isolated frontier LLM `pass@1` baseline (`7/16`). |
| [`scripts/build_benchmark.py`](scripts/build_benchmark.py) | Zero-hardcode Lean 4 indexer, static auditor, `StructLean-Hard` curator, and catalog generator. |
| [`scripts/eval_harness.py`](scripts/eval_harness.py) | Leak-free prover challenge generator, kernel `#print axioms` evaluator, `pass@k` scorer, and `--self-test`. |
| [`scripts/run_baselines.py`](scripts/run_baselines.py) | Reproducible runner for automated tactic and isolated LLM baselines. |
| [`tests/test_structlean.py`](tests/test_structlean.py) | Standard-library `unittest` suite (`12/12` passing). |

---

## Libraries & Disciplines Covered (v4.1.0)

| Discipline Tag | Library & Paper | Full Audited | `StructLean-Hard` |
|---|---|---:|---:|
| `continuum_fem` | `ContinuumFEM` — Paper 8: 2D & Unstructured 3D $P_2$ Alfeld Continuum FEM + Continuum Static Limit Certification | 96 | **18** |
| `base_isolation` | `FrictionIsolator` — Paper 7: Friction-Pendulum Base Isolator Optimal Control | 41 | **20** |
| `stochastic_fragility` | `StochasticFragility` — Paper 9: Finite-Dimensional Weighted-$\chi^2$ & Sub-Gaussian Fragility | 35 | **4** |
| `rocking_dynamics` | `RockingOverturning` — Paper 6: Rocking Block Overturning & Restitution Phase Transition | 33 | **7** |
| `tensegrity_cables` | `TensegrityCables` — Paper 13: Tensegrity Superstability & Cable Snap-Back | 33 | **12** |
| `geomechanics` | `GeomechanicsLimit` — Paper 11: Non-Associative Geomechanics & Davis (1968) Counterexamples | 32 | **7** |
| `truss_optimization` | `CertifiedTrussOpt` — Paper 12: Certified Truss Optimization & Kirsch's Singular Whisker | 27 | **6** |
| `masonry_limit_analysis` | `FrictionalDuality` — Paper 10: Non-Associative Frictional Limit Analysis (2D, 3D & Shared `BilinearRLT`) | 24 | **5** |
| **TOTAL** | **8 Core Lean 4 Libraries (`61` files · `40,376` LOC)** | **321** | **79** |

---

## Quickstart & Reproduction

```bash
# 1. Regenerate benchmark.json, hard_benchmark.json, and both catalogs from Lean 4 sources:
python3 structlean/scripts/build_benchmark.py

# 2. Run full integrity self-test (6 check suites) and unittest suite (12 tests):
python3 structlean/scripts/eval_harness.py --self-test
python3 -m unittest discover -s structlean/tests -v

# 3. Reproduce automated tactic baseline on all 73 StructLean-Hard theorems (~2 min):
python3 structlean/scripts/run_baselines.py --mode tactics

# 4. Generate isolated leak-free prover challenges from StructLean-Hard:
python3 structlean/scripts/eval_harness.py generate \
  --benchmark structlean/hard_benchmark.json \
  --out-dir /tmp/structlean_hard_challenges \
  --include-axiom-check
```

---

## Evaluation Protocol

Every official evaluation enforces four rules:
1. **Leak-Free Isolated Context:** Each challenge includes only the exact source prefix preceding `theorem.line` (preceding definitions and helper lemmas are visible; the target proof and subsequent declarations are removed).
2. **Statement-Integrity Lock:** `eval_harness.py` splices only the candidate proof onto the canonical signature, preventing statement weakening.
3. **Anti-Cheat & Kernel Axiom Audit:** Any `sorry`, `admit`, custom `axiom`, `unsafe`, `native_decide`, `@[extern]`, `@[implemented_by]`, or extra `import` is rejected statically, and every compiled proof is verified via `#print axioms` against `{'Classical.choice', 'Quot.sound', 'propext'}`.
4. **Unbiased `pass@k` Scoring:** Reported via the exact Chen et al. (2021) unbiased estimator overall and stratified by difficulty and discipline.

---

## Citation

```bibtex
@software{carrone2026structlean,
  author       = {Carrone, Federico and Chesta, Bautista and Kingston, Diego},
  title        = {{StructLean} and {StructLean-Hard}: Formally Verified {Lean 4} Structural Engineering Theorem Benchmarks},
  year         = {2026},
  publisher    = {GitHub},
  url          = {https://github.com/unbalancedparentheses/research-structural-engineering},
  note         = {Lean 4.34.1 / Mathlib v4.34.1 benchmark (v4.1.0)}
}
```
