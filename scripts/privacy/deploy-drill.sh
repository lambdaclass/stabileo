#!/usr/bin/env bash
# Runs the real deploy, setup and rollback playbooks against the real release and systemd unit, from
# a release that does not know the erasure ledger (a stand-in that only answers health) onwards.
# Not covered: importing the Nix closure and Caddy, whose tasks are skipped by tag.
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
ledger=$root/privacy-ledger/erasures.log
witness=$root/privacy-witness/head
work=$(mktemp -d)
ansible=$(command -v ansible-playbook)
last_migration_before=20261211012530

cleanup() {
  sudo systemctl stop "$unit" 2> /dev/null || true
  psql -q -d postgres -c "DROP DATABASE IF EXISTS $db WITH (FORCE)" > /dev/null || true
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
sudo rm -rf "$root" "/etc/systemd/system/$unit.service" "/etc/systemd/system/$unit.service.d"
id app > /dev/null 2>&1 || sudo useradd --system --home-dir "$root" --shell /bin/bash app
sudo mkdir -p "$root"/{live,releases,incoming,drill}
sudo cp -R "$repo/infra/ansible" "$root/drill/ansible"
printf 'app:\n  hosts:\n    localhost:\n      ansible_connection: local\n' | sudo tee "$root/drill/inventory.yml" > /dev/null
for verb in start stop; do
  echo "app ALL=(root) NOPASSWD: /usr/bin/systemctl $verb $unit"
done | sudo tee /etc/sudoers.d/privacy-deploy-drill > /dev/null
sudo chmod 0440 /etc/sudoers.d/privacy-deploy-drill
# As the servers have it today: without the ledger's paths, which the setup adds.
grep -v '^ReadWritePaths=' "$repo/infra/systemd/stabileo-backend.service" | sudo tee "/etc/systemd/system/$unit.service" > /dev/null
sudo systemctl daemon-reload
psql -q -d postgres -c "CREATE DATABASE $db"

settings=(
  "DATABASE_URL=ecto://$PGUSER:$PGPASSWORD@$PGHOST:$PGPORT/$db"
  "SECRET_KEY_BASE=drill-secret-key-base-drill-secret-key-base-drill-secret-key-base-0"
  "JWT_SECRET=drill-jwt-secret-drill-jwt-secret-drill-jwt-secret-drill-jwt-secret"
  "PHX_HOST=drill.invalid" "API_URL=https://admin.drill.invalid"
  "ADMIN_FRONTEND_URL=https://admin.drill.invalid" "GEOIP_DATABASE=off" "PORT=$port"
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

playbook() {
  local who=$1
  shift
  sudo -u "$who" env -C "$root/drill/ansible" "PATH=$PATH" HOME="$root" ANSIBLE_LOCAL_TEMP="/tmp/ansible-$who" \
    ANSIBLE_REMOTE_TEMP="/tmp/ansible-$who" "${settings[@]}" "$ansible" -i "$root/drill/inventory.yml" "$@" \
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

evaluate() {
  # shellcheck disable=SC2016
  sudo -u app bash -c 'cd / && set -a && . "$1/live/.env" && set +a && RELEASE_TMP=$(mktemp -d) RELEASE_DISTRIBUTION=none "$1/live/backend/bin/stabileo" eval "$2"' _ "$root" "$1"
}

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
if deploy one00000; then fail "the first deploy passed on a server nobody prepared"; fi
grep -q 'privacy-ledger-setup.yml' "$work/ansible.log" || fail "the failure does not say what to run"
undisturbed "the first deploy" old
sudo test ! -e "$ledger" || fail "the deploy created the ledger"
[ "$(sql -c "SELECT count(*) FROM information_schema.tables WHERE table_name = 'privacy_requests'")" = 0 ] || fail "it migrated"
ok "the first deploy stops at its preflight; the old release never stopped"

playbook root privacy-ledger-setup.yml -e first_use=true -e "release_dir=$root/tmp-one00000" || fail "the setup failed"
[ "$(sudo cat "$ledger" | wc -l)" = 1 ] || fail "the setup left no ledger"
sudo test -s "$witness" || fail "the setup left no witness"
undisturbed "the setup" old
ok "an operator prepares the ledger and the witness; the old release never stopped"

artifact one00000
deploy one00000 || fail "the second deploy failed"
serves_new || fail "the new release does not answer"
ok "the second deploy passes, healthy"

rollback true || fail "a rollback with nothing recorded failed"
serves_old || fail "the old release is not back"
[ "$(sql -c "SELECT count(*) FROM information_schema.tables WHERE table_name = 'privacy_requests'")" = 0 ] || fail "the migrations stayed"
ok "with nothing recorded, code and migrations go back"

artifact two00000
deploy two00000 || fail "the deploy after the rollback failed"
serves_new || fail "the new release does not answer after the rollback"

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
grep -q 'does not know the erasure ledger' "$work/ansible.log" || fail "the refusal does not say why"
undisturbed "the refused rollback" new
ok "with an erasure recorded, going back to the old release is refused before stopping anything"

sudo mv "$ledger" "$work/ledger"
if rollback; then fail "it went back with requests in the database"; fi
grep -q 'rollback refused' "$work/ansible.log" || fail "the live release was not asked"
undisturbed "the second refusal" new
sudo mv "$work/ledger" "$ledger"
ok "the database alone is enough to refuse it"

sudo systemctl stop "$unit"
sudo mv "$root/live" "$root/aside"
sudo mv "$root/releases/stabileo-old" "$root/live"
sudo systemctl start "$unit" 2> /dev/null || true
sleep 2
[ "$(health)" = 000 ] || fail "the old release started over the ledger"
journal_says 'does not know the erasure ledger'
sudo systemctl stop "$unit"
sudo mv "$root/live" "$root/releases/stabileo-old"
sudo mv "$root/aside" "$root/live"
ok "put in place by hand, the unit refuses to start it"

head=$(evaluate 'IO.puts(StabileoPrivacy.Ledger.head_line())' | sed -n 's/.*ledger line //p')
evaluate '
  config = Application.fetch_env!(:stabileo_privacy, :ledger)
  [json, _] = config[:witness] |> File.read!() |> String.trim() |> String.split("\t")
  old = DateTime.utc_now() |> DateTime.add(-2, :day) |> DateTime.truncate(:second) |> DateTime.to_iso8601()
  json = json |> Jason.decode!() |> Map.put("at", old) |> Jason.encode!()
  mac = :crypto.mac(:hmac, :sha256, config[:key], json) |> Base.encode16(case: :lower)
  File.write!(config[:witness], json <> "\t" <> mac <> "\n")'
sudo systemctl start "$unit"
wait_health 503
journal_says 'external_check_needed'
if evaluate "StabileoPrivacy.Release.verify_external_head(\"999 ${head#* }\")" > /dev/null 2>&1; then fail "a copy that is ahead was accepted"; fi
sudo systemctl stop "$unit"
evaluate "StabileoPrivacy.Release.verify_external_head(\"$head\")" > /dev/null || fail "the right head was refused"
sudo systemctl start "$unit"
wait_health 200
ok "a machine that comes back from two days ago waits until its ledger is compared with the external copy"
echo "deploy drill passed"
