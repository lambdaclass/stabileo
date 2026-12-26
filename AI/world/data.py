"""Unsolved regular frames and five linear load patterns for the world model."""

import argparse
import itertools
import json
import math
import random
import sys
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "bracing"))
from generate import SOLVER
from pairs_generate import batch_evaluate, geometry, with_braces
from transfer_data import digest

ROOT = HERE.parent / "runs" / "world"
SPLITS = {
    "train": (310000, 3072),
    "dev": (320000, 96),
    "test": (330000, 192),
    "tall": (340000, 96),
}
PLANS = ((2, 2), (2, 3), (3, 2), (3, 3))
COUNT = 8
STORIES = 4
LINES = 16
BASIS = np.eye(5)
TERMINAL = list(itertools.combinations(range(COUNT), 4))


def building(index, plan=None, stories=None, bay=None):
    rng = random.Random(f"world/{index}")
    nx, ny = plan or rng.choice(PLANS)
    if stories is None:
        stories = rng.choice((2, 3) if (nx, ny) == (3, 3) else (2, 3, 4))
    if (nx, ny) not in PLANS or stories not in (2, 3, 4):
        raise ValueError("Unsupported grid")
    row = geometry(index, plan=(nx, ny), stories=stories, candidates=COUNT)
    model = row["model"]
    if bay is not None:
        if not 4 <= bay <= 7:
            raise ValueError("Bay width must be 4–7 m")
        factor = bay / model["nodes"][2]["y"]
        for node in model["nodes"].values():
            for axis in ("x", "y"):
                node[axis] *= factor
    # Loads are always supplied separately. The reference graph is load independent.
    model["loads"] = []
    return row


def case_weights(degrees, wind=20.0, ex=0.0, ey=0.0, gravity=1.0):
    """Horizontal resultant at roof level in kN, two spatial gradients and gravity."""
    if not np.isfinite([degrees, wind, ex, ey, gravity]).all() or not (
        0 <= wind <= 40 and abs(ex) <= 1.5 and abs(ey) <= 1.5 and 0 <= gravity <= 1
    ):
        raise ValueError("Load outside the supported range")
    angle = math.radians(degrees)
    x = wind / 20 * math.cos(angle)
    y = wind / 20 * math.sin(angle)
    return np.array([x, y, x * ey, y * ex, gravity])


def loaded(row, weights):
    ax, ay, tx, ty, g = weights
    nx, ny, nz = row["layout"]
    n = (nx + 1) * (ny + 1)
    loads = []
    for z in range(1, nz + 1):
        f = 20 * z / nz / n
        for i in range(n):
            x, y = divmod(i, ny + 1)
            loads.append(
                {
                    "type": "nodal",
                    "data": {
                        "nodeId": 1 + z * n + i,
                        "fx": f * (ax + tx * (y / ny - 0.5)),
                        "fy": f * (ay + ty * (x / nx - 0.5)),
                        "fz": -30 * g,
                        "mx": 0,
                        "my": 0,
                        "mz": 0,
                    },
                }
            )
    return {**row["model"], "loads": loads}


def validate_edit(edit):
    if len(set(edit)) != len(edit) or any(i not in range(COUNT) for i in edit):
        raise ValueError("Invalid brace selection")


def braces(row, edit):
    validate_edit(edit)
    return [b for i in sorted(edit) for b in row["stacks"][i]]


def solver_input(row, edit, weights):
    return with_braces(loaded(row, weights), braces(row, edit))


def solve(row, edits, weights):
    return batch_evaluate(loaded(row, weights), [braces(row, e) for e in edits])


def fields(row, solutions):
    """Signed horizontal increments in metres. [layout, column, story, component]."""
    nx, ny, nz = row["layout"]
    n = (nx + 1) * (ny + 1)
    u = np.array([s["u"] for s in solutions]).reshape(len(solutions), nz + 1, n, 3)
    steps = np.diff(u[..., :2], axis=1).transpose(0, 2, 1, 3)
    h = row["model"]["nodes"][n + 1]["z"]
    peak = np.linalg.norm(steps, axis=-1).max((1, 2)) / h
    np.testing.assert_allclose(
        peak, [s["drift"] for s in solutions], rtol=1e-10, atol=1e-13
    )
    return np.pad(steps, ((0, 0), (0, LINES - n), (0, STORIES - nz), (0, 0)))


def mask(edits):
    m = np.zeros((len(edits), COUNT), np.float32)
    for i, action in enumerate(edits):
        validate_edit(action)
        m[i, list(action)] = 1
    return m


def train_case(index):
    row = building(index)
    rng = random.Random(f"edits/{index}")
    edits = [()]
    for k, count in enumerate((3, 3, 3, 4), 1):
        edits.extend(rng.sample(list(itertools.combinations(range(COUNT), k)), count))
    target = []
    alerts = Counter()
    for w in BASIS:
        solutions = solve(row, edits, w)
        alerts.update(x for s in solutions for x in s["warnings"])
        target.append(fields(row, solutions))
    return mask(edits), np.stack(target, axis=2).astype(np.float32), alerts


def generate(group, workers):
    start, size = SPLITS[group]
    ROOT.mkdir(exist_ok=True, parents=True)
    counts = Counter()
    actions = []
    fields_list = []
    with ProcessPoolExecutor(workers) as pool:
        for i, (edits, values, warnings) in enumerate(
            pool.map(train_case, range(start, start + size)), 1
        ):
            counts.update(warnings)
            actions.append(edits)
            fields_list.append(values)
            if i % 96 == 0:
                print(group, i, size, i * len(edits) * 5, "Rust analyses", flush=True)
    dest = ROOT / f"{group}.npz"
    tmp = dest.with_suffix(".tmp.npz")
    np.savez(tmp, edits=np.stack(actions), fields=np.stack(fields_list))
    tmp.replace(dest)
    meta = {
        "start": start,
        "size": size,
        "solves": size * len(actions[0]) * 5,
        "warnings": dict(counts),
        "solver": digest(SOLVER),
        "archive": digest(dest),
    }
    dest.with_suffix(".json").write_text(json.dumps(meta, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--workers", type=int, default=2, choices=range(1, 13))
    args = parser.parse_args()
    for group in ("dev", "train"):
        generate(group, args.workers)
