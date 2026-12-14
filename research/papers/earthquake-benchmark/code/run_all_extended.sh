#!/usr/bin/env bash
# Run every extended-catalog study from the repo root, inside the flake's seismic shell. Meant for a big server:
#   nix develop .#seismic --command bash earthquake-benchmark/code/run_all_extended.sh [--refetch]
# --refetch re-downloads the extended catalog first (about 30 minutes of FDSN queries).
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
out=earthquake-benchmark/results
mkdir -p "$out"
n=$(python3 -c 'import json; print(json.load(open("earthquake-benchmark/data/extended_catalog_manifest.json"))["total_records"])')
if [[ "${1:-}" == "--refetch" ]]; then
  python3 earthquake-benchmark/code/fetch_extended.py --discover
  n=$(python3 -c 'import json; print(json.load(open("earthquake-benchmark/data/extended_catalog_manifest.json"))["total_records"])')
fi
echo "Extended catalog: $n records"
python3 earthquake-benchmark/code/run_paper17_extended.py "$out/paper17-extended-$n.json" > "$out/paper17-extended-$n.log" 2>&1 &
python3.12 earthquake-benchmark/code/run_paper19_opensees_extended.py "$out/paper19-opensees-$n.json" > "$out/paper19-opensees-$n.log" 2>&1 &
wait
echo "Done: $out/paper17-extended-$n.json, $out/paper19-opensees-$n.json"
