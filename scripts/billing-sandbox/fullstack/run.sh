#!/usr/bin/env bash
# Billing end to end on this machine: the app, the admin site, the backend and PostgreSQL are the
# real ones; the payment provider is the simulator, so nothing leaves the machine and no money moves.
#
#   PGHOST=127.0.0.1 PGPORT=<port> PGUSER=postgres scripts/billing-sandbox/fullstack/run.sh [playwright args]
#
# It uses a database of its own (stabileo_e2e_fullstack) and instance 7's ports by default, and
# stops the three servers it started when it ends.
set -euo pipefail

root="$(cd "$(dirname "$0")/../../.." && pwd)"
export INST="${INST:-7}" MIX_ENV=dev DEV_DB="${DEV_DB:-stabileo_e2e_fullstack}" BILLING_PROVIDER=simulated
unset PADDLE_API_KEY PADDLE_CLIENT_TOKEN PADDLE_WEBHOOK_SECRET STRIPE_SECRET_KEY
# The AI service looks configured, and any call it made would reach a closed local port.
export OPENROUTER_API_KEY=fullstack-no-key OPENROUTER_BASE_URL=http://127.0.0.1:9
api=$((4100 + INST * 10)) web=$((4000 + INST * 10)) admin=$((4001 + INST * 10))
work="$(mktemp -d)"
export FULLSTACK_RUN="$(date +%s)" FULLSTACK_PEOPLE="$work/people.json"
export FULLSTACK_API="http://localhost:$api" FULLSTACK_WEB="http://localhost:$web" FULLSTACK_ADMIN="http://localhost:$admin"

for port in $api $web $admin; do
  if lsof -nP -iTCP:$port -sTCP:LISTEN >/dev/null; then echo "port $port is taken" >&2; exit 1; fi
done

pids=()
export FULLSTACK_RESTART="$work/restart.sh"
stop() { for pid in "${pids[@]}" $(cat "$work/restarted" 2>/dev/null); do pkill -P "$pid" 2>/dev/null || true; kill "$pid" 2>/dev/null || true; done; rm -rf "$work"; }
trap stop EXIT

cd "$root/backend"
mix ecto.create --quiet
mix ecto.migrate --quiet
mix run apps/stabileo_repo/priv/repo/seeds.exs >"$work/seed.log" 2>&1 || { tail -40 "$work/seed.log"; exit 1; }
mix run "$root/scripts/billing-sandbox/fullstack/seed.exs" >"$work/people.log" 2>&1 || { tail -40 "$work/people.log"; exit 1; }
mix phx.server >"$work/backend.log" 2>&1 & pids+=($!)
cat >"$FULLSTACK_RESTART" <<EOF
set -euo pipefail
kill -9 \$(lsof -nP -tiTCP:$api -sTCP:LISTEN)
while lsof -nP -iTCP:$api -sTCP:LISTEN >/dev/null; do sleep 0.2; done
cd "$root/backend"
nohup mix phx.server >>"$work/backend.log" 2>&1 &
echo \$! >>"$work/restarted"
for _ in \$(seq 1 60); do curl -fsS -o /dev/null "$FULLSTACK_API/api/v1/billing/config" 2>/dev/null && exit 0; sleep 1; done
exit 1
EOF
cd "$root/web"
VITE_API_URL="$FULLSTACK_API" node_modules/.bin/vite --port "$web" --strictPort >"$work/web.log" 2>&1 & pids+=($!)
VITE_APP_TYPE=admin VITE_API_URL="$FULLSTACK_API" node_modules/.bin/vite --port "$admin" --strictPort >"$work/admin.log" 2>&1 & pids+=($!)

for url in "$FULLSTACK_API/api/v1/billing/config" "$FULLSTACK_WEB/" "$FULLSTACK_ADMIN/"; do
  for _ in $(seq 1 90); do curl -fsS -o /dev/null "$url" 2>/dev/null && break; sleep 1; done
  curl -fsS -o /dev/null "$url" || { tail -30 "$work"/*.log; exit 1; }
done

npx playwright test --config playwright.fullstack.config.ts "$@"
