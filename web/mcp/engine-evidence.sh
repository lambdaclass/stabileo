#!/usr/bin/env bash
# Builds the engine as `make wasm` does, from the sources of the commit given (STABILEO_GIT_COMMIT,
# recorded in the binary), with the build machine's own paths mapped to fixed names, and prints the SHA-256 of the
# binary. Two machines that get the same hash built the same engine from the same sources; the binary
# a normal build ships differs from it only in those paths and in the commit it records. Evidence,
# not a build step: the sources are checked out in a worktree of their own, removed at the end.
#   web/mcp/engine-evidence.sh <commit> <out-dir>      (WASM_PACK="npx -y wasm-pack@0.13.1" off Nix)
set -euo pipefail
commit="$1"; out="$2"
repo=$(git rev-parse --show-toplevel)
sysroot=$(rustc --print sysroot)
cargo_home=${CARGO_HOME:-$HOME/.cargo}
mkdir -p "$out"
git worktree add --quiet --detach "$out/src" "$commit"
trap 'git -C "$repo" worktree remove --force "$out/src"' EXIT
export STABILEO_GIT_COMMIT="$commit"
export CARGO_TARGET_DIR="${EVIDENCE_TARGET:-$out/target}"
export RUSTFLAGS="--remap-path-prefix=$cargo_home/registry/src=/registry --remap-path-prefix=$cargo_home/git/checkouts=/git --remap-path-prefix=$sysroot=/toolchain --remap-path-prefix=$out/src=/src"
cd "$out/src/engine"
${WASM_PACK:-wasm-pack} build --target web --out-dir "$out/pkg" --no-opt > "$out/build.log" 2>&1
if strings -n 8 "$out/pkg/dedaliano_engine_bg.wasm" | grep -qE '/Users/|/home/|/nix/store/|[A-Z]:\\\\'; then echo "paths of the build machine are still in the binary" >&2; exit 1; fi
sha256sum "$out/pkg/dedaliano_engine_bg.wasm" 2>/dev/null | cut -d' ' -f1 || shasum -a 256 "$out/pkg/dedaliano_engine_bg.wasm" | cut -d' ' -f1
