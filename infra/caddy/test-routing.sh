#!/usr/bin/env bash
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
caddy_pid=
backend_pid=
cleanup() {
	if [ -n "$caddy_pid" ]; then kill "$caddy_pid" 2>/dev/null || true; wait "$caddy_pid" 2>/dev/null || true; fi
	if [ -n "$backend_pid" ]; then kill "$backend_pid" 2>/dev/null || true; wait "$backend_pid" 2>/dev/null || true; fi
	rm -rf "$work"
}
trap cleanup EXIT

port() { python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])'; }
api_port=$(port)
backend_port=$(port)

cat > "$work/backend.py" <<'EOF'
import http.server
import sys

class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        if self.path == "/api/v1/health":
            body = b'{"status":"ok"}'
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        else:
            self.send_error(404)

    def log_message(self, *args):
        pass

http.server.HTTPServer(("127.0.0.1", int(sys.argv[1])), Handler).serve_forever()
EOF

python3 "$work/backend.py" "$backend_port" &
backend_pid=$!

cat > "$work/test.env" <<EOF
API_DOMAIN=http://api.test:$api_port
BACKEND_PORT=$backend_port
ROBOTS_TAG=noindex, nofollow
EOF

CADDY_ADMIN="127.0.0.1:$(port)" caddy run --config "$here/Caddyfile" --adapter caddyfile --envfile "$work/test.env" > "$work/caddy.log" 2>&1 &
caddy_pid=$!
for _ in $(seq 1 100); do
	curl -s -o /dev/null --resolve "api.test:$api_port:127.0.0.1" "http://api.test:$api_port/api/v1/health" && break
	sleep 0.1
done

failures=0
check() {
	local path=$1 status=$2 needle=${3:-}
	curl -s -D "$work/headers" -o "$work/body" --resolve "api.test:$api_port:127.0.0.1" "http://api.test:$api_port$path"
	local got
	got=$(head -n 1 "$work/headers" | awk '{print $2}')
	if [ "$got" != "$status" ]; then
		echo "FAIL $path: status $got, expected $status"; failures=$((failures + 1)); return
	fi
	if [ -n "$needle" ] && ! grep -qiF -- "$needle" "$work/headers" "$work/body"; then
		echo "FAIL $path: response lacks '$needle'"; failures=$((failures + 1)); return
	fi
	echo "ok   $path -> $status${needle:+ ($needle)}"
}

check /api/v1/health 200 '"ok"'
check /api/anything 404
check / 404 'X-Robots-Tag: noindex'
check /anything 404 'X-Robots-Tag: noindex'

if [ "$failures" -gt 0 ]; then
	echo "$failures check(s) failed; caddy log:"; tail -n 20 "$work/caddy.log"
	exit 1
fi
echo "Caddy API routing: all checks passed"
