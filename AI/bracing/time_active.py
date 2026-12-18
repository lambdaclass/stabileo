"""Time actual solver calls for a full library and a retained shortlist on fresh cases."""

import json
import time
from statistics import median

import numpy as np
from active_review import ROOT, SIGMA, Plan, calibration
from member_data import example
from member_model import load
from sensor_review import simulate_checks

FULL = "adjusted_response"
SHORT = "three_response"


def two_readings(model, method, nets, limits, reading):
    start = time.perf_counter()
    plan = Plan(model, method, nets, limits)
    built = time.perf_counter()
    packet = plan.packet()
    report = plan.review(packet)
    for _ in range(2):
        joint = report["next_joint"]
        packet["readings"].append({"node": joint, "xyz": reading[joint - 1].tolist()})
        report = plan.review(packet)
    end = time.perf_counter()
    return report, 1000 * (built - start), 1000 * (end - built)


def run():
    nets = load("response")
    limits = {m: calibration(m) for m in (FULL, SHORT)}
    rows = {FULL: [], SHORT: []}
    examples = []
    for seed in range(65000, 65128):
        model, slots, k, edits = example(seed, "irregular")
        indices = np.arange(len(model["nodes"]))
        truth, _ = simulate_checks(model, [[edits[k]]], indices)
        y = truth.numpy().reshape(-1, 3) + np.random.default_rng(seed + 800000).normal(
            0, SIGMA, (len(indices), 3)
        )
        ends = tuple(edits[k][i] for i in ("nodeI", "nodeJ"))
        outcomes = {}
        for method in [(FULL, SHORT), (SHORT, FULL)][seed % 2]:
            report, build, query = two_readings(model, method, nets, limits[method], y)
            if report["solves"] != (7 if method == SHORT else 4 + len(slots)):
                raise ValueError("Incorrect solver cost")
            suggestion = report["suggestion"]
            outcome = (
                "abstained"
                if suggestion is None
                else "correct"
                if suggestion["ends"] == ends
                else "wrong"
            )
            rows[method].append((build, query, report["solves"], outcome))
            outcomes[method] = outcome
        examples.append([seed, outcomes])
        if (seed + 1 - 65000) % 16 == 0:
            print(seed + 1 - 65000, flush=True)
    metrics = {}
    for method, records in rows.items():
        build, query, calls, got = zip(*records, strict=True)
        metrics[method] = {
            "frames": len(records),
            "solves": sum(calls),
            "median_build_ms": round(median(build), 3),
            "median_review_ms": round(median(query), 3),
            "total_ms": round(sum(build) + sum(query), 3),
            "outcomes": {
                label: got.count(label) for label in ("correct", "wrong", "abstained")
            },
        }
    (ROOT / "timing.json").write_text(json.dumps(metrics, indent=2) + "\n")
    (ROOT / "timing-examples.json").write_text(json.dumps(examples, indent=2) + "\n")
    print(metrics)


if __name__ == "__main__":
    run()
