#!/usr/bin/env bash
# Which of the four Paddle Sandbox credentials the Keychain holds, and whether each looks like a
# sandbox value: present / missing / wrong kind, never the value. Runs in its own process, exports
# nothing and starts nothing. Exit 0 only when all four are there and of the right kind.
set -u

check() {
  local name="$1" pattern="$2" value
  if [ -n "${STABILEO_SANDBOX_KEYCHAIN:-}" ]; then
    value="$(security find-generic-password -s stabileo-paddle-sandbox -a "$name" -w "$STABILEO_SANDBOX_KEYCHAIN" 2>/dev/null)" || value=""
  else
    value="$(security find-generic-password -s stabileo-paddle-sandbox -a "$name" -w 2>/dev/null)" || value=""
  fi
  if [ -z "$value" ]; then
    echo "missing     $name"
    return 1
  fi
  case "$value" in
    $pattern) echo "present     $name" ;;
    *) echo "wrong kind  $name"; return 1 ;;
  esac
}

failed=0
check PADDLE_API_KEY 'pdl_sdbx_apikey_?*' || failed=1
check PADDLE_CLIENT_TOKEN 'test_?*' || failed=1
check PADDLE_WEBHOOK_SECRET 'pdl_ntfset_?*' || failed=1
check PADDLE_NOTIFICATION_SETTING_ID 'ntfset_?*' || failed=1
[ "$failed" = 0 ] && echo "all four present; load them with: source scripts/billing-sandbox/secrets.sh" || echo "not complete: nothing was loaded"
exit "$failed"
