#!/usr/bin/env bash
# Starts the webhook-only gate after doctor.mjs passes. The upstream is this checkout's backend.
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
inst="${INST:-$(cat "$root/.stabileo-inst" 2>/dev/null || echo 0)}"
node "$root/scripts/billing-sandbox/doctor.mjs" --for=gate ${DOCTOR_ONLINE:+--online} || exit 1
UPSTREAM="http://127.0.0.1:$((4100 + inst * 10))" exec node "$root/scripts/billing-sandbox/webhook-gate.mjs"
