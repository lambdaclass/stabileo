"""Warm CPU timings for three-try shortlists and an exhaustive batch."""

import argparse
import json
import random
from time import perf_counter

import numpy as np
import torch
from pairs_generate import evaluate, prepare
from transfer_data import LARGE, ROOT
from transfer_live import check, decision, layouts, load

COUNT = 96


def summary(values):
    p50, p95 = np.quantile(values, [0.5, 0.95])
    return {"median_ms": float(1000 * p50), "p95_ms": float(1000 * p95)}


def measure(four=False):
    methods = ("jepa", "response", "scratch" if four else "equal_cost")
    torch.set_num_threads(1)
    nets = {k: load(k, 11, 0 if four else 128) for k in methods}
    logs = []
    for i in range(-4, COUNT):
        # Disjoint from the study and from live IDs (which start at 200000).
        # Skip generation and model loading in the timed region.
        seed = (194000 if four else 195000) + i
        rng = random.Random(seed)
        row = prepare(seed, plan=rng.choice(LARGE), candidates=8 if four else 6)
        runs = {}
        order = ["base", "full", *methods]
        rng.shuffle(order)
        for k in order:
            start = perf_counter()
            if k == "base":
                initial = evaluate(row["model"])
            elif k == "full":
                full = check(row, list(range(len(layouts(row)))))
            else:
                runs[k] = decision(row, nets[k])
            runs[f"{k}_s"] = perf_counter() - start
        if initial != row["base"]:
            raise ValueError("Unstable base solve")
        best = min(c["drift"] for c in full)
        record = {"id": seed, "full": runs["full_s"], "base": runs["base_s"]}
        for k in methods:
            for c in runs[k]["checked"]:
                if c != full[c["index"]]:
                    raise ValueError("Non-repeatable shortlist response")
            record[k] = {
                "seconds": runs[f"{k}_s"],
                "rank": runs[k]["seconds"]["rank"],
                "excess": runs[k]["winner"]["drift"] / best - 1,
            }
        if i >= 0:
            logs.append(record)
    base = np.array([r["base"] for r in logs])
    full = np.array([r["full"] for r in logs])
    result = {"frames": COUNT, "base": summary(base), "full": summary(full)}
    for k in methods:
        elapsed = np.array([r[k]["seconds"] for r in logs])
        errors = np.array([r[k]["excess"] for r in logs])
        result[k] = {
            "rank": summary([r[k]["rank"] for r in logs]),
            "from_known_response": summary(elapsed),
            "with_initial_solve": summary(elapsed + base),
            "total_time_ratio": float(full.sum() / (elapsed + base).sum()),
            "hits": int((errors <= 0.01).sum()),
            "max_excess": float(max(errors)),
        }
    return result, logs


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--four", action="store_true")
    args = parser.parse_args()
    metrics, rows = measure(args.four)
    (ROOT / ("timings-four.json" if args.four else "timings.json")).write_text(
        json.dumps({"metrics": metrics, "rows": rows}, allow_nan=False, indent=2) + "\n"
    )
    print(json.dumps(metrics, indent=2))
