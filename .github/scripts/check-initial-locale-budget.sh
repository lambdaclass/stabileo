#!/usr/bin/env bash
set -euo pipefail
mode=${1:?capture or verify}
checkout=$(realpath "${2:?build checkout}")
artifact=$(realpath -ms "${3:?route build artifact}")
: "${METER_REV:?a reviewed meter revision is required}"
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
git -C "$checkout" archive "$METER_REV" web/scripts web/package.json web/package-lock.json web/src .github/scripts/retry-infra.sh | tar -x -C "$scratch"
"$scratch/.github/scripts/retry-infra.sh" npm ci --prefix "$scratch/web"
meter="$scratch/web/scripts/check-research-route-size.mjs"
case "$mode" in
  capture)
    (cd "$checkout/web" && node "$meter" --export-artifact "$artifact")
    ;;
  verify)
    node --test "$scratch/web/scripts/research-route-meter.test.mjs"
    (cd "$checkout/web" && node "$meter" --baseline "$scratch/main.json" --update)
    (cd "$scratch/web" && node "$meter" --baseline "$scratch/main.json" --from-artifact "$artifact")
    ;;
  *) exit 2 ;;
esac
