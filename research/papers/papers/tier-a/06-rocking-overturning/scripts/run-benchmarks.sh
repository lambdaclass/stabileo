#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "$0")/.." && pwd)"
python3 "$DIR/code/verify_rocking.py"
python3 "$DIR/code/verify_nonlinear_multi.py"
if python3 -c "import mpmath" 2>/dev/null; then
  python3 "$DIR/code/certify_outward_bounds.py"
fi
