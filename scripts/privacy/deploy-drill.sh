#!/usr/bin/env bash
# Runs the real deploy, setup and rollback playbooks against the real release and systemd unit, from
# a release that does not know the erasure register (a stand-in that only answers health) onwards.
# The register is scripts/privacy/fake_s3.py, on this machine. Not covered: importing the Nix closure
# and Caddy, whose tasks are skipped by tag.
#
# It replaces /srv/stabileo and the unit, so it only runs on a CI runner. Needs a built release (make
# backend.release.build), psql, ansible-playbook and a PostgreSQL superuser.
set -euo pipefail

[ "${CI:-}" = true ] || { echo "the deploy drill is for a CI runner"; exit 2; }
repo=$(cd "$(dirname "$0")/../.." && pwd)
built=${RELEASE:-$repo/backend/_build/prod/rel/stabileo}
export PGHOST=${PGHOST:-localhost} PGPORT=${PGPORT:-5452} PGUSER=${PGUSER:-postgres} PGPASSWORD=${PGPASSWORD:-postgres}
db=privacy_deploy_$$
port=4196
unit=stabileo-backend
root=/srv/stabileo
marker=$root/privacy-register-in-use
work=$(mktemp -d)
ansible=$(command -v ansible-playbook)
last_migration_before=20261215150814

bucket=$work/bucket
python3 -B -I "$repo/scripts/privacy/fake_s3.py" --dir "$bucket" > "$work/s3-port" &
s3=$!
for _ in $(seq 50); do [ -s "$work/s3-port" ] && break; sleep 0.1; done
s3_port=$(cat "$work/s3-port")
entries() { find "$bucket" -name 'entries%2F0*' | wc -l | tr -d ' '; }
fault() { curl -s -o /dev/null -d "{\"mode\":\"$1\"}" "http://127.0.0.1:$s3_port/__fault"; }

cleanup() {
  sudo systemctl stop "$unit" 2> /dev/null || true
  psql -q -d postgres -c "DROP DATABASE IF EXISTS $db WITH (FORCE)" > /dev/null || true
  kill "$s3" 2> /dev/null || true
  sudo rm -rf "$work"
}
trap cleanup EXIT

sql() { psql -X -q -t -A -v ON_ERROR_STOP=1 -d "$db" "$@"; }
ok() { echo "ok: $*"; }
fail() {
  echo "FAIL: $*"
  tail -60 "$work/ansible.log" 2> /dev/null || true
  sudo journalctl -u "$unit" --no-pager -o cat -n 40
  exit 1
}

sudo systemctl stop "$unit" 2> /dev/null || true
sudo rm -rf "$root" "/etc/systemd/system/$unit.service" "/etc/systemd/system/$unit.service.d" "/run/$unit"
id app > /dev/null 2>&1 || sudo useradd --system --home-dir "$root" --shell /bin/bash app
sudo mkdir -p "$root"/{live,releases,incoming,drill}
sudo cp -R "$repo/infra/ansible" "$root/drill/ansible"
printf 'app:\n  hosts:\n    localhost:\n      ansible_connection: local\n' | sudo tee "$root/drill/inventory.yml" > /dev/null
for verb in start stop; do
  echo "app ALL=(root) NOPASSWD: /usr/bin/systemctl $verb $unit"
done | sudo tee /etc/sudoers.d/privacy-deploy-drill > /dev/null
sudo chmod 0440 /etc/sudoers.d/privacy-deploy-drill
# As the servers have it today: without what the setup adds.
grep -v '^RuntimeDirectoryPreserve=\|^ExecStartPre=' "$repo/infra/systemd/stabileo-backend.service" |
  sed 's|^Environment=RELEASE_TMP=.*|Environment=RELEASE_TMP=/run/stabileo-backend|' | sudo tee "/etc/systemd/system/$unit.service" > /dev/null
sudo systemctl daemon-reload
psql -q -d postgres -c "CREATE DATABASE $db"

