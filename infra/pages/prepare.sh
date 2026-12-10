#!/usr/bin/env bash
set -euo pipefail

usage() {
	printf 'usage: infra/pages/prepare.sh <app|admin> <dist-dir> <index|noindex>\n' >&2
	exit 1
}

site=${1:-}
dist=${2:-}
robots=${3:-}
[ "$#" -eq 3 ] || usage
case "$site" in
	app | admin) ;;
	*) usage ;;
esac
case "$robots" in
	index | noindex) ;;
	*) usage ;;
esac
[ -d "$dist" ] || usage

site_root=${SITE_ROOT:-infra/pages}
worker="$site_root/$site/_worker.js"
routes="$site_root/$site/_routes.json"
[ -f "$worker" ] || {
	printf 'prepare.sh: missing %s\n' "$worker" >&2
	exit 1
}
[ -f "$routes" ] || {
	printf 'prepare.sh: missing %s\n' "$routes" >&2
	exit 1
}

default_export='export default createWorker({ noindex: false });'
noindex_export='export default createWorker({ noindex: true });'
if [ "$robots" = noindex ] && [ "$(tail -n 1 "$worker")" != "$default_export" ]; then
	printf 'prepare.sh: %s does not end with: %s\n' "$worker" "$default_export" >&2
	exit 1
fi

cp "$worker" "$dist/_worker.js"
cp "$routes" "$dist/_routes.json"

if [ "$site" = admin ]; then
	[ -f "$dist/admin.html" ] || {
		printf 'prepare.sh: admin dist is missing admin.html: %s\n' "$dist/admin.html" >&2
		exit 1
	}
	cp "$dist/admin.html" "$dist/index.html"
fi

if [ "$robots" = noindex ]; then
	{ sed '$d' "$dist/_worker.js"; printf '%s\n' "$noindex_export"; } >"$dist/_worker.js.tmp"
	mv "$dist/_worker.js.tmp" "$dist/_worker.js"
fi
