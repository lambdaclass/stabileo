#!/usr/bin/env bash
# Starts the webhook-only gate on 127.0.0.1:4190 after doctor.mjs passes; the upstream is this
# checkout's backend.
#
#   scripts/billing-sandbox/gate.sh             # the gate, with the secrets loaded
#   scripts/billing-sandbox/gate.sh bootstrap   # 503 to everything: no secret, no upstream
#   scripts/billing-sandbox/gate.sh takeover    # replaces a running bootstrap gate on the same port
#
# Bootstrap is for creating the Notification Destination before its secret exists: Paddle may
# probe the address, and only ever gets 503. It runs with an empty environment, so no credential
# loaded in this shell reaches it.
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
inst="${INST:-$(cat "$root/.stabileo-inst" 2>/dev/null || echo 0)}"
port="${GATE_PORT:-4190}"

if [ "${1:-}" = "bootstrap" ]; then
  exec env -i PATH="$PATH" GATE_PORT="$port" node "$root/scripts/billing-sandbox/webhook-gate.mjs" --bootstrap
fi

node "$root/scripts/billing-sandbox/doctor.mjs" --for="${1:-gate}" ${DOCTOR_ONLINE:+--online} || exit 1
if [ "${1:-}" = "takeover" ]; then
  # The port is free only between the bootstrap's exit and this gate's listen, and only after the
  # doctor has passed; port-owner.sh gate confirms afterwards that nothing else took it.
  "$root/scripts/billing-sandbox/port-owner.sh" bootstrap || exit 1
  boot="$(lsof -nP -iTCP:"$port" -sTCP:LISTEN -t)"
  kill "$boot"
  for _ in $(seq 1 40); do lsof -nP -iTCP:"$port" -sTCP:LISTEN -t >/dev/null 2>&1 || break; sleep 0.05; done
fi
UPSTREAM="http://127.0.0.1:$((4100 + inst * 10))" exec node "$root/scripts/billing-sandbox/webhook-gate.mjs"
