#!/usr/bin/env bash
# Puts the Paddle Sandbox secrets into this shell's environment from the macOS Keychain, without
# printing them. GitHub Environments secrets exist only inside Actions runs; a local terminal
# never sees them, so the same values are kept once in the Keychain:
#
#   security add-generic-password -U -s stabileo-paddle-sandbox -a PADDLE_API_KEY -w
#   security add-generic-password -U -s stabileo-paddle-sandbox -a PADDLE_CLIENT_TOKEN -w
#   security add-generic-password -U -s stabileo-paddle-sandbox -a PADDLE_WEBHOOK_SECRET -w
#
# (`-w` last, with no value, makes `security` ask for it: it stays out of the shell history.)
#
#   source scripts/billing-sandbox/secrets.sh
#
# It refuses anything that is not a sandbox value, so a live key can never be loaded by mistake.

_stabileo_sandbox_secret() {
  local name="$1" prefix="$2" value
  value="$(security find-generic-password -s stabileo-paddle-sandbox -a "$name" -w 2>/dev/null)" || {
    echo "missing in the Keychain: $name (service stabileo-paddle-sandbox)" >&2
    return 1
  }
  case "$value" in
    "$prefix"*) export "$name=$value" ;;
    *) echo "refused: $name does not start with $prefix" >&2; return 1 ;;
  esac
}

_stabileo_sandbox_secret PADDLE_API_KEY pdl_sdbx_apikey_ &&
  _stabileo_sandbox_secret PADDLE_CLIENT_TOKEN test_ &&
  _stabileo_sandbox_secret PADDLE_WEBHOOK_SECRET pdl_ntfset_ &&
  export PADDLE_ENVIRONMENT=sandbox BILLING_PROVIDER=paddle &&
  echo "Paddle Sandbox secrets loaded for this shell (values not shown)."

unset -f _stabileo_sandbox_secret
