#!/usr/bin/env bash
set -euo pipefail

export PATH="$HOME/.elan/bin:$HOME/.local/bin:$HOME/.nix-profile/bin:$PATH"
DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$DIR"

echo "=== Running Paper 9 Stochastic Fragility & 149-Record Real Earthquake Validation Suite ==="
uv run --with numpy --with scipy python3 code/verify_stochastic_fragility.py
