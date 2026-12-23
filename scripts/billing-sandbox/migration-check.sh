#!/usr/bin/env bash
# The credit migrations, phase A and phase B, run, rolled back and applied again on throwaway
# databases of this checkout's instance (stabileo_migcheck_<INST>), never on a shared one:
# first on an empty database, then on the schema before them with existing accounts, positive,
# negative and zero balances, Stripe payments, a staff grant and a request in flight.
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
inst="${INST:-$(cat "$root/.stabileo-inst" 2>/dev/null || echo 0)}"
before_a=20261215150814
phase_a_last=20261218012613
phase_b=20261218012615
state="$(mktemp -t migcheck)"
export MIX_ENV=dev INST="$inst" MIGCHECK_STATE="$state"
cd "$root/backend"

mig() { mix "$@" 2>&1 | grep -E "Migrated|Rolled|error|Error" | sed 's/^/    /' || true; }
stage() { mix run --no-start "$root/scripts/billing-sandbox/migration_check.exs" "$1"; }

fresh() {
  export DEV_DB="stabileo_migcheck_$1_$inst"
  mix ecto.drop --force >/dev/null 2>&1 || true
  mix ecto.create >/dev/null
}

trap 'for d in empty legacy; do DEV_DB="stabileo_migcheck_${d}_$inst" mix ecto.drop --force >/dev/null 2>&1 || true; done; rm -f "$state"' EXIT

echo "== empty database: up, phase B down, up"
fresh empty
mix ecto.migrate >/dev/null
stage empty
mix ecto.rollback --to "$phase_b" >/dev/null
mix ecto.migrate >/dev/null
stage empty

echo "== existing data: before -> phase A -> phase B -> rollback -> phase B"
fresh legacy
mix ecto.migrate --to "$before_a" >/dev/null
stage seed
mix ecto.migrate --to "$phase_a_last" >/dev/null
stage phase_a
mix ecto.migrate >/dev/null
stage phase_b
mix ecto.rollback --to "$phase_b" >/dev/null
stage rolled_back
mix ecto.migrate >/dev/null
stage reapplied
echo "== all stages passed"
