"""Match synthetic readings with at most three independent restoration checks."""

import argparse
import json
import math
from pathlib import Path

import numpy as np
import torch
from generate import check_response, invoke
from load_cases import load_case
from load_fit import METHODS, residual
from member_features import describe
from member_grid import Grid
from member_review import observed
from sensor_data import SITES, roof_indices, sensor_context
from sensor_eval import combine, gate, networks, rankings


def read_packet(packet, grid):
    if not isinstance(packet, dict) or packet.get("unit") != "mm":
        raise ValueError("Roof displacements must be in mm")
    if type(packet.get("noise_mm")) not in (int, float):
        raise ValueError("Expected noise_mm as a number")
    sigma = float(packet["noise_mm"])
    if not math.isfinite(sigma) or sigma < 0:
        raise ValueError("Expected a finite nonnegative noise standard deviation")
    ids, _ = roof_indices(grid)
    points = packet.get("readings")
    if not isinstance(points, list) or any(
        not isinstance(p, dict)
        or type(p.get("node")) is not int
        or not isinstance(p.get("xyz"), list)
        or len(p["xyz"]) != 3
        or any(type(d) not in (int, float) for d in p["xyz"])
        for p in points
    ):
        raise ValueError("Expected integer node IDs and numeric XYZ triples")
    measurements = {r["node"]: r["xyz"] for r in points}
    if len(points) != len(ids) or set(measurements) != set(ids):
        raise ValueError(f"Expected one XYZ reading at each roof corner {ids}")
    values = np.asarray([measurements[k] for k in ids], dtype=np.float32)
    if values.shape != (4, 3) or not np.isfinite(values).all():
        raise ValueError("Expected three finite values per corner")
    return values.reshape(-1), sigma


def template(grid, slot, new_id):
    """Copy a uniform, unreleased same-axis member for this synthetic trial."""
    fields = ("type", "materialId", "sectionId", "localYx", "localYy", "localYz")
    matches = [e for s, e in grid.present.items() if s.axis == slot.axis]
    if not matches or any(
        set(e) != set(fields) | {"id", "nodeI", "nodeJ"} for e in matches
    ):
        raise ValueError("Expected simple unreleased frame members on this axis")
    props = {tuple(e[k] for k in fields) for e in matches}
    if len(props) != 1:
        raise ValueError("Need a uniform member template on the candidate axis")
    a, b = grid.endpoints(slot)
    return dict(zip(fields, props.pop(), strict=True), id=new_id, nodeI=a, nodeJ=b)


def simulate_checks(model, additions, indices):
    results = invoke("--3d-batch", {"model": model, "additions": additions})
    values, warnings = [], []
    for r in results:
        motion, flags = check_response(model, r)
        if len(motion) != len(model["nodes"]) or not np.isfinite(motion).all():
            raise ValueError("Incomplete or nonfinite restoration response")
        values.append(np.asarray(motion)[indices].reshape(-1) * 1000)
        warnings.append(
            [
                w["code"] if w.get("code") == "sparse_fill_ratio" else w["phase"]
                for w in flags
            ]
        )
    if len(values) != len(additions):
        raise ValueError("Incomplete restoration batch")
    return torch.tensor(np.stack(values), dtype=torch.float64), warnings


def check_shortlist(model, grid, slots, readings, method):
    """Every hypothetical starts from the observed frame. No original is re-solved."""
    new_id = max(e["id"] for e in model["elements"].values()) + 1
    additions = [[template(grid, s, new_id)] for s in slots]
    _, indices = roof_indices(grid)
    expected, flags = simulate_checks(model, additions, indices)
    horizontal = None
    if method == "separate":
        horizontal, more = simulate_checks(
            load_case(model, "horizontal"), additions, indices
        )
        for a, b in zip(flags, more, strict=True):
            a.extend(b)
    errors = residual(readings, expected, method, horizontal)
    rms = gate(errors, 0)
    if not torch.isfinite(rms).all():
        raise ValueError("Nonfinite restoration error")
    return [
        {
            "kind": s.kind,
            "story": s.story,
            "endpoints": grid.endpoints(s),
            "rms_mm": float(value),
            "warnings": warnings,
        }
        for s, value, warnings in zip(slots, rms, flags, strict=True)
    ]


