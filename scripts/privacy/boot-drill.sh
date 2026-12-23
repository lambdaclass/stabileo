#!/usr/bin/env bash
# Boots the real release against a database of its own and checks what it does when the erasure
# ledger is missing, read-only, old or ahead of a restored backup: no conversion is dispatched and no
# route answers but health and the reception of privacy requests, until an operator reconciles.
#
#   boot-drill.sh plain     runs bin/stabileo directly (any machine; made-up data in a new database)
#   boot-drill.sh systemd   installs infra/systemd/stabileo-backend.service and runs it, sandbox and
#                           all. It writes to /srv/stabileo and /etc/systemd: only on a CI runner.
#
# Needs a built release (make backend.release.build), psql, pg_dump and a PostgreSQL superuser at
# PGHOST/PGPORT/PGUSER/PGPASSWORD. No provider is contacted: none is configured.
set -euo pipefail

mode=${1:?plain or systemd}
repo=$(cd "$(dirname "$0")/../.." && pwd)
built=${RELEASE:-$repo/backend/_build/prod/rel/stabileo}
export PGHOST=${PGHOST:-localhost} PGPORT=${PGPORT:-5452} PGUSER=${PGUSER:-postgres} PGPASSWORD=${PGPASSWORD:-postgres}
db=privacy_boot_$$
port=${DRILL_PORT:-4197}
work=$(mktemp -d)
unit=stabileo-backend
pid=

if [ "$mode" = systemd ]; then
  [ "${CI:-}" = true ] && [ ! -e /srv/stabileo ] || { echo "systemd mode is for a clean CI runner"; exit 2; }
  root=/srv/stabileo
  sudo useradd --system --home-dir "$root" --shell /bin/bash app
  sudo mkdir -p "$root/live"
  sudo cp -r "$built" "$root/live/backend"
else
  root=$work/srv
  mkdir -p "$root/live"
  ln -s "$built" "$root/live/backend"
fi
ledger=$root/privacy-ledger/erasures.log
witness=$root/privacy-witness/head
env_file=$root/live/.env

cleanup() {
  stop || true
  psql -q -d postgres -c "DROP DATABASE IF EXISTS $db WITH (FORCE)" >/dev/null || true
  rm -rf "$work"
}
trap cleanup EXIT

as_app() { if [ "$mode" = systemd ]; then sudo -u app "$@"; else "$@"; fi; }
as_root() { if [ "$mode" = systemd ]; then sudo "$@"; else "$@"; fi; }
sql() { psql -X -q -t -A -v ON_ERROR_STOP=1 -d "$db" "$@"; }
fail() { echo "FAIL: $*"; log | tail -40; exit 1; }
ok() { echo "ok: $*"; }

cat > "$work/env" <<ENV
DATABASE_URL=ecto://$PGUSER:$PGPASSWORD@$PGHOST:$PGPORT/$db
SECRET_KEY_BASE=drill-secret-key-base-drill-secret-key-base-drill-secret-key-base-0
JWT_SECRET=drill-jwt-secret-drill-jwt-secret-drill-jwt-secret-drill-jwt-secret
PHX_HOST=drill.invalid
API_URL=https://admin.drill.invalid
ADMIN_FRONTEND_URL=https://admin.drill.invalid
GEOIP_DATABASE=off
PORT=$port
PRIVACY_LEDGER_PATH=$ledger
PRIVACY_LEDGER_WITNESS_PATH=$witness
ENV
as_root cp "$work/env" "$env_file"
[ "$mode" = systemd ] && sudo chown -R app:app "$root" && sudo chmod 0600 "$env_file"

evaluate() {
  # shellcheck disable=SC2016
  as_app bash -c 'cd / && set -a && . "$1" && set +a && RELEASE_TMP=$(mktemp -d) RELEASE_DISTRIBUTION=none "$2/live/backend/bin/stabileo" eval "$3"' _ "$env_file" "$root" "$1"
}

started_at=
log() {
  if [ "$mode" = systemd ]; then sudo journalctl -u "$unit" --since "$started_at" --no-pager -o cat; else cat "$work/log"; fi
}

