"""Export all zero-to-four stack revisions of one independent demonstration frame."""

import argparse
import itertools
import json

import numpy as np
import torch
from audit import analyze
from data import BASIS, COUNT, ROOT, building
from model import SEEDS, Forecast, load
from plan import label


def example():
    row = building(350001, (2, 2), 3, 5.5)
    edits = [e for size in range(5) for e in itertools.combinations(range(COUNT), size)]
    prediction = Forecast([load("jepa", s) for s in SEEDS], row).basis(edits)
    truth, warnings = analyze(row, edits, BASIS)

    # Both arrays are [edit,line,load,story,component]. Store tenths of micrometres.
    def encode(v):
        return (
            np.rint(v[:, :9, :, :3] * 1e7).astype(int).reshape(len(edits), -1).tolist()
        )

    return {
        "id": row["id"],
        "layout": row["layout"],
        "bay": 5.5,
        "height": row["model"]["nodes"][10]["z"],
        "stacks": [[s[0][0], s[1][0]] for s in row["stacks"]],
        "edits": [label(e) for e in edits],
        "pred": encode(prediction),
        "rust": encode(truth.swapaxes(1, 2)),
        "warnings": dict(warnings),
    }


if __name__ == "__main__":
    torch.set_num_threads(1)
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--check", action="store_true")
    args = p.parse_args()
    path = ROOT / "demo.json"
    data = example()
    if args.check:
        if data != json.loads(path.read_text()):
            raise ValueError("World demo differs")
    else:
        path.write_text(json.dumps(data, separators=(",", ":"), allow_nan=False) + "\n")
