"""Prove a minimum over the expanded finite catalogue directly from Rust queries."""

import argparse
from concurrent.futures import ProcessPoolExecutor

from challenge import save
from duel import DESIGNS, TESTS, challenge_order, status, weights
from duel_data import LAYOUTS, OUT, briefs, evaluate
from duel_expand import extra_cases, extra_job


def keys(i):
    return [*TESTS, *extra_cases(i)]


def verify_extended(brief, ledger, winner):
    """Validate completeness and counterexamples without relying on the search order."""
    kg = weights(brief)
    checked = {i: {} for i in DESIGNS}
    for r in ledger:
        i = r["layout"]
        k = r["case"] if "case" in r else tuple(r["challenge"])
        if i not in DESIGNS or k not in keys(i) or k in checked[i]:
            raise ValueError("Invalid or repeated case")
        checked[i][k] = status((r["factor"], r["refined"]))
    if winner is not None and (
        winner not in DESIGNS
        or set(checked[winner]) != set(keys(winner))
        or set(checked[winner].values()) != {"clear"}
    ):
        raise ValueError("Missing full verification")
    unknown = False
    for i in DESIGNS:
        if winner is not None and kg[i] >= kg[winner]:
            continue
        if "rejected" in checked[i].values():
            continue
        if set(checked[i]) != set(keys(i)) or "unresolved" not in checked[i].values():
            raise ValueError("Lighter choice lacks an explicit counterexample")
        unknown = True
    if unknown:
        return "unresolved"
    return "minimum" if winner is not None else "none"


def search_extended(brief, query):
    kg = weights(brief)
    ledger = []
    previous = None
    winner = None
    for i in sorted(DESIGNS, key=lambda i: (kg[i], i)):
        uncertain = False
        order = challenge_order(brief, "end_first", None, previous)
        for k in [*order, *extra_cases(i)]:
            row = query((brief, i, k))
            ledger.append(dict(row, layout=i))
            outcome = status((row["factor"], row["refined"]))
            if outcome == "rejected":
                if isinstance(k, int):
                    previous = k
                break
            uncertain |= outcome == "unresolved"
        else:
            if not uncertain:
                winner = i
                break
    verdict = verify_extended(brief, ledger, winner)
    return {
        "brief": brief,
        "verdict": verdict,
        "eligible_for_design": False,
        "winner": winner,
        "stations": LAYOUTS[winner] if winner is not None else None,
        "kg": float(kg[winner]) if winner is not None else None,
        "checks": len(ledger),
        "full_grid": sum(len(keys(i)) for i in DESIGNS),
        "ledger": ledger,
    }


def live(job):
    cohort, j = job
    b = list(briefs(cohort))[j]
    result = search_extended(
        b, lambda job: evaluate(job) if isinstance(job[-1], int) else extra_job(job)
    )
    save(OUT / cohort / f"proof-{j:02}.json", result)
    return {k: v for k, v in result.items() if k != "ledger"}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cohort", choices=("new", "shift"), default="new")
    parser.add_argument("--index", type=int, choices=range(12), default=0)
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--all", action="store_true")
    args = parser.parse_args()
    if args.all:
        with ProcessPoolExecutor(max_workers=args.workers) as pool:
            results = list(
                pool.map(live, [(c, j) for c in ("new", "shift") for j in range(12)])
            )
        print(len(results), "briefs", sum(r["checks"] for r in results), "checks")
    else:
        print(live((args.cohort, args.index)))
