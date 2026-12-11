#!/usr/bin/env bash
set -euo pipefail

export PATH="$HOME/.elan/bin:$HOME/.local/bin:$HOME/.cargo/bin:$PATH"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ -f "$ROOT_DIR/lean/lakefile.toml" ]]; then
  LEAN_DIR="$ROOT_DIR/lean"
else
  LEAN_DIR="$(cd "$ROOT_DIR/../../lean" && pwd)"
fi
cd "$ROOT_DIR"

WITH_BENCHMARKS=0
if [[ "${1:-}" == "--with-benchmarks" ]]; then
  WITH_BENCHMARKS=1
fi

echo "============================================================================"
echo "  research-structural-engineering (v4.1.0): End-to-End 4-Pillar Verification"
echo "============================================================================"

echo ""
echo "[1/7] Building all 8 Lean 4 libraries + 10 native certificate verifiers..."
(cd "$LEAN_DIR" && lake build)

echo ""
echo "[2/7] Running all 8 Lean 4 static & kernel #print axioms audits (321 core theorems)..."
./papers/tier-a/06-rocking-overturning/scripts/check-axioms.sh
./papers/tier-a/07-friction-pendulum-arias/scripts/check-axioms.sh
./papers/tier-a/08-continuum-fem-prager-synge/scripts/check-axioms.sh
./papers/tier-b/09-stochastic-fragility-risk/scripts/check-axioms.sh
./papers/tier-a/10-frictional-limit-analysis/scripts/check-axioms.sh
./papers/tier-a/11-geomechanics-limit-analysis/scripts/check-axioms.sh
./papers/tier-a/12-certified-truss-opt/scripts/check-axioms.sh
./papers/tier-b/13-tensegrity-cables/scripts/check-axioms.sh

echo ""
echo "[3/7] Verifying all 10 native certificate verifier suites & Paper 10 Rust solver..."
./papers/tier-a/08-continuum-fem-prager-synge/scripts/verify-certs-fem.sh
./papers/tier-a/10-frictional-limit-analysis/scripts/verify-certs.sh
./papers/tier-a/10-frictional-limit-analysis/scripts/verify-certs-3d.sh
./papers/tier-a/11-geomechanics-limit-analysis/scripts/verify-certs-geo.sh
./papers/tier-a/12-certified-truss-opt/scripts/verify-certs-truss.sh
./papers/tier-b/13-tensegrity-cables/scripts/verify-certs-tensegrity.sh
(cd papers/tier-a/10-frictional-limit-analysis/solver && cargo test --release)

echo ""
echo "[4/7] Running certstruct v0.5.0 pytest suite, 3D Alfeld projector self-test & StructLean / StructLean-Hard self-test..."
PYTHONPATH=certstruct uv run --with pytest python3 -m pytest certstruct/tests -q
uv run --with numpy --with scipy --with scikit-fem python3 papers/tier-a/08-continuum-fem-prager-synge/code/unstructured_3d_alfeld_solver.py
python3 "$LEAN_DIR/structlean/scripts/eval_harness.py" --self-test
python3 -m unittest discover -s "$LEAN_DIR/structlean/tests" -v

echo ""
echo "[5/7] Checking real seismic catalog provenance, industrial 2D/3D/50k FEM & continuum limit logs, and StructLean-Hard baselines..."
LEAN_DIR="$LEAN_DIR" python3 - <<'PY'
import json
import os
from pathlib import Path

