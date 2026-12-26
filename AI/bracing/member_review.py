"""Read-only review of candidate beam and column gaps with one observed solve."""

import argparse
import json
from pathlib import Path

import numpy as np
import torch
from member_cases import Observation
from member_data import solve_variants
from member_eval import METHODS, RULES, rank, rules, tie_order
from member_features import describe
from member_grid import Grid
from member_model import load, predict


def recommendations(obs, selected, nets, ignore=()):
    """Produce rankings without the removed index or any simulated edits."""
    grid = obs.grid
    slots = grid.missing
    pairs = [grid.endpoints(slot) for slot in slots]
    ignored = {frozenset(pair) for pair in ignore}
    if not ignored.issubset(map(frozenset, pairs)):
        raise ValueError(
            "Known openings must name the endpoints of a missing beam or column"
        )
    remaining = np.array(
        [i for i, p in enumerate(pairs) if frozenset(p) not in ignored], dtype=int
    )
    if not len(remaining):
        return {"omission": [], "effect": []}
    inputs = {name: torch.from_numpy(x)[None] for name, x in describe(obs)[0].items()}
    order = tie_order(inputs["context"][0])
    remaining = order[np.isin(order, remaining)]
    basic = rules(inputs)
    results = {}
    for method in set(selected.values()):
        if method in RULES:
            results[method] = (basic[method], basic[method])
        else:
            results[method] = predict(nets[method], inputs)
    report = {}
    for task_index, task in enumerate(("omission", "effect")):
        scores = results[selected[task]][task_index][0].numpy()
        top = rank(scores, remaining)[:3]
        report[task] = [
            {
                "kind": slots[i].kind,
                "story": slots[i].story,
                "axis": "XYZ"[slots[i].axis],
                "endpoints": pairs[i],
            }
            for i in top
        ]
    return report


def observed(model, grid):
    if any(
        item["type"] != "nodal"
        or any(item["data"].get(k, 0) for k in ("mx", "my", "mz"))
        for item in model["loads"]
    ):
        raise ValueError("Expected nodal forces without applied moments")
    displacements, warnings = solve_variants(model, [])
    if displacements is None:
        raise ValueError("Linear displacement warning. Skipping model ranking.")
    if (
        displacements.shape != (1, len(grid.node_ids), 3)
        or not np.isfinite(displacements).all()
    ):
        raise ValueError("Missing or invalid displacement data")
    return Observation(model, grid, displacements[0].astype(np.float32)), warnings[0]


def inspect(model, ignore=(), method=None):
    grid = Grid(model)
    if method is None:
        validation = json.loads(Path("selection.json").read_text())
        selected = {key: validation[key] for key in ("omission", "effect")}
    else:
        selected = {"omission": method, "effect": method}
    report = {
        "scope": "Unverified rankings of absent edges on a synthetic grid. No edits applied.",
        "total_gaps": len(grid.missing),
        "known_gaps": ignore,
        "methods": selected,
    }
    nets = {name: load(name) for name in set(selected.values()) if name not in RULES}
    obs, flags = observed(model, grid)
    return {
        **report,
        "solver_warnings": flags,
        **recommendations(obs, selected, nets, ignore),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", type=Path, default=Path("example.json"))
    parser.add_argument("--known-gap", action="append", nargs=2, type=int, default=[])
    parser.add_argument("--method", choices=METHODS)
    args = parser.parse_args()
    output = Path("review.json")
    if output.resolve() == args.model.resolve():
        parser.error("The input path is reserved for generated reviews")
    model = json.loads(args.model.read_text())
    result = inspect(model, args.known_gap, args.method)
    body = json.dumps(result, indent=2, allow_nan=False)
    print(body)
    output.write_text(body + "\n")
