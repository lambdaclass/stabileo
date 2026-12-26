#!/usr/bin/env bash
# Says whether the only thing listening on the gate's port is this kit's gate in the given mode,
# before a tunnel is pointed at it and after the bootstrap gate is replaced. Prints PASS or FAIL
# and a pid, never a value; exit 1 on FAIL.
#
#   scripts/billing-sandbox/port-owner.sh bootstrap|gate
set -uo pipefail
mode="${1:?bootstrap or gate}"
port="${GATE_PORT:-4190}"
pids="$(lsof -nP -iTCP:"$port" -sTCP:LISTEN -t 2>/dev/null | sort -u)"
count="$(printf '%s' "$pids" | grep -c . || true)"
if [ "$count" != 1 ]; then
  echo "FAIL  $count processes listen on port $port; expected only the $mode gate"
  exit 1
fi
cmd="$(ps -o command= -p "$pids")"
addrs="$(lsof -nP -a -p "$pids" -iTCP:"$port" -sTCP:LISTEN 2>/dev/null | awk 'NR>1 {print $9}' | sort -u | xargs)"
case "$cmd" in
  *webhook-gate.mjs*--bootstrap*) found=bootstrap ;;
  *webhook-gate.mjs*) found=gate ;;
  *) found=other ;;
esac
if [ "$found" != "$mode" ] || [ "$addrs" != "127.0.0.1:$port" ]; then
  echo "FAIL  port $port is held by pid $pids ($found, on $addrs), not by the $mode gate on 127.0.0.1"
  exit 1
fi
echo "PASS  port $port is held only by the $mode gate (pid $pids) on 127.0.0.1"
