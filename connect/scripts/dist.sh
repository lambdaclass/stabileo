#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
out="dist/StabileoConnect"
rm -rf dist && mkdir -p "$out"
dotnet publish src/Stabileo.Connect.App -c Release -r win-x64 --self-contained true -p:PublishReadyToRun=false -o "$out/app" -v q
for v in 2024 2025 2026; do
  dotnet build src/Stabileo.Connect.Tekla -c Release -p:TeklaVersion="$v" -v q
  mkdir -p "$out/app/tekla/$v"
  cp -R "src/Stabileo.Connect.Tekla/bin/Release/Tekla$v/." "$out/app/tekla/$v/"
done
for v in 2024 2025 2026 2027; do
  dotnet build src/Stabileo.Connect.Revit -c Release -p:RevitVersion="$v" -v q
  mkdir -p "$out/revit/$v/Stabileo.Connect"
  cp -R "src/Stabileo.Connect.Revit/bin/Release/Revit$v/." "$out/revit/$v/Stabileo.Connect/"
  mv "$out/revit/$v/Stabileo.Connect/Stabileo.Connect.addin" "$out/revit/$v/"
done
find "$out" -name '*.pdb' -delete
cp scripts/install.ps1 "$out/"
cp README.md "$out/LEEME-README.md"
(cd dist && zip -qr StabileoConnect.zip StabileoConnect)
echo "dist/StabileoConnect.zip"
