"""Run one new synthetic frame. The optional audit only runs after selection."""

import argparse
import json
import random
from time import perf_counter

import torch
from pairs_generate import batch_evaluate, prepare, with_braces
from transfer_data import LARGE, PAIRS, ROOT, SMALL
from transfer_eval import predict, shortlist_indices
from transfer_features import INPUTS, public
from transfer_train import BUDGETS, METHODS, SEEDS, ZERO, restore
from transfer_width import FOUR, PERIMETER, REFITS, combine, energy

PARTNERS = {
    "jepa": "rank_jepa",
    "response": "rank_response",
    "ranking": "rank_only",
    "fours": "four_labels",
}


def partner_info(partner, seed):
    if partner == "fours":
        seed = REFITS[(REFITS.index(seed) + 1) % len(REFITS)]
    return PARTNERS[partner], seed


def available(count, four):
    if count == 12:
        return PERIMETER["twelve_fours" if four else "twelve_sixes"]
    return {6: PAIRS, 8: FOUR}[count]


def layouts(row):
    return available(len(row["stacks"]), row.get("four", False))


def shortlist(row, model, checks):
    fields = public({**row, "actions": layouts(row)})
    inputs = [torch.tensor(fields[k], dtype=torch.float32)[None] for k in INPUTS]

    def select(scores):
        return shortlist_indices(scores, len(layouts(row)), checks)

    if isinstance(model, tuple):
        if checks != 3:
            raise ValueError("Mixed ranking uses exactly three checks")
        orders = [select(predict(net, inputs)[None]) for net in model]
        if len(orders) == 2:
            orders.append(select(energy(row, layouts(row))[None, None]))
        chosen = combine(*orders)
    else:
        chosen = select(predict(model, inputs)[None])
    return chosen[0, 0].tolist()


def braces(row, index):
    return [b for j in layouts(row)[index] for b in row["stacks"][j]]


def check(row, choices):
    if len(choices) != len(set(choices)) or not set(choices).issubset(
        range(len(layouts(row)))
    ):
        raise ValueError("Invalid layout selection")
    solved = []
    for start in range(0, len(choices), 100):
        solved.extend(
            batch_evaluate(
                row["model"], [braces(row, i) for i in choices[start : start + 100]]
            )
        )
    return [
        {
            "index": i,
            "bays": ["ABCDEFGHIJKL"[j] for j in layouts(row)[i]],
            "drift": s["drift"],
            "warnings": s["warnings"],
        }
        for i, s in zip(choices, solved, strict=True)
    ]


def decision(row, model, audit=False, checks=3):
    t = perf_counter()
    ids = shortlist(row, model, checks)
    elapsed = perf_counter() - t
    t = perf_counter()
    checked = check(row, ids)
    winner = min(checked, key=lambda v: v["drift"])
    report = {
        "id": row["id"],
        "layout": row["layout"],
        "choices": len(layouts(row)),
        "stacks": row["stacks"],
        "base": {k: row["base"][k] for k in ("drift", "warnings")},
        "seconds": {"rank": elapsed, "verify": perf_counter() - t},
        "checked": checked,
        "winner": winner,
        "solves": 1 + len(checked),
        "scope": "Synthetic, single load case, linear drift only. Check all solver warnings.",
    }
    if audit:
        t = perf_counter()
        other = check(row, [k for k in range(len(layouts(row))) if k not in ids])
        best = min(checked + other, key=lambda v: v["drift"])
        report["seconds"]["audit"] = perf_counter() - t
        report["audit"] = {
            "best": best,
            "other": other,
            "excess": winner["drift"] / best["drift"] - 1,
        }
        report["solves"] += len(other)
    return report


def ensemble_order(seed):
    start = REFITS.index(seed)
    return REFITS[start:] + REFITS[:start]


