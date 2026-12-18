#!/usr/bin/env bash
# Runs this checkout's backend against a database of its own (stabileo_sandbox_<INST>), never the
# dev or the shared staging one, with the Paddle Sandbox provider. Load the secrets first:
#
#   source scripts/billing-sandbox/secrets.sh && scripts/billing-sandbox/backend.sh
#
# The first run creates, migrates and seeds that database. Nothing here opens a tunnel.
set -euo pipefail

: "${PADDLE_API_KEY:?load the secrets: source scripts/billing-sandbox/secrets.sh}"
: "${PADDLE_WEBHOOK_SECRET:?load the secrets: source scripts/billing-sandbox/secrets.sh}"
[ "${PADDLE_ENVIRONMENT:-}" = sandbox ] || { echo "PADDLE_ENVIRONMENT must be sandbox" >&2; exit 1; }
[ "${BIND:-}" != all ] || { echo "the sandbox backend listens on 127.0.0.1 only: unset BIND" >&2; exit 1; }

root="$(cd "$(dirname "$0")/../.." && pwd)"
inst="${INST:-$(cat "$root/.stabileo-inst" 2>/dev/null || echo 0)}"
export INST="$inst" MIX_ENV=dev DEV_DB="stabileo_sandbox_${inst}" BILLING_PROVIDER=paddle

cd "$root/backend"
mix ecto.create --quiet
mix ecto.migrate --quiet
if [ ! -f "$root/.billing-sandbox-seeded-$inst" ]; then
  mix run apps/stabileo_repo/priv/repo/seeds.exs
  touch "$root/.billing-sandbox-seeded-$inst"
fi
echo "backend on port $((4100 + inst * 10)), database $DEV_DB, provider paddle (sandbox)"
exec mix phx.server
