#!/usr/bin/env bash
# The whole sandbox procedure with fictitious credentials, end to end, on this machine only: a
# stand-in for `security` (the Keychain is never touched), a stand-in for Paddle's API on
# 127.0.0.1, the backend on its own database, the bootstrap gate and then the real one in front of
# it. No tunnel, no real credential, no request leaves the machine.
#
#   scripts/billing-sandbox/rehearsal.sh
#
# It stops what it started, drops its database and checks every port it used is free again.
set -uo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
here="$root/scripts/billing-sandbox"
inst="${INST:-$(cat "$root/.stabileo-inst" 2>/dev/null || echo 0)}"
work="$(mktemp -d "${TMPDIR:-/tmp}/stabileo-rehearsal.XXXXXX")"
backend_port=$((4100 + inst * 10))
web_port=$((4000 + inst * 10))
admin_port=$((4001 + inst * 10))
gate_port=4190
fake_port=4195
pids=()
failures=0

pass() { echo "PASS  $1"; }
fail() { echo "FAIL  $1"; failures=$((failures + 1)); }
code() { curl -s -o /dev/null -m 10 -w '%{http_code}' "$@"; }
listening() { lsof -nP -iTCP:"$1" -sTCP:LISTEN 2>/dev/null | awk 'NR>1 {print $9}' | sort -u | xargs; }
stop() { for p in "$@"; do pkill -P "$p" 2>/dev/null; kill "$p" 2>/dev/null; done; }

cleanup() {
  stop "${pids[@]}"
  sleep 1
  (cd "$root/backend" && MIX_ENV=dev INST="$inst" DEV_DB="stabileo_sandbox_$inst" mix ecto.drop --quiet >/dev/null 2>&1)
  rm -f "$root/.billing-sandbox-seeded-$inst"
  rm -rf "$work"
}
trap cleanup EXIT

for port in $backend_port $web_port $admin_port $gate_port $fake_port; do
  [ -z "$(listening "$port")" ] || { echo "port $port is in use: stop what runs there first"; exit 1; }
done