def load(method, seed, n, partner="jepa"):
    if method == "ensemble":
        return tuple(restore("four_labels", s, None)[0] for s in ensemble_order(seed))
    if method == "mixed":
        other, other_seed = partner_info(partner, seed)
        return restore("four_labels", seed, None)[0], restore(other, other_seed, None)[
            0
        ]
    if method == "four_labels":
        return restore(method, seed, None)[0]
    if n == 0:
        return restore(ZERO[METHODS.index(method)], seed, None)[0]
    return restore(method, seed, n)[0]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--frame", type=int, default=1)
    parser.add_argument(
        "--method",
        choices=(*METHODS, "equal_cost", "four_labels", "mixed", "ensemble"),
        default="jepa",
    )
    parser.add_argument("--budget", type=int, choices=(0, *BUDGETS))
    parser.add_argument(
        "--seed",
        type=int,
        choices=(*SEEDS, *REFITS),
    )
    parser.add_argument("--family", choices=("same", "large", "tall"), default="large")
    parser.add_argument("--audit", action="store_true")
    parser.add_argument(
        "--four",
        action="store_true",
        help="Choose four of eight stacks on a larger plan.",
    )
    parser.add_argument(
        "--checks", type=int, default=3, help="Number of ranked alternatives to verify."
    )
    parser.add_argument(
        "--perimeter",
        action="store_true",
        help="Use all twelve perimeter bays. Select six stacks by default or four with --four.",
    )
    parser.add_argument(
        "--partner",
        choices=tuple(PARTNERS),
        help="Second proposer for mixed searches. Defaults to jepa.",
    )
    args = parser.parse_args()
    if args.method == "mixed":
        args.partner = args.partner or "jepa"
    elif args.partner:
        parser.error("--partner applies to mixed searches only.")
    large = args.four or args.perimeter
    count = 12 if args.perimeter else 8 if args.four else 6
    if not 1 <= args.checks <= len(available(count, args.four)):
        parser.error(
            "Select at least one check and at most the number of available layouts."
        )
    if args.method in ("mixed", "ensemble") and (
        not args.perimeter or args.four or args.checks != 3
    ):
        parser.error(
            "Use mixed or ensemble with --perimeter, six stacks and three checks."
        )
    if args.seed is None:
        args.seed = (
            REFITS[0] if args.method == "four_labels" or args.perimeter else SEEDS[0]
        )
    if args.method in ("mixed", "ensemble", "four_labels") and (
        not large or args.seed not in REFITS
    ):
        parser.error(
            "Use --four or --perimeter and a confirmation seed for this method."
        )
    if args.budget is None:
        args.budget = 0 if large else 128
    if large and (args.budget != 0 or args.family == "same"):
        parser.error(
            "Larger searches require budget 0 and either large or tall frames."
        )
    if args.seed in REFITS and args.budget != 0:
        parser.error("The confirmation seeds require budget 0.")
    if args.frame < 0 or (args.method == "equal_cost" and args.budget != 128):
        parser.error("Use a nonnegative frame number. Equal cost requires budget 128.")
    torch.set_num_threads(1)
    model = load(args.method, args.seed, args.budget, args.partner)
    # Reserve separate seed ranges for each family, outside all study splits.
    index = 200000 + 3 * args.frame + ("same", "large", "tall").index(args.family)
    plan = random.Random(index).choice(LARGE if args.family == "large" else SMALL)
    if args.perimeter or (args.four and args.family == "tall"):
        plan = (3, 3)
    t = perf_counter()
    row = prepare(
        index,
        plan=plan,
        stories=4 if args.family == "tall" else None,
        candidates=count,
    )
    elapsed = perf_counter() - t
    row["four"] = args.four
    report = decision(row, model, args.audit, args.checks)
    report["settings"] = vars(args)
    if args.method == "mixed":
        name, seed = partner_info(args.partner, args.seed)
        report["proposal_order"] = ["four_labels", name, "motion"]
        report["partner_seed"] = seed
    if args.method == "ensemble":
        report["proposal_order"] = ["four_labels"] * 3
        report["model_seeds"] = ensemble_order(args.seed)
    report["seconds"]["base"] = elapsed
    winner = report["winner"]
    out = ROOT / "live"
    out.mkdir(parents=True, exist_ok=True)
    best_input = with_braces(row["model"], braces(row, winner["index"]))
    for name, obj in (("selected", best_input), ("result", report)):
        (out / f"{name}.json").write_text(
            json.dumps(obj, allow_nan=False, indent=2) + "\n"
        )
    print(
        report["id"],
        args.method,
        f"checked {args.checks} of {len(layouts(row))}, selected",
        " + ".join(winner["bays"]),
        f"with {winner['drift']:.6%} drift",
    )
    if args.audit:
        print(
            f"Excess above the best of {len(layouts(row))}",
            f"{report['audit']['excess']:.4%}",
        )
    print(report["solves"], "solves including the starting frame")
    print("Selected warnings", winner["warnings"])
    print(report["scope"])
    print(out)


if __name__ == "__main__":
    main()
