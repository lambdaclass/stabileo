#!/usr/bin/env bash
# Boots the real release against a database and a register of its own and checks what it does when the
# register is missing, down, damaged or ahead of a restored backup: no conversion is dispatched and no
# route answers but health and the reception of privacy requests, until an operator reconciles. The
# register is scripts/privacy/fake_s3.py, on this machine.
#
#   boot-drill.sh plain     runs bin/stabileo directly (any machine; made-up data in a new database)
#   boot-drill.sh systemd   installs infra/systemd/stabileo-backend.service and runs it, sandbox and
#                           all. It writes to /srv/stabileo and /etc/systemd: only on a CI runner.
#
# Needs a built release (make backend.release.build), python3, psql, pg_dump and a PostgreSQL superuser
# at PGHOST/PGPORT/PGUSER/PGPASSWORD. No provider is contacted: none is configured.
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
bucket=$work/bucket
env_file=$root/live/.env
if [ "$mode" = systemd ]; then note=/run/stabileo-backend/privacy-continuity; else note=$work/privacy-continuity; fi

python3 -B -I "$repo/scripts/privacy/fake_s3.py" --dir "$bucket" > "$work/s3-port" &
s3=$!
for _ in $(seq 50); do [ -s "$work/s3-port" ] && break; sleep 0.1; done
s3_port=$(cat "$work/s3-port")
fault() { curl -s -o /dev/null -d "$1" "http://127.0.0.1:$s3_port/__fault"; }
up='{"mode":"none"}' down='{"mode":"drop"}'

