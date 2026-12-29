#!/usr/bin/env bash
set -uo pipefail
declare -A script=(
  [shauer-2025]=research/fracture/shauer-2025/wasm/build.sh
  [andreassen-2011]=research/optimization/andreassen-2011/wasm/build.sh
  [biggins-2026]=research/mechanics/biggins-2026/build.sh
  [grossman-2026]=research/metamaterials/grossman-2026/wasm/build.sh
  [pastrana-2026]=research/form-finding/pastrana-2026/wasm/build.sh
  [adiels-williams-2025]=research/form-finding/adiels-williams-2025/wasm/build.sh
  [fairclough-2026]=research/optimisation/fairclough-2026/wasm/build.sh
  [gay-neto-2014]=research/mechanics/gay-neto-2014/build.sh
  [feher-sipos-varkonyi-2026]=research/stability/feher-sipos-varkonyi-2026/build.sh
  [heyman-1966]=research/mechanics/heyman-1966/build.sh
  [vella-2024]=research/mechanics/vella-2024/build.sh
)
declare -A manifests=(
  [shauer-2025]="research/fracture/shauer-2025/wasm/Cargo.toml research/fracture/shauer-2025/Cargo.toml"
  [andreassen-2011]=research/optimization/andreassen-2011/wasm/Cargo.toml
  [biggins-2026]=research/mechanics/biggins-2026/Cargo.toml
  [grossman-2026]=research/metamaterials/grossman-2026/wasm/Cargo.toml
  [pastrana-2026]=research/form-finding/pastrana-2026/wasm/Cargo.toml
  [adiels-williams-2025]=research/form-finding/adiels-williams-2025/wasm/Cargo.toml
  [fairclough-2026]=research/optimisation/fairclough-2026/Cargo.toml
  [gay-neto-2014]=research/mechanics/gay-neto-2014/Cargo.toml
  [feher-sipos-varkonyi-2026]=research/stability/feher-sipos-varkonyi-2026/Cargo.toml
  [heyman-1966]=research/mechanics/heyman-1966/Cargo.toml
  [vella-2024]=research/mechanics/vella-2024/Cargo.toml
)
if [[ ${1:-} == --list ]]; then
  for name in "${!script[@]}"; do echo "$name ${script[$name]} ${manifests[$name]}"; done | sort
  exit 0
fi
jobs=${RESEARCH_BUILD_JOBS:-}
[[ -z $jobs || $jobs =~ ^[1-9][0-9]*$ ]] || { echo "RESEARCH_BUILD_JOBS must be a positive integer or empty: $jobs" >&2; exit 2; }
[[ -z ${CARGO_BUILD_JOBS:-} || ${CARGO_BUILD_JOBS} =~ ^[1-9][0-9]*$ ]] || { echo "CARGO_BUILD_JOBS must be a positive integer or empty: ${CARGO_BUILD_JOBS}" >&2; exit 2; }
[[ -z ${BINARYEN_CORES:-} || ${BINARYEN_CORES} =~ ^[1-9][0-9]*$ ]] || { echo "BINARYEN_CORES must be a positive integer or empty: ${BINARYEN_CORES}" >&2; exit 2; }
declare -A seen
unique=()
for name in "$@"; do
  [[ -n ${script[$name]:-} ]] || { echo "unknown research bundle: $name" >&2; exit 2; }
  [[ -n ${seen[$name]:-} ]] || unique+=("$name")
  seen[$name]=1
done
set -- "${unique[@]}"
for name in "$@"; do
  for manifest in ${manifests[$name]}; do
    .github/scripts/retry-infra.sh ${BUILD_PREFIX:-nix develop --command} cargo fetch --locked --manifest-path "$manifest" || exit 1
  done
done
queue=("$@")
cargo_jobs=
binaryen_cores=
if [[ -n $jobs ]]; then
  slow_first=(shauer-2025 grossman-2026 andreassen-2011)
  queue=()
  for name in "${slow_first[@]}"; do [[ " $* " == *" $name "* ]] && queue+=("$name"); done
  for name in "$@"; do [[ " ${slow_first[*]} " == *" $name "* ]] || queue+=("$name"); done
  total_cargo=${CARGO_BUILD_JOBS:-$(nproc)}
  cargo_jobs=$(( total_cargo / jobs > 0 ? total_cargo / jobs : 1 ))
  total_binaryen=${BINARYEN_CORES:-$(nproc)}
  binaryen_cores=$(( total_binaryen / jobs > 0 ? total_binaryen / jobs : 1 ))
fi
logs=$(mktemp -d)
trap 'rm -rf "$logs"' EXIT
declare -A result pid
status=0
printed=0
names=("$@")
running=()
collect() {
  local name code recorded left=() done=0
  for name in "${running[@]}"; do
    if [[ ! -e $logs/$name.status ]] && kill -0 "${pid[$name]}" 2>/dev/null; then left+=("$name"); continue; fi
    wait "${pid[$name]}"
    code=$?
    if recorded=$(cat "$logs/$name.status" 2>/dev/null) && [[ $recorded =~ ^[0-9]+$ ]]; then code=$recorded; fi
    if [[ $code == 0 ]] && { [[ -z ${GITHUB_OUTPUT:-} ]] || echo "$name=ok" >> "$GITHUB_OUTPUT"; }; then result[$name]=ok; else result[$name]=FAILED; fi
    done=1
  done
  running=("${left[@]}")
  (( done ))
}
reap() {
  local name
  until collect; do sleep 0.2; done
  while (( printed < ${#names[@]} )) && [[ -n ${result[${names[$printed]}]:-} ]]; do
    name=${names[$printed]}
    [[ ${result[$name]} == ok ]] || status=1
    echo "::group::$name (${result[$name]})"
    cat "$logs/$name.log"
    echo "::endgroup::"
    [[ ${result[$name]} == ok ]] || echo "::error title=Research WASM::$name failed to build (log above)"
    printed=$((printed + 1))
  done
}
for name in "${queue[@]}"; do
  [[ -z $jobs ]] || while (( ${#running[@]} >= jobs )); do reap; done
  target=${CARGO_TARGET_DIR:+$CARGO_TARGET_DIR/research-$name}
  (
    ${BUILD_PREFIX:-nix develop --command} env RUSTC_WRAPPER= SCCACHE_DISABLE=1 ${target:+CARGO_TARGET_DIR=$target} ${cargo_jobs:+CARGO_BUILD_JOBS=$cargo_jobs} ${binaryen_cores:+BINARYEN_CORES=$binaryen_cores} "${script[$name]}" > "$logs/$name.log" 2>&1
    code=$?
    echo "$code" > "$logs/$name.status.tmp" && mv "$logs/$name.status.tmp" "$logs/$name.status"
    exit "$code"
  ) &
  pid[$name]=$!
  running+=("$name")
done
while (( ${#running[@]} > 0 )); do reap; done
exit "$status"
