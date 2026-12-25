"""Compare two routes to a local optimum under all one- and two-group edits."""

import argparse
from concurrent.futures import ProcessPoolExecutor
from dataclasses import asdict

import numpy as np

from .audit import evidence
from .batch_study import ranked
from .loss_batch import eliminate
from .mechanics import OUT, save
from .packing_game import Board, fixture
from .robust import design
from .stock import schedule
from .transfer import batch


def descend(board, start, prefer_singles):
    plan = board.solve(start)
    path = []

    def step(next_plan, method):
        nonlocal plan
        if not next_plan.clear or next_plan.kg >= plan.kg - 1e-6:
            raise ValueError("Invalid descent step")
        changes = np.flatnonzero(plan.x != next_plan.x)
        path.append(
            {
                "method": method,
                "purchase_kg": next_plan.kg,
                "edits": [[int(j), int(next_plan.x[j])] for j in changes],
            }
        )
        plan = next_plan

    while True:
        if prefer_singles:
            settled = board.settle(plan.x)
            if settled.kg < plan.kg - 1e-6:
                step(settled, "single descent")
        gains, targets = ranked(board, plan)
        if not prefer_singles:
            singles = []
            for edit in board.edits(plan):
                x = board.apply(plan.x, edit)
                if board.purchase(x) < plan.kg - 1e-6:
                    singles.append(x)
            if singles:
                gains = np.r_[gains, [plan.kg - board.purchase(x) for x in singles]]
                targets = np.vstack([targets.reshape(-1, len(plan.x)), singles])
                targets = targets[np.argsort(-gains.round(6), kind="stable")]
        winner, _ = eliminate(board.p, plan.x, targets)
        if winner is None:
            return plan, path
        step(
            board.solve(targets[winner]),
            "best pair" if prefer_singles else "best single or pair",
        )


def run(seed):
    p, x, keep = fixture(seed, "replication")
    board = Board(p)
    plans = {"single": board.settle(x)}
    record = {
        "seed": seed,
        "keep": keep,
        "start": x.tolist(),
        "start_kg": board.purchase(x),
        "paths": {},
    }
    for name, first in [("single_first", True), ("combined", False)]:
        plans[name], record["paths"][name] = descend(board, x, first)
    record["purchase"] = {k: v.kg for k, v in plans.items()}
    record["sizes"] = {k: v.x.tolist() for k, v in plans.items()}
    checks = {}
    for name, plan in plans.items():
        key = tuple(plan.x)
        if key in checks:
            continue
        state = p.evaluate(plan.x)
        if not state.clear:
            raise ValueError("Unverified incumbent")
        sides = evidence(p.b, design(p, plan.x))
        receipt = batch(p, plan.x, state)
        np.testing.assert_allclose(
            schedule(p, plan.x, 12000, 4)["purchased_kg"], plan.kg, rtol=1e-9
        )
        if receipt["min_factor"] <= 1:
            raise ValueError("Insufficient global factor")
        checks[key] = {
            **receipt,
            "name": name,
            "planar": sum(s["rust_cases"] for s in sides),
        }
    record["replays"] = list(checks.values())
    save(OUT / "sequences" / f"{seed}.json", record)
    return record


def report(rows):
    a, b, c = [
        np.array([r["purchase"][k] for r in rows])
        for k in ("single", "single_first", "combined")
    ]
    records = [check for r in rows for check in r["replays"]]
    example = rows[int(np.argmax(abs(c - b)))]
    pair, start, keep = fixture(example["seed"], "replication")
    np.testing.assert_array_equal(start, example["start"])
    np.testing.assert_array_equal(keep, example["keep"])
    return {
        "start": rows[0]["seed"],
        "n": len(a),
        "mean_purchased_kg": {
            k: float(np.mean(v))
            for k, v in [
                ("single", a),
                ("single_first", b),
                ("combined", c),
                ("best_of_three", np.minimum.reduce([a, b, c])),
            ]
        },
        "single_first_beats_combined": int(np.sum(b < c - 1e-6)),
        "combined_beats_single_first": int(np.sum(c < b - 1e-6)),
        "combined_loses_to_single": int(np.sum(c > a + 1e-6)),
        "better_than_single": int(np.sum(np.minimum(b, c) < a - 1e-6)),
        "rust_designs": len(records),
        "rust_spatial": sum(t["cases"] for t in records),
        "rust_planar": sum(t["planar"] for t in records),
        "min_factor": min(t["min_factor"] for t in records),
        "warnings": sorted({msg for t in records for msg in t["warnings"]}),
        "largest_gap": {**example, "brief": asdict(pair.b), "design": asdict(pair.d)},
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--seed", type=int)
    args = parser.parse_args()
    if args.seed is not None:
        print(run(args.seed)["purchase"])
    else:
        rows = []
        with ProcessPoolExecutor(args.workers) as pool:
            for r in pool.map(run, range(2400000, 2400064)):
                rows.append(r)
                print(r["seed"], r["purchase"], flush=True)
        result = report(rows)
        save(OUT / "sequence.json", result)
        print({k: v for k, v in result.items() if k != "largest_gap"})