settings=(
  "DATABASE_URL=ecto://$PGUSER:$PGPASSWORD@$PGHOST:$PGPORT/$db"
  "SECRET_KEY_BASE=drill-secret-key-base-drill-secret-key-base-drill-secret-key-base-0"
  "JWT_SECRET=drill-jwt-secret-drill-jwt-secret-drill-jwt-secret-drill-jwt-secret"
  "PHX_HOST=drill.invalid" "API_URL=https://admin.drill.invalid"
  "ADMIN_FRONTEND_URL=https://admin.drill.invalid" "GEOIP_DATABASE=off" "PORT=$port"
)
register=(
  "PRIVACY_REGISTER_ENDPOINT=http://127.0.0.1:$s3_port" "PRIVACY_REGISTER_BUCKET=register"
  "PRIVACY_REGISTER_ACCESS_KEY_ID=writer" "PRIVACY_REGISTER_SECRET_ACCESS_KEY=writer-secret"
  "PRIVACY_REGISTER_KEY=drill-privacy-register-key-of-32-bytes-or-more"
)

old=$work/old/backend
mkdir -p "$old/bin" "$old/lib/stabileo_repo-0.0.0/priv/repo/migrations"
touch "$old/lib/stabileo_repo-0.0.0/priv/repo/migrations/${last_migration_before}_last_before.exs"
cat > "$old/bin/stabileo" << 'STUB'
#!/bin/bash
[ "$1" = start ] || exit 0
exec /usr/bin/python3 -c '
import os, http.server
class Health(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b"old release")
http.server.HTTPServer(("127.0.0.1", int(os.environ["PORT"])), Health).serve_forever()'
STUB
chmod +x "$old/bin/stabileo"
sudo cp -R "$old" "$root/live/backend"
printf '%s\n' "${settings[@]}" | sudo tee "$root/live/.env" > /dev/null
sudo chown -R app:app "$root"
sudo systemctl start "$unit"

given=()
playbook() {
  local who=$1
  shift
  sudo -u "$who" env -C "$root/drill/ansible" "PATH=$PATH" HOME="$root" ANSIBLE_LOCAL_TEMP="/tmp/ansible-$who" \
    ANSIBLE_REMOTE_TEMP="/tmp/ansible-$who" "${settings[@]}" "${given[@]}" "$ansible" -i "$root/drill/inventory.yml" "$@" \
    2>&1 | tee "$work/ansible.log" > /dev/null
}

artifact() {
  local sha=$1 broken=${2:-}
  mkdir -p "$work/$sha/frontends" "$work/$sha/caddy"
  cp -R "$built" "$work/$sha/backend"
  chmod -R u+w "$work/$sha"
  # shellcheck disable=SC2016
  [ -z "$broken" ] || sed -i '1a [ "$1" = start ] \&\& exit 1' "$work/$sha/backend/bin/stabileo"
  touch "$work/$sha/frontends/index.html" "$work/$sha/caddy/Caddyfile"
  tar -C "$work/$sha" -czf "$work/$sha.tar.gz" .
  sudo install -o app -g app "$work/$sha.tar.gz" "$root/incoming/stabileo-release-$sha.tar.gz"
  rm -rf "${work:?}/$sha" "$work/$sha.tar.gz"
}

