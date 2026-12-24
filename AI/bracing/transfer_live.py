"""Run one new synthetic frame. The optional audit only runs after selection."""

import argparse
import json
import random
from time import perf_counter

import torch
from pairs_generate import batch_evaluate, prepare, with_braces
from transfer_data import LARGE, PAIRS, ROOT, SMALL
from transfer_eval import predict, top3
from transfer_features import INPUTS, public
from transfer_train import BUDGETS, METHODS, SEEDS, ZERO, restore


def shortlist(row, model):
    fields = public({**row, "actions": PAIRS})
    inputs = [torch.tensor(fields[k], dtype=torch.float32)[None] for k in INPUTS]
    return top3(predict(model, inputs)[None])[0, 0].tolist()


def braces(row, index):
    return [b for j in PAIRS[index] for b in row["stacks"][j]]


def check(row, choices):
    if len(choices) != len(set(choices)) or not set(choices).issubset(
        range(len(PAIRS))
    ):
        raise ValueError("Invalid layout selection")
    solved = batch_evaluate(row["model"], [braces(row, i) for i in choices])
    return [
        {
            "pair": i,
            "bays": ["ABCDEF"[j] for j in PAIRS[i]],
            "drift": s["drift"],
            "warnings": s["warnings"],
        }
        for i, s in zip(choices, solved, strict=True)
    ]


def decision(row, model, audit=False):
    t = perf_counter()
    ids = shortlist(row, model)
    elapsed = perf_counter() - t
    t = perf_counter()
    checked = check(row, ids)
    winner = min(checked, key=lambda v: v["drift"])
    report = {
        "id": row["id"],
        "layout": row["layout"],
        "base": {k: row["base"][k] for k in ("drift", "warnings")},
        "seconds": {"rank": elapsed, "verify": perf_counter() - t},
        "checked": checked,
        "winner": winner,
        "solves": 1 + len(checked),
        "scope": "Synthetic, single load case, linear drift only. Check all solver warnings.",
    }
    if audit:
        t = perf_counter()
        other = check(row, [k for k in range(len(PAIRS)) if k not in ids])
        best = min(checked + other, key=lambda v: v["drift"])
        report["seconds"]["audit"] = perf_counter() - t
        report["audit"] = {
            "best": best,
            "other": other,
            "excess": winner["drift"] / best["drift"] - 1,
        }
        report["solves"] += len(other)
    return report


def load(method, seed, n):
    if n == 0:
        return restore(ZERO[METHODS.index(method)], seed, None)[0]
    return restore(method, seed, n)[0]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--frame", type=int, default=1)
    parser.add_argument("--method", choices=(*METHODS, "equal_cost"), default="jepa")
    parser.add_argument("--budget", type=int, choices=(0, *BUDGETS), default=128)
    parser.add_argument("--seed", type=int, choices=SEEDS, default=SEEDS[0])
    parser.add_argument("--family", choices=("same", "large", "tall"), default="large")
    parser.add_argument("--audit", action="store_true")
    args = parser.parse_args()
    if args.frame < 0 or (args.method == "equal_cost" and args.budget != 128):
        parser.error("Use a nonnegative frame number. Equal cost requires budget 128.")
    torch.set_num_threads(1)
    model = load(args.method, args.seed, args.budget)
    # Reserve separate seed ranges for each family, outside all study splits.
    index = 200000 + 3 * args.frame + ("same", "large", "tall").index(args.family)
    plan = random.Random(index).choice(LARGE if args.family == "large" else SMALL)
    t = perf_counter()
    row = prepare(index, plan=plan, stories=4 if args.family == "tall" else None)
    elapsed = perf_counter() - t
    report = decision(row, model, args.audit)
    report["settings"] = vars(args)
    report["seconds"]["base"] = elapsed
    winner = report["winner"]
    out = ROOT / "live"
    out.mkdir(parents=True, exist_ok=True)
    best_input = with_braces(row["model"], braces(row, winner["pair"]))
    for name, obj in (("selected", best_input), ("result", report)):
        (out / f"{name}.json").write_text(
            json.dumps(obj, allow_nan=False, indent=2) + "\n"
        )
    print(
        report["id"],
        args.method,
        "selected",
        " + ".join(winner["bays"]),
        f"with {winner['drift']:.6%} drift",
    )
    if args.audit:
        print("Excess above the best of 15", f"{report['audit']['excess']:.4%}")
    print(report["solves"], "solves including the starting frame")
    print("Selected warnings", winner["warnings"])
    print(report["scope"])
    print(out)


if __name__ == "__main__":
    main()
