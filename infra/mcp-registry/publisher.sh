#!/usr/bin/env bash
set -euo pipefail

: "${PUBLISHER_VERSION:?}" "${PUBLISHER_SHA256:?}"
target=${1:?usage: publisher.sh <folder>}
archive=mcp-publisher_linux_amd64.tar.gz
cd "$target"
curl --fail --location --silent --show-error --retry 5 --retry-all-errors --output "$archive" \
	"https://github.com/modelcontextprotocol/registry/releases/download/$PUBLISHER_VERSION/$archive"
echo "$PUBLISHER_SHA256  $archive" | sha256sum --check --strict
tar xzf "$archive" mcp-publisher
rm -f "$archive"