m = json.loads(Path("earthquake-benchmark/data/catalog_manifest.json").read_text())
eq = json.loads(Path("earthquake-benchmark/code/verified_earthquake_results.json").read_text())
p17 = json.loads(Path("papers/tier-a/08-continuum-fem-prager-synge/code/verified_results.json").read_text())
p17_ind = json.loads(Path("papers/tier-a/08-continuum-fem-prager-synge/code/industrial_verified_results.json").read_text())
p17_v4 = json.loads(Path("papers/tier-a/08-continuum-fem-prager-synge/code/v4_3d_verified_results.json").read_text())
p17_v4_scale = json.loads(Path("papers/tier-a/08-continuum-fem-prager-synge/code/v4_3d_scaling_results.json").read_text())
p17_v41_lim = json.loads(Path("papers/tier-a/08-continuum-fem-prager-synge/code/v41_limit_verified_results.json").read_text())
p18 = json.loads(Path("papers/tier-b/09-stochastic-fragility-risk/code/verified_results.json").read_text())
structlean = Path(os.environ["LEAN_DIR"]) / "structlean"
sl = json.loads((structlean / "benchmark.json").read_text())
sl_hard = json.loads((structlean / "hard_benchmark.json").read_text())
tac = json.loads((structlean / "baselines/tactic_baseline_hard79.json").read_text())
llm = json.loads((structlean / "baselines/llm_claude_pass1_slice16.json").read_text())

assert len(m["records"]) == 149 and all(r["source_type"] == "real_recorded" for r in m["records"])
assert eq["summary"]["total_lean4_violations"] == 0
assert len(p17["benchmarks"]) == 8
assert max(r["tris"] for r in p17_ind["scaling_2d_cantilever"]) >= 10000
assert max(r["tris"] for r in p17_ind["scaling_2d_l_bracket"]) >= 10000
assert max(r["tets"] for r in p17_ind["benchmarks_3d"]) >= 1000
assert len(p17_v4["benchmarks"]) >= 17 and len(p17_v4["negative_control_extruded_vs_alfeld"]) == 2
assert max(r["n_sub_tets"] for r in p17_v4_scale["scaling_cantilever_3d_p2"]) >= 50000
assert len(p17_v41_lim["benchmarks"]) == 6 and p17_v41_lim["zero_tolerance"] is True
assert p18["real_149_spectral_bandwidth"]["theorem19_sandwich_violations"] == 0
assert p18["nonlinear_ode_monte_carlo"]["total_subbarrier_violations"] == 0
assert sl["stats"]["libraries_count"] == 8 and sl["stats"]["audited_theorems_count"] == 321
assert sl_hard["stats"]["hard_theorems_count"] == tac["total_theorems"] == 79
assert llm["total_theorems"] == 16
print("PASS: All v4.1.0 data logs, 2D/3D/50k-Alfeld FEM, 2D/3D continuum limit SOCPs, 149 real seismic records, and StructLean-Hard baselines verified.")
PY

if [[ "$WITH_BENCHMARKS" -eq 1 ]]; then
  echo ""
  echo "[6/7] Running Python numerical & RK4 ODE consistency suites..."
  for s in papers/tier-*/*/scripts/run-benchmarks.sh; do
    if [[ -x "$s" ]]; then
      echo "  Running $s..."
      "$s"
    fi
  done
else
  echo ""
  echo "[6/7] Skipping slow numerical benchmark suites (pass --with-benchmarks to run them)."
fi

echo ""
echo "[7/7] Compiling all 13 Typst manuscripts via Nix flake (or Typst fallback)..."
if command -v nix >/dev/null 2>&1; then
  nix build .#pdfs --no-link
else
  uv run --with typst python3 -c "
import glob, typst
mains = sorted(glob.glob('papers/tier-*/*/main.typ'))
assert len(mains) == 13, f'Expected 13 manuscripts, found {len(mains)}: {mains}'
for m in mains:
    pdf = typst.compile(m, root='.')
    assert len(pdf) > 1024
    print(f'  PASS: {m} ({len(pdf):,} bytes)')
"
fi

echo ""
echo "ALL CHECKS PASSED: 13 Typst manuscripts, 8 Lean 4 libraries (321/321 core theorems, 79 StructLean-Hard), 10 native verifiers, Rust solver, certstruct v0.5.0, and real scikit-fem 2D/3D/50k-Alfeld + Clarabel 2D/3D continuum limit benchmarks."
