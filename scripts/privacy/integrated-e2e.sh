#!/usr/bin/env bash
# Erases accounts from the profile and from the admin site in a browser, with nothing intercepted:
# both sites, this backend, a register of its own (scripts/privacy/fake_s3.py) and a database created
# for the run and dropped at the end. The people are made up, Google is the development stand-in and no
# provider is configured. Any extra argument goes to Playwright. Screenshots and traces go to
# INTEGRATED_OUTPUT.
set -euo pipefail

repo=$(cd "$(dirname "$0")/../.." && pwd)
export PGHOST=${PGHOST:-localhost} PGPORT=${PGPORT:-5452} PGUSER=${PGUSER:-postgres} PGPASSWORD=${PGPASSWORD:-postgres}
export INST=${INTEGRATED_INST:-97} MIX_ENV=dev DEV_DB=privacy_e2e_$$
export MIX_BUILD_PATH=${INTEGRATED_BUILD:-$repo/backend/_build/integrated}
web=$((4000 + INST * 10)) admin=$((4001 + INST * 10)) api=$((4100 + INST * 10))
work=$(mktemp -d)
cache=${INTEGRATED_CACHE:-$work/vite}
export INTEGRATED_OUTPUT=${INTEGRATED_OUTPUT:-$work/output}
unset GOOGLE_APP_CLIENT_ID META_PIXEL_ID META_CAPI_ACCESS_TOKEN TIKTOK_PIXEL_ID TIKTOK_EVENTS_ACCESS_TOKEN X_PIXEL_ID X_CONVERSIONS_ACCESS_TOKEN
for port in $web $admin $api; do
  if curl -s -o /dev/null "http://127.0.0.1:$port/"; then echo "port $port is taken"; exit 2; fi
done

pids=()
cleanup() {
  for pid in "${pids[@]}"; do kill "$pid" 2> /dev/null || true; done
  wait 2> /dev/null || true
  psql -q -d postgres -c "DROP DATABASE IF EXISTS $DEV_DB WITH (FORCE)" > /dev/null
  rm -rf "$work/logs" "$work/vite" "$work/bucket"
}
trap cleanup EXIT
mkdir -p "$work/logs" "$INTEGRATED_OUTPUT"

python3 -B -I "$repo/scripts/privacy/fake_s3.py" --dir "$work/bucket" > "$work/logs/s3" & pids+=($!)
for _ in $(seq 50); do [ -s "$work/logs/s3" ] && break; sleep 0.1; done
INTEGRATED_REGISTER=http://127.0.0.1:$(cat "$work/logs/s3")
export INTEGRATED_REGISTER

cd "$repo/backend"
{ mix ecto.create && mix ecto.migrate && mix run apps/stabileo_repo/priv/repo/seeds.exs &&
  mix run "$repo/web/e2e-integrated/seed.exs"; } > "$work/logs/setup" 2>&1 || { tail -40 "$work/logs/setup"; exit 1; }
export PRIVACY_REGISTER_ENDPOINT=$INTEGRATED_REGISTER PRIVACY_REGISTER_BUCKET=register DEPLOY_ENV=e2e
export PRIVACY_REGISTER_ACCESS_KEY_ID=writer PRIVACY_REGISTER_SECRET_ACCESS_KEY=writer-secret
export PRIVACY_REGISTER_KEY=integrated-privacy-register-key-32-bytes
mix run --no-start -e 'StabileoPrivacy.Release.init_register(first_use: true)' >> "$work/logs/setup" 2>&1 || { tail -40 "$work/logs/setup"; exit 1; }
# The node looks at the register every three seconds instead of every minute.
ELIXIR_ERL_OPTIONS="-stabileo_privacy keeper_every 3000" mix phx.server > "$work/logs/backend" 2>&1 & pids+=($!)
cd "$repo/web"
export INTEGRATED_API=http://127.0.0.1:$api
INTEGRATED_CACHE=$cache/web VITE_E2E=1 VITE_API_URL=http://localhost:$web npx vite --config e2e-integrated/vite.config.ts --port "$web" --strictPort --host localhost > "$work/logs/web" 2>&1 & pids+=($!)
INTEGRATED_CACHE=$cache/admin VITE_APP_TYPE="admin" VITE_API_URL=http://localhost:$api npx vite --config e2e-integrated/vite.config.ts --port "$admin" --strictPort --host localhost > "$work/logs/admin" 2>&1 & pids+=($!)
for url in "http://127.0.0.1:$api/api/v1/health" "http://localhost:$web/" "http://localhost:$admin/"; do
  for _ in $(seq 120); do curl -sf -o /dev/null "$url" && continue 2; sleep 0.5; done
  tail -40 "$work"/logs/*; echo "$url never answered"; exit 1
done

INTEGRATED_WEB=http://localhost:$web INTEGRATED_ADMIN=http://localhost:$admin \
  INTEGRATED_DB=$DEV_DB npx playwright test -c playwright.integrated.config.ts "$@" ||
  { grep -E '^\[(info|warning|error)\]' "$work/logs/backend" | tail -40; exit 1; }
