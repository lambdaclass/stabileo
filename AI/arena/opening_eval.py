"""Compare constrained routes and endpoint-only redesign on the same briefs."""

import argparse
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import torch

from .mechanics import OUT, save
from .opening_model import jobs, load
from .opening_search import BUDGETS, DIRECT, ROUTES, certify, evaluate
from .openings import KINDS, ROOT
from .report import paired


def trial(job):
    torch.set_num_threads(1)
    game, gain, buy = load(job)
    plans = {}
    for method in ROUTES + DIRECT:
        seen, valid = evaluate(game, method, gain.__getitem__, BUDGETS[-1])
        picks = [
            max(
                (i for i, (t, _) in valid.items() if t <= limit),
                key=seen.__getitem__,
                default=None,
            )
            for limit in BUDGETS
        ]
        plans[method] = {
            "ids": picks,
            "first": min((t for t, _ in valid.values()), default=None),
            "queries": len(seen),
            "routes": {i: valid[i][1] for i in set(picks) if i is not None},
        }
    # Reveal the complete table only for scoring.
    row = {
        "seed": game.seed,
        "kind": game.kind,
        "blocked": game.blocked,
        "released": game.released,
        "plans": plans,
    }
    for name, direct in (("route", False), ("endpoint", True)):
        valid = certify(game.space, game.goal, gain, list(range(1, len(gain))), direct)
        winner = max(valid, key=gain.__getitem__, default=None)
        row[name] = winner
        row[name + "_count"] = len(valid)
        for method in DIRECT if direct else ROUTES:
            plan = plans[method]
            plan["regret"] = []
            plan["installed"] = []
            plan["ordered"] = []
            for i in plan["ids"]:
                if i is not None and i not in valid:
                    raise ValueError("Invalid solution")
                plan["regret"].append(
                    float(gain[winner] - gain[i]) if i is not None else None
                )
                plan["installed"].append(float(-gain[i]) if i is not None else None)
                plan["ordered"].append(float(-buy[i]) if i is not None else None)
    return row


def summarize(rows):
    out = {"count": len(rows)}
    for key in ("route", "endpoint"):
        out[key] = sum(r[key] is not None for r in rows)
    for method in ROUTES + DIRECT:
        res = []
        for k in range(len(BUDGETS)):
            regret = [r["plans"][method]["regret"][k] for r in rows]
            valid = [v for v in regret if v is not None]
            res.append(
                {
                    "found": len(valid),
                    "best": sum(v < 1e-6 for v in valid),
                    "within_25kg": sum(v <= 25 for v in valid),
                    "mean_regret_if_found": float(np.mean(valid)) if valid else None,
                }
            )
        out[method] = res
    return out


def report(rows):
    out = summarize(rows)
    out["families"] = {
        kind: summarize([r for r in rows if r["kind"] == kind]) for kind in KINDS
    }
    out["paired"] = {}
    for a, b in (
        ("backward", "nominal"),
        ("backward", "nominal_back"),
        ("backward", "forward"),
        ("tree", "forward"),
        ("learned_direct", "nominal_direct"),
    ):
        out["paired"][a + "_minus_" + b] = []
        for k in range(len(BUDGETS)):
            x, y = (
                np.array(
                    [
                        r["plans"][m]["regret"][k]
                        if r["plans"][m]["regret"][k] is not None
                        else np.inf
                        for r in rows
                    ]
                )
                for m in (a, b)
            )
            shared = np.isfinite(x) & np.isfinite(y)
            out["paired"][a + "_minus_" + b].append(
                {
                    "found_rate": paired(np.isfinite(x).astype(float) - np.isfinite(y)),
                    "within_25kg_rate": paired((x <= 25).astype(float) - (y <= 25)),
                    "both": int(shared.sum()),
                    "kg_when_both": paired(x[shared] - y[shared])
                    if shared.any()
                    else None,
                }
            )
    return out


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=2)
    args = parser.parse_args()
    result = {"budgets": BUDGETS}
    with ProcessPoolExecutor(args.workers) as pool:
        for split in ("test", "released"):
            rows = list(pool.map(trial, jobs(split)))
            save(ROOT / f"{split}-results.json", rows)
            result[split] = report(rows)
            print(split, result[split]["route"], result[split]["endpoint"], flush=True)
            for method in ROUTES + DIRECT:
                print(
                    method,
                    [
                        (r["found"], r["best"], r["within_25kg"])
                        for r in result[split][method]
                    ],
                    flush=True,
                )
    save(OUT / "opening-results.json", result)