mkdir -p "$work/bin"
printf '' >"$work/store"
cat >"$work/bin/security" <<SH
#!/bin/sh
echo "\$1" >>"$work/security.calls"
while [ \$# -gt 0 ]; do [ "\$1" = "-a" ] && name="\$2"; shift; done
line=\$(grep "^\$name=" "$work/store") || exit 44
printf '%s' "\${line#*=}"
SH
chmod +x "$work/bin/security"
export PATH="$work/bin:$PATH"
put() { grep -v "^$1=" "$work/store" >"$work/store.new"; echo "$1=$2" >>"$work/store.new"; mv "$work/store.new" "$work/store"; }
load() { "$1" -c "export PADDLE_API_KEY=stale_from_before BILLING_PROVIDER=stale; . '$here/secrets.sh' >'$work/out' 2>&1; echo \"rc=\$? key=\${PADDLE_API_KEY:-unset} provider=\${BILLING_PROVIDER:-unset}\""; }

api=pdl_sdbx_apikey_rehearsal_only
client=test_rehearsal_only
secret=pdl_ntfset_rehearsal_only
setting=ntfset_rehearsal
webhook_url="https://rehearsal-tunnel.invalid/api/v1/billing/webhooks/paddle"

echo "== credentials (stand-in for the Keychain)"
[ "$(command -v security)" = "$work/bin/security" ] && pass "security resolves to the stand-in, not /usr/bin/security" || fail "security is not the stand-in"
put PADDLE_API_KEY "$api"; put PADDLE_CLIENT_TOKEN "$client"
"$here/secrets-check.sh" >"$work/check"; check_rc=$?
[ "$check_rc" = 1 ] && [ "$(grep -c "present" "$work/check")" = 2 ] && grep -q "missing *PADDLE_WEBHOOK_SECRET" "$work/check" && grep -q "missing *PADDLE_NOTIFICATION_SETTING_ID" "$work/check" && ! grep -q "$api\|$client" "$work/check" && pass "partial check, as today: key and client token present, destination's two values missing, no value shown" || { fail "partial check"; cat "$work/check"; }
put PADDLE_WEBHOOK_SECRET "$secret"
"$here/secrets-check.sh" >"$work/check"; check_rc=$?
[ "$check_rc" = 1 ] && grep -q "missing *PADDLE_NOTIFICATION_SETTING_ID" "$work/check" && ! grep -q "$api\|$secret" "$work/check" && pass "presence check: three present, one missing, no value shown" || fail "presence check"
for sh in bash zsh; do
  [ "$(load "$sh")" = "rc=1 key=unset provider=unset" ] && pass "$sh: one credential missing, nothing loaded, earlier values cleared" || fail "$sh partial load"
done
grep -q "$api\|$secret" "$work/out" && fail "a value was printed" || pass "no value printed"
put PADDLE_NOTIFICATION_SETTING_ID "$setting"; put PADDLE_API_KEY pdl_live_apikey_rehearsal
for sh in bash zsh; do [ "$(load "$sh")" = "rc=1 key=unset provider=unset" ] && pass "$sh: a live key is refused" || fail "$sh live key"; done
put PADDLE_API_KEY "$api"
for sh in bash zsh; do [ "$(load "$sh")" = "rc=0 key=$api provider=paddle" ] && pass "$sh: all four loaded together" || fail "$sh full load"; done

echo "== backend on its own database, 127.0.0.1 only"
(env -u PADDLE_WEBHOOK_SECRET -u PADDLE_API_KEY -u PADDLE_CLIENT_TOKEN -u PADDLE_NOTIFICATION_SETTING_ID \
  bash -c ". '$here/secrets.sh' >/dev/null && INST=$inst GATE_OFF_FILE='$work/off' PADDLE_WEBHOOK_URL='$webhook_url' exec '$here/backend.sh'" >"$work/backend.log" 2>&1) &
pids+=($!)
for _ in $(seq 1 180); do curl -s -o /dev/null "http://127.0.0.1:$backend_port/api/v1/health" && break; sleep 1; done
curl -s -o /dev/null "http://127.0.0.1:$backend_port/api/v1/health" && pass "backend up on stabileo_sandbox_$inst" || { fail "backend did not start"; tail -20 "$work/backend.log"; exit 1; }
[ "$(listening "$backend_port")" = "127.0.0.1:$backend_port" ] && pass "backend listens on 127.0.0.1:$backend_port only" || fail "backend binds $(listening "$backend_port")"

events() { PGPASSWORD="${PGPASSWORD:-postgres}" psql -h localhost -p 5452 -U "${PGUSER:-postgres}" -d "stabileo_sandbox_$inst" -Atc "$1"; }

echo "== bootstrap gate: 503 to everything, no secret, no upstream"
(env -i PATH="$PATH" HOME="$HOME" "$here/gate.sh" bootstrap >"$work/bootstrap.log" 2>&1) &
bootstrap_pid=$!; pids+=($bootstrap_pid)
sleep 1
body='{"event_id":"evt_rehearsal_1","event_type":"customer.updated","occurred_at":"2026-12-18T00:00:00Z","notification_id":"ntf_rehearsal","data":{"id":"ctm_rehearsal"}}'
resign() {
  ts=$(date +%s)
  sig=$(node -e "const c=require('crypto');process.stdout.write(c.createHmac('sha256',process.argv[1]).update(process.argv[2]+':'+process.argv[3]).digest('hex'))" "$secret" "$ts" "$body")
  signed=(-X POST -H 'content-type: application/json' -H "paddle-signature: ts=$ts;h1=$sig" --data-binary "$body")
}
resign
all503=1
for path in /api/v1/billing/webhooks/paddle /api/v1/health /api/v1/auth/me /; do
  [ "$(code "${signed[@]}" "http://127.0.0.1:$gate_port$path")" = 503 ] || all503=0
done
[ "$(code "http://127.0.0.1:$gate_port/api/v1/health")" = 503 ] || all503=0
[ "$all503" = 1 ] && pass "bootstrap answers 503 to signed and unsigned requests on every path" || fail "bootstrap answers"
[ "$(events "select count(*) from billing_events")" = 0 ] && pass "nothing reached the backend through bootstrap" || fail "bootstrap reached the backend"
[ "$(listening "$gate_port")" = "127.0.0.1:$gate_port" ] && pass "bootstrap listens on 127.0.0.1:$gate_port only" || fail "bootstrap binds $(listening "$gate_port")"
"$here/port-owner.sh" bootstrap >"$work/owner" && pass "port-owner: only the bootstrap gate holds $gate_port, so the tunnel may be pointed at it" || { fail "port-owner bootstrap"; cat "$work/owner"; }
node -e "require('net').createServer().once('error',()=>process.exit(0)).once('listening',()=>process.exit(1)).listen($gate_port,'127.0.0.1')" && pass "no other process can listen on $gate_port while the bootstrap holds it" || fail "another process took $gate_port"

echo "== doctor against a stand-in for Paddle"
cat >"$work/fake-paddle.mjs" <<JS
import { createServer } from 'node:http';
import { REQUIRED_EVENTS } from '$here/doctor.mjs';
const [secretKey, port, destination] = process.argv.slice(2);
createServer((req, res) => {
  const ok = req.headers.authorization === 'Bearer $api' && req.url === '/notification-settings/$setting';
  res.writeHead(ok ? 200 : 403, { 'content-type': 'application/json' });
  res.end(JSON.stringify(ok ? { data: { id: '$setting', active: true, type: 'url', destination, endpoint_secret_key: secretKey, api_version: 1, traffic_source: 'all', include_sensitive_fields: false, subscribed_events: REQUIRED_EVENTS.map((name) => ({ name })) } } : {}));
}).listen(Number(port), '127.0.0.1');
JS
doctor() { bash -c ". '$here/secrets.sh' >/dev/null; PADDLE_WEBHOOK_URL='$webhook_url' PADDLE_API_BASE='http://127.0.0.1:$fake_port' GATE_OFF_FILE='$work/off' INST=$inst node '$here/doctor.mjs' --online" >"$work/doctor"; }
for case in "pdl_ntfset_someone_else $webhook_url secret" "$secret http://evil.invalid/api/v1/billing/webhooks/paddle http" "$secret https://evil.invalid/api/v1/billing/webhooks/paddle host"; do
  set -- $case
  node "$work/fake-paddle.mjs" "$1" "$fake_port" "$2" & fake_pid=$!
  sleep 0.5
  doctor && fail "doctor accepted a wrong $3" || pass "doctor --online refuses a wrong $3"
  kill "$fake_pid"; wait "$fake_pid" 2>/dev/null
done
node "$work/fake-paddle.mjs" "$secret" "$fake_port" "$webhook_url" & fake_pid=$!; pids+=($fake_pid)
sleep 0.5
doctor && pass "doctor --online: key, secret, https address, version, traffic and events all right" || { fail "doctor online"; cat "$work/doctor"; }
grep -q "$api\|$secret" "$work/doctor" && fail "doctor printed a value" || pass "doctor prints no value"

echo "== the real gate takes the bootstrap's place"
for port in $web_port $admin_port; do
  node -e "require('http').createServer((q,r)=>{require('fs').appendFileSync('$work/hits-$port','x');r.end()}).listen($port,'127.0.0.1')" & pids+=($!)
done
node -e "
const http=require('http');const fs=require('fs');const seen=new Set();const end=Date.now()+15000;
(function probe(){if(Date.now()>end){fs.writeFileSync('$work/probe',[...seen].sort().join(' '));return;}
const r=http.request({host:'127.0.0.1',port:$gate_port,path:'/api/v1/billing/webhooks/paddle',method:'POST',headers:{'content-type':'application/json'}},(res)=>{seen.add(String(res.statusCode));res.resume();res.on('end',()=>setTimeout(probe,10));});
r.on('error',()=>{seen.add('refused');setTimeout(probe,10);});r.end('{}');})();" & probe_pid=$!
(bash -c ". '$here/secrets.sh' >/dev/null && INST=$inst GATE_OFF_FILE='$work/off' PADDLE_WEBHOOK_URL='$webhook_url' exec '$here/gate.sh' takeover" >"$work/gate.log" 2>&1) & pids+=($!)
for _ in $(seq 1 40); do "$here/port-owner.sh" gate >/dev/null 2>&1 && break; sleep 0.25; done
"$here/port-owner.sh" gate >"$work/owner" && pass "after the takeover only the real gate holds $gate_port" || { fail "port-owner gate"; cat "$work/owner" "$work/gate.log"; exit 1; }
kill -0 "$bootstrap_pid" 2>/dev/null && fail "the bootstrap gate is still running" || pass "the bootstrap gate is gone"
wait "$probe_pid"
answers="$(cat "$work/probe")"
case " $answers " in *" 200 "*|*" 404 "*|*" 500 "*) fail "during the takeover the port answered: $answers" ;; *) pass "during the takeover the port only answered as the gates do ($answers)" ;; esac

echo "== a foreign process on the port is caught"
stop "${pids[-1]}"; sleep 0.5
python3 -m http.server "$gate_port" --bind 127.0.0.1 >/dev/null 2>&1 & intruder=$!
sleep 1
"$here/port-owner.sh" bootstrap >/dev/null && fail "port-owner accepted a foreign process" || pass "port-owner refuses a foreign process on $gate_port before any tunnel"
(bash -c ". '$here/secrets.sh' >/dev/null && INST=$inst GATE_OFF_FILE='$work/off' PADDLE_WEBHOOK_URL='$webhook_url' '$here/gate.sh' takeover" >"$work/takeover-refused.log" 2>&1) && fail "takeover replaced a foreign process" || pass "takeover refuses to replace anything but the bootstrap gate"
kill -0 "$intruder" 2>/dev/null && pass "the foreign process was not killed" || fail "the foreign process was killed"
kill "$intruder"; wait "$intruder" 2>/dev/null; sleep 0.5
(bash -c ". '$here/secrets.sh' >/dev/null && INST=$inst GATE_OFF_FILE='$work/off' PADDLE_WEBHOOK_URL='$webhook_url' exec '$here/gate.sh'" >>"$work/gate.log" 2>&1) & pids+=($!)
for _ in $(seq 1 20); do "$here/port-owner.sh" gate >/dev/null 2>&1 && break; sleep 0.5; done

echo "== webhook gate"
resign

answer="$(curl -s -o /dev/null -m 10 -w '%{http_code} %{time_total}' "${signed[@]}" "http://127.0.0.1:$gate_port/api/v1/billing/webhooks/paddle")"
ms="$(echo "$answer" | awk '{printf "%d", $2 * 1000}')"
[ "${answer%% *}" = 200 ] && [ "$ms" -lt 5000 ] && pass "a signed notification goes through the gate: HTTP 200 in ${ms} ms (Paddle waits 5 s)" || fail "signed notification ($answer)"
row="$(events "select id from billing_events where external_id = 'evt_rehearsal_1'")"
[ -n "$row" ] && [ "$(events "select count(*) from oban_jobs where worker like '%ProcessEvent' and args->>'event_id' = '$row'")" -ge 1 ] && pass "the 200 came with the event and its job both stored" || fail "event or job missing after 200"
for _ in $(seq 1 20); do [ "$(events "select status from billing_events where external_id = 'evt_rehearsal_1'")" = ignored ] && break; sleep 0.5; done
[ "$(events "select count(*) || ':' || string_agg(status, ',') from billing_events where external_id = 'evt_rehearsal_1'")" = "1:ignored" ] && pass "stored once, applied by its job after the answer" || fail "stored event"
resign
[ "$(code "${signed[@]}" "http://127.0.0.1:$gate_port/api/v1/billing/webhooks/paddle")" = 200 ] && [ "$(events "select deliveries from billing_events where external_id = 'evt_rehearsal_1'")" = 2 ] && pass "a repeated delivery is answered 200 and counted, not applied again" || fail "repeat delivery"
[ "$(code -X POST -H 'content-type: application/json' --data-binary "$body" "http://127.0.0.1:$gate_port/api/v1/billing/webhooks/paddle")" = 401 ] && pass "an unsigned one stops at the gate" || fail "unsigned"
fault='{"event_id":"evt_rehearsal_fault","event_type":"customer.updated","occurred_at":"2026-12-18T00:00:00Z","notification_id":"ntf_rehearsal_f","data":{"id":"ctm_rehearsal_f"}}'
fts=$(date +%s)
fsig=$(node -e "const c=require('crypto');process.stdout.write(c.createHmac('sha256',process.argv[1]).update(process.argv[2]+':'+process.argv[3]).digest('hex'))" "$secret" "$fts" "$fault")
fsigned=(-X POST -H 'content-type: application/json' -H "paddle-signature: ts=$fts;h1=$fsig" --data-binary "$fault")
events "alter table billing_events add constraint rehearsal_store_fault check (external_id <> 'evt_rehearsal_fault')" >/dev/null
fcode="$(code "${fsigned[@]}" "http://127.0.0.1:$gate_port/api/v1/billing/webhooks/paddle")"
[ "$fcode" = 502 ] && grep -q '"outcome":"upstream_503"' "$work/gate.log" && pass "a notification that cannot be stored is not confirmed: the backend answers 503, the gate 502, and Paddle sends it again" || fail "store failure answer ($fcode)"
[ "$(events "select count(*) from billing_events where external_id = 'evt_rehearsal_fault'")" = 0 ] && [ "$(events "select count(*) from oban_jobs where worker like '%ProcessEvent' and args->>'event_id' not in (select id::text from billing_events)")" = 0 ] && pass "nothing of it was kept: no event, no orphan job" || fail "store failure left something"
events "alter table billing_events drop constraint rehearsal_store_fault" >/dev/null
[ "$(code "${fsigned[@]}" "http://127.0.0.1:$gate_port/api/v1/billing/webhooks/paddle")" = 200 ] && [ "$(events "select count(*) from billing_events where external_id = 'evt_rehearsal_fault'")" = 1 ] && pass "its redelivery is stored once" || fail "redelivery after store failure"
[ "$(code -X POST -H 'content-type: application/json' -H "paddle-signature: ts=$ts;h1" --data-binary "$body" "http://127.0.0.1:$gate_port/api/v1/billing/webhooks/paddle")" = 401 ] && pass "a malformed signature is 401 and the gate stays up" || fail "malformed signature"
[ "$(code "http://127.0.0.1:$gate_port/api/v1/health")" = 404 ] && pass "nothing else of the backend is reachable through the gate" || fail "other path"
code --request-target "http://127.0.0.1:$admin_port/" "http://127.0.0.1:$gate_port/" >/dev/null
resign
code -H "Host: 127.0.0.1:$web_port" "${signed[@]}" "http://127.0.0.1:$gate_port/api/v1/billing/webhooks/paddle" >/dev/null
code -H "Host: 127.0.0.1:$admin_port" "http://127.0.0.1:$gate_port/" >/dev/null
[ ! -e "$work/hits-$web_port" ] && [ ! -e "$work/hits-$admin_port" ] && pass "ports $web_port and $admin_port are never reached through the gate, whatever the target or Host" || fail "web or admin reached"
[ "$(listening "$gate_port")" = "127.0.0.1:$gate_port" ] && pass "the gate listens on 127.0.0.1:$gate_port only" || fail "gate binds $(listening "$gate_port")"
touch "$work/off"
resign
[ "$(code "${signed[@]}" "http://127.0.0.1:$gate_port/api/v1/billing/webhooks/paddle")" = 503 ] && pass "the off file closes the gate at once" || fail "off file"
grep -q "$secret\|$api\|ctm_rehearsal" "$work/gate.log" && fail "the gate logged a value or the body" || pass "the gate logs no secret and no body"
grep -q "$secret\|$api" "$work/backend.log" && fail "the backend logged a credential" || pass "the backend logs no credential"
grep -qv "^find-generic-password$" "$work/security.calls" && fail "the stand-in was asked to write: $(sort -u "$work/security.calls" | xargs)" || pass "the Keychain stand-in was only read ($(wc -l <"$work/security.calls" | tr -d ' ') reads); nothing was written"

echo "== shutdown"
stop "${pids[@]}"; pids=()
sleep 2
busy=""
for port in $backend_port $web_port $admin_port $gate_port $fake_port; do [ -n "$(listening "$port")" ] && busy="$busy $port"; done
[ -z "$busy" ] && pass "every port is free again" || fail "still listening:$busy"

echo
[ "$failures" = 0 ] && echo "Rehearsal passed." || echo "Rehearsal failed: $failures step(s)."
exit "$failures"
