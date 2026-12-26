"""Open the frozen research run with only the Python standard library."""

import gzip
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
REF = HERE.parent / "reference" / "arena"
OUT = HERE.parent / "runs" / "arena"


def render(folder):
    data = json.loads(gzip.decompress((folder / "fleet-roofs.json.gz").read_bytes()))
    for name in ("study", "orders", "audit", "margin"):
        data[name] = json.loads((folder / f"fleet-{name}.json").read_text())
    if (
        len(data["roofs"]) != data["audit"]["designs"]
        or len(data["roofs"]) != data["margin"]["count"]
    ):
        raise ValueError("Mismatched report sizes")
    template = (HERE / "fleet.html").read_text()
    document = template.replace(
        "/*DATA*/null",
        json.dumps(data, separators=(",", ":"), allow_nan=False).replace(
            "<", "\\u003c"
        ),
    )
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / "fleet.html"
    path.write_text(document)
    print(path)


if __name__ == "__main__":
    render(REF)
