research_workspace() {
  local package=$1 stage=$2 flags
  wasm_crate=$(python3 "$root/research/tools/cargo-workspace.py" "$root" "$package" "$stage") || return
  flags=$(python3 "$root/research/tools/cargo-workspace.py" --wasm-rustflags "$package" "$stage") || return
  export CARGO_ENCODED_RUSTFLAGS="${flags:+${flags}$'\x1f'}--remap-path-prefix=$root=."$'\x1f'"--remap-path-prefix=$stage=."
  export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$package/target}"
  if [[ -z ${STABILEO_GIT_COMMIT:-} ]] && git -C "$root" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    STABILEO_GIT_COMMIT=$(git -C "$root" rev-parse HEAD)
    export STABILEO_GIT_COMMIT
  fi
}
