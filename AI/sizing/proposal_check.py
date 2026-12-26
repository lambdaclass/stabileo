"""Rebuild the baseline and all top-three proposals with the standard Rust binary."""

import argparse
import json
from collections import Counter
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from influence import AREA, INERTIA, REFERENCE, direct, world
from proposal_data import GROUPS, OUT, actions, path, read
from search import DRIFT_ATOL, EULER_RATIO, FORCE_ATOL, STRESS_MPA, scenario
from taper import assignments, split


def measured(row, weights, sizes):
    """Independent of the influence table and its screening implementation."""
    edit = tuple(range(len(row["stacks"])))
    fields, warnings = direct(row, edit, sizes, weights)
    return measurements(row, sizes, fields), warnings


def measurements(row, sizes, fields):
    model = row["model"]
    n = len(model["supports"])
    h = row["layout"][2]
    nodes = model["nodes"]
    height = nodes[n + 1]["z"]
    diagonal = np.hypot(height, nodes[2]["y"])
    xyz = fields[:, : 3 * n * (h + 1)].reshape(len(fields), h + 1, n, 3)
    drift = (
        np.linalg.norm(np.diff(xyz[..., :2], axis=1), axis=-1).max(axis=(1, 2)) / height
    )
    columns = [i - 1 for i, e in model["elements"].items() if e["sectionId"] in (1, 4)]
    start = 3 * n * (h + 1)
    compression = np.maximum(0, -fields[:, start + np.array(columns)].min(axis=1))
    start += len(model["elements"])
    bars = fields[:, start : start + len(sizes) * 2]
    sections = np.repeat(sizes, 2)
    stress = (abs(bars) / AREA[sections]).max() / 1000
    critical = (
        np.pi**2 * model["materials"][1]["e"] * 1000 * INERTIA[sections] / diagonal**2
    )
    ratio = (np.maximum(0, -bars) / critical).max()
    return drift, compression, stress, ratio


def passes(values, ref):
    d, c, s, r = values
    return bool(
        np.all(d <= ref[0] + DRIFT_ATOL)
        and np.all(c <= ref[1] + FORCE_ATOL)
        and s <= STRESS_MPA
        and r <= EULER_RATIO
    )


def verify(job):
    group, entry, labels = job
    row, _, weights = scenario(entry["index"], group.endswith("tall"))
    test = split(row, entry["edit"])
    h = row["layout"][2]
    ref, warnings = measured(test, weights, [REFERENCE] * (4 * h))
    if not passes(ref, ref):
        raise ValueError("Invalid reference")
    for i, expected in labels.items():
        result, alerts = measured(test, weights, assignments(h)[i].tolist())
        if passes(result, ref) != expected:
            raise ValueError(f"Solver disagreement at {entry['index']}, pattern {i}")
        warnings.update(alerts)
    return 3 * (1 + len(labels)), warnings


def jobs(group, records, count=10):
    data = read(group)
    start, size = GROUPS[group]
    if sorted(r["index"] for r in records) != list(range(start, start + size)):
        raise ValueError("Incomplete set of frames")
    for entry in records:
        j = entry["index"] - start
        if entry["edit"] != data["edit"][j].tolist():
            raise ValueError("Changed reference bays")
        _, saved = actions(int(data["height"][j]))
        labels = {}
        for order in entry["picks"].values():
            if (
                len(order) != count
                or len(set(order)) != count
                or any(i < 0 or i >= len(saved) or saved[i] <= 1e-8 for i in order)
            ):
                raise ValueError("Invalid proposal list")
            for i in order[:3]:
                labels[i] = bool(data["valid"][j, i])
        yield group, entry, labels


def replay(workers, records=None):
    count_expected = 3 if records is not None else 10
    if records is None:
        records = json.loads((OUT / "shortlists.json").read_text())
    out = {"solver": world.digest(world.SOLVER)}
    with ProcessPoolExecutor(workers) as pool:
        for key in records:
            if (
                json.loads(path(key).with_suffix(".json").read_text())["solver"]
                != out["solver"]
            ):
                raise ValueError("Wrong solver build")
            count = 0
            warnings = Counter()
            for i, (calls, alerts) in enumerate(
                pool.map(verify, jobs(key, records[key], count_expected)), 1
            ):
                count += calls
                warnings.update(alerts)
                if i % 128 == 0:
                    print(key, i, flush=True)
            out[key] = {
                "direct": count,
                "checked_designs": count // 3 - len(records[key]),
                "warnings": dict(warnings),
            }
    return out


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--workers", type=int, default=2)
    p.add_argument("--check", action="store_true")
    args = p.parse_args()
    result = replay(args.workers)
    print(result)
    file = OUT / "audit.json"
    if args.check:
        if json.loads(file.read_text()) != result:
            raise ValueError("Proposal audit replay mismatch")
    else:
        file.write_text(json.dumps(result, indent=2, allow_nan=False) + "\n")
