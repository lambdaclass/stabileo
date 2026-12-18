"""Replay six-solve searches. Hold the terminal reference out of planning."""

import json
import math
from collections import Counter
from pathlib import Path

import numpy as np
from plan_data import FINAL, STATES, TEST, TRAIN, read_rows
from plan_train import features
from planner import load, plan


def summary(errors):
    e = np.asarray(errors)
    return {
        "optimal": float((e == 0).mean()),
        "within_1pct": float((e <= 0.01).mean()),
        "mean_excess": float(e.mean()),
        "p95_excess": float(np.quantile(e, 0.95)),
    }


def evaluate(check=False):
    policies = {name: [load(name, i) for i in range(3)] for name in ("gnn", "jepa")}
    policies["motion"] = [None]
    outputs = []
    errors = {k: [] for k in [*policies, "static_motion"]}
    random = []
    warnings = Counter()
    seen = set()
    for row in read_rows():
        assert row["id"] not in seen
        seen.add(row["id"])
        answers = dict(zip(STATES, row.pop("responses"), strict=True))
        assert answers[()] == row["base"]
        for r in answers.values():
            warnings.update(r["warnings"])
            assert math.isfinite(r["drift"]) and r["drift"] > 0
        if row["id"] in TRAIN:
            assert row["split"] == "train" and max(row["layout"][:2]) <= 2
            continue
        assert row["id"] in TEST and max(row["layout"][:2]) == 3

        def replay(_row, states, answers=answers):
            return [answers[s] for s in states]

        best = min(FINAL, key=lambda s: answers[s]["drift"])
        optimum = answers[best]["drift"]
        energy = features(row, (), row["base"])[4][:, 0]
        static = sorted(FINAL, key=lambda s: -sum(energy[list(s)]))[:6]
        errors["static_motion"].append(
            [min(answers[s]["drift"] for s in static) / optimum - 1]
        )
        # Exact expectation for six distinct uniformly sampled finished designs.
        good = sum(answers[s]["drift"] / optimum - 1 <= 0.01 for s in FINAL)
        random.append(1 - math.comb(20 - good, 6) / math.comb(20, 6))
        traces = {}
        for name, models in policies.items():
            runs = [plan(row, policy, replay) for policy in models]
            errors[name].append(
                [
                    run["paths"][run["winner"]][-1]["result"]["drift"] / optimum - 1
                    for run in runs
                ]
            )
            run = runs[0]
            traces[name] = {
                "winner": run["winner"],
                "paths": [
                    [
                        {
                            "add": p["add"],
                            "layout": p["layout"],
                            "drift": p["result"]["drift"],
                        }
                        for p in path
                    ]
                    for path in run["paths"]
                ],
            }
        outputs.append(
            {"id": row["id"], "traces": traces, "best": best, "minimum": optimum}
        )
    assert seen == set(TRAIN) | set(TEST)
    report = {k: summary(e) for k, e in errors.items()}
    report["uniform_six_within_1pct"] = float(np.mean(random))
    report["warnings"] = warnings
    rng = np.random.default_rng(127)
    for base in ("gnn", "motion", "static_motion"):
        diff = np.mean(np.array(errors["jepa"]) <= 0.01, axis=1) - np.mean(
            np.array(errors[base]) <= 0.01, axis=1
        )
        boot = rng.choice(diff, (5000, len(diff))).mean(1)
        report["jepa_minus_" + base] = [
            float(diff.mean()),
            *np.quantile(boot, [0.025, 0.975]).tolist(),
        ]
    print(json.dumps(report, indent=2))
    for name, payload in (("metrics.json", report), ("paths.json", outputs)):
        text = (
            json.dumps(
                payload, indent=2 if name == "metrics.json" else None, allow_nan=False
            )
            + "\n"
        )
        if check:
            assert json.loads(Path(name).read_text()) == json.loads(text), (
                f"Replay differs from {name}"
            )
        else:
            Path(name).write_text(text)


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    evaluate(parser.parse_args().check)
