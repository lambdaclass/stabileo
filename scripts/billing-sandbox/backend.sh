#!/usr/bin/env bash
# Runs this checkout's backend against a database of its own (stabileo_sandbox_<INST>), never the
# dev or the shared staging one, with the Paddle Sandbox provider, after doctor.mjs passes
# (DOCTOR_ONLINE=1 adds the check against Paddle Sandbox). Load the secrets first:
#
#   source scripts/billing-sandbox/secrets.sh && scripts/billing-sandbox/backend.sh
#
# The first run creates, migrates and seeds that database. Nothing here opens a tunnel.
set -euo pipefail


root="$(cd "$(dirname "$0")/../.." && pwd)"
inst="${INST:-$(cat "$root/.stabileo-inst" 2>/dev/null || echo 0)}"
export INST="$inst" MIX_ENV=dev DEV_DB="stabileo_sandbox_${inst}"

node "$root/scripts/billing-sandbox/doctor.mjs" --for=backend ${DOCTOR_ONLINE:+--online} || exit 1

cd "$root/backend"
mix ecto.create --quiet
mix ecto.migrate --quiet
if [ ! -f "$root/.billing-sandbox-seeded-$inst" ]; then
  mix run apps/stabileo_repo/priv/repo/seeds.exs
  touch "$root/.billing-sandbox-seeded-$inst"
fi
echo "backend on port $((4100 + inst * 10)), database $DEV_DB, provider paddle (sandbox)"
exec mix phx.server
