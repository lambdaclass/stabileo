#!/usr/bin/env bash
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
failures=0

cleanup() { rm -rf "$work"; }
trap cleanup EXIT

pass() { printf 'ok: %s\n' "$1"; }
fail() { printf 'FAIL: %s\n' "$1" >&2; failures=$((failures + 1)); }

site_root="$work/site-root"
cp -R "$here/." "$site_root/"
if [ ! -f "$site_root/app/_worker.js" ]; then
	mkdir -p "$site_root/app"
	printf 'export function createWorker() { return { async fetch() {} }; }\n\nexport default createWorker({ noindex: false });\n' >"$site_root/app/_worker.js"
	printf '{"version":1,"include":["/*"],"exclude":[]}\n' >"$site_root/app/_routes.json"
fi

prepare() {
	SITE_ROOT="$site_root" bash "$here/prepare.sh" "$@"
}

make_dist() {
	local dir="$work/dist-$1"
	mkdir -p "$dir"
	printf '<html>ADMIN</html>\n' >"$dir/admin.html"
	printf 'asset body\n' >"$dir/asset.txt"
	echo "$dir"
}

expect_usage() {
	local name=$1
	shift
	if "$@" >/dev/null 2>"$work/err"; then
		fail "$name (command succeeded)"
		return
	fi
	if grep -qi usage "$work/err"; then
		pass "$name"
	else
		fail "$name (no usage message: $(cat "$work/err"))"
	fi
}

expect_ok() {
	local name=$1
	shift
	if "$@" >/dev/null 2>&1; then
		pass "$name"
	else
		fail "$name (exit status $?)"
	fi
}

expect_usage 'no arguments' prepare
expect_usage 'wrong argument count' prepare admin "$work/dist-1"
expect_usage 'unknown site' prepare site "$work/dist-1" index
expect_usage 'unknown robots mode' prepare admin "$work/dist-1" robots
expect_usage 'missing dist dir' prepare admin "$work/does-not-exist" index

dist=$(make_dist admin-index)
expect_ok 'admin index: prepare succeeds' prepare admin "$dist" index
[ -f "$dist/_worker.js" ] && [ -f "$dist/_routes.json" ] || fail 'admin index: worker and routes copied'
cmp -s "$site_root/admin/_worker.js" "$dist/_worker.js" || fail 'admin index: worker copied byte-for-byte'
cmp -s "$site_root/admin/_routes.json" "$dist/_routes.json" || fail 'admin index: routes copied byte-for-byte'
cmp -s "$dist/admin.html" "$dist/index.html" || fail 'admin index: admin.html copied to index.html'
[ "$(tail -n 1 "$dist/_worker.js")" = 'export default createWorker({ noindex: false });' ] || fail 'admin index: export left as index'

dist=$(make_dist admin-noindex)
expect_ok 'admin noindex: prepare succeeds' prepare admin "$dist" noindex
[ "$(tail -n 1 "$dist/_worker.js")" = 'export default createWorker({ noindex: true });' ] || fail 'admin noindex: export rewritten'
cmp -s "$dist/index.html" "$dist/admin.html" || fail 'admin noindex: admin.html copied to index.html'
sed '$d' "$site_root/admin/_worker.js" | cmp -s - <(sed '$d' "$dist/_worker.js") || fail 'admin noindex: body preserved'

dist=$(make_dist app-index)
expect_ok 'app index: prepare succeeds' prepare app "$dist" index
cmp -s "$site_root/app/_worker.js" "$dist/_worker.js" || fail 'app index: worker copied byte-for-byte'
[ ! -f "$dist/index.html" ] || fail 'app index: must not copy an index.html'

dist=$(make_dist app-noindex)
expect_ok 'app noindex: prepare succeeds' prepare app "$dist" noindex
[ "$(tail -n 1 "$dist/_worker.js")" = 'export default createWorker({ noindex: true });' ] || fail 'app noindex: export rewritten'
cmp -s "$site_root/app/_routes.json" "$dist/_routes.json" || fail 'app noindex: routes copied'

bad_root="$work/bad-root"
mkdir -p "$bad_root/app"
printf 'export default {};\n' >"$bad_root/app/_worker.js"
printf '{"version":1,"include":["/*"],"exclude":[]}\n' >"$bad_root/app/_routes.json"
dist=$(make_dist bad-export)
if SITE_ROOT="$bad_root" bash "$here/prepare.sh" app "$dist" noindex >/dev/null 2>&1; then
	fail 'bad export line: noindex rewrite must fail'
else
	[ ! -f "$dist/_worker.js" ] || fail 'bad export line: dist must stay untouched'
	pass 'bad export line: noindex rewrite fails without touching dist'
fi

empty_root="$work/empty-root"
mkdir -p "$empty_root"
dist=$(make_dist empty-root)
if SITE_ROOT="$empty_root" bash "$here/prepare.sh" admin "$dist" index >/dev/null 2>&1; then
	fail 'missing site files: prepare must fail'
else
	pass 'missing site files: prepare fails'
fi

if [ "$failures" -gt 0 ]; then
	printf '%d check(s) failed\n' "$failures" >&2
	exit 1
fi
printf 'all checks passed\n'
