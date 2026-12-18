"""Time roof matching against two exhaustive Rust baselines on the same queries."""

import json
from itertools import islice
from pathlib import Path
from time import perf_counter

import numpy as np
import torch
from member_cases import records
from member_grid import Grid
from member_review import observed
from sensor_data import data, roof_indices, sensor_context
from sensor_eval import SCENARIOS, gate, queries
from sensor_review import check_shortlist, match, read_packet, simulate_checks, template

N = 128
MODES = ("shortlist", "all_screened", "all_batch")


def exhaustive(model, packet, batched):
    """Either solve everything in one batch or stop after a good baseline fit."""
    grid = Grid(model)
    readings, sigma = read_packet(packet, grid)
    measured = torch.from_numpy(readings)[None]
    cutoff = json.loads(Path("sensor-selection.json").read_text())["cutoff"] * sigma
    if batched:
        new_id = max(e["id"] for e in model["elements"].values()) + 1
        cases = [[], *[[template(grid, s, new_id)] for s in grid.missing]]
        values, _ = simulate_checks(model, cases, roof_indices(grid)[1])
        rms = gate(measured - values, 0).tolist()
        before = rms[0]
        errors = rms[1:]
    else:
        obs, _ = observed(model, grid)
        base, _ = sensor_context(obs)
        before = float(gate(measured - torch.from_numpy(base), 0)[0])
        if before <= cutoff:
            return 1, None, {}
        trials = check_shortlist(model, grid, grid.missing, measured, "fixed")
        errors = [t["rms_mm"] for t in trials]
    distances = {
        grid.endpoints(s): e for s, e in zip(grid.missing, errors, strict=True)
    }
    best = min(distances, key=distances.get)
    answer = best if distances[best] <= cutoff < before else None
    return 1 + len(errors), answer, distances


def evaluate(mode, model, packet):
    if mode != "shortlist":
        return exhaustive(model, packet, mode == "all_batch")
    result = match(model, packet)
    checked = result["checked"]
    index = result["best_check"]
    answer = checked[index - 1]["endpoints"] if result["consistent_checks"] else None
    return result["analyses"], answer, {c["endpoints"]: c["rms_mm"] for c in checked}


def main():
    x, library, truth, seeds = data("irregular")
    delta, _ = queries(x, library, truth, seeds, "low")
    packets = (x["baseline"] + delta).reshape(-1, 4, 3).tolist()
    times = {k: [] for k in MODES}
    results = {
        k: {"analyses": 0, "correct": 0, "wrong": 0, "withheld": 0} for k in MODES
    }
    for i, (obs, ref) in enumerate(islice(records("irregular"), N + 1)):
        if seeds[i] != ref.seed:
            raise ValueError("Mismatched frame")
        correct = obs.grid.endpoints(obs.grid.missing[ref.removed])
        packet = {
            "unit": "mm",
            "noise_mm": SCENARIOS["low"][0],
            "readings": [
                {"node": node, "xyz": xyz}
                for node, xyz in zip(roof_indices(obs.grid)[0], packets[i], strict=True)
            ],
        }
        # Rotate the first method and exclude one warm-up frame for every path.
        order = i % len(MODES)
        outputs = {}
        for mode in (*MODES[order:], *MODES[:order]):
            start = perf_counter()
            calls, answer, errors = evaluate(mode, obs.model, packet)
            elapsed = perf_counter() - start
            outputs[mode] = (answer, errors)
            if i == 0:
                continue
            times[mode].append(elapsed)
            results[mode]["analyses"] += calls
            key = (
                "withheld"
                if answer is None
                else "correct"
                if answer == correct
                else "wrong"
            )
            results[mode][key] += 1
        expected, full = outputs["all_batch"]
        if expected != outputs["all_screened"][0]:
            raise ValueError("Exhaustive decisions disagree")
        for _, subset in outputs.values():
            for key, error in subset.items():
                if abs(full[key] - error) > 1e-7:
                    raise ValueError("Rust residuals differ across batches")
        if i % 32 == 0:
            print(i, "frames timed", flush=True)
    for name, elapsed in times.items():
        if len(elapsed) != N:
            raise ValueError("Incomplete benchmark")
        results[name].update(
            seconds=sum(elapsed),
            median_ms=float(np.median(elapsed)) * 1000,
            p90_ms=float(np.quantile(elapsed, 0.9)) * 1000,
        )
    report = {"n": N, "frames": [int(seeds[1]), int(seeds[N])], "methods": results}
    text = json.dumps(report, allow_nan=False, indent=2)
    print(text)
    Path("match-timing.json").write_text(text + "\n")


if __name__ == "__main__":
    main()
