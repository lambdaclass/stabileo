#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$DIR"

echo "=== Running Paper XVI Real 52-Pair 3D Biaxial-Torsional RK4 Validation Suite ==="
uv run --with numpy --with scipy --with numba python3 code/verify_biaxial.py