def match(model, packet, method="fixed"):
    projected = method == "projected"
    if projected:
        method = "separate"
    if method not in METHODS:
        raise ValueError("Unknown load assumption")
    grid = Grid(model)
    readings, sigma = read_packet(packet, grid)
    selection = json.loads(
        Path(
            "projected-selection.json" if projected else "sensor-selection.json"
        ).read_text()
    )
    prior, choice = selection["prior"], selection["selected"]
    obs, warnings = observed(model, grid)
    baseline, position = sensor_context(obs)
    measured = torch.from_numpy(readings)[None]
    horizontal = None
    if method == "separate":
        h, more = observed(load_case(model, "horizontal"), grid)
        horizontal = torch.from_numpy(sensor_context(h)[0])[None]
        warnings.extend(more)
    delta = residual(measured, torch.from_numpy(baseline)[None], method, horizontal)
    error = float(gate(delta, 0)[0])
    cutoff = max(1e-5, sigma * selection["cutoff"])
    report = {
        "scope": "Synthetic comparison only. Assumes unchanged supports and prescribed load patterns.",
        "loads": method,
        "projected": projected,
        "ranking": {
            "model": choice["model"],
            "prior": prior,
            "prior_weight": choice["prior_weight"],
        },
        "observed_rms_mm": error,
        "noise_screen_mm": cutoff,
        "above_noise_screen": error > cutoff,
        "warnings": warnings,
        "roof_nodes": dict(zip(SITES, roof_indices(grid)[0], strict=True)),
        "analyses": 2 if method == "separate" else 1,
        "checked": [],
        "best_check": None,
        "consistent_checks": [],
        "status": "below_screen" if error <= cutoff else "no_candidates",
    }
    if not grid.missing or error <= cutoff:
        return report
    x = {k: torch.from_numpy(v)[None] for k, v in describe(obs)[0].items()}
    x["position"] = torch.from_numpy(position)[None]
    x["baseline"] = torch.from_numpy(baseline)[None]
    x["valid"] = torch.ones((1, len(position)), dtype=torch.bool)
    if projected:
        x["horizontal"] = horizontal
    ranks = rankings(
        x, delta, networks(prior, projected, modes=(choice["model"],)), prior
    )
    shortlist = (
        combine(ranks, choice["model"], choice["prior_weight"])[0]
        .argsort()[:3]
        .tolist()
    )
    checks = check_shortlist(
        model, grid, [grid.missing[i] for i in shortlist], measured, method
    )
    report["checked"] = checks
    report["analyses"] *= 1 + len(checks)
    best = min(range(len(checks)), key=lambda i: checks[i]["rms_mm"])
    report["status"] = "unexplained"
    if checks[best]["rms_mm"] < error:
        report["best_check"] = best + 1
        compatible = [i for i, row in enumerate(checks, 1) if row["rms_mm"] <= cutoff]
        report["consistent_checks"] = compatible
        if compatible:
            report["status"] = "consistent" if len(compatible) == 1 else "ambiguous"
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", type=Path, default=Path("sensor-example.json"))
    parser.add_argument("--readings", type=Path, default=Path("readings.json"))
    parser.add_argument("--fit-load", choices=(*METHODS, "projected"), default="fixed")
    args = parser.parse_args()
    output = Path("match.json")
    if output.resolve() in (args.model.resolve(), args.readings.resolve()):
        parser.error("An input path is reserved for generated results")
    report = match(
        json.loads(args.model.read_text()),
        json.loads(args.readings.read_text()),
        args.fit_load,
    )
    text = json.dumps(report, indent=2, allow_nan=False)
    output.write_text(text + "\n")
    print(text)
