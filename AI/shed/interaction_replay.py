"""Run a trained ranking from fresh Rust calls without opening any solved groups."""

import argparse
import json
from time import perf_counter

import numpy as np
from catalogue import HERE
from challenge import SOLVER, save
from interaction_data import (
    LAYOUTS,
    OUT,
    SINGLES,
    TEST,
    diagonals,
    model,
    scenarios,
    solve,
)
from interaction_search import dataset, frequency_scores, trace
from restraints import anchored
from spatial import factor


class LiveCases(dict):
    def __init__(self, spec):
        super().__init__()
        self.spec = spec

    def __missing__(self, action):
        row = solve((self.spec, action))
        fine = anchored(model(self.spec, action, 4), action[1] or None)
        row["refined"], alerts = factor(SOLVER, fine)
        if abs(row["factor"] / row["refined"] - 1) > 0.01:
            raise ValueError("Unresolved mesh sensitivity")
        row["warnings"] = sorted(set(row["warnings"] + alerts))
        self[action] = row
        return row


def order(spec, rows, cutoff, method, transfer):
    if method == "frequency":
        table = json.loads((HERE.parent / "reference/shed-frequency.json").read_text())
        return np.argsort(frequency_scores(table, spec, transfer), kind="stable")
    x, a = dataset([(spec, rows, cutoff)], labels=False)
    if method == "single":
        score = x[:, 1:, 0].sum(1) - 2 * x[:, 0, 0]
    else:
        import torch
        from interaction_train import SEEDS, predict

        torch.set_num_threads(1)
        if transfer:
            a[:, -len(LAYOUTS) :] = 0
        folder = OUT / spec["layout"] if transfer else OUT
        votes = [predict((x, a), folder, method, seed) for seed in SEEDS]
        score = np.mean(votes, axis=0)
    if not np.isfinite(score).all():
        raise ValueError("Invalid score")
    return np.argsort(score, kind="stable")


def replay(spec, method, budget, transfer=False):
    started = perf_counter()
    rows = LiveCases(spec)
    cutoff = min(rows[a]["factor"] for a in SINGLES) / (1 + spec["margin"])
    ranking = order(spec, rows, cutoff, method, transfer)
    if list(rows) != SINGLES:
        raise ValueError("Premature query")
    found, checked = trace((spec, rows, cutoff), ranking, budget)
    if list(rows) != checked:
        raise ValueError("Query ledger mismatch")
    result = {
        "eligible_for_design": False,
        "method": method,
        "transfer": transfer,
        "spec": spec,
        "cutoff": cutoff,
        "found": found,
        "removed_bar": diagonals(spec["layout"])[found[0]] if found else None,
        "total_cases": len(rows),
        "rust_buckling_solves": 2 * len(rows),
        "seconds": perf_counter() - started,
    }
    return result, list(rows.values())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--all", action="store_true", help="Replay every held-out group"
    )
    parser.add_argument("--index", type=int, choices=range(60), default=2)
    parser.add_argument(
        "--study", choices=("span", "transfer", "replication"), default="span"
    )
    parser.add_argument(
        "--method", choices=("single", "frequency", "direct", "jepa"), default="jepa"
    )
    parser.add_argument("--budget", type=int, choices=range(65), default=8)
    args = parser.parse_args()
    replication = args.study == "replication"
    held = [s for s in scenarios(replication) if replication or s["span"] in TEST]
    folder = OUT if args.study == "span" else OUT / args.study
    if args.all:
        runs = []
        for spec in held:
            result, rows = replay(spec, args.method, args.budget, args.study != "span")
            runs.append(dict(result, checked=[r["action"] for r in rows]))
        save(folder / f"blind-{args.method}-{args.budget}.json", runs)
        print(len(runs), "groups", sum(bool(r["found"]) for r in runs), "hits")
    else:
        result, rows = replay(
            held[args.index], args.method, args.budget, args.study != "span"
        )
        save(
            folder / f"replay-{args.index}-{args.method}.json", dict(result, rows=rows)
        )
        print(json.dumps(result, indent=2))