cleanup() {
  stop || true
  kill "$s3" 2>/dev/null || true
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
ENV
[ "$mode" = systemd ] || echo "PRIVACY_CONTINUITY_PATH=$note" >> "$work/env"
register="PRIVACY_REGISTER_ENDPOINT=http://127.0.0.1:$s3_port
PRIVACY_REGISTER_BUCKET=register
PRIVACY_REGISTER_KEY=drill-privacy-register-key-of-32-bytes-or-more
PRIVACY_REGISTER_ACCESS_KEY_ID=writer
PRIVACY_REGISTER_SECRET_ACCESS_KEY=writer-secret"
reader="PRIVACY_REGISTER_ACCESS_KEY_ID=reader
PRIVACY_REGISTER_SECRET_ACCESS_KEY=reader-secret"

# The settings of the service, plus what is given; of a line given twice the last one counts.
configure() {
  { cat "$work/env"; printf '%s\n' "$@"; } > "$work/env.now"
  as_root cp "$work/env.now" "$env_file"
  if [ "$mode" = systemd ]; then sudo chown -R app:app "$root" && sudo chmod 0600 "$env_file"; fi
}

# A machine that started again: nothing left in memory, another boot id.
reboot() {
  as_root rm -f "$note"
  python3 -c 'import uuid; print(uuid.uuid4())' > "$work/boot_id"
}
reboot
configure
# macOS has no boot id, so the plain mode brings one, and asks the register again sooner.
[ "$mode" = systemd ] || export ELIXIR_ERL_OPTIONS="-stabileo_privacy boot_id_path \"$work/boot_id\" keeper_every 3000"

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
contents() { (cd "$bucket" && for file in *; do cksum "$file"; done 2>/dev/null) || true; }
untouched() { sql -c "SELECT count(*) FROM oban_jobs WHERE state = 'available' AND attempt = 0"; }

expect_held() {
  local reason=$1 waiting outside
  waiting=$(untouched)
  outside=$(contents)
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
  [ "$(contents)" = "$outside" ] || fail "$reason: a held node wrote to the register"
  [ "${2:-}" = running ] && return
  stop
  ok "held on $reason: requests received, 503 for the rest, $waiting job(s) and the register untouched"
}

expect_open() {
  if [ "${2:-}" != running ]; then
    start
    [ "$code" = 200 ] || fail "health answered $code: $(cat "$work/health")"
  fi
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

refused() {
  local expected=$1 what=$2
  shift 2
  if evaluate "$@" > "$work/refused" 2>&1; then fail "$what was accepted"; fi
  grep -q "$expected" "$work/refused" || { cat "$work/refused"; fail "$what was refused for another reason than $expected"; }
}
task() { evaluate "StabileoPrivacy.Release.$1"; }
survives() { sql -c "SELECT count(*) FROM accounts WHERE id = '$person'"; }

expect_held register_unconfigured
refused register_unconfigured "a deploy without the register's settings" 'StabileoPrivacy.Release.preflight()'
configure "$register"
expect_held register_uninitialized
refused register_uninitialized "a deploy over an empty register" 'StabileoPrivacy.Release.preflight()'
refused say_first_use "creating the register without saying it is the first" 'StabileoPrivacy.Release.init_register()'

if [ "$mode" = systemd ]; then
  printf 'app:\n  hosts:\n    localhost:\n      ansible_connection: local\n' > "$work/inventory.yml"
  (cd "$repo/infra/ansible" && sudo env "PATH=$PATH" "$(command -v ansible-playbook)" -i "$work/inventory.yml" privacy-register-setup.yml -e first_use=true)
else
  task 'init_register(first_use: true)' > /dev/null
fi
task 'preflight()' > /dev/null || fail "the preflight refuses a new register"
refused register_exists "creating the register twice" 'StabileoPrivacy.Release.init_register(first_use: true)'
configure "$register" "$reader"
refused register_read_only "a deploy with credentials that only read" 'StabileoPrivacy.Release.preflight()'
configure "$register"
ok "the register is created once, by hand, and a deploy checks it can write to it"

fault "$down"
expect_held unreachable running
fault "$up"
for _ in $(seq 150); do
  code=$(curl -s -o "$work/health" -w '%{http_code}' "http://127.0.0.1:$port/api/v1/health" || true)
  [ "$code" = 200 ] && break
  sleep 0.5
done
expect_open "a first boot with the register down, once it answers and with nobody doing anything" running

as_root test -s "$note" || fail "the node left no continuity note"
fault "$down"
job "$person"
expect_open "an ordinary restart with the register down"
grep -q "open without the register" <(log) || fail "the log does not say that the register did not answer"
job "$person"
reboot
expect_held unreachable
fault "$up"
expect_open "a machine that started again, with the register back"

job "$person"
# As infra/backup/stabileo-sql-dump.sh makes it and docs/DEPLOY.md loads it.
pg_dump --no-owner --no-privileges -d "$db" > "$work/before.sql"
evaluate "
  {:ok, _, _} = Ecto.Migrator.with_repo(StabileoRepo.Repo, fn _ ->
    {:ok, r} = StabileoPrivacy.Requests.register(%{\"kind\" => \"erasure\", \"account_id\" => \"$person\", \"contact_email\" => \"drill@example.invalid\"})
    {:ok, r} = StabileoPrivacy.Requests.verify(r, \"registered_mailbox\", \"Answered from the account address\")
    StabileoRepo.Hold.open!()
    {:ok, r} = StabileoPrivacy.Erasure.restrict(r)
    {:ok, %{status: \"executed\"}} = StabileoPrivacy.Erasure.execute(r)
    :ok = StabileoPrivacy.Register.sync()
  end)" > /dev/null
[ "$(survives)" = 0 ] || fail "the account was not erased"

mkdir "$work/kept"
cp "$bucket"/* "$work/kept/"
for pass in first second; do
  psql -q -d postgres -c "DROP DATABASE $db WITH (FORCE)" -c "CREATE DATABASE $db"
  psql -X -q -v ON_ERROR_STOP=1 -d "$db" -f "$work/before.sql" > /dev/null
  [ "$(survives)" = 1 ] || fail "the backup does not have the account"
  reboot
  expect_held restore_needed

  if [ "$pass" = first ]; then
    rm "$bucket/entries%2F000000000001"
    expect_held register_incomplete
    cp "$work/kept/entries%2F000000000001" "$bucket/"
    configure "$register" DEPLOY_ENV=another
    expect_held register_foreign
  fi

  configure "$register" "$reader"
  before=$(contents)
  for _ in once twice; do task 'reconcile_after_restore()' > /dev/null || fail "the $pass reconciliation failed"; done
  [ "$(survives)" = 0 ] || fail "the restored account survived"
  [ "$(sql -c "SELECT count(*) FROM oban_jobs WHERE args::text LIKE '%' || encode(sha256(convert_to('$person', 'UTF8')), 'hex') || '%'")" = 0 ] ||
    fail "a job still names the account"
  [ "$(contents)" = "$before" ] || fail "reconciling wrote to the register"
  refused refused "reopening with credentials that only read" 'StabileoPrivacy.Release.reopen_after_restore(cases_reviewed_since: "2000-01-01T00:00:00Z")'
  configure "$register"
  job somebody-else
  expect_held restored_copy
  refused review_cases_since "reopening without reviewing the cases since the backup" 'StabileoPrivacy.Release.reopen_after_restore(cases_reviewed_since: "2999-01-01T00:00:00Z")'
  task 'reopen_after_restore(cases_reviewed_since: "2000-01-01T00:00:00Z")' > /dev/null || fail "the $pass reopening failed"
  [ "$(sql -c "SELECT count(*) FROM privacy_requests WHERE kind = 'cancellation'")" -ge 1 ] || fail "a request received while held was lost"
  expect_open "the $pass time the same backup is restored, reconciled and reopened, with the requests received meanwhile"
done
echo "boot drill ($mode) passed"
