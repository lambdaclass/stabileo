#!/usr/bin/env bash
# Loads the Paddle Sandbox credentials into this shell, all or none, without printing them.
#
# GitHub Environments secrets exist only inside Actions runs; a local terminal never sees them.
# The same values are kept once in the macOS Keychain, typed at `security`'s own prompt (`-w`
# last, with no value), so they stay out of the shell history and out of the repository:
#
#   security add-generic-password -U -s stabileo-paddle-sandbox -a PADDLE_API_KEY -w
#   security add-generic-password -U -s stabileo-paddle-sandbox -a PADDLE_CLIENT_TOKEN -w
#   security add-generic-password -U -s stabileo-paddle-sandbox -a PADDLE_WEBHOOK_SECRET -w
#   security add-generic-password -U -s stabileo-paddle-sandbox -a PADDLE_NOTIFICATION_SETTING_ID -w
#
#   source scripts/billing-sandbox/secrets.sh
#
# Every variable it manages is cleared first, so nothing from an earlier run survives. The four
# values are read and checked before any is exported: if one is missing or is not a sandbox value,
# none is loaded and it returns 1. STABILEO_SANDBOX_KEYCHAIN names another keychain file (tests).
# A prefix does not prove a value belongs to the sandbox account: `doctor.mjs --online` checks the
# key against the sandbox API and the webhook secret against its own destination.
#
# Works sourced from bash and from macOS's zsh. To see which of the four are there without loading
# anything, run `scripts/billing-sandbox/secrets-check.sh`.

_stabileo_sandbox_clear() {
  unset PADDLE_API_KEY PADDLE_CLIENT_TOKEN PADDLE_WEBHOOK_SECRET PADDLE_NOTIFICATION_SETTING_ID \
    PADDLE_ENVIRONMENT BILLING_PROVIDER STABILEO_SANDBOX_READY
}

_stabileo_sandbox_read() {
  if [ -n "${STABILEO_SANDBOX_KEYCHAIN:-}" ]; then
    security find-generic-password -s stabileo-paddle-sandbox -a "$1" -w "$STABILEO_SANDBOX_KEYCHAIN" 2>/dev/null
  else
    security find-generic-password -s stabileo-paddle-sandbox -a "$1" -w 2>/dev/null
  fi
}

_stabileo_sandbox_load() {
  local api client webhook setting failed=0
  api="$(_stabileo_sandbox_read PADDLE_API_KEY)" || { echo "missing: PADDLE_API_KEY" >&2; failed=1; }
  client="$(_stabileo_sandbox_read PADDLE_CLIENT_TOKEN)" || { echo "missing: PADDLE_CLIENT_TOKEN" >&2; failed=1; }
  webhook="$(_stabileo_sandbox_read PADDLE_WEBHOOK_SECRET)" || { echo "missing: PADDLE_WEBHOOK_SECRET" >&2; failed=1; }
  setting="$(_stabileo_sandbox_read PADDLE_NOTIFICATION_SETTING_ID)" || { echo "missing: PADDLE_NOTIFICATION_SETTING_ID" >&2; failed=1; }

  case "$api" in pdl_sdbx_apikey_?*) ;; "") ;; *) echo "refused: PADDLE_API_KEY is not a sandbox key" >&2; failed=1 ;; esac
  case "$client" in test_?*) ;; "") ;; *) echo "refused: PADDLE_CLIENT_TOKEN is not a sandbox token" >&2; failed=1 ;; esac
  case "$webhook" in pdl_ntfset_?*) ;; "") ;; *) echo "refused: PADDLE_WEBHOOK_SECRET is not a notification secret" >&2; failed=1 ;; esac
  case "$setting" in ntfset_?*) ;; "") ;; *) echo "refused: PADDLE_NOTIFICATION_SETTING_ID is not a notification setting id" >&2; failed=1 ;; esac

  [ "$failed" = 0 ] || return 1

  export PADDLE_API_KEY="$api" PADDLE_CLIENT_TOKEN="$client" PADDLE_WEBHOOK_SECRET="$webhook" \
    PADDLE_NOTIFICATION_SETTING_ID="$setting" PADDLE_ENVIRONMENT=sandbox BILLING_PROVIDER=paddle \
    STABILEO_SANDBOX_READY=1
}

_stabileo_sandbox_clear

if _stabileo_sandbox_load; then
  echo "Paddle Sandbox credentials loaded for this shell (values not shown). Next: node scripts/billing-sandbox/doctor.mjs --online"
  _stabileo_sandbox_status=0
else
  _stabileo_sandbox_clear
  echo "Nothing loaded." >&2
  _stabileo_sandbox_status=1
fi

unset -f _stabileo_sandbox_read _stabileo_sandbox_load _stabileo_sandbox_clear
return "$_stabileo_sandbox_status" 2>/dev/null || exit "$_stabileo_sandbox_status"