start() {
  started_at=$(date '+%Y-%m-%d %H:%M:%S')
  if [ "$mode" = systemd ]; then
    sudo systemctl start "$unit"
  else
    # shellcheck disable=SC2016
    bash -c 'set -a && . "$1" && set +a && export RELEASE_TMP="$3" RELEASE_DISTRIBUTION=none && exec "$2/live/backend/bin/stabileo" start' _ "$env_file" "$root" "$work" > "$work/log" 2>&1 &
    pid=$!
  fi
  for _ in $(seq 60); do
    code=$(curl -s -o "$work/health" -w '%{http_code}' "http://127.0.0.1:$port/api/v1/health" || true)
    [ "$code" != 000 ] && return
    sleep 0.5
  done
  fail "the service never listened"
}

stop() {
  if [ "$mode" = systemd ]; then
    sudo systemctl stop "$unit" 2>/dev/null
  elif [ -n "$pid" ]; then
    kill "$pid" 2>/dev/null && wait "$pid" 2>/dev/null
    pid=
  fi
  return 0
}

status() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
untouched() { sql -c "SELECT count(*) FROM oban_jobs WHERE state = 'available' AND attempt = 0"; }

expect_held() {
  local reason=$1 waiting
  waiting=$(untouched)
  [ "$waiting" -ge 1 ] || fail "there is no job waiting, so nothing would show a dispatch"
  start
  [ "$code" = 503 ] || fail "$reason: health answered $code"
  grep -q "privacy gate: HELD, $reason" <(log) || fail "the log does not say $reason"
  for path in projects community admin/privacy/requests; do
    [ "$(status "http://127.0.0.1:$port/api/v1/$path")" = 503 ] || fail "$reason: $path answered"
  done
  [ "$(status -X POST "http://127.0.0.1:$port/api/v1/marketing/activity")" = 503 ] || fail "$reason: activity answered"
  [ "$(status -H 'content-type: application/json' -d '{"kind":"cancellation","email":"held@example.invalid"}' "http://127.0.0.1:$port/api/v1/privacy/requests")" = 201 ] ||
    fail "$reason: a privacy request was not received"
  sleep 3
  [ "$(untouched)" = "$waiting" ] || fail "$reason: a held node took a job"
  stop
  ok "held on $reason: requests received, 503 for the rest, $waiting job(s) untouched"
}

expect_open() {
  start
  [ "$code" = 200 ] || fail "health answered $code: $(cat "$work/health")"
  grep -q "privacy gate: open" <(log) || fail "the log does not say the gate opened"
  for _ in $(seq 20); do [ "$(untouched)" = 0 ] && break; sleep 0.5; done
  [ "$(untouched)" = 0 ] || fail "an open node left jobs waiting"
  stop
  ok "open: $1"
}

job() {
  sql -c "INSERT INTO oban_jobs (state, queue, worker, args, max_attempts)
          SELECT 'available', 'ad_conversions', 'StabileoMarketing.Workers.MetaConversionSender',
                 jsonb_build_object('events', jsonb_build_array(jsonb_build_object(
                   'event_id', encode(sha256(convert_to('$1', 'UTF8')), 'hex')))), 5"
}

psql -q -d postgres -c "CREATE DATABASE $db"
evaluate 'StabileoRepo.Release.migrate()' > /dev/null
person=$(sql -c "INSERT INTO accounts (id, email, name, is_active, inserted_at, updated_at)
                 VALUES (gen_random_uuid(), 'drill@example.invalid', 'Drill', true, now(), now()) RETURNING id")
job "$person"

if [ "$mode" = systemd ]; then
  sudo cp "$repo/infra/systemd/stabileo-backend.service" "/etc/systemd/system/$unit.service"
  sudo systemctl daemon-reload
fi

expect_held ledger_missing

if evaluate 'StabileoPrivacy.Release.preflight_ledger()' > /dev/null 2>&1; then fail "the deploy's preflight passed without a ledger"; fi
if evaluate 'StabileoPrivacy.Release.init_ledger()' > /dev/null 2>&1; then fail "the ledger was created without saying it is the first"; fi

if [ "$mode" = systemd ]; then
  printf 'app:\n  hosts:\n    localhost:\n      ansible_connection: local\n' > "$work/inventory.yml"
  (cd "$repo/infra/ansible" && sudo env "PATH=$PATH" "$(command -v ansible-playbook)" -i "$work/inventory.yml" privacy-ledger-setup.yml -e first_use=true)
else
  mkdir -p "$(dirname "$ledger")" "$(dirname "$witness")"
  evaluate 'StabileoPrivacy.Release.init_ledger(first_use: true)' > /dev/null
fi
evaluate 'StabileoPrivacy.Release.preflight_ledger()' > /dev/null || fail "the preflight refuses a new ledger"
ok "the ledger is created once, by hand"

if [ "$mode" = systemd ]; then
  # Reset both the unit's list and the drop-in's: what an unprepared server has.
  sudo mkdir -p /run/systemd/system/$unit.service.d
  printf '[Service]\nReadWritePaths=\n' | sudo tee /run/systemd/system/$unit.service.d/zz-read-only.conf > /dev/null
  sudo systemctl daemon-reload
  expect_held ledger_unwritable
  sudo rm /run/systemd/system/$unit.service.d/zz-read-only.conf
  sudo systemctl daemon-reload
else
  chmod 0400 "$ledger"
  expect_held ledger_unwritable
  chmod 0600 "$ledger"
fi

expect_open "the first boot, writing the ledger from inside the service"

job "$person"
pg_dump -Fc -d "$db" -f "$work/before.dump"
as_root cp -p "$ledger" "$work/old-ledger"

evaluate "
  {:ok, _, _} = Ecto.Migrator.with_repo(StabileoRepo.Repo, fn _ ->
    {:ok, r} = StabileoPrivacy.Requests.register(%{\"kind\" => \"erasure\", \"account_id\" => \"$person\", \"contact_email\" => \"drill@example.invalid\"})
    {:ok, r} = StabileoPrivacy.Requests.verify(r, \"registered_mailbox\", \"Answered from the account address\")
    {:ok, r} = StabileoPrivacy.Erasure.restrict(r)
    {:ok, %{status: \"executed\"}} = StabileoPrivacy.Erasure.execute(r)
  end)" > /dev/null
[ "$(sql -c "SELECT count(*) FROM accounts WHERE id = '$person'")" = 0 ] || fail "the account was not erased"

restore_backup() {
  psql -q -d postgres -c "DROP DATABASE $db WITH (FORCE)" -c "CREATE DATABASE $db"
  pg_restore --no-owner -d "$db" "$work/before.dump"
}
restore_backup
[ "$(sql -c "SELECT count(*) FROM accounts WHERE id = '$person'")" = 1 ] || fail "the backup does not have the account"
expect_held restore_needed

as_root cp -p "$ledger" "$work/new-ledger"
as_root cp -p "$work/old-ledger" "$ledger"
expect_held ledger_stale
as_root rm "$ledger"
expect_held ledger_missing
as_root cp -p "$work/new-ledger" "$ledger"

for pass in first second; do
  evaluate 'StabileoPrivacy.Release.reconcile_after_restore() |> IO.inspect()' | grep '{:ok' > /dev/null || fail "the $pass reconciliation failed"
done
[ "$(sql -c "SELECT count(*) FROM accounts WHERE id = '$person'")" = 0 ] || fail "the restored account survived"
[ "$(sql -c "SELECT count(*) FROM oban_jobs WHERE args::text LIKE '%' || encode(sha256(convert_to('$person', 'UTF8')), 'hex') || '%'")" = 0 ] ||
  fail "a job still names the account"
[ "$(sql -c "SELECT count(*) FROM privacy_requests WHERE kind = 'cancellation'")" -ge 1 ] || fail "a request received while held was lost"
expect_open "after reconciling a restored backup, with the requests received meanwhile"
echo "boot drill ($mode) passed"
