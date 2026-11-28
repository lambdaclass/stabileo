import hashlib
import json
from pathlib import Path
import sys

root = Path(__file__).resolve().parent / "reference-results"
manifest = root / "MANIFEST.json"
data = json.loads(manifest.read_text())
hashes = data["files_sha256"]


def digest(name):
    return hashlib.sha256((root / name).read_bytes()).hexdigest()


inputs = ("published.json", "fig2c_digitized.csv")
outputs = ("study.json", "replay.json", "published_comparison.json")
args = sys.argv[1:]
if args not in ([], ["--inputs"], ["--outputs"]):
    sys.exit("expected --inputs, --outputs or no arguments")

for name in inputs if args else inputs + outputs:
    if digest(name) != hashes.get(name):
        sys.exit(f"checksum mismatch: {name}")

if args == ["--outputs"]:
    for name in outputs:
        hashes[name] = digest(name)
    manifest.write_text(json.dumps(data, indent=2) + "\n")
