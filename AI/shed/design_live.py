"""Try one trained planner on demand. No exhaustive outcome tables are read."""

import argparse
import json
from pathlib import Path

import numpy as np
import torch
from design_experiment import PolicyValue, forecasts, inputs, spec
from design_score import REF
from design_tree import SIZES, search
from learning_data import planar_cases
from transfer_data import geometry
from transfer_run import oracle
from tubes import OPEN_CHECKS, TUBES


def plan(b, method, budget, weights=None, *, prune=False):
    keys, mass, beam, x, options = inputs(b)
    p = v = None
    if weights:
        net = PolicyValue()
        with np.load(weights, allow_pickle=False) as params:
            net.load_state_dict({k: torch.from_numpy(w) for k, w in params.items()})
        p, v = forecasts(net.eval(), torch.tensor(x, dtype=torch.float32))
    checked = []

    def query(i):
        web, edges, groups, j = options[i]
        ((_, _, row),) = planar_cases(
            *geometry(b),
            b["roller"],
            [(web, edges, groups)],
            schedules=SIZES[j : j + 1],
        )
        risk = oracle([{"id": "live", "candidates": {"choice": row}}])["live"][
            "choice"
        ]["risk"]
        checked.append(
            {
                "id": i,
                "key": keys[i],
                "tubes_mm": TUBES[SIZES[j]].tolist(),
                "mass_kg": row["mass_kg"],
                "beam": beam[i],
                "risk": risk,
                "passed": row["passed"],
            }
        )
        return risk

    search(mass, beam, query, budget, method, p, v, prune=prune)
    best = min(
        (row for row in checked if row["passed"]),
        key=lambda r: r["mass_kg"],
        default=None,
    )
    return {
        "brief": b,
        "method": method,
        "selected": best,
        "checked": checked,
        "pruned": prune,
        "catalogue_minimum_proven": best is not None
        and all(
            mass[i] >= mass[best["id"]] or i in {r["id"] for r in checked}
            for i in range(len(mass))
        ),
        "eligible_for_design": False,
        "unevaluated": OPEN_CHECKS,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--method",
        choices=("tree", "policy", "portfolio", "feedback", "uniform", "mass"),
        default="portfolio",
    )
    parser.add_argument("--seed", type=int, choices=(11, 23, 47), default=11)
    parser.add_argument("--budget", type=int, default=12)
    parser.add_argument("--index", type=int, default=0)
    parser.add_argument("--cell", choices=("0000", "1111"), default="1111")
    parser.add_argument("--weights", type=Path)
    parser.add_argument("--prune", action="store_true")
    args = parser.parse_args()
    weights = (
        args.weights or REF / f"planner-{args.seed}.npz"
        if args.method in ("policy", "tree", "portfolio")
        else None
    )
    print(
        json.dumps(
            plan(
                spec(args.cell, args.index),
                args.method,
                args.budget,
                weights,
                prune=args.prune,
            ),
            indent=2,
            allow_nan=False,
        )
    )
