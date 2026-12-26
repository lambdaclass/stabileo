"""Single-worker, warm whole-request timings with fresh Rust confirmation."""

import argparse
import json
import os
import random
from collections import Counter
from time import perf_counter

import numpy as np
import torch
from influence import BINARY, ROOT, world
from propose import PACK, propose, restore

START = 720000
COUNT = 96


def request(bundle, index, tall, name):
    t0 = perf_counter()
    result, _, _ = propose(bundle, index, tall, [name])
    i = result["winners"][name]
    saved = (
        0 if i is None else 100 * (1 - result["tested"][i]["kg"] / result["base"]["kg"])
    )
    alerts = Counter(result["base"]["warnings"])
    if "searches" in result:
        alerts.update(result["searches"][name]["warnings"])
    for trial in result["tested"].values():
        alerts.update(trial["warnings"])
    return 1000 * (perf_counter() - t0), saved, alerts


def benchmark():
    torch.set_num_threads(1)
    bundle = restore(PACK)
    order = ["fixed", "direct", "jepa", "menu", "exhaustive"]
    rows = {k: [] for k in order}
    rng = random.Random(12)
    for name in order:
        request(bundle, START - 1, False, name)
    for j in range(COUNT):
        rng.shuffle(order)
        for name in order:
            rows[name].append(request(bundle, START + j, j % 3 == 2, name))
        if any(rows[name][-1][1] > rows["exhaustive"][-1][1] + 1e-6 for name in order):
            raise ValueError("Proposal exceeded exhaustive optimum")
        if (j + 1) % 12 == 0:
            print(j + 1, flush=True)
    summary = {
        "frames": COUNT,
        "first": START,
        "solver": world.digest(world.SOLVER),
        "basis_solver": world.digest(BINARY),
        "pack": world.digest(PACK),
    }
    for name, values in rows.items():
        times, savings, alerts = zip(*values)
        summary[name] = {
            "median_ms": float(np.median(times)),
            "p90_ms": float(np.quantile(times, 0.9)),
            "mean_saved_pct": float(np.mean(savings)),
            "lighter": int((np.array(savings) > 1e-6).sum()),
            "warnings": dict(sum(alerts, Counter())),
        }
    return summary


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.parse_args()
    if os.environ.get("OPENBLAS_NUM_THREADS") != "1":
        p.error("Use OPENBLAS_NUM_THREADS=1 for the single-threaded benchmark")
    report = benchmark()
    print(report)
    (ROOT / "timing.json").write_text(
        json.dumps(report, indent=2, allow_nan=False) + "\n"
    )
