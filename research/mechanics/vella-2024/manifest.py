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


for name in ("published.json", "fig2c_digitized.csv"):
    if digest(name) != hashes[name]:
        sys.exit(f"paper input checksum mismatch: {name}")

if sys.argv[1:] not in ([], ["--outputs"]):
    sys.exit("expected --outputs or no arguments")

if sys.argv[1:]:
    for name in ("study.json", "replay.json", "published_comparison.json"):
        hashes[name] = digest(name)
    manifest.write_text(json.dumps(data, indent=2) + "\n")
