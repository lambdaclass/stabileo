#!/usr/bin/env bash
# The whole sandbox procedure with fictitious credentials, end to end, on this machine only:
# a throwaway keychain, a stand-in for Paddle's API on 127.0.0.1, the backend on its own database
# and the gate in front of it. No tunnel, no real credential, no request leaves the machine.
#
#   scripts/billing-sandbox/rehearsal.sh
#
# It restores the keychain search list, stops what it started and drops its database on exit.
set -uo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
here="$root/scripts/billing-sandbox"
inst="${INST:-$(cat "$root/.stabileo-inst" 2>/dev/null || echo 0)}"
work="$(mktemp -d "${TMPDIR:-/tmp}/stabileo-rehearsal.XXXXXX")"
keychain="$work/rehearsal.keychain-db"
original_list="$(security list-keychains -d user | tr -d '"' | xargs)"
backend_pid="" gate_pid="" fake_pid="" failures=0

pass() { echo "PASS  $1"; }
fail() { echo "FAIL  $1"; failures=$((failures + 1)); }

cleanup() {
  [ -n "$gate_pid" ] && kill "$gate_pid" 2>/dev/null
  [ -n "$fake_pid" ] && kill "$fake_pid" 2>/dev/null
  if [ -n "$backend_pid" ]; then pkill -P "$backend_pid" 2>/dev/null; kill "$backend_pid" 2>/dev/null; fi
  sleep 1
  security delete-keychain "$keychain" 2>/dev/null
  # shellcheck disable=SC2086
  security list-keychains -d user -s $original_list
  (cd "$root/backend" && MIX_ENV=dev INST="$inst" DEV_DB="stabileo_sandbox_$inst" mix ecto.drop --quiet >/dev/null 2>&1)
  rm -f "$root/.billing-sandbox-seeded-$inst"
  rm -rf "$work"
}
trap cleanup EXIT

security create-keychain -p rehearsal "$keychain" >/dev/null
security unlock-keychain -p rehearsal "$keychain"
# shellcheck disable=SC2086
security list-keychains -d user -s $original_list

put() { security add-generic-password -U -s stabileo-paddle-sandbox -a "$1" -w "$2" "$keychain"; }
load() { (export STABILEO_SANDBOX_KEYCHAIN="$keychain" PADDLE_API_KEY=stale_from_before BILLING_PROVIDER=stale; source "$here/secrets.sh" >"$work/out" 2>&1; echo "rc=$? key=${PADDLE_API_KEY:-unset} provider=${BILLING_PROVIDER:-unset}") ; }

api=pdl_sdbx_apikey_rehearsal_only
client=test_rehearsal_only
secret=pdl_ntfset_rehearsal_only
setting=ntfset_rehearsal

put PADDLE_API_KEY "$api"; put PADDLE_CLIENT_TOKEN "$client"; put PADDLE_WEBHOOK_SECRET "$secret"
[ "$(load)" = "rc=1 key=unset provider=unset" ] && pass "one credential missing: error, nothing loaded, earlier values cleared" || fail "partial load"
grep -q "$api\|$secret" "$work/out" && fail "a value was printed" || pass "no value printed"

put PADDLE_NOTIFICATION_SETTING_ID "$setting"; put PADDLE_API_KEY pdl_live_apikey_rehearsal
[ "$(load)" = "rc=1 key=unset provider=unset" ] && pass "a live key: refused, nothing loaded" || fail "live key"

put PADDLE_API_KEY "$api"
[ "$(load)" = "rc=0 key=$api provider=paddle" ] && pass "all four sandbox values: loaded together" || fail "full load"

export STABILEO_SANDBOX_KEYCHAIN="$keychain"
# shellcheck disable=SC1091
source "$here/secrets.sh" >/dev/null 2>&1
unset STABILEO_SANDBOX_KEYCHAIN

