#!/usr/bin/env bash
set -euo pipefail
pde_dir=${1:?folder with QuadrilateralMinimalSurface.pde and writeDXF.pde}
out=${2:?output folder}
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p "$work/src" "$work/classes" "$out"
cp "$here/PStub.java" "$here/Driver.java" "$work/src/"
python3 -I "$here/preprocess.py" "$pde_dir" "$work/src/QuadrilateralMinimalSurface.java"
javac -d "$work/classes" "$work/src/"*.java
for seed in 1 2; do
  mkdir -p "$work/seed$seed"
  java -cp "$work/classes" Driver "$seed" "$work/seed$seed" 400000
  python3 -I "$here/round_nodes.py" "$work/seed$seed/processing_nodes.json" "$out/processing_seed$seed.json"
done
java -version 2>&1 | head -1
shasum -a 256 "$out"/processing_seed*.json
