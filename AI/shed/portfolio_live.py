"""Select and execute one strategy on a new brief, without any outcome tables."""

import argparse
import json
from pathlib import Path

import numpy as np
from brief import validate
from strategy_portfolio import (
    METHODS,
    REF,
    choose,
    features,
    prepare,
    run_policy,
    selected,
)
from tubes import OPEN_CHECKS, TUBES


def check_brief(b):
    validate(b, 3, None)
    n = b["panels"]
    if (
        type(n) is not int
        or n not in (8, 10, 12, 14)
        or type(b["roller"]) is not int
        or b["roller"] not in (n - 1, n)
        or b["load_pattern"] not in ("uniform", "patch")
        or b["web_direction"] not in ("U", "D")
        or not (
            b["width"] == b["wind"] == 0
            or (4 <= b["width"] <= 7.5 and 0 <= b["wind"] <= 0.18)
        )
    ):
        raise ValueError("Unsupported portfolio brief")
    ranges = {
        "span": (24, 32),
        "depth": (3, 5),
        "lift": (0, 1.25),
        "gravity": (5, 11),
        "uplift": (7, 14),
    }
    if b["width"]:
        ranges.update(width=(4, 6), wind=(0.04, 0.10))
    return [key for key, (low, high) in ranges.items() if not low <= b[key] <= high]


def plan(b, seed=11, weights=REF / "selector.npz"):
    outside = check_brief(b)
    data = prepare(b)
    with np.load(weights, allow_pickle=False) as model:
        method, scores = choose(model, features(b, data))
    result = run_policy(b, data, method, seed)
    winner = selected(result)
    return {
        "brief": b,
        "method": method,
        "outside_training_range": bool(outside),
        "extrapolated_fields": outside,
        "predictions": dict(zip(METHODS, scores, strict=True)),
        "seed": seed,
        "result": result,
        "tubes_mm": None
        if winner is None
        else TUBES[list(winner["design"]["sizes"])].tolist(),
        "eligible_for_design": False,
        "unevaluated": OPEN_CHECKS + ["nonlinear_stability", "joint_detailing"],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("brief", type=Path)
    parser.add_argument("--seed", type=int, default=11)
    args = parser.parse_args()
    print(
        json.dumps(
            plan(json.loads(args.brief.read_text()), args.seed),
            allow_nan=False,
            indent=2,
        )
    )