deploy() { playbook app deploy-app.yml --skip-tags nix,caddy -e "commit_sha=$1"; }
rollback() { playbook app rollback.yml -e "rollback_db=${1:-false}"; }
main_pid() { systemctl show "$unit" --property=MainPID --value; }
body() { curl -s "http://127.0.0.1:$port/api/v1/health"; }
health() { curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$port/api/v1/health"; }
serves_old() { [ "$(body)" = "old release" ]; }
serves_new() { [ "$(health)" = 200 ] && ! serves_old; }

evaluate_in() {
  # shellcheck disable=SC2016
  sudo -u app bash -c 'cd / && set -a && . "$1/.env" && set +a && RELEASE_TMP=$(mktemp -d) RELEASE_DISTRIBUTION=none "$1/backend/bin/stabileo" eval "$2"' _ "$root/$1" "$2"
}
evaluate() { evaluate_in live "$1"; }

undisturbed() {
  [ "$(main_pid)" = "$before" ] || fail "$1: the service restarted"
  "serves_$2" || fail "$1: another release answers"
}

journal_says() { grep -q "$1" <(sudo journalctl -u "$unit" --no-pager -o cat -n 40) || fail "the journal does not say: $1"; }

wait_health() {
  for _ in $(seq 60); do
    [ "$(health)" = "$1" ] && return
    sleep 0.5
  done
  fail "health is $(health), not $1"
}

wait_health 200
serves_old || fail "the old release does not answer"

artifact one00000
before=$(main_pid)
if deploy one00000; then fail "a deploy without the register's settings passed"; fi
grep -q 'PRIVACY_REGISTER_ENDPOINT must be set' "$work/ansible.log" || fail "the failure does not say what is missing"
undisturbed "the deploy without settings" old
given=("${register[@]}")
if deploy one00000; then fail "a deploy passed on a server nobody prepared"; fi
grep -q 'privacy-register-setup.yml' "$work/ansible.log" || fail "the failure does not say what to run"
undisturbed "the deploy on an unprepared server" old
ok "the first deploys stop before touching anything; the old release never stopped"

playbook root privacy-register-setup.yml || fail "the setup of the unit failed"
if deploy one00000; then fail "a deploy passed without a register"; fi
grep -q 'register_uninitialized' "$work/ansible.log" || fail "the failure does not say that there is no register"
[ "$(entries)" = 0 ] || fail "a deploy created the register"
playbook root privacy-register-setup.yml -e first_use=true -e "release_dir=$root/tmp-one00000" || fail "the setup failed"
[ "$(entries)" = 1 ] || fail "the setup left no register"
undisturbed "the setup" old
[ "$(sql -c "SELECT count(*) FROM information_schema.tables WHERE table_name = 'privacy_requests'")" = 0 ] || fail "it migrated"
sudo test ! -e "$marker" || fail "the server was marked before a release that knows the register"
ok "an operator prepares the unit and the register; the old release never stopped"

fault drop
if deploy one00000; then fail "a deploy passed with the register down"; fi
undisturbed "the deploy with the register down" old
fault none
deploy one00000 || fail "the deploy after the setup failed"
serves_new || fail "the new release does not answer"
sudo test -e "$marker" || fail "the server is not marked"
ok "with the register down the deploy does not start; with it back it passes, healthy"

before=$(main_pid)
if rollback; then fail "the code went back alone, to a release that cannot write balances on this schema"; fi
grep -q 'Refuse a code-only rollback across the credit migrations' "$work/ansible.log" || fail "the refusal does not say why"
undisturbed "the refused code-only rollback" new
sudo test -e "$marker" || fail "the refused rollback removed the mark"
ok "the code does not go back alone across the credit migrations; the service never stopped"

rollback true || fail "a rollback of the migrations with nothing recorded failed"
serves_old || fail "the old release is not back"
sudo test ! -e "$marker" || fail "the mark stayed, so the old release could not start again"
[ "$(sql -c "SELECT count(*) FROM information_schema.tables WHERE table_name = 'privacy_requests'")" = 0 ] || fail "the migrations stayed"
artifact two00001
if deploy two00001; then fail "a database that lost its ledger was taken for a new one"; fi
grep -q 'restore_needed' "$work/ansible.log" || fail "the failure does not say that the database went back"
serves_old || fail "the old release stopped"
evaluate_in tmp-two00001 'StabileoRepo.Release.migrate()' > /dev/null || fail "the migrations failed"
evaluate_in tmp-two00001 'StabileoPrivacy.Release.reconcile_after_restore()' > /dev/null || fail "the reconciliation failed"
evaluate_in tmp-two00001 'StabileoPrivacy.Release.reopen_after_restore(cases_reviewed_since: "2000-01-01T00:00:00Z")' > /dev/null || fail "the reopening failed"
artifact two00001
deploy two00001 || fail "the deploy after reopening failed"
serves_new || fail "the new release does not answer after reopening"
ok "undoing the migrations makes it an old copy, which an operator reconciles and reopens"

artifact bad00000 broken
if deploy bad00000; then fail "a release that does not start was accepted"; fi
[ "$(health)" = 200 ] && fail "the broken release answers"
rollback || fail "the rollback to a compatible release failed"
serves_new || fail "the compatible release is not back"
ok "a failure after the swap is undone with the compatible release kept aside"

person=$(sql -c "INSERT INTO accounts (id, email, name, is_active, inserted_at, updated_at)
                 VALUES (gen_random_uuid(), 'drill@example.invalid', 'Drill', true, now(), now()) RETURNING id")
evaluate "
  {:ok, _, _} = Ecto.Migrator.with_repo(StabileoRepo.Repo, fn _ ->
    {:ok, r} = StabileoPrivacy.Requests.register(%{\"kind\" => \"erasure\", \"account_id\" => \"$person\", \"contact_email\" => \"drill@example.invalid\"})
    {:ok, r} = StabileoPrivacy.Requests.verify(r, \"registered_mailbox\", \"Answered from the account address\")
    StabileoRepo.Hold.open!()
    {:ok, r} = StabileoPrivacy.Erasure.restrict(r)
    {:ok, %{status: \"executed\"}} = StabileoPrivacy.Erasure.execute(r)
  end)" > /dev/null
[ "$(sql -c "SELECT count(*) FROM accounts WHERE id = '$person'")" = 0 ] || fail "the account was not erased"

sudo -u app bash -c "rm -rf $root/releases/* && mkdir $root/releases/stabileo-old"
sudo cp -R "$old" "$root/releases/stabileo-old/backend"
sudo cp "$root/live/.env" "$root/releases/stabileo-old/.env"
sudo chown -R app:app "$root/releases"
before=$(main_pid)
if rollback; then fail "it went back to a release that ignores the erasure"; fi
grep -q 'rollback refused' "$work/ansible.log" || fail "the refusal does not say why"
undisturbed "the refused rollback" new
sudo test -e "$marker" || fail "the refused rollback removed the mark"
ok "with an erasure recorded, going back to the old release is refused before stopping anything"

sudo systemctl stop "$unit"
sudo mv "$root/live" "$root/aside"
sudo cp -a "$root/releases/stabileo-old" "$root/live"
sudo systemctl start "$unit" 2> /dev/null || true
sleep 2
[ "$(health)" = 000 ] || fail "the old release started over the register"
journal_says 'does not know the erasure register'
if rollback; then fail "it went back with nobody to ask what is recorded"; fi
grep -q 'nothing here can tell' "$work/ansible.log" || fail "the second refusal does not say why"
sudo systemctl stop "$unit"
sudo rm -rf "$root/live"
sudo mv "$root/aside" "$root/live"
ok "put in place by hand, the unit refuses to start it, and a rollback refuses too"

sudo systemctl start "$unit"
wait_health 200
sudo test -s /run/stabileo-backend/privacy-continuity || fail "the service left no continuity note"
[ "$(sudo ls /run/stabileo-backend)" = privacy-continuity ] || fail "something else stays in the runtime directory"
fault drop
sudo systemctl stop "$unit"
sudo test -s /run/stabileo-backend/privacy-continuity || fail "the note did not survive the stop"
sudo systemctl start "$unit"
wait_health 200
journal_says 'open without the register'
sudo systemctl stop "$unit"
sudo rm /run/stabileo-backend/privacy-continuity
sudo systemctl start "$unit"
wait_health 503
journal_says 'HELD, unreachable'
fault none
sudo systemctl restart "$unit"
wait_health 200
ok "an ordinary restart opens with the register down; a machine that lost its memory waits for it"
echo "deploy drill passed"