cat >"$work/fake-paddle.mjs" <<JS
import { createServer } from 'node:http';
const secret = process.argv[2];
createServer((req, res) => {
  const ok = req.headers.authorization === 'Bearer $api' && req.url === '/notification-settings/$setting';
  res.writeHead(ok ? 200 : 403, { 'content-type': 'application/json' });
  res.end(JSON.stringify(ok ? { data: { id: '$setting', active: true, type: 'url', destination: 'https://rehearsal.invalid/api/v1/billing/webhooks/paddle', endpoint_secret_key: secret } } : {}));
}).listen(Number(process.argv[3]), '127.0.0.1');
JS
fake_port=4195
node "$work/fake-paddle.mjs" pdl_ntfset_someone_else "$fake_port" & fake_pid=$!
sleep 0.5
PADDLE_API_BASE="http://127.0.0.1:$fake_port" GATE_OFF_FILE="$work/off" node "$here/doctor.mjs" --online >"$work/doctor" && fail "doctor accepted another destination's secret" || pass "doctor --online: another destination's secret is refused"
kill "$fake_pid"; wait "$fake_pid" 2>/dev/null
node "$work/fake-paddle.mjs" "$secret" "$fake_port" & fake_pid=$!
sleep 0.5
PADDLE_API_BASE="http://127.0.0.1:$fake_port" GATE_OFF_FILE="$work/off" node "$here/doctor.mjs" --online >"$work/doctor" && pass "doctor --online: key accepted, secret is the destination's own" || { fail "doctor online"; cat "$work/doctor"; }
grep -q "$api\|$secret" "$work/doctor" && fail "doctor printed a value" || pass "doctor prints no value"

backend_port=$((4100 + inst * 10))
(INST="$inst" GATE_OFF_FILE="$work/off" "$here/backend.sh" >"$work/backend.log" 2>&1) & backend_pid=$!
for _ in $(seq 1 180); do curl -s -o /dev/null "http://127.0.0.1:$backend_port/api/v1/health" && break; sleep 1; done
curl -s -o /dev/null "http://127.0.0.1:$backend_port/api/v1/health" && pass "backend up on stabileo_sandbox_$inst, 127.0.0.1:$backend_port" || { fail "backend did not start"; tail -20 "$work/backend.log"; exit 1; }

(INST="$inst" GATE_OFF_FILE="$work/off" "$here/gate.sh" >"$work/gate.log" 2>&1) & gate_pid=$!
sleep 1

body='{"event_id":"evt_rehearsal_1","event_type":"customer.updated","occurred_at":"2026-12-18T00:00:00Z","notification_id":"ntf_rehearsal","data":{"id":"ctm_rehearsal"}}'
ts=$(date +%s)
sig=$(node -e "const c=require('crypto');process.stdout.write(c.createHmac('sha256',process.argv[1]).update(process.argv[2]+':'+process.argv[3]).digest('hex'))" "$secret" "$ts" "$body")
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }

[ "$(code -X POST -H 'content-type: application/json' -H "paddle-signature: ts=$ts;h1=$sig" --data-binary "$body" http://127.0.0.1:4190/api/v1/billing/webhooks/paddle)" = 200 ] && pass "a signed notification goes through the gate" || fail "signed notification"
[ "$(code -X POST -H 'content-type: application/json' --data-binary "$body" http://127.0.0.1:4190/api/v1/billing/webhooks/paddle)" = 401 ] && pass "an unsigned one stops at the gate" || fail "unsigned"
[ "$(code http://127.0.0.1:4190/api/v1/health)" = 404 ] && pass "nothing else of the backend is reachable through the gate" || fail "other path"

stored=$(PGPASSWORD="${PGPASSWORD:-postgres}" psql -h localhost -p 5452 -U "${PGUSER:-postgres}" -d "stabileo_sandbox_$inst" -Atc "select count(*) || ':' || string_agg(status, ',') from billing_events where external_id = 'evt_rehearsal_1'")
[ "$stored" = "1:ignored" ] && pass "the notification is stored once in the sandbox database" || fail "stored event ($stored)"

touch "$work/off"
[ "$(code -X POST -H 'content-type: application/json' -H "paddle-signature: ts=$ts;h1=$sig" --data-binary "$body" http://127.0.0.1:4190/api/v1/billing/webhooks/paddle)" = 503 ] && pass "the off file closes the gate at once" || fail "off file"
grep -q "$secret\|$api\|ctm_rehearsal" "$work/gate.log" && fail "the gate logged a value or the body" || pass "the gate logs no secret and no body"

echo
[ "$failures" = 0 ] && echo "Rehearsal passed." || echo "Rehearsal failed: $failures step(s)."
exit "$failures"
