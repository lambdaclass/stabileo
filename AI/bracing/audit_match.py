"""Check live inference against held-out, batched evaluation for all load modes."""

import json
from pathlib import Path

import torch
from load_cases import CONFIRM
from load_eval import SIGMA, dataset, scenarios
from member_data import example
from member_grid import Grid
from projected_eval import assess
from sensor_data import roof_indices
from sensor_eval import networks
from sensor_review import match


def compare(model, grid, values, method, expected, order):
    ids, _ = roof_indices(grid)
    packet = {
        "unit": "mm",
        "noise_mm": SIGMA,
        "readings": [
            {"node": node, "xyz": point}
            for node, point in zip(ids, values.reshape(4, 3).tolist(), strict=True)
        ],
    }
    live = match(model, packet, method)
    best, alarm, improved, consistent = expected
    if (
        live["above_noise_screen"] != alarm
        or bool(live["best_check"]) != improved
        or bool(live["consistent_checks"]) != consistent
    ):
        raise ValueError("Screening disagreement")
    proposed = order.argsort()[:3].tolist() if alarm else []
    if [grid.endpoints(grid.missing[i]) for i in proposed] != [
        trial["endpoints"] for trial in live["checked"]
    ]:
        raise ValueError("Shortlist disagreement")
    if improved and proposed[live["best_check"] - 1] != best:
        raise ValueError("Closest match disagreement")
    return live["analyses"]


def main():
    settings = [
        json.loads(Path(name + "-selection.json").read_text())
        for name in ("sensor", "projected")
    ]
    original, adjusted = settings
    nets = [
        networks(original["prior"], modes=(original["selected"]["model"],)),
        networks(adjusted["prior"], True),
    ]
    meta, x, truth, nominal, horizontal, extras = dataset(CONFIRM)
    x["horizontal"] = horizontal[:, 0].float()
    seeds = [s for s in CONFIRM if str(s) not in meta["excluded"]]
    # Include adjacent cases as well as cases spread across the archive.
    ids = torch.tensor([0, 1, 2, 3, 4, 32, 91, 255, 511, 766, 927, len(seeds) - 1])
    if len(ids.unique()) != 12 or len(seeds) <= 927:
        raise ValueError("Incomplete audit cohort")
    frames = []
    for i in ids.tolist():
        model = json.loads(json.dumps(example(seeds[i], "irregular")[0]))
        frames.append((model, Grid(model)))
    modes = {
        "fixed": "fixed",
        "uniform": "uniform",
        "separate": "standard",
        "projected": adjusted["selected"]["model"],
    }
    total = analyses = 0
    for condition, pairs in scenarios(nominal, horizontal, extras, truth).items():
        for kind in (0, 1):
            readings = pairs[ids, kind]
            scores, orders = assess(
                readings,
                nominal[ids],
                horizontal[ids],
                {k: v[ids] for k, v in x.items()},
                settings,
                nets,
            )
            for method, name in modes.items():
                for pos, (model, grid) in enumerate(frames):
                    expected = [value[pos].item() for value in scores[name]]
                    try:
                        analyses += compare(
                            model,
                            grid,
                            readings[pos],
                            method,
                            expected,
                            orders[name][pos],
                        )
                    except ValueError as error:
                        raise ValueError(
                            f"Seed {seeds[ids[pos].item()]} {condition=} {kind=} {method=}"
                        ) from error
                    total += 1
        print(
            condition,
            total,
            "live comparisons passed",
            analyses,
            "analyses",
            flush=True,
        )


if __name__ == "__main__":
    main()
