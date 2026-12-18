"""Offline replay of the sensor shortlist, including mistakes and abstentions."""

import json
from itertools import islice
from pathlib import Path

import torch
from load_fit import residual
from member_bundle import bundle
from member_cases import records
from member_demo import geometry
from sensor_data import SITES, data, roof_indices
from sensor_eval import SCENARIOS, compare, networks, queries

EXAMPLE = 34009
LIMIT = 12


def example(model, sensors, readings):
    packet = {
        "unit": "mm",
        "noise_mm": SCENARIOS["low"][0],
        "readings": [
            {"node": key, "xyz": xyz}
            for (key, _), xyz in zip(sensors, readings, strict=True)
        ],
    }
    for name, obj in (("sensor-example", model), ("readings", packet)):
        Path(name + ".json").write_text(
            json.dumps(obj, indent=2, allow_nan=False) + "\n"
        )


def frames(group, settings, nets):
    x, lib, truth, seeds = data(group)
    items = []
    for i, (obs, ref) in enumerate(islice(records(group), LIMIT)):
        if ref.seed != seeds[i] or ref.removed != truth[i]:
            raise ValueError("Inconsistent example")
        sensors = list(zip(roof_indices(obs.grid)[0], SITES, strict=True))
        if ref.seed == EXAMPLE:
            sample_model = obs.model
        items.append(
            {**geometry(group, obs, ref), "sensors": sensors, "conditions": {}}
        )
    for scenario, (sigma, _) in SCENARIOS.items():
        # Generate noise across the full cohort, as in the benchmark.
        delta, _, ranks, distances = compare(
            x, lib, truth, seeds, settings, nets, scenario
        )
        raw, _ = queries(x, lib, truth, seeds, scenario)
        for i, row in enumerate(items):
            measured = x["baseline"][i] + raw[i]
            xyz = measured.reshape(4, 3).tolist()
            if scenario == "low" and row["id"] == EXAMPLE:
                example(sample_model, row["sensors"], xyz)
            proposals = {}
            for method in (
                "selected",
                "pattern",
                "contrastive_combined",
                "vector_combined",
            ):
                top = ranks[method][i].argsort()[:3].tolist()
                proposals[method] = []
                for idx in top:
                    if scenario.endswith("_fit"):
                        error = residual(measured, x["baseline"][i] + lib[i, idx])
                    else:
                        error = delta[i] - lib[i, idx]
                    if not torch.allclose(error.square().sum(), distances[i, idx]):
                        raise ValueError("Inconsistent residual")
                    proposals[method].append({"index": idx, "error": error.tolist()})
            row["conditions"][scenario] = {
                "readings": xyz,
                "before": delta[i].tolist(),
                "threshold": max(1e-5, sigma * settings["cutoff"]),
                "methods": proposals,
            }
    return items


def build():
    settings = json.loads(Path("sensor-selection.json").read_text())
    nets = networks(settings["prior"])
    rows = [
        row
        for group in ("irregular", "regular")
        for row in frames(group, settings, nets)
    ]
    start = next(i for i, row in enumerate(rows) if row["id"] == EXAMPLE)
    bundle(
        "sensors",
        "sensors.html",
        {"frames": rows, "start": start, "selected": settings["selected"]},
    )


if __name__ == "__main__":
    build()
